// Query SQLite untuk halaman Stats. SQL polos + parameter binding.
import { select, type FocusSessionRow } from "@/lib/db";
import type { StatSession } from "./stats";

/**
 * Sesi selesai di [start, end) beserta nama project (project sesi, atau project task-nya) dan
 * matkul (dari deadline sesi atau deadline task-nya; nama alias, atau kode kalau belum ada alias).
 */
export function listStatSessions(start: string, end: string): Promise<StatSession[]> {
  return select<StatSession>(
    `SELECT s.*, COALESCE(p.name, tp.name) AS project_name, COALESCE(c.name, d.course_code) AS course_name
     FROM focus_sessions s
     LEFT JOIN tasks t ON t.id = s.task_id
     LEFT JOIN projects p ON p.id = s.project_id
     LEFT JOIN projects tp ON tp.id = t.project_id
     LEFT JOIN lms_deadlines d ON d.id = COALESCE(s.lms_deadline_id, t.lms_deadline_id)
     LEFT JOIN courses c ON c.code = d.course_code
     WHERE s.started_at >= $1 AND s.started_at < $2 AND s.ended_at IS NOT NULL
     ORDER BY s.started_at`,
    [start, end],
  );
}

/** Semua sesi selesai, untuk streak sepanjang riwayat (data kecil: satu baris per sesi). */
export function listFocusDays(): Promise<FocusSessionRow[]> {
  return select<FocusSessionRow>("SELECT * FROM focus_sessions WHERE ended_at IS NOT NULL");
}

/** Jumlah task (termasuk subtask) yang diselesaikan di [start, end). */
export async function countTasksDone(start: string, end: string): Promise<number> {
  const rows = await select<{ n: number }>(
    "SELECT COUNT(*) AS n FROM tasks WHERE status = 'done' AND completed_at >= $1 AND completed_at < $2",
    [start, end],
  );
  return rows[0]?.n ?? 0;
}
