// Orkestrasi fetch deadline LMS: WS dulu (D2), iCal sebagai fallback.
// Semua request lewat command Rust; pesan error tidak memuat URL/token.
import { invoke } from "@tauri-apps/api/core";
import { execute, logFetch, select, type LmsDeadlineRow } from "@/lib/db";
import { nowIso } from "@/lib/time";
import { parseLmsIcal } from "./lmsIcal";
import { planLmsSync, WS_LOOKBACK_MS, type LmsItem, type LmsSource, type SyncPlan } from "./lmsSync";
import {
  assignIdsByCmid,
  cmidFromUrl,
  isInvalidToken,
  isSubmitted,
  parseActionEvents,
  type WsActionEvent,
  type WsActionEventsResponse,
} from "./moodleWs";

export interface LmsFetchResult {
  ok: boolean;
  source: LmsSource | null;
  count: number;
  error: string | null;
  /** Token WS ditolak Moodle; user perlu ambil token baru. */
  tokenInvalid: boolean;
  at: string;
}

const WS_PAGE = 50;

async function ws<T>(fn: string, params: Record<string, string> = {}): Promise<T> {
  const body = await invoke<string>("moodle_ws", { function: fn, params });
  try {
    return JSON.parse(body) as T;
  } catch {
    throw new Error("respons WS tidak valid");
  }
}

async function fetchWsItems(now: string): Promise<LmsItem[]> {
  const from = Math.floor((Date.parse(now) - WS_LOOKBACK_MS) / 1000);
  const events: WsActionEvent[] = [];
  let after: number | undefined;
  for (let page = 0; page < 20; page++) {
    const params: Record<string, string> = { timesortfrom: String(from), limitnum: String(WS_PAGE) };
    if (after) params.aftereventid = String(after);
    const res = await ws<WsActionEventsResponse>("core_calendar_get_action_events_by_timesort", params);
    events.push(...(res.events ?? []));
    if ((res.events?.length ?? 0) < WS_PAGE || !res.lastid) break;
    after = res.lastid;
  }
  return parseActionEvents({ events });
}

async function fetchIcalItems(): Promise<LmsItem[]> {
  const text = await invoke<string>("fetch_ical", { source: "lms_ical" });
  try {
    return parseLmsIcal(text);
  } catch {
    throw new Error("iCal tidak bisa di-parse");
  }
}

async function applyPlan(plan: SyncPlan, now: string, firstRun: boolean): Promise<void> {
  // Course dulu (foreign key). Nama dari WS hanya mengisi kalau user belum memberi nama.
  for (const c of plan.courses) {
    await execute(
      `INSERT INTO courses (code, name, moodle_course_id) VALUES ($1, $2, $3)
       ON CONFLICT(code) DO UPDATE SET
         name = COALESCE(courses.name, excluded.name),
         moodle_course_id = COALESCE(excluded.moodle_course_id, courses.moodle_course_id)`,
      [c.code, c.name, c.moodleCourseId],
    );
  }
  // Fetch pertama (tabel kosong): jangan tandai semua sebagai "baru" (seperti first run reminder.py).
  const seenAt = firstRun ? now : null;
  for (const { id, item } of plan.inserts) {
    await execute(
      `INSERT INTO lms_deadlines
         (id, source_uid, course_code, title, description, due_at, url, last_modified, first_seen_at, last_seen_at, seen_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9, $10)`,
      [id, item.sourceUid, item.courseCode, item.title, item.description, item.dueAt, item.url, item.lastModified, now, seenAt],
    );
  }
  // Due berubah → seen_at dikosongkan supaya badge "berubah" muncul (ekspresi CASE memakai nilai lama).
  for (const u of plan.updates) {
    await execute(
      `UPDATE lms_deadlines SET source_uid = $2, course_code = $3, title = $4, description = $5,
         seen_at = CASE WHEN due_at <> $6 THEN NULL ELSE seen_at END, due_at = $6,
         previous_due_at = $7, url = $8, last_modified = $9, last_seen_at = $10, removed_at = NULL
       WHERE id = $1`,
      [u.id, u.sourceUid, u.item.courseCode, u.item.title, u.item.description, u.item.dueAt, u.previousDueAt, u.url, u.item.lastModified, now],
    );
  }
  for (const id of plan.removed) {
    await execute("UPDATE lms_deadlines SET removed_at = $2 WHERE id = $1", [id, now]);
  }
}

