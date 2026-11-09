import { describe, expect, it } from "vitest";
import type { Bool, CalendarEventRow } from "@/lib/db";
import { groupAgenda } from "./agenda";

// Senin 9 Nov 2026 10:00 WIB
const NOW = "2026-11-09T03:00:00.000Z";

const ev = (title: string, start_at: string, end_at: string, all_day: Bool = 0): CalendarEventRow => ({
  id: title,
  uid: title,
  recurrence_id: null,
  title,
  start_at,
  end_at,
  all_day,
  location: null,
  fetched_at: NOW,
});

describe("groupAgenda", () => {
  const events = [
    ev("Kuliah sore", "2026-11-09T08:00:00.000Z", "2026-11-09T10:00:00.000Z"),
    ev("Kuliah pagi", "2026-11-09T00:00:00.000Z", "2026-11-09T02:30:00.000Z"),
    ev("Libur", "2026-11-09T17:00:00.000Z", "2026-11-10T17:00:00.000Z", 1), // all-day Selasa
    ev("Begadang", "2026-11-09T16:00:00.000Z", "2026-11-09T18:00:00.000Z"), // 23:00–01:00 WIB
    ev("Pengingat", "2026-11-10T03:00:00.000Z", "2026-11-10T03:00:00.000Z"), // 0 menit
    ev("Kemarin", "2026-11-08T03:00:00.000Z", "2026-11-08T04:00:00.000Z"),
  ];
  const [today, tomorrow] = groupAgenda(events, NOW, 2);

  it("hari ini: urut jam, event kemarin tidak ikut", () => {
    expect(today.start).toBe("2026-11-08T17:00:00.000Z");
    expect(today.allDay).toEqual([]);
    expect(today.timed.map((e) => e.title)).toEqual(["Kuliah pagi", "Kuliah sore", "Begadang"]);
  });

  it("besok: all-day terpisah, event lintas tengah malam muncul lagi, event 0 menit ikut", () => {
    expect(tomorrow.allDay.map((e) => e.title)).toEqual(["Libur"]);
    expect(tomorrow.timed.map((e) => e.title)).toEqual(["Begadang", "Pengingat"]);
  });

  it("hari tanpa event tetap ada", () => {
    const week = groupAgenda(events, NOW, 7);
    expect(week).toHaveLength(7);
    expect(week[3].timed).toEqual([]);
  });
});
