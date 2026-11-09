// Expand iCal Google Calendar jadi daftar occurrence dalam satu rentang (logika murni).
// RRULE + EXDATE + RECURRENCE-ID ditangani ical.js. Waktu floating dianggap WIB.
import ICAL from "ical.js";

export interface CalendarOccurrence {
  uid: string;
  /** Waktu asli occurrence (ISO) untuk event berulang; null untuk event tunggal. */
  recurrenceId: string | null;
  title: string;
  startAt: string;
  endAt: string;
  allDay: boolean;
  location: string | null;
}

const WIB = "+07:00";
const MAX_ITERATIONS = 10_000;
/** Occurrence yang dipindah bisa jatuh di luar tanggal aslinya; iterasi sedikit melewati rentang. */
const MOVED_MARGIN_MS = 31 * 24 * 60 * 60_000;

const pad = (n: number) => String(n).padStart(2, "0");

/** ICAL.Time → ISO UTC. DATE dan waktu floating dianggap tengah malam / jam WIB. */
export function toIso(t: ICAL.Time): string {
  if (t.isDate) return new Date(`${t.year}-${pad(t.month)}-${pad(t.day)}T00:00:00${WIB}`).toISOString();
  if (!t.zone || t.zone === ICAL.Timezone.localTimezone) {
    return new Date(`${t.year}-${pad(t.month)}-${pad(t.day)}T${pad(t.hour)}:${pad(t.minute)}:${pad(t.second)}${WIB}`).toISOString();
  }
  return new Date(t.toUnixTime() * 1000).toISOString();
}

const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const isCancelled = (c: ICAL.Component) => String(c.getFirstPropertyValue("status") ?? "").toUpperCase() === "CANCELLED";

function occurrence(item: ICAL.Event, start: ICAL.Time, end: ICAL.Time, recurrenceId: string | null): CalendarOccurrence {
  return {
    uid: item.uid,
    recurrenceId,
    title: text(item.summary) ?? "(tanpa judul)",
    startAt: toIso(start),
    // Event tanpa DTEND: all-day dianggap 1 hari, event berjam dianggap 0 menit.
    endAt: toIso(end ?? start),
    allDay: start.isDate,
    location: text(item.location),
  };
}

/** Occurrence yang beririsan dengan [rangeStart, rangeEnd), diurutkan dari mulai paling awal. */
export function expandCalendar(ics: string, rangeStart: string, rangeEnd: string): CalendarOccurrence[] {
  const root = new ICAL.Component(ICAL.parse(ics));
  for (const tz of root.getAllSubcomponents("vtimezone")) ICAL.TimezoneService.register(tz);

  const vevents = root.getAllSubcomponents("vevent");
  const exceptions = new Map<string, ICAL.Component[]>();
  const masters: ICAL.Component[] = [];
  for (const v of vevents) {
    const uid = String(v.getFirstPropertyValue("uid") ?? "");
    if (v.hasProperty("recurrence-id")) exceptions.set(uid, [...(exceptions.get(uid) ?? []), v]);
    else masters.push(v);
  }

  const from = Date.parse(rangeStart);
  const to = Date.parse(rangeEnd);
  const overlaps = (o: CalendarOccurrence) =>
    Date.parse(o.startAt) < to && (Date.parse(o.endAt) > from || (o.startAt === o.endAt && Date.parse(o.startAt) >= from));
  const out: CalendarOccurrence[] = [];

  const masterUids = new Set<string>();
  for (const m of masters) {
    const ev = new ICAL.Event(m);
    masterUids.add(ev.uid);
    if (isCancelled(m)) continue;
    for (const ex of exceptions.get(ev.uid) ?? []) ev.relateException(ex);

    if (!ev.isRecurring()) {
      const o = occurrence(ev, ev.startDate, ev.endDate, null);
      if (overlaps(o)) out.push(o);
      continue;
    }

    const it = ev.iterator();
    for (let i = 0, next = it.next(); next && i < MAX_ITERATIONS; i++, next = it.next()) {
      if (Date.parse(toIso(next)) >= to + MOVED_MARGIN_MS) break;
      const d = ev.getOccurrenceDetails(next);
      if (isCancelled(d.item.component)) continue;
      const o = occurrence(d.item, d.startDate, d.endDate, toIso(d.recurrenceId));
      if (overlaps(o)) out.push(o);
    }
  }

  // Exception tanpa master (jarang): tampilkan sebagai event tunggal.
  for (const [uid, list] of exceptions) {
    if (masterUids.has(uid)) continue;
    for (const ex of list) {
      if (isCancelled(ex)) continue;
      const ev = new ICAL.Event(ex);
      const o = occurrence(ev, ev.startDate, ev.endDate, toIso(ev.recurrenceId));
      if (overlaps(o)) out.push(o);
    }
  }

  return out.sort((a, b) => a.startAt.localeCompare(b.startAt) || Number(b.allDay) - Number(a.allDay));
}
