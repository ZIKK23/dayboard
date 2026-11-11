import { describe, expect, it } from "vitest";
import type { FocusSessionRow, TaskRow } from "@/lib/db";
import { groupByStatus, groupSubtasks, nextCompletedAt, priorityTasks, sessionsByTask, taskProgress, validateTask } from "./tasks";

// Senin 9 Nov 2026 10:00 WIB
const NOW = "2026-11-09T03:00:00.000Z";

let n = 0;
const task = (over: Partial<TaskRow>): TaskRow => ({
  id: `t${++n}`,
  num: n,
  project_id: null,
  parent_id: null,
  title: `Task ${n}`,
  notes: null,
  priority: 2,
  status: "todo",
  due_at: null,
  est_sessions: null,
  source: "manual",
  lms_deadline_id: null,
  completed_at: null,
  created_at: NOW,
  updated_at: NOW,
  ...over,
});

describe("validateTask", () => {
  it("judul wajib, spasi saja ditolak", () => {
    expect(validateTask({ title: "   " })).not.toBeNull();
    expect(validateTask({ title: "Revisi bab 2" })).toBeNull();
  });
});

describe("nextCompletedAt", () => {
  it("jadi done → diisi; tetap done → waktu lama dipertahankan; keluar dari done → null", () => {
    expect(nextCompletedAt({ status: "todo", completed_at: null }, "done", NOW)).toBe(NOW);
    expect(nextCompletedAt({ status: "done", completed_at: "2026-11-01T00:00:00.000Z" }, "done", NOW)).toBe("2026-11-01T00:00:00.000Z");
    expect(nextCompletedAt({ status: "done", completed_at: NOW }, "todo", NOW)).toBeNull();
  });
});

describe("groupByStatus", () => {
  it("urutan status doing → todo → inbox → done, grup kosong dibuang, isi urut prioritas lalu due", () => {
    const a = task({ title: "A", priority: 2, due_at: "2026-11-12T00:00:00.000Z" });
    const b = task({ title: "B", priority: 2, due_at: "2026-11-10T00:00:00.000Z" });
    const c = task({ title: "C", priority: 1 });
    const d = task({ title: "D", status: "doing" });
    const e = task({ title: "E", priority: 2 }); // tanpa due → di belakang
    const groups = groupByStatus([a, b, c, d, e]);
    expect(groups.map((g) => g.status)).toEqual(["doing", "todo"]);
    expect(groups[1].items.map((t) => t.title)).toEqual(["C", "B", "A", "E"]);
  });
});

describe("priorityTasks", () => {
  it("doing, prioritas tinggi, atau due ≤ hari ini; yang selesai dan due besok tidak ikut", () => {
    const tasks = [
      task({ title: "Doing", status: "doing", priority: 3 }),
      task({ title: "Tinggi", priority: 1 }),
      task({ title: "Due malam ini", due_at: "2026-11-09T16:59:00.000Z" }),
      task({ title: "Telat", due_at: "2026-11-07T00:00:00.000Z", status: "inbox" }),
      task({ title: "Due besok", due_at: "2026-11-09T17:00:00.000Z" }),
      task({ title: "Selesai", priority: 1, status: "done" }),
    ];
    expect(priorityTasks(tasks, NOW).map((t) => t.title)).toEqual(["Doing", "Tinggi", "Telat", "Due malam ini"]);
  });
});

const session = (task_id: string | null, minutes: number, ended = true): FocusSessionRow => ({
  id: crypto.randomUUID(),
  task_id,
  project_id: null,
  lms_deadline_id: null,
  label: null,
  planned_minutes: 45,
  started_at: NOW,
  paused_at: null,
  paused_ms: 0,
  last_tick_at: NOW,
  ended_at: ended ? new Date(Date.parse(NOW) + minutes * 60_000).toISOString() : null,
  end_reason: ended ? "completed" : null,
});

describe("estimasi sesi", () => {
  it("validateTask: kosong boleh, 1–20 bilangan bulat", () => {
    expect(validateTask({ title: "x", estSessions: null })).toBeNull();
    expect(validateTask({ title: "x", estSessions: 4 })).toBeNull();
    expect(validateTask({ title: "x", estSessions: 0 })).not.toBeNull();
    expect(validateTask({ title: "x", estSessions: 21 })).not.toBeNull();
    expect(validateTask({ title: "x", estSessions: 2.5 })).not.toBeNull();
    expect(validateTask({ title: "x", estSessions: Number.NaN })).not.toBeNull();
  });

  it("sessionsByTask: per task, sesi tanpa task dan sesi aktif diabaikan", () => {
    const counts = sessionsByTask([session("a", 45), session("a", 30), session("b", 10), session(null, 45), session("a", 45, false), session("c", 0.1)]);
    expect(counts.get("a")).toEqual({ sessions: 2, minutes: 75 });
    expect(counts.get("b")).toEqual({ sessions: 1, minutes: 10 });
    expect(counts.size).toBe(2);
  });

  it("taskProgress: sesi task + subtask dijumlah, progres subtask", () => {
    const parent = task({ id: "p", est_sessions: 4 });
    const subs = [task({ id: "s1", parent_id: "p", status: "done" }), task({ id: "s2", parent_id: "p" })];
    const counts = sessionsByTask([session("p", 45), session("s1", 45), session("s2", 20), session("other", 45)]);
    expect(taskProgress(parent, subs, counts)).toEqual({ actual: 3, minutes: 110, est: 4, subDone: 1, subTotal: 2 });
    expect(taskProgress(task({ id: "z" }), [], counts)).toEqual({ actual: 0, minutes: 0, est: null, subDone: 0, subTotal: 0 });
  });

  it("groupSubtasks: per parent, belum selesai dulu lalu nomor", () => {
    const a = task({ parent_id: "p", status: "done" });
    const b = task({ parent_id: "p" });
    const c = task({ parent_id: "q" });
    const g = groupSubtasks([a, b, c, task({})]);
    expect(g.get("p")?.map((t) => t.id)).toEqual([b.id, a.id]);
    expect(g.get("q")).toHaveLength(1);
    expect(g.size).toBe(2);
  });
});
