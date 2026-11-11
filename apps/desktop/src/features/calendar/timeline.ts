// Timeline hari/minggu (Phase 3): rentang tampilan dan slot kosong untuk sesi fokus. Logika murni, dites.
import type { CalendarEventRow } from "@/lib/db";
import { jakartaDayRange, jakartaWeekStart } from "@/lib/time";
import { cacheRange } from "@/lib/sources/gcalFetch";
import { GRID_END_HOUR, GRID_START_HOUR, gridPct } from "@/features/today/stats";

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

export type TimelineView = "day" | "week";

/** Rentang tampilan: hari ke-`offset` dari hari ini, atau minggu ke-`offset` (Senin–Minggu). */
export function timelineRange(now: string, view: TimelineView, offset: number): { start: string; end: string; days: number } {
  if (view === "day") {
    const { start, end } = jakartaDayRange(now, offset);
    return { start, end, days: 1 };
  }
  const start = Date.parse(jakartaWeekStart(now)) + offset * 7 * DAY_MS;
  return { start: new Date(start).toISOString(), end: new Date(start + 7 * DAY_MS).toISOString(), days: 7 };
}

/** Apakah rentang tampilan menyentuh cache kalender (kemarin s/d +14 hari). Di luar itu data kalender kosong. */
export function overlapsCache(range: { start: string; end: string }, now: string): boolean {
  const cache = cacheRange(now);
  return range.start < cache.end && range.end > cache.start;
}

export interface FreeSlot {
  start: string;
  end: string;
  /** Berapa sesi fokus utuh yang muat. */
  sessions: number;
}

export interface SlotOptions {
  startHour?: number;
  endHour?: number;
  /** Panjang satu sesi fokus (menit); celah lebih pendek tidak dihitung slot. */
  focusMinutes: number;
}

/**
 * Celah kosong di antara event timed pada satu hari WIB (`dayStart`), di jendela jam tampilan.
 * Event seharian diabaikan, dan bagian yang sudah lewat dari `now` dipotong.
 */
export function freeSlots(events: CalendarEventRow[], dayStart: string, now: string, opts: SlotOptions): FreeSlot[] {
  const { startHour = GRID_START_HOUR, endHour = GRID_END_HOUR, focusMinutes } = opts;
  const ds = Date.parse(dayStart);
  const windowEnd = ds + endHour * HOUR_MS;
  let cursor = Math.max(ds + startHour * HOUR_MS, Date.parse(now));
  const minMs = Math.max(1, focusMinutes) * 60_000;

  const busy = events
    .filter((e) => e.all_day !== 1)
    .map((e) => [Date.parse(e.start_at), Date.parse(e.end_at)] as const)
    .filter(([s, e]) => s < windowEnd && e > cursor)
    .sort((a, b) => a[0] - b[0]);

  const slots: FreeSlot[] = [];
  const push = (s: number, e: number) => {
    if (e - s >= minMs) {
      slots.push({ start: new Date(s).toISOString(), end: new Date(e).toISOString(), sessions: Math.floor((e - s) / minMs) });
    }
  };
  for (const [s, e] of busy) {
    if (s > cursor) push(cursor, Math.min(s, windowEnd));
    cursor = Math.max(cursor, e);
    if (cursor >= windowEnd) break;
  }
  if (cursor < windowEnd) push(cursor, windowEnd);
  return slots;
}

export interface SlotBlock {
  slot: FreeSlot;
  day: number;
  top: number;
  height: number;
  /** Slot sedang berlangsung, jadi fokus bisa langsung dimulai. */
  current: boolean;
}

/** Slot kosong untuk tiap hari grid, dengan posisi persen seperti blok event. */
export function slotBlocks(events: CalendarEventRow[], start: string, days: number, now: string, focusMinutes: number): SlotBlock[] {
  const t = Date.parse(now);
  const out: SlotBlock[] = [];
  for (let day = 0; day < days; day++) {
    const ds = Date.parse(start) + day * DAY_MS;
    for (const slot of freeSlots(events, new Date(ds).toISOString(), now, { focusMinutes })) {
      const top = gridPct(Date.parse(slot.start), ds);
      out.push({
        slot,
        day,
        top,
        height: gridPct(Date.parse(slot.end), ds) - top,
        current: Date.parse(slot.start) <= t && t < Date.parse(slot.end),
      });
    }
  }
  return out;
}
