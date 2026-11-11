// Query SQLite untuk tasks & projects. SQL polos + parameter binding, satu statement per operasi (D14).
import { execute, select, type FocusSessionRow, type ProjectRow, type TaskRow, type TaskStatus } from "@/lib/db";
import { nextCompletedAt, type TaskInput } from "./tasks";

export type TaskListRow = TaskRow & { project_name: string | null; project_color: string | null };

/** Task utama (tanpa subtask). Dipakai juga Today, Kala, dan snapshot bot, jadi subtask tidak ikut ke sana. */
export function listTasks(): Promise<TaskListRow[]> {
  return select<TaskListRow>(
    `SELECT t.*, p.name AS project_name, p.color AS project_color
     FROM tasks t LEFT JOIN projects p ON p.id = t.project_id
     WHERE t.parent_id IS NULL
     ORDER BY t.num`,
  );
}

/** Semua subtask (satu level: parent-nya selalu task utama). */
export function listSubtasks(): Promise<TaskRow[]> {
  return select<TaskRow>("SELECT * FROM tasks WHERE parent_id IS NOT NULL ORDER BY num");
}

/** Sesi fokus selesai yang tertaut ke task, untuk dibandingkan dengan est_sessions. */
export function listTaskSessions(): Promise<FocusSessionRow[]> {
  return select<FocusSessionRow>("SELECT * FROM focus_sessions WHERE task_id IS NOT NULL AND ended_at IS NOT NULL");
}

/** Nomor pendek = MAX(num)+1 di statement yang sama. `parentId` diisi untuk subtask. Mengembalikan id task baru. */
export async function createTask(t: TaskInput, now: string, parentId: string | null = null): Promise<string> {
  const id = crypto.randomUUID();
  await execute(
    `INSERT INTO tasks (id, num, project_id, parent_id, title, notes, priority, status, due_at, est_sessions, source, completed_at, created_at, updated_at)
     SELECT $1, COALESCE(MAX(num), 0) + 1, $2, $3, $4, $5, $6, $7, $8, $9, 'manual', $10, $11, $11 FROM tasks`,
    [
      id,
      t.projectId,
      parentId,
      t.title.trim(),
      t.notes.trim() || null,
      t.priority,
      t.status,
      t.dueAt,
      t.estSessions,
      t.status === "done" ? now : null,
      now,
    ],
  );
  return id;
}

export async function updateTask(prev: TaskRow, t: TaskInput, now: string): Promise<void> {
  await execute(
    `UPDATE tasks SET project_id = $2, title = $3, notes = $4, priority = $5, status = $6, due_at = $7,
       est_sessions = $8, completed_at = $9, updated_at = $10
     WHERE id = $1`,
    [
      prev.id,
      t.projectId,
      t.title.trim(),
      t.notes.trim() || null,
      t.priority,
      t.status,
      t.dueAt,
      t.estSessions,
      nextCompletedAt(prev, t.status, now),
      now,
    ],
  );
}

export async function setTaskStatus(prev: TaskRow, status: TaskStatus, now: string): Promise<void> {
  await execute("UPDATE tasks SET status = $2, completed_at = $3, updated_at = $4 WHERE id = $1", [
    prev.id,
    status,
    nextCompletedAt(prev, status, now),
    now,
  ]);
}

export async function deleteTask(id: string): Promise<void> {
  await execute("DELETE FROM tasks WHERE id = $1", [id]);
}

// ---- projects ----

export function listProjects(): Promise<ProjectRow[]> {
  return select<ProjectRow>("SELECT * FROM projects ORDER BY archived, name COLLATE NOCASE");
}

export async function createProject(name: string, color: string | null, now: string): Promise<void> {
  await execute("INSERT INTO projects (id, name, color, archived, created_at, updated_at) VALUES ($1, $2, $3, 0, $4, $4)", [
    crypto.randomUUID(),
    name.trim(),
    color,
    now,
  ]);
}

export async function updateProject(p: Pick<ProjectRow, "id" | "name" | "color" | "archived">, now: string): Promise<void> {
  await execute("UPDATE projects SET name = $2, color = $3, archived = $4, updated_at = $5 WHERE id = $1", [
    p.id,
    p.name.trim(),
    p.color,
    p.archived,
    now,
  ]);
}

/** Task milik project ini tetap ada, project_id-nya jadi NULL (FK ON DELETE SET NULL). */
export async function deleteProject(id: string): Promise<void> {
  await execute("DELETE FROM projects WHERE id = $1", [id]);
}
