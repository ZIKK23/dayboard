// Query deadline LMS untuk halaman Deadlines. SQL polos + parameter binding.
import { execute, select, type LmsDeadlineRow } from "@/lib/db";

export type DeadlineListRow = LmsDeadlineRow & { course_name: string | null; task_num: number | null; task_id: string | null };

/** Deadline yang masih ada di feed dengan due ≥ `since`, plus nomor task kalau sudah dipromosikan. */
export function listDeadlines(since: string): Promise<DeadlineListRow[]> {
  return select<DeadlineListRow>(
    `SELECT d.*, c.name AS course_name,
       (SELECT t.num FROM tasks t WHERE t.lms_deadline_id = d.id ORDER BY t.num LIMIT 1) AS task_num,
       (SELECT t.id FROM tasks t WHERE t.lms_deadline_id = d.id ORDER BY t.num LIMIT 1) AS task_id
     FROM lms_deadlines d LEFT JOIN courses c ON c.code = d.course_code
     WHERE d.removed_at IS NULL AND d.due_at >= $1
     ORDER BY d.due_at`,
    [since],
  );
}

/** Tandai selesai (`doneAt` = waktu) atau batalkan (`null`). */
export async function setDeadlineDone(id: string, doneAt: string | null): Promise<void> {
  await execute("UPDATE lms_deadlines SET done_at = $2 WHERE id = $1", [id, doneAt]);
}

/** Semua deadline aktif dianggap sudah dilihat (badge baru/berubah hilang). */
export async function markAllSeen(now: string): Promise<void> {
  await execute("UPDATE lms_deadlines SET seen_at = $1 WHERE seen_at IS NULL AND removed_at IS NULL", [now]);
}

/**
 * Jadikan task. Satu statement (D14): nomor pendek = MAX(num)+1, dan tidak membuat task kedua
 * kalau deadline ini sudah punya task.
 */
export async function promoteToTask(d: Pick<LmsDeadlineRow, "id" | "title" | "due_at">, now: string): Promise<void> {
  await execute(
    `INSERT INTO tasks (id, num, title, due_at, source, lms_deadline_id, status, priority, created_at, updated_at)
     SELECT $1, n, $2, $3, 'lms', $4, 'todo', 2, $5, $5
     FROM (SELECT COALESCE(MAX(num), 0) + 1 AS n FROM tasks)
     WHERE NOT EXISTS (SELECT 1 FROM tasks WHERE lms_deadline_id = $4)`,
    [crypto.randomUUID(), d.title, d.due_at, d.id, now],
  );
}
