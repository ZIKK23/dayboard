// Pengelompokan agenda per hari WIB (logika murni).
import type { CalendarEventRow } from "@/lib/db";
import { jakartaDayRange } from "@/lib/time";

export interface AgendaDay {
  /** Awal hari WIB (ISO UTC). */
  start: string;
  offset: number;
  allDay: CalendarEventRow[];
  timed: CalendarEventRow[];
}

/** Event beririsan dengan [start, end); event 0 menit dihitung kalau mulai di dalam rentang. */
function overlaps(e: CalendarEventRow, start: string, end: string): boolean {
  if (e.start_at === e.end_at) return e.start_at >= start && e.start_at < end;
  return e.start_at < end && e.end_at > start;
}

/** `days` hari mulai hari ini. All-day di atas, sisanya urut jam mulai. Event lintas hari muncul di tiap hari. */
export function groupAgenda(events: CalendarEventRow[], now: string, days: number): AgendaDay[] {
  const sorted = [...events].sort((a, b) => a.start_at.localeCompare(b.start_at) || a.title.localeCompare(b.title));
  return Array.from({ length: days }, (_, offset) => {
    const { start, end } = jakartaDayRange(now, offset);
    const inDay = sorted.filter((e) => overlaps(e, start, end));
    return {
      start,
      offset,
      allDay: inDay.filter((e) => e.all_day === 1),
      timed: inDay.filter((e) => e.all_day !== 1),
    };
  });
}
