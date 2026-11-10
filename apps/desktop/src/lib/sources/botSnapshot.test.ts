import { describe, expect, it } from "vitest";
import { parseSnapshotPush } from "@dayboard/shared";
import type { CalendarEventRow, FocusSessionRow } from "@/lib/db";
import type { DeadlineListRow } from "@/features/deadlines/queries";
import type { TaskListRow } from "@/features/tasks/queries";
import { buildSnapshot } from "./botSnapshot";

const NOW = "2026-11-11T03:00:00.000Z";

const deadline = (id: string, due_at: string, over: Partial<DeadlineListRow> = {}): DeadlineListRow => ({
  id, source_uid: `uid-${id}`, course_code: "KODE-1", title: id, description: "deskripsi rahasia", due_at,
  previous_due_at: null, url: "https://lms/x", last_modified: null, first_seen_at: NOW, last_seen_at: NOW,
  removed_at: null, seen_at: NOW, done_at: null, submitted: null, course_name: null, task_num: null, task_id: null, ...over,
});

const task = (num: number, over: Partial<TaskListRow> = {}): TaskListRow => ({
  id: `t${num}`, num, project_id: null, parent_id: null, title: `Task ${num}`, notes: "catatan pribadi", priority: 2,
  status: "todo", due_at: null, est_sessions: null, source: "manual", lms_deadline_id: null, completed_at: null,
  created_at: NOW, updated_at: NOW, project_name: null, project_color: null, ...over,
});

const event = (start_at: string, end_at: string, title = "Kuliah"): CalendarEventRow => ({
  id: start_at, uid: "e", recurrence_id: null, title, start_at, end_at, all_day: 0, location: "  ", fetched_at: NOW,
});

const session = (started_at: string, minutes: number): FocusSessionRow => ({
  id: started_at, task_id: null, project_id: null, lms_deadline_id: null, label: null, planned_minutes: 45, started_at,
  paused_at: null, paused_ms: 0, last_tick_at: started_at,
  ended_at: new Date(Date.parse(started_at) + minutes * 60_000).toISOString(), end_reason: "completed",
});

describe("buildSnapshot", () => {
  const snap = buildSnapshot({
    now: NOW,
    deadlines: [
      deadline("aktif", "2026-11-12T16:59:00.000Z", { course_name: "Basis Data" }),
      deadline("kodeSaja", "2026-11-13T16:59:00.000Z"),
      deadline("selesai", "2026-11-12T16:59:00.000Z", { done_at: NOW }),
      deadline("dikumpul", "2026-11-12T16:59:00.000Z", { submitted: 1 }),
      deadline("lewat", "2026-11-10T16:59:00.000Z"),
    ],
    tasks: [task(1, { project_name: "TA", priority: 1 }), task(2, { status: "done" }), task(3, { status: "inbox", title: "x".repeat(900) })],
    events: [
      event("2026-11-11T01:00:00.000Z", "2026-11-11T04:00:00.000Z"),
      event("2026-11-10T01:00:00.000Z", "2026-11-10T02:00:00.000Z", "Kemarin"),
      event("2026-11-19T01:00:00.000Z", "2026-11-19T02:00:00.000Z", "Kejauhan"),
    ],
    todaySessions: [session("2026-11-11T01:00:00.000Z", 45), session("2026-11-11T02:00:00.000Z", 20)],
  });

  it("hanya deadline aktif, matkul pakai alias lalu kode", () => {
    expect(snap.deadlines).toEqual([
      { uid: "uid-aktif", title: "aktif", course: "Basis Data", dueAt: "2026-11-12T16:59:00.000Z" },
      { uid: "uid-kodeSaja", title: "kodeSaja", course: "KODE-1", dueAt: "2026-11-13T16:59:00.000Z" },
    ]);
  });

  it("task belum selesai, judul dipotong, tanpa catatan", () => {
    expect(snap.tasks.map((t) => t.num)).toEqual([1, 3]);
    expect(snap.tasks[0]).toMatchObject({ project: "TA", priority: 1, status: "todo" });
    expect(snap.tasks[1]!.title).toHaveLength(500);
    expect(JSON.stringify(snap)).not.toMatch(/catatan|deskripsi|https:/);
  });

  it("agenda 7 hari ke depan, lokasi kosong → null", () => {
    expect(snap.agenda).toEqual([
      { title: "Kuliah", startAt: "2026-11-11T01:00:00.000Z", endAt: "2026-11-11T04:00:00.000Z", allDay: false, location: null },
    ]);
  });

  it("menit fokus hari ini, dan lolos validator kontrak", () => {
    expect(snap.focusToday).toEqual({ minutes: 65 });
    expect(parseSnapshotPush(snap)).toEqual(snap);
  });
});
