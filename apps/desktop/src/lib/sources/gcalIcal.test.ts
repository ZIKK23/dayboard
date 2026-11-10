import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { formatDateTime } from "@/lib/time";
import { expandCalendar } from "./gcalIcal";

const FIXTURE = readFileSync(new URL("../../../tests/fixtures/gcal-agenda.ics", import.meta.url), "utf8");
// 1–30 Nov 2026 dalam WIB.
const START = "2026-10-31T17:00:00.000Z";
const END = "2026-11-30T17:00:00.000Z";

describe("expandCalendar (fixture P0.2)", () => {
  const events = expandCalendar(FIXTURE, START, END);
  const show = events.map((e) => `${formatDateTime(e.startAt)} ${e.title}${e.allDay ? " (all-day)" : ""}`);

  it("cocok dengan tabel ekspektasi di tests/fixtures/README.md", () => {
    expect(show).toEqual([
      "Monday, 2 Nov 2026 07:00 Kuliah Mingguan",
      "Tuesday, 10 Nov 2026 13:00 Kuliah Mingguan (pindah)",
      "Wednesday, 11 Nov 2026 10:00 Bimbingan TA",
      "Thursday, 12 Nov 2026 00:00 Libur Kampus (all-day)",
      "Monday, 23 Nov 2026 07:00 Kuliah Mingguan",
      "Monday, 30 Nov 2026 07:00 Kuliah Mingguan",
    ]);
  });

  it("RRULE dengan TZID: jam dan durasi benar", () => {
    const first = events[0];
    expect(first).toMatchObject({
      uid: "kuliah-mingguan@dayboard.test",
      startAt: "2026-11-02T00:00:00.000Z",
      endAt: "2026-11-02T02:30:00.000Z",
      recurrenceId: "2026-11-02T00:00:00.000Z",
      location: "Ruang A101",
      allDay: false,
    });
  });

  it("occurrence yang dipindah memakai data override dan recurrence-id aslinya", () => {
    const moved = events.find((e) => e.title === "Kuliah Mingguan (pindah)")!;
    expect(moved).toMatchObject({
      startAt: "2026-11-10T06:00:00.000Z",
      endAt: "2026-11-10T08:30:00.000Z",
      recurrenceId: "2026-11-09T00:00:00.000Z",
      location: "Ruang B202",
    });
  });

  it("EXDATE, occurrence asli yang dipindah, dan event CANCELLED tidak muncul", () => {
    expect(show.some((s) => s.startsWith("Monday, 16 Nov"))).toBe(false);
    expect(show.some((s) => s.startsWith("Monday, 9 Nov"))).toBe(false);
    expect(show.some((s) => s.includes("Dibatalkan"))).toBe(false);
  });

  it("event all-day: tengah malam WIB sampai hari berikutnya", () => {
    expect(events.find((e) => e.allDay)).toMatchObject({
      title: "Libur Kampus",
      startAt: "2026-11-11T17:00:00.000Z",
      endAt: "2026-11-12T17:00:00.000Z",
      recurrenceId: null,
    });
  });

  it("rentang sempit: hanya event yang beririsan", () => {
    // Hari Rabu 11 Nov WIB saja
    const day = expandCalendar(FIXTURE, "2026-11-10T17:00:00.000Z", "2026-11-11T17:00:00.000Z");
    expect(day.map((e) => e.title)).toEqual(["Bimbingan TA"]);
  });
});
