// Sync ke Worker bot (Phase 2, D6): pull inbox → terapkan → ack → push snapshot.
// Request lewat command Rust `worker_request` (URL Worker + device token dibaca di Rust).
// Tanpa BEGIN/COMMIT (D14): tiap command diterapkan dengan statement yang idempoten sendiri,
// lalu dicatat di inbox_applied, jadi pull ulang / crash di tengah tidak bikin data dobel.
import { invoke } from "@tauri-apps/api/core";
import { parseInboxCommand, type InboxCommand } from "@dayboard/shared";
import { execute, logFetch, select } from "@/lib/db";
import { nowIso } from "@/lib/time";
import { listDeadlines } from "@/features/deadlines/queries";
import { listTasks } from "@/features/tasks/queries";
import { listAgenda } from "@/features/agenda/queries";
import { listTodaySessions } from "@/features/timer/queries";
import { AGENDA_DAYS, buildSnapshot } from "./botSnapshot";

export interface BotSyncResult {
  ok: boolean;
  /** Belum dikonfigurasi (URL Worker / device token kosong): bukan error, sync dilewati. */
  skipped: boolean;
  applied: number;
  error: string | null;
  at: string;
}

/** Halaman inbox dari Worker maksimal 100; loop sampai habis (dibatasi supaya tidak muter terus). */
const INBOX_PAGE = 100;
const MAX_PAGES = 5;

const worker = (method: "GET" | "POST" | "PUT", path: string, body?: unknown) =>
  invoke<string>("worker_request", { method, path, body: body === undefined ? null : JSON.stringify(body) });

/** Pesan SyntaxError JSON.parse bisa memuat potongan body; diganti pesan tetap. */
function parseJson(body: string): unknown {
  try {
    return JSON.parse(body);
  } catch {
    throw new Error("Worker response is not JSON");
  }
}

async function isApplied(id: string): Promise<boolean> {
  const rows = await select<{ x: number }>("SELECT 1 AS x FROM inbox_applied WHERE command_id = $1", [id]);
  return rows.length > 0;
}

/** Terapkan satu command. Id task = id command, jadi INSERT ulang tidak membuat task kedua. */
async function apply(c: InboxCommand, now: string): Promise<void> {
  if (c.type === "add") {
    await execute(
      `INSERT INTO tasks (id, num, title, status, priority, source, created_at, updated_at)
       SELECT $1, COALESCE(MAX(num), 0) + 1, $2, 'inbox', 2, 'telegram', $3, $3 FROM tasks
       WHERE NOT EXISTS (SELECT 1 FROM tasks WHERE id = $1)`,
      [c.id, c.payload.title, now],
    );
  } else {
    await execute(
      "UPDATE tasks SET status = 'done', completed_at = $2, updated_at = $2 WHERE num = $1 AND status <> 'done'",
      [c.payload.num, now],
    );
  }
  await execute("INSERT INTO inbox_applied (command_id, applied_at) VALUES ($1, $2) ON CONFLICT DO NOTHING", [c.id, now]);
}

async function pullInbox(): Promise<number> {
  let applied = 0;
  for (let page = 0; page < MAX_PAGES; page++) {
    const raw = parseJson(await worker("GET", "/inbox")) as { commands?: unknown };
    const list = Array.isArray(raw.commands) ? raw.commands : [];
    const commands = list.map(parseInboxCommand).filter((c): c is InboxCommand => c !== null);
    const ids: string[] = [];
    for (const c of commands) {
      if (!(await isApplied(c.id))) {
        await apply(c, nowIso());
        applied++;
      }
      ids.push(c.id);
    }
    if (ids.length > 0) await worker("POST", "/inbox/ack", { ids });
    if (list.length < INBOX_PAGE || ids.length === 0) break;
  }
  return applied;
}

async function pushSnapshot(now: string): Promise<void> {
  const [deadlines, tasks, events, todaySessions] = await Promise.all([
    listDeadlines(now),
    listTasks(),
    listAgenda(now, new Date(Date.parse(now) + AGENDA_DAYS * 24 * 60 * 60_000).toISOString()),
    listTodaySessions(now),
  ]);
  await worker("PUT", "/snapshot", buildSnapshot({ deadlines, tasks, events, todaySessions, now }));
}

async function run(): Promise<BotSyncResult> {
  const now = nowIso();
  const [hasUrl, hasToken] = await Promise.all([
    invoke<boolean>("secret_status", { key: "worker_url" }),
    invoke<boolean>("secret_status", { key: "device_token" }),
  ]);
  if (!hasUrl || !hasToken) return { ok: false, skipped: true, applied: 0, error: null, at: now };
  try {
    const applied = await pullInbox();
    await pushSnapshot(nowIso());
    await logFetch("sync", true, applied > 0 ? `${applied} command` : null);
    return { ok: true, skipped: false, applied, error: null, at: now };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await logFetch("sync", false, msg).catch(() => {});
    return { ok: false, skipped: false, applied: 0, error: msg, at: now };
  }
}

let inflight: Promise<BotSyncResult> | null = null;

export function runBotSync(): Promise<BotSyncResult> {
  inflight ??= run()
    .catch((e) => ({ ok: false, skipped: false, applied: 0, error: String(e), at: nowIso() }))
    .finally(() => {
      inflight = null;
    });
  return inflight;
}