// Peta cmid → assignid per course, di-cache selama app hidup.
const assignCache = new Map<number, Map<number, number>>();

/**
 * Deadline WS yang hilang sebelum lewat jendela: kalau tugas assign dan sudah dikumpulkan,
 * isi submitted = 1; kalau tidak, removed_at. Gagal cek → dibiarkan, dicoba lagi lain kali.
 */
async function resolveMissing(rows: LmsDeadlineRow[], now: string): Promise<void> {
  if (rows.length === 0) return;
  const courses = await select<{ code: string; moodle_course_id: number | null }>(
    "SELECT code, moodle_course_id FROM courses",
  );
  const courseId = new Map(courses.map((c) => [c.code, c.moodle_course_id]));
  for (const r of rows) {
    try {
      const cmid = cmidFromUrl(r.url);
      const cid = r.course_code ? courseId.get(r.course_code) : null;
      let submitted = false;
      if (cmid && cid && r.url?.includes("/mod/assign/")) {
        if (!assignCache.has(cid)) {
          assignCache.set(cid, assignIdsByCmid(await ws("mod_assign_get_assignments", { "courseids[0]": String(cid) })));
        }
        const assignId = assignCache.get(cid)!.get(cmid);
        if (assignId) submitted = isSubmitted(await ws("mod_assign_get_submission_status", { assignid: String(assignId) }));
      }
      if (submitted) await execute("UPDATE lms_deadlines SET submitted = 1, last_seen_at = $2 WHERE id = $1", [r.id, now]);
      else await execute("UPDATE lms_deadlines SET removed_at = $2 WHERE id = $1", [r.id, now]);
    } catch {
      // biarkan; sync berikutnya mencoba lagi
    }
  }
}

async function sync(items: LmsItem[], source: LmsSource, now: string): Promise<void> {
  const existing = await select<LmsDeadlineRow>("SELECT * FROM lms_deadlines");
  const plan = planLmsSync(existing, items, source, now, () => crypto.randomUUID());
  await applyPlan(plan, now, existing.length === 0);
  if (source === "ws") await resolveMissing(plan.missing, now);
}

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

async function run(): Promise<LmsFetchResult> {
  const now = nowIso();
  const result = (r: Omit<LmsFetchResult, "at">): LmsFetchResult => ({ ...r, at: now });
  let wsError: string | null = null;
  let tokenInvalid = false;

  if (await invoke<boolean>("secret_status", { key: "moodle_ws_token" })) {
    try {
      const items = await fetchWsItems(now);
      await sync(items, "ws", now);
      await logFetch("lms_ws", true, `${items.length} deadline`);
      return result({ ok: true, source: "ws", count: items.length, error: null, tokenInvalid: false });
    } catch (e) {
      wsError = errorText(e);
      tokenInvalid = isInvalidToken(e);
      await logFetch("lms_ws", false, wsError);
    }
  }

  // Fallback iCal: token tidak ada, kedaluwarsa, atau WS gagal.
  if (!(await invoke<boolean>("secret_status", { key: "lms_ical_url" }))) {
    return result({ ok: false, source: null, count: 0, error: wsError ?? "Sumber LMS belum diisi di Settings", tokenInvalid });
  }
  try {
    const items = await fetchIcalItems();
    await sync(items, "ical", now);
    await logFetch("lms_ical", true, `${items.length} deadline`);
    return result({ ok: true, source: "ical", count: items.length, error: wsError, tokenInvalid });
  } catch (e) {
    const msg = errorText(e);
    await logFetch("lms_ical", false, msg);
    return result({ ok: false, source: "ical", count: 0, error: msg, tokenInvalid });
  }
}

let inflight: Promise<LmsFetchResult> | null = null;

/** Ambil deadline LMS. Panggilan yang bertumpuk berbagi satu proses. */
export function runLmsFetch(): Promise<LmsFetchResult> {
  inflight ??= run()
    .catch((e) => ({ ok: false, source: null, count: 0, error: errorText(e), tokenInvalid: false, at: nowIso() }))
    .finally(() => {
    inflight = null;
  });
  return inflight;
}
