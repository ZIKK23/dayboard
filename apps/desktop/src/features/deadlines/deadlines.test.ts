import { describe, expect, it } from "vitest";
import { filterDeadlines, groupByCourse, isChanged, isNew, upcomingDeadlines } from "./deadlines";
import type { DeadlineListRow } from "./queries";

const NOW = "2026-11-09T03:00:00.000Z";

const row = (over: Partial<DeadlineListRow>): DeadlineListRow => ({
  id: "d1",
  source_uid: "ws:1",
  course_code: "A",
  title: "Tugas",
  description: null,
  due_at: "2026-11-20T16:59:00.000Z",
  previous_due_at: null,
  url: null,
  last_modified: null,
  first_seen_at: NOW,
  last_seen_at: NOW,
  removed_at: null,
  seen_at: NOW,
  done_at: null,
  submitted: null,
  course_name: "Matkul A",
  task_num: null,
  task_id: null,
  ...over,
});

describe("badge baru / berubah", () => {
  it("belum dilihat tanpa perubahan due → baru", () => {
    expect(isNew(row({ seen_at: null }))).toBe(true);
    expect(isChanged(row({ seen_at: null }))).toBe(false);
  });
  it("belum dilihat dengan previous_due_at → berubah", () => {
    const d = row({ seen_at: null, previous_due_at: "2026-11-18T16:59:00.000Z" });
    expect(isChanged(d)).toBe(true);
    expect(isNew(d)).toBe(false);
  });
  it("sudah dilihat → tanpa badge", () => {
    const d = row({ previous_due_at: "2026-11-18T16:59:00.000Z" });
    expect(isNew(d) || isChanged(d)).toBe(false);
  });
});

describe("filterDeadlines", () => {
  const rows = [
    row({ id: "aktif" }),
    row({ id: "selesai", done_at: NOW }),
    row({ id: "dikumpulkan", submitted: 1 }),
    row({ id: "lewat", due_at: "2026-11-08T16:59:00.000Z" }),
  ];
  it("default: sembunyikan selesai, dikumpulkan, dan lewat", () => {
    expect(filterDeadlines(rows, NOW, false).map((d) => d.id)).toEqual(["aktif"]);
  });
  it("tampilkan semua", () => {
    expect(filterDeadlines(rows, NOW, true)).toHaveLength(4);
  });
});

describe("groupByCourse", () => {
  it("grup per matkul, diurutkan dari due terdekat; fallback ke kode lalu 'Tanpa matkul'", () => {
    const groups = groupByCourse([
      row({ id: "a2", course_code: "A", due_at: "2026-11-30T16:59:00.000Z" }),
      row({ id: "b1", course_code: "B", course_name: null, due_at: "2026-11-10T16:59:00.000Z" }),
      row({ id: "a1", course_code: "A", due_at: "2026-11-12T16:59:00.000Z" }),
      row({ id: "x", course_code: null, course_name: null, due_at: "2026-12-01T16:59:00.000Z" }),
    ]);
    expect(groups.map((g) => [g.label, g.items.map((d) => d.id)])).toEqual([
      ["B", ["b1"]],
      ["Matkul A", ["a1", "a2"]],
      ["Tanpa matkul", ["x"]],
    ]);
  });
});

describe("upcomingDeadlines", () => {
  it("≤ 7 hari, belum lewat, belum selesai, urut due", () => {
    const rows = [
      row({ id: "h7", due_at: "2026-11-16T02:59:00.000Z" }),
      row({ id: "h8", due_at: "2026-11-16T03:01:00.000Z" }),
      row({ id: "besok", due_at: "2026-11-10T16:59:00.000Z" }),
      row({ id: "lewat", due_at: "2026-11-09T02:00:00.000Z" }),
      row({ id: "selesai", due_at: "2026-11-11T00:00:00.000Z", done_at: NOW }),
      row({ id: "dikumpulkan", due_at: "2026-11-11T00:00:00.000Z", submitted: 1 }),
    ];
    expect(upcomingDeadlines(rows, NOW).map((d) => d.id)).toEqual(["besok", "h7"]);
  });
});
