// Query cache agenda. Hanya generasi fetch terbaru yang dibaca (D17).
import { select, type CalendarEventRow } from "@/lib/db";

export function listAgenda(start: string, end: string): Promise<CalendarEventRow[]> {
  return select<CalendarEventRow>(
    `SELECT * FROM calendar_events
     WHERE fetched_at = (SELECT MAX(fetched_at) FROM calendar_events)
       AND start_at < $2 AND end_at >= $1
     ORDER BY start_at`,
    [start, end],
  );
}
