import { describe, expect, it } from "vitest";
import type { CalendarEventRow } from "@/lib/db";
import { freeSlots, overlapsCache, slotBlocks, timelineRange } from "./timeline";

// Rabu 11 Nov 2026 08:00 WIB. Awal hari WIB = 10 Nov 17:00Z.
const NOW = "2026-11-11T01:00:00.000Z";
const DAY = "2026-11-10T17:00:00.000Z";
const wib = (h: number, m = 0) => new Date(Date.parse(DAY) + (h * 60 + m) * 60_000).toISOString();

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

describe("timelineRange", () => {
  it("day: hari ke-offset", () => {
    expect(timelineRange(NOW, "day", 0)).toEqual({ start: DAY, end: wib(24), days: 1 });
    expect(timelineRange(NOW, "day", 1).start).toBe(wib(24));
  });
  it("week: Senin–Minggu, offset per minggu", () => {
    // Senin 9 Nov 00:00 WIB
    expect(timelineRange(NOW, "week", 0)).toMatchObject({ start: "2026-11-08T17:00:00.000Z", days: 7 });
    expect(timelineRange(NOW, "week", 1).start).toBe("2026-11-15T17:00:00.000Z");
  });
});

describe("overlapsCache", () => {
  it("minggu ini & depan ada di cache, 3 minggu lagi tidak, minggu lalu masih kena kemarin", () => {
    expect(overlapsCache(timelineRange(NOW, "week", 0), NOW)).toBe(true);
    expect(overlapsCache(timelineRange(NOW, "week", 2), NOW)).toBe(true);
    expect(overlapsCache(timelineRange(NOW, "week", 3), NOW)).toBe(false);
    expect(overlapsCache(timelineRange(NOW, "day", -1), NOW)).toBe(true);
    expect(overlapsCache(timelineRange(NOW, "day", -2), NOW)).toBe(false);
  });
});

describe("freeSlots", () => {
  const opts = { focusMinutes: 45 };

  it("celah di antara event, mulai dari sekarang, sampai 21:00", () => {
    const events = [event("a", wib(9), wib(10, 30)), event("b", wib(13), wib(15))];
    expect(freeSlots(events, DAY, NOW, opts)).toEqual([
      { start: wib(8), end: wib(9), sessions: 1 },
      { start: wib(10, 30), end: wib(13), sessions: 3 },
      { start: wib(15), end: wib(21), sessions: 8 },
    ]);
  });

  it("celah lebih pendek dari 1 sesi dibuang; event overlap digabung", () => {
    const events = [event("a", wib(8, 20), wib(10)), event("b", wib(9), wib(11)), event("c", wib(11, 30), wib(21))];
    expect(freeSlots(events, DAY, NOW, opts)).toEqual([]);
  });

  it("event seharian diabaikan; hari depan mulai 07:00", () => {
    const tomorrow = wib(24);
    const slots = freeSlots([event("x", tomorrow, wib(48), 1)], tomorrow, NOW, opts);
    expect(slots).toEqual([{ start: wib(31), end: wib(45), sessions: 18 }]);
  });

  it("hari yang sudah lewat tidak punya slot", () => {
    expect(freeSlots([], wib(-24), NOW, opts)).toEqual([]);
  });

  it("event lewat tengah malam dari kemarin memotong awal hari", () => {
    const slots = freeSlots([event("late", wib(-2), wib(9))], DAY, NOW, opts);
    expect(slots[0]).toEqual({ start: wib(9), end: wib(21), sessions: 16 });
  });
});

describe("slotBlocks", () => {
  it("posisi persen + slot yang sedang berlangsung ditandai", () => {
    const blocks = slotBlocks([event("a", wib(9), wib(21))], DAY, 1, NOW, 45);
    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toMatchObject({ day: 0, current: true });
    // 08:00–09:00 di jendela 07–21 (14 jam)
    expect(blocks[0].top).toBeCloseTo((1 / 14) * 100);
    expect(blocks[0].height).toBeCloseTo((1 / 14) * 100);
  });
});
