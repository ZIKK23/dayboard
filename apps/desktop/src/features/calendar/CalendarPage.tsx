import { useEffect, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, GraduationCap, MapPin, Play } from "lucide-react";
import { Card } from "@/components/Card";
import { EmptyState } from "@/components/EmptyState";
import { Page } from "@/components/Page";
import { useNavigate } from "@/components/Nav";
import { useSync } from "@/components/SyncProvider";
import { Button } from "@/components/ui/button";
import type { CalendarEventRow } from "@/lib/db";
import { formatDate, formatTime, nowIso } from "@/lib/time";
import { cn } from "@/lib/utils";
import { listAgenda } from "@/features/agenda/queries";
import { isFinished } from "@/features/deadlines/deadlines";
import { listDeadlines, type DeadlineListRow } from "@/features/deadlines/queries";
import { loadSettings } from "@/features/settings/queries";
import { DEFAULT_SETTINGS } from "@/features/settings/settings";
import { useTimer } from "@/features/timer/TimerProvider";
import { TimeGrid } from "./TimeGrid";
import { overlapsCache, slotBlocks, timelineRange, type SlotBlock, type TimelineView } from "./timeline";

const DAY_MS = 24 * 60 * 60_000;

type Item =
  | { kind: "event"; at: string; e: CalendarEventRow }
  | { kind: "deadline"; at: string; d: DeadlineListRow }
  | { kind: "slot"; at: string; s: SlotBlock };

