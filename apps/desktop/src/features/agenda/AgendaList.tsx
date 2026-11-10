import { useEffect, useState } from "react";
import { MapPin } from "lucide-react";
import type { CalendarEventRow } from "@/lib/db";
import { formatDate, formatTime, jakartaDayRange, nowIso } from "@/lib/time";
import { useSync } from "@/components/SyncProvider";
import { groupAgenda } from "./agenda";
import { listAgenda } from "./queries";

const dayLabel = (offset: number, start: string) =>
  offset === 0 ? "Hari ini" : offset === 1 ? "Besok" : formatDate(start);

/** Agenda Google Calendar per hari (default hari ini + besok), all-day di atas. */
export function AgendaList({ days = 2 }: { days?: number }) {
  const { version, calendar } = useSync();
  const [events, setEvents] = useState<CalendarEventRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const now = nowIso();

  useEffect(() => {
    const t = nowIso();
    listAgenda(jakartaDayRange(t).start, jakartaDayRange(t, days - 1).end)
      .then(setEvents)
      .catch((e) => setError(String(e)));
  }, [version, days]);

  return (
    <div className="space-y-4">
      {calendar && !calendar.ok && (
        <p className="text-xs text-destructive">Gagal mengambil kalender: {calendar.error}. Menampilkan data terakhir.</p>
      )}
      {error && <p className="text-xs text-destructive">{error}</p>}
      {groupAgenda(events, now, days).map((d) => (
        <section key={d.start}>
          <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {dayLabel(d.offset, d.start)}
          </h3>
          {d.allDay.length + d.timed.length === 0 ? (
            <p className="text-sm text-muted-foreground">Tidak ada agenda.</p>
          ) : (
            <ul className="space-y-1">
              {d.allDay.map((e) => (
                <li key={e.id} className="rounded-xl bg-indigo-100 px-2.5 py-1.5 text-sm text-indigo-900">
                  <span className="mr-2 text-xs opacity-75">Seharian</span>
                  {e.title}
                </li>
              ))}
              {d.timed.map((e) => (
                <li key={e.id} className="flex gap-3 rounded-xl bg-white/50 px-2.5 py-1.5 text-sm hover:bg-white/80">
                  <span className="w-24 shrink-0 tabular-nums text-muted-foreground">
                    {formatTime(e.start_at)}–{formatTime(e.end_at)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{e.title}</span>
                    {e.location && (
                      <span className="flex items-center gap-1 truncate text-xs text-muted-foreground">
                        <MapPin className="size-3 shrink-0" />
                        {e.location}
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
