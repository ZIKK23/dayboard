// Akses SQLite lokal (tauri-plugin-sql). SQL polos + parameter binding ($1, $2, …), tanpa ORM.
// Skema: src-tauri/migrations/0001_init.sql (PROJECT_PLAN.md section 8.1).
// Helper CRUD per fitur ditambahkan di task fiturnya (P1.3, P1.6, P1.9, …).
import Database from "@tauri-apps/plugin-sql";
import { nowIso } from "./time";

const DB_URL = "sqlite:dayboard.db";

let dbPromise: Promise<Database> | null = null;

/**
 * Koneksi singleton. Migration otomatis jalan di sini saat pertama kali load.
 * Catatan: plugin memakai pool koneksi sqlx, yang secara default sudah
 * `foreign_keys = ON` per koneksi. PRAGMA di bawah cuma jaring pengaman.
 * Karena pool, BEGIN/COMMIT manual lewat JS tidak dijamin di koneksi yang sama —
 * operasi yang harus atomik ditulis sebagai SATU statement.
 */
export function getDb(): Promise<Database> {
  if (!dbPromise) {
    dbPromise = Database.load(DB_URL).then(async (db) => {
      await db.execute("PRAGMA foreign_keys = ON");
      return db;
    });
    // Kalau gagal, jangan cache promise yang reject supaya bisa dicoba ulang.
    dbPromise.catch(() => {
      dbPromise = null;
    });
  }
  return dbPromise;
}

export async function select<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  return (await getDb()).select<T[]>(sql, params);
}

export async function execute(sql: string, params: unknown[] = []): Promise<void> {
  await (await getDb()).execute(sql, params);
}

// ---- Tipe baris (cermin 0001_init.sql). Waktu = ISO UTC string, boolean = 0 | 1. ----

export type Bool = 0 | 1;

export type ProjectRow = {
  id: string;
  name: string;
  color: string | null;
  archived: Bool;
  created_at: string;
  updated_at: string;
};

export type CourseRow = {
  code: string;
  name: string | null;
  moodle_course_id: number | null;
  color: string | null;
};

export type LmsDeadlineRow = {
  id: string;
  source_uid: string;
  course_code: string | null;
  title: string;
  description: string | null;
  due_at: string;
  previous_due_at: string | null;
  url: string | null;
  last_modified: string | null;
  first_seen_at: string;
  last_seen_at: string;
  removed_at: string | null;
  seen_at: string | null;
  done_at: string | null;
  submitted: Bool | null;
};

export type TaskStatus = "inbox" | "todo" | "doing" | "done";
export type TaskSource = "manual" | "lms" | "telegram";

export type TaskRow = {
  id: string;
  num: number;
  project_id: string | null;
  parent_id: string | null;
  title: string;
  notes: string | null;
  priority: 1 | 2 | 3;
  status: TaskStatus;
  due_at: string | null;
  est_sessions: number | null;
  source: TaskSource;
  lms_deadline_id: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
};

export type CalendarEventRow = {
  id: string;
  uid: string;
  recurrence_id: string | null;
  title: string;
  start_at: string;
  end_at: string;
  all_day: Bool;
  location: string | null;
  fetched_at: string;
};

export type FocusEndReason = "completed" | "stopped" | "interrupted_cut" | "interrupted_counted";

export type FocusSessionRow = {
  id: string;
  task_id: string | null;
  project_id: string | null;
  lms_deadline_id: string | null;
  label: string | null;
  planned_minutes: number;
  started_at: string;
  paused_at: string | null;
  paused_ms: number;
  last_tick_at: string;
  ended_at: string | null;
  end_reason: FocusEndReason | null;
};

export type PinnedPathRow = {
  id: string;
  label: string;
  kind: "file" | "folder" | "url";
  value: string;
  sort_order: number;
};

export type FetchSource = "lms_ical" | "lms_ws" | "gcal_ical" | "sync";

export type FetchLogRow = {
  id: number;
  source: FetchSource;
  ok: Bool;
  at: string;
  message: string | null;
};

// ---- settings (NON-secret saja; secret ada di Credential Manager) ----

export async function getSetting<T>(key: string): Promise<T | undefined> {
  const rows = await select<{ value: string }>("SELECT value FROM settings WHERE key = $1", [key]);
  return rows.length ? (JSON.parse(rows[0].value) as T) : undefined;
}

export async function setSetting(key: string, value: unknown): Promise<void> {
  await execute(
    "INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    [key, JSON.stringify(value)],
  );
}

// ---- fetch_log ----

const FETCH_LOG_KEEP = 500;

/** `message` = tipe error + status code saja, JANGAN URL/body. */
export async function logFetch(source: FetchSource, ok: boolean, message: string | null = null): Promise<void> {
  await execute("INSERT INTO fetch_log (source, ok, at, message) VALUES ($1, $2, $3, $4)", [
    source,
    ok ? 1 : 0,
    nowIso(),
    message,
  ]);
  await execute(
    "DELETE FROM fetch_log WHERE id <= (SELECT id FROM fetch_log ORDER BY id DESC LIMIT 1 OFFSET $1)",
    [FETCH_LOG_KEEP],
  );
}

/** Fetch sukses terakhir per sumber, untuk label "update terakhir". */
export async function lastSuccessfulFetch(source: FetchSource): Promise<string | undefined> {
  const rows = await select<{ at: string }>(
    "SELECT at FROM fetch_log WHERE source = $1 AND ok = 1 ORDER BY id DESC LIMIT 1",
    [source],
  );
  return rows[0]?.at;
}
