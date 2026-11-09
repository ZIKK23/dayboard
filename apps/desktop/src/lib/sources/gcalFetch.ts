// Fetch agenda Google Calendar (secret iCal, lewat Rust) dan ganti cache calendar_events.
// Tanpa BEGIN/COMMIT (D14): baris baru ditulis dengan fetched_at yang sama, lalu generasi lama
// dihapus. Pembaca hanya membaca generasi terbaru (D17).
import { invoke } from "@tauri-apps/api/core";
import { execute, logFetch } from "@/lib/db";
import { jakartaDayRange, nowIso } from "@/lib/time";
import { expandCalendar } from "./gcalIcal";

export interface CalendarFetchResult {
  ok: boolean;
  count: number;
  error: string | null;
  at: string;
}

/** Rentang cache: kemarin s/d 14 hari ke depan (WIB). */
export function cacheRange(now: string): { start: string; end: string } {
  return { start: jakartaDayRange(now, -1).start, end: jakartaDayRange(now, 14).end };
}

async function run(): Promise<CalendarFetchResult> {
  const now = nowIso();
  if (!(await invoke<boolean>("secret_status", { key: "gcal_ical_url" }))) {
    return { ok: false, count: 0, error: "URL iCal Google belum diisi di Settings", at: now };
  }
  try {
    const ics = await invoke<string>("fetch_ical", { source: "gcal_ical" });
    const { start, end } = cacheRange(now);
    let events;
    try {
      events = expandCalendar(ics, start, end);
    } catch {
      throw new Error("iCal tidak bisa di-parse");
    }
    for (const e of events) {
      await execute(
        `INSERT INTO calendar_events (id, uid, recurrence_id, title, start_at, end_at, all_day, location, fetched_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [crypto.randomUUID(), e.uid, e.recurrenceId, e.title, e.startAt, e.endAt, e.allDay ? 1 : 0, e.location, now],
      );
    }
    await execute("DELETE FROM calendar_events WHERE fetched_at <> $1", [now]);
    await logFetch("gcal_ical", true, `${events.length} event`);
    return { ok: true, count: events.length, error: null, at: now };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    // Sisa generasi yang gagal ditulis setengah jalan dibuang supaya cache lama tetap utuh.
    await execute("DELETE FROM calendar_events WHERE fetched_at = $1", [now]).catch(() => {});
    await logFetch("gcal_ical", false, msg).catch(() => {});
    return { ok: false, count: 0, error: msg, at: now };
  }
}

let inflight: Promise<CalendarFetchResult> | null = null;

export function runCalendarFetch(): Promise<CalendarFetchResult> {
  inflight ??= run()
    .catch((e) => ({ ok: false, count: 0, error: String(e), at: nowIso() }))
    .finally(() => {
      inflight = null;
    });
  return inflight;
}