/** Daftar per hari untuk layar sempit: event, deadline, dan slot kosong diurutkan menurut jam. */
function DayList({ start, days, events, deadlines, slots, onStartFocus }: {
  start: string;
  days: number;
  events: CalendarEventRow[];
  deadlines: DeadlineListRow[];
  slots: SlotBlock[];
  onStartFocus: () => void;
}) {
  return (
    <div className="space-y-4">
      {Array.from({ length: days }, (_, day) => {
        const ds = Date.parse(start) + day * DAY_MS;
        const inDay = (iso: string) => Date.parse(iso) >= ds && Date.parse(iso) < ds + DAY_MS;
        const allDay = events.filter((e) => e.all_day === 1 && Date.parse(e.start_at) < ds + DAY_MS && Date.parse(e.end_at) > ds);
        const items: Item[] = [
          ...events.filter((e) => e.all_day !== 1 && inDay(e.start_at)).map((e): Item => ({ kind: "event", at: e.start_at, e })),
          ...deadlines.filter((d) => inDay(d.due_at)).map((d): Item => ({ kind: "deadline", at: d.due_at, d })),
          ...slots.filter((s) => s.day === day).map((s): Item => ({ kind: "slot", at: s.slot.start, s })),
        ].sort((a, b) => a.at.localeCompare(b.at));
        return (
          <section key={ds}>
            <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{formatDate(new Date(ds).toISOString())}</h3>
            {allDay.length + items.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing scheduled.</p>
            ) : (
              <ul className="space-y-1">
                {allDay.map((e) => (
                  <li key={e.id} className="rounded-xl bg-indigo-100 px-2.5 py-1.5 text-sm text-indigo-900">
                    <span className="mr-2 text-xs opacity-75">All day</span>
                    {e.title}
                  </li>
                ))}
                {items.map((it) =>
                  it.kind === "event" ? (
                    <li key={it.e.id} className="flex gap-3 rounded-xl bg-white/50 px-2.5 py-1.5 text-sm">
                      <span className="w-24 shrink-0 tabular-nums text-muted-foreground">
                        {formatTime(it.e.start_at)}–{formatTime(it.e.end_at)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{it.e.title}</span>
                        {it.e.location && (
                          <span className="flex items-center gap-1 truncate text-xs text-muted-foreground">
                            <MapPin className="size-3 shrink-0" />
                            {it.e.location}
                          </span>
                        )}
                      </span>
                    </li>
                  ) : it.kind === "deadline" ? (
                    <li key={it.d.id} className={cn("flex gap-3 rounded-xl bg-sun/80 px-2.5 py-1.5 text-sm text-sun-foreground", isFinished(it.d) && "opacity-50 line-through")}>
                      <span className="w-24 shrink-0 tabular-nums">{formatTime(it.d.due_at)}</span>
                      <span className="flex min-w-0 flex-1 items-center gap-1.5">
                        <GraduationCap className="size-4 shrink-0" />
                        <span className="truncate">{it.d.title}</span>
                      </span>
                    </li>
                  ) : (
                    <li key={it.s.slot.start} className={cn("flex items-center gap-3 rounded-xl border border-dashed px-2.5 py-1.5 text-sm", it.s.current ? "border-emerald-500 bg-emerald-50/70 text-emerald-800" : "border-sky-900/20 text-slate-600")}>
                      <span className="w-24 shrink-0 tabular-nums">
                        {formatTime(it.s.slot.start)}–{formatTime(it.s.slot.end)}
                      </span>
                      <span className="min-w-0 flex-1 truncate">
                        Free · {it.s.slot.sessions} session{it.s.slot.sessions > 1 ? "s" : ""}
                      </span>
                      {it.s.current && (
                        <Button size="xs" onClick={onStartFocus}>
                          <Play />
                          Start focus
                        </Button>
                      )}
                    </li>
                  ),
                )}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

export function CalendarPage() {
  const timer = useTimer();
  const navigate = useNavigate();
  const { version, calendar } = useSync();
  const [view, setView] = useState<TimelineView>("week");
  const [offset, setOffset] = useState(0);
  const [events, setEvents] = useState<CalendarEventRow[]>([]);
  const [deadlines, setDeadlines] = useState<DeadlineListRow[]>([]);
  const [focusMinutes, setFocusMinutes] = useState(DEFAULT_SETTINGS.focusMinutes);
  const [error, setError] = useState<string | null>(null);
  // Re-render tiap menit supaya garis "sekarang" dan slot berjalan ikut bergeser (bukan sumber waktu).
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((n) => n + 1), 60_000);
    return () => clearInterval(id);
  }, []);

  const now = nowIso();
  const range = timelineRange(now, view, offset);
  const hasData = overlapsCache(range, now);

  useEffect(() => {
    Promise.all([listAgenda(range.start, range.end), listDeadlines(range.start), loadSettings()])
      .then(([e, d, s]) => {
        setEvents(e);
        setDeadlines(d.filter((x) => x.due_at < range.end));
        setFocusMinutes(s.focusMinutes);
        setError(null);
      })
      .catch((e) => setError(String(e)));
  }, [version, range.start, range.end]);

  const timerBusy = timer.state.kind !== "idle";
  const slots = slotBlocks(events, range.start, range.days, now, focusMinutes);
  const freeSessions = slots.reduce((n, s) => n + s.slot.sessions, 0);
  const startFocus = () => {
    if (timerBusy) return navigate("timer");
    void timer.start().then(() => navigate("timer"));
  };
  const switchView = (v: TimelineView) => {
    setView(v);
    setOffset(0);
  };
  const title =
    view === "day"
      ? formatDate(range.start)
      : `${formatDate(range.start)} – ${formatDate(new Date(Date.parse(range.end) - DAY_MS).toISOString())}`;

  return (
    <Page
      title="Calendar"
      icon={CalendarDays}
      tone="teal"
      subtitle={`${title}${hasData ? ` · ${freeSessions} free focus session${freeSessions === 1 ? "" : "s"}` : ""}`}
      actions={
        <>
          <div role="group" aria-label="View" className="glass-strong flex rounded-full p-1">
            {(["day", "week"] as const).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={view === v}
                onClick={() => switchView(v)}
                className={cn(
                  "h-8 rounded-full px-4 text-sm font-medium capitalize transition-colors",
                  view === v ? "bg-night text-night-foreground" : "text-slate-700 hover:bg-white/80",
                )}
              >
                {v}
              </button>
            ))}
          </div>
          <Button variant="outline" size="icon" aria-label={`Previous ${view}`} onClick={() => setOffset((o) => o - 1)}>
            <ChevronLeft />
          </Button>
          <Button variant="outline" onClick={() => setOffset(0)} disabled={offset === 0}>
            {view === "day" ? "Today" : "This week"}
          </Button>
          <Button variant="outline" size="icon" aria-label={`Next ${view}`} onClick={() => setOffset((o) => o + 1)}>
            <ChevronRight />
          </Button>
        </>
      }
    >
      <Card title={view === "day" ? "Day" : "Week"} icon={CalendarDays} tone="teal">
        {calendar && !calendar.ok && (
          <p className="mb-3 text-xs text-destructive">Failed to fetch calendar: {calendar.error}. Showing last known data.</p>
        )}
        {error && <p className="mb-3 text-xs text-destructive">{error}</p>}
        {!hasData ? (
          <EmptyState icon={CalendarDays} tone="teal" title="No calendar data for this range">
            Calendar keeps yesterday through the next 14 days.
          </EmptyState>
        ) : (
          <>
            <div className={view === "week" ? "md:hidden" : "hidden"}>
              <DayList start={range.start} days={range.days} events={events} deadlines={deadlines} slots={slots} onStartFocus={startFocus} />
            </div>
            <div className={view === "week" ? "hidden md:block" : "block"}>
              <TimeGrid
                events={events}
                deadlines={deadlines}
                start={range.start}
                days={range.days}
                now={now}
                slots={slots}
                onStartFocus={startFocus}
                className={view === "day" ? "h-[620px]" : "h-[560px]"}
              />
            </div>
          </>
        )}
      </Card>
    </Page>
  );
}
