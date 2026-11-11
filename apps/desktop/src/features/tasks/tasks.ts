// Logika murni Tasks (tanpa I/O): validasi, urutan, grup per status, dan task prioritas untuk Today.
import type { FocusSessionRow, TaskRow, TaskStatus } from "@/lib/db";
import { jakartaDayRange } from "@/lib/time";
import { isCountable, summarize } from "@/features/timer/runtime";

export const STATUS_ORDER: TaskStatus[] = ["doing", "todo", "inbox", "done"];

export const STATUS_LABEL: Record<TaskStatus, string> = {
  doing: "Doing",
  todo: "To do",
  inbox: "Inbox",
  done: "Done",
};

export type Priority = 1 | 2 | 3;
export const PRIORITY_LABEL: Record<Priority, string> = { 1: "High", 2: "Medium", 3: "Low" };

export type TaskInput = {
  title: string;
  notes: string;
  projectId: string | null;
  priority: Priority;
  status: TaskStatus;
  dueAt: string | null;
  /** Estimasi jumlah sesi fokus (Phase 3); null = tanpa estimasi. */
  estSessions: number | null;
};

export const EMPTY_TASK: TaskInput = { title: "", notes: "", projectId: null, priority: 2, status: "todo", dueAt: null, estSessions: null };

export function taskToInput(t: TaskRow): TaskInput {
  return {
    title: t.title,
    notes: t.notes ?? "",
    projectId: t.project_id,
    priority: t.priority,
    status: t.status,
    dueAt: t.due_at,
    estSessions: t.est_sessions,
  };
}

export const MAX_EST_SESSIONS = 20;

/** Pesan error (bahasa Inggris, tampil di UI) atau null kalau valid. */
export function validateTask(t: Pick<TaskInput, "title"> & Partial<Pick<TaskInput, "estSessions">>): string | null {
  if (!t.title.trim()) return "Task title is required.";
  if (t.title.trim().length > 200) return "Title can be at most 200 characters.";
  const est = t.estSessions;
  if (est != null && (!Number.isInteger(est) || est < 1 || est > MAX_EST_SESSIONS)) {
    return `Estimated sessions must be a whole number from 1 to ${MAX_EST_SESSIONS}.`;
  }
  return null;
}

// ---- subtask & estimasi sesi (Phase 3) ----

export type SessionCount = { sessions: number; minutes: number };

/** Sesi fokus selesai (≥ 1 menit) per task_id; sesi tanpa task diabaikan. */
export function sessionsByTask(rows: FocusSessionRow[]): Map<string, SessionCount> {
  const groups = new Map<string, FocusSessionRow[]>();
  for (const r of rows) {
    if (!r.task_id || !isCountable(r)) continue;
    groups.set(r.task_id, [...(groups.get(r.task_id) ?? []), r]);
  }
  return new Map([...groups].map(([id, list]) => [id, summarize(list)]));
}

/** Subtask per parent_id, urut: belum selesai dulu, lalu nomor. */
export function groupSubtasks<T extends TaskRow>(subtasks: T[]): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const t of subtasks) {
    if (!t.parent_id) continue;
    out.set(t.parent_id, [...(out.get(t.parent_id) ?? []), t]);
  }
  for (const list of out.values()) list.sort((a, b) => Number(a.status === "done") - Number(b.status === "done") || a.num - b.num);
  return out;
}

export interface TaskProgress {
  /** Sesi fokus selesai di task ini + semua subtask-nya. */
  actual: number;
  minutes: number;
  est: number | null;
  subDone: number;
  subTotal: number;
}

export function taskProgress(
  task: Pick<TaskRow, "id" | "est_sessions">,
  subtasks: Pick<TaskRow, "id" | "status">[],
  counts: Map<string, SessionCount>,
): TaskProgress {
  let actual = 0;
  let minutes = 0;
  for (const id of [task.id, ...subtasks.map((s) => s.id)]) {
    const c = counts.get(id);
    if (c) {
      actual += c.sessions;
      minutes += c.minutes;
    }
  }
  return {
    actual,
    minutes,
    est: task.est_sessions,
    subDone: subtasks.filter((s) => s.status === "done").length,
    subTotal: subtasks.length,
  };
}

/** `completed_at` baru saat status berubah: diisi waktu saat jadi done, dikosongkan kalau keluar dari done. */
export function nextCompletedAt(prev: Pick<TaskRow, "status" | "completed_at">, status: TaskStatus, now: string): string | null {
  if (status !== "done") return null;
  return prev.status === "done" ? prev.completed_at ?? now : now;
}

/** Prioritas dulu, lalu due terdekat (tanpa due di belakang), lalu nomor. */
export function compareTasks(a: TaskRow, b: TaskRow): number {
  if (a.priority !== b.priority) return a.priority - b.priority;
  if (a.due_at !== b.due_at) {
    if (!a.due_at) return 1;
    if (!b.due_at) return -1;
    return a.due_at.localeCompare(b.due_at);
  }
  return a.num - b.num;
}

export function groupByStatus<T extends TaskRow>(tasks: T[]): { status: TaskStatus; items: T[] }[] {
  return STATUS_ORDER.map((status) => ({
    status,
    items: tasks
      .filter((t) => t.status === status)
      // Selesai: yang terakhir diselesaikan di atas.
      .sort(status === "done" ? (a, b) => (b.completed_at ?? "").localeCompare(a.completed_at ?? "") : compareTasks),
  })).filter((g) => g.items.length > 0);
}

/** Task prioritas untuk Today: belum selesai dan (doing, prioritas tinggi, atau due ≤ akhir hari ini WIB). */
export function priorityTasks<T extends TaskRow>(tasks: T[], now: string): T[] {
  const endOfToday = jakartaDayRange(now).end;
  return tasks
    .filter((t) => t.status !== "done" && (t.status === "doing" || t.priority === 1 || (t.due_at !== null && t.due_at < endOfToday)))
    .sort((a, b) => Number(b.status === "doing") - Number(a.status === "doing") || compareTasks(a, b));
}
