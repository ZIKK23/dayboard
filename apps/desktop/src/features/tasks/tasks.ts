// Logika murni Tasks (tanpa I/O): validasi, urutan, grup per status, dan task prioritas untuk Today.
import type { TaskRow, TaskStatus } from "@/lib/db";
import { jakartaDayRange } from "@/lib/time";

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
};

export const EMPTY_TASK: TaskInput = { title: "", notes: "", projectId: null, priority: 2, status: "todo", dueAt: null };

export function taskToInput(t: TaskRow): TaskInput {
  return { title: t.title, notes: t.notes ?? "", projectId: t.project_id, priority: t.priority, status: t.status, dueAt: t.due_at };
}

/** Pesan error (bahasa Inggris, tampil di UI) atau null kalau valid. */
export function validateTask(t: Pick<TaskInput, "title">): string | null {
  if (!t.title.trim()) return "Task title is required.";
  if (t.title.trim().length > 200) return "Title can be at most 200 characters.";
  return null;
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
