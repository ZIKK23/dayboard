// Rencana sinkronisasi deadline LMS ke tabel lms_deadlines. Logika murni, tanpa I/O.
import type { LmsDeadlineRow } from "@/lib/db";

/** Satu deadline hasil parse, dari iCal maupun WS. */
export interface LmsItem {
  sourceUid: string;
  courseCode: string | null;
  courseName: string | null;
  moodleCourseId: number | null;
  title: string;
  description: string | null;
  dueAt: string;
  url: string | null;
  lastModified: string | null;
  modulename?: string | null;
}

export type LmsSource = "ws" | "ical";

/** Rentang action events WS mulai dari sekarang − 14 hari (D2). */
export const WS_LOOKBACK_MS = 14 * 24 * 60 * 60_000;

export const isWsUid = (uid: string) => uid.startsWith("ws:");

/** Kunci pencocokan iCal ↔ WS: judul + due (iCal tidak punya id yang sama dengan WS). */
const matchKey = (title: string, dueAt: string) => `${title.trim().toLowerCase()}|${dueAt}`;

export interface DeadlineUpdate {
  id: string;
  sourceUid: string;
  item: LmsItem;
  /** Due lama kalau berubah; kalau tidak, nilai previous_due_at yang sudah ada. */
  previousDueAt: string | null;
  url: string | null;
}

export interface SyncPlan {
  inserts: { id: string; item: LmsItem }[];
  updates: DeadlineUpdate[];
  /** Id baris yang ditandai removed_at = now. */
  removed: string[];
  /** WS: baris yang hilang dari feed sebelum lewat jendela, perlu cek status submission. */
  missing: LmsDeadlineRow[];
  courses: { code: string; name: string | null; moodleCourseId: number | null }[];
}

export function planLmsSync(
  existing: LmsDeadlineRow[],
  fetched: LmsItem[],
  source: LmsSource,
  now: string,
  newId: () => string,
): SyncPlan {
  const plan: SyncPlan = { inserts: [], updates: [], removed: [], missing: [], courses: [] };
  const byUid = new Map(existing.map((r) => [r.source_uid, r]));
  const icalByKey = new Map<string, LmsDeadlineRow>();
  const wsKeys = new Set<string>();
  for (const r of existing) {
    if (isWsUid(r.source_uid)) wsKeys.add(matchKey(r.title, r.due_at));
    else icalByKey.set(matchKey(r.title, r.due_at), r);
  }

  const seen = new Set<string>();
  const items = [...new Map(fetched.map((i) => [i.sourceUid, i])).values()];

  for (const item of items) {
    const key = matchKey(item.title, item.dueAt);
    let row = byUid.get(item.sourceUid);
    if (!row && source === "ws") {
      // Deadline yang dulu masuk dari iCal diadopsi oleh WS supaya tidak dobel
      // dan status (selesai/dilihat) tetap terbawa.
      const adopt = icalByKey.get(key);
      if (adopt && !seen.has(adopt.id)) row = adopt;
    }
    if (!row && source === "ical" && wsKeys.has(key)) continue; // sudah ada dari WS

    if (row) {
      seen.add(row.id);
      plan.updates.push({
        id: row.id,
        sourceUid: item.sourceUid,
        item,
        previousDueAt: row.due_at !== item.dueAt ? row.due_at : row.previous_due_at,
        url: item.url ?? row.url,
      });
    } else {
      plan.inserts.push({ id: newId(), item });
    }
  }

  const windowStart = Date.parse(now) - WS_LOOKBACK_MS;
  for (const r of existing) {
    if (seen.has(r.id) || r.removed_at) continue;
    if (source === "ical" && !isWsUid(r.source_uid)) plan.removed.push(r.id);
    if (source === "ws" && isWsUid(r.source_uid) && r.submitted !== 1 && Date.parse(r.due_at) >= windowStart) {
      plan.missing.push(r);
    }
  }

  const courses = new Map<string, SyncPlan["courses"][number]>();
  for (const i of items) {
    if (!i.courseCode) continue;
    const prev = courses.get(i.courseCode);
    courses.set(i.courseCode, {
      code: i.courseCode,
      name: prev?.name ?? i.courseName,
      moodleCourseId: prev?.moodleCourseId ?? i.moodleCourseId,
    });
  }
  plan.courses = [...courses.values()];
  return plan;
}
