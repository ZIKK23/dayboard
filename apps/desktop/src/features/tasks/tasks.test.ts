import { describe, expect, it } from "vitest";
import type { TaskRow } from "@/lib/db";
import { groupByStatus, nextCompletedAt, priorityTasks, validateTask } from "./tasks";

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
