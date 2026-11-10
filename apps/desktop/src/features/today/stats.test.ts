import { describe, expect, it } from "vitest";
import type { CalendarEventRow, FocusSessionRow, TaskRow } from "@/lib/db";
import type { DeadlineListRow } from "@/features/deadlines/queries";
import { deadlineBreakdown, formatHours, todayChecklist, weekGridLayout, weeklyFocus } from "./stats";

// Rabu 11 Nov 2026 10:00 WIB; minggu ini mulai Senin 9 Nov 00:00 WIB = 8 Nov 17:00Z
const NOW = "2026-11-11T03:00:00.000Z";
const WEEK = "2026-11-08T17:00:00.000Z";

const session = (started_at: string, minutes: number, ended = true): FocusSessionRow => ({
  id: started_at,
  task_id: null,
  project_id: null,
  lms_deadline_id: null,
  label: null,
  planned_minutes: 45,
  started_at,
  paused_at: null,
  paused_ms: 0,
  last_tick_at: started_at,
  ended_at: ended ? new Date(Date.parse(started_at) + minutes * 60_000).toISOString() : null,
  end_reason: ended ? "completed" : null,
});

const deadline = (id: string, due_at: string, over: Partial<DeadlineListRow> = {}): DeadlineListRow => ({
  id,
  source_uid: id,
  course_code: null,
  title: id,
  description: null,
  due_at,
  previous_due_at: null,
  url: null,
  last_modified: null,
  first_seen_at: NOW,
  last_seen_at: NOW,
  removed_at: null,
  seen_at: NOW,
  done_at: null,
  submitted: null,
  course_name: null,
  task_num: null,
  task_id: null,
  ...over,
});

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

const event = (id: string, start_at: string, end_at: string, all_day: 0 | 1 = 0): CalendarEventRow => ({
  id,
  uid: id,
  recurrence_id: null,
  title: id,
  start_at,
  end_at,
  all_day,
  location: null,
  fetched_at: NOW,
});

describe("weeklyFocus", () => {
  it("menit per hari Sen–Min; sesi minggu lalu dan sesi aktif tidak dihitung", () => {
    const { days, totalMinutes } = weeklyFocus(
      [
        session("2026-11-09T01:00:00.000Z", 45), // Senin
        session("2026-11-09T05:00:00.000Z", 30), // Senin
        session("2026-11-10T16:30:00.000Z", 45), // Selasa 23:30 WIB
        session("2026-11-08T03:00:00.000Z", 45), // Minggu lalu
        session("2026-11-11T02:00:00.000Z", 10, false), // masih berjalan
      ],
      NOW,
    );
    expect(days.map((d) => d.minutes)).toEqual([75, 45, 0, 0, 0, 0, 0]);
    expect(totalMinutes).toBe(120);
    expect(days[2]).toMatchObject({ label: "Rab", isToday: true, isFuture: false });
    expect(days[3].isFuture).toBe(true);
  });
});

describe("formatHours", () => {
  it("menit di bawah 1 jam, jam dengan koma desimal", () => {
    expect(formatHours(45)).toEqual({ value: "45", unit: "m" });
    expect(formatHours(366)).toEqual({ value: "6,1", unit: "j" });
  });
});

describe("deadlineBreakdown", () => {
  it("selesai, lewat, ≤7 hari, dan nanti", () => {
    const rows = [
      deadline("a", "2026-11-12T16:59:00.000Z"),
      deadline("b", "2026-11-25T16:59:00.000Z"),
      deadline("c", "2026-11-10T16:59:00.000Z"),
      deadline("d", "2026-11-12T16:59:00.000Z", { submitted: 1 }),
      deadline("e", "2026-11-09T16:59:00.000Z", { done_at: NOW }),
    ];
    expect(deadlineBreakdown(rows, NOW)).toEqual({ finished: 2, week: 1, later: 1, overdue: 1, total: 5 });
  });
});

describe("todayChecklist", () => {
  it("deadline hari ini/besok + task prioritas + task selesai hari ini, belum selesai di atas", () => {
    const deadlines = [
      deadline("malam ini", "2026-11-11T16:59:00.000Z"),
      deadline("besok", "2026-11-12T16:59:00.000Z", { submitted: 1 }),
      deadline("lusa", "2026-11-13T16:59:00.000Z"),
    ];
    const tasks = [
      task({ title: "Doing", status: "doing" }),
      task({ title: "Biasa" }),
      task({ title: "Beres tadi", status: "done", completed_at: "2026-11-11T01:00:00.000Z" }),
      task({ title: "Beres kemarin", status: "done", completed_at: "2026-11-10T01:00:00.000Z" }),
    ];
    const { items, done, total } = todayChecklist(tasks, deadlines, NOW);
    expect(items.map((i) => i.title)).toEqual(["malam ini", "Doing", "besok", "Beres tadi"]);
    expect({ done, total }).toEqual({ done: 2, total: 4 });
  });
});

describe("weekGridLayout", () => {
  it("posisi blok per hari, overlap berdampingan, deadline jadi penanda, all-day terpisah", () => {
    const grid = weekGridLayout(
      [
        // Senin 07:30–10:30 WIB → top 3.57%, tinggi 21.43%
        event("PSC", "2026-11-09T00:30:00.000Z", "2026-11-09T03:30:00.000Z"),
        // Selasa dua event bertumpuk
        event("A", "2026-11-10T02:00:00.000Z", "2026-11-10T04:00:00.000Z"),
        event("B", "2026-11-10T03:00:00.000Z", "2026-11-10T05:00:00.000Z"),
        // Rabu 23:00 WIB di luar jendela 07–21
        event("Malam", "2026-11-11T16:00:00.000Z", "2026-11-11T16:30:00.000Z"),
        // Kamis seharian
        event("Libur", "2026-11-11T17:00:00.000Z", "2026-11-12T17:00:00.000Z", 1),
      ],
      [deadline("Tugas", "2026-11-14T13:05:00.000Z")], // Sabtu 20:05 WIB
      WEEK,
    );
    const psc = grid.blocks.find((b) => b.title === "PSC")!;
    expect(psc.day).toBe(0);
    expect(psc.top).toBeCloseTo(3.571, 2);
    expect(psc.height).toBeCloseTo(21.43, 1);
    const tue = grid.blocks.filter((b) => b.day === 1);
    expect(tue.map((b) => [b.col, b.cols])).toEqual([
      [0, 2],
      [1, 2],
    ]);
    expect(grid.blocks.some((b) => b.title === "Malam")).toBe(false);
    expect(grid.allDay[3].map((e) => e.title)).toEqual(["Libur"]);
    expect(grid.markers).toEqual([expect.objectContaining({ title: "Tugas", day: 5, done: false })]);
  });
});
