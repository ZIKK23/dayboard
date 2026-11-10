import { CalendarDays, GraduationCap } from "lucide-react";
import { Card } from "@/components/Card";
import type { CalendarEventRow } from "@/lib/db";
import { formatTime, jakartaDateKey } from "@/lib/time";
import { TONE_CLASS, toneFor } from "@/lib/tones";
import { cn } from "@/lib/utils";
import { AgendaList } from "@/features/agenda/AgendaList";
import type { DeadlineListRow } from "@/features/deadlines/queries";
import { DAY_SHORT, GRID_END_HOUR, GRID_START_HOUR, weekGridLayout } from "./stats";

const DAY_MS = 24 * 60 * 60_000;
const HOURS = Array.from({ length: (GRID_END_HOUR - GRID_START_HOUR) / 2 + 1 }, (_, i) => GRID_START_HOUR + i * 2);
const hourPct = (h: number) => ((h - GRID_START_HOUR) / (GRID_END_HOUR - GRID_START_HOUR)) * 100;

/** Kalender minggu Senin–Minggu: blok kuliah per jam + penanda deadline + garis "sekarang". Di layar sempit jadi daftar. */
export function WeekCalendarCard({
  events,
  deadlines,
  weekStart,
  now,
  index,
  className,
  onOpen,
}: {
  events: CalendarEventRow[];
  deadlines: DeadlineListRow[];
  weekStart: string;
  now: string;
  index: number;
  className?: string;
  onOpen: () => void;
}) {
  const grid = weekGridLayout(events, deadlines, weekStart);
  const ws = Date.parse(weekStart);
  const todayKey = jakartaDateKey(now);
  const nowDay = Math.floor((Date.parse(now) - ws) / DAY_MS);
  const nowHour = (Date.parse(now) - ws - nowDay * DAY_MS) / 3_600_000;
  const showNow = nowDay >= 0 && nowDay < 7 && nowHour >= GRID_START_HOUR && nowHour <= GRID_END_HOUR;
  const hasAllDay = grid.allDay.some((d) => d.length > 0);

  return (
    <Card title="This week" icon={CalendarDays} tone="teal" index={index} className={className} onOpen={onOpen} openLabel="Open Deadlines">
      <div className="md:hidden">
        <AgendaList days={7} />
      </div>

      <div className="hidden md:block">
        {/* Header hari */}
        <div className="grid grid-cols-[2.25rem_repeat(7,minmax(0,1fr))] gap-1 pb-2">
          <span />
          {DAY_SHORT.map((label, i) => {
            const key = jakartaDateKey(new Date(ws + i * DAY_MS).toISOString());
            const isToday = key === todayKey;
            return (
              <div key={label} className="flex flex-col items-center gap-0.5">
                <span className="text-xs text-muted-foreground">{label}</span>
                <span className={cn("grid size-8 place-items-center rounded-full text-sm tabular-nums", isToday ? "bg-night font-medium text-night-foreground" : "bg-white/60")}>
                  {Number(key.slice(8))}
                </span>
              </div>
            );
          })}
        </div>

        {hasAllDay && (
          <div className="grid grid-cols-[2.25rem_repeat(7,minmax(0,1fr))] gap-1 pb-1">
            <span className="self-center text-[10px] text-muted-foreground">All day</span>
            {grid.allDay.map((list, i) => (
              <div key={i} className="min-w-0 space-y-0.5">
                {list.map((e) => (
                  <p key={e.id} title={e.title} className="truncate rounded-md bg-indigo-100 px-1.5 py-0.5 text-[11px] text-indigo-800">
                    {e.title}
                  </p>
                ))}
              </div>
            ))}
          </div>
        )}

        {/* Grid jam */}
        <div className="grid h-[380px] grid-cols-[2.25rem_repeat(7,minmax(0,1fr))] gap-1">
          <div className="relative">
            {HOURS.map((h) => (
              <span key={h} className="absolute -translate-y-1/2 text-[10px] tabular-nums text-muted-foreground" style={{ top: `${hourPct(h)}%` }}>
                {String(h).padStart(2, "0")}
              </span>
            ))}
          </div>
          {DAY_SHORT.map((label, day) => (
            <div key={label} className={cn("relative rounded-xl", day === nowDay ? "bg-white/55" : "bg-white/25")}>
              {HOURS.map((h) => (
                <div key={h} aria-hidden className="absolute inset-x-0 border-t border-dashed border-sky-900/10" style={{ top: `${hourPct(h)}%` }} />
              ))}
              {grid.blocks
                .filter((b) => b.day === day)
                .map((b) => {
                  const tone = TONE_CLASS[toneFor(b.title)];
                  const label = `${b.title}, ${formatTime(b.start)}–${formatTime(b.end)}${b.location ? `, ${b.location}` : ""}`;
                  return (
                    <div
                      key={b.id}
                      title={label}
                      className={cn("absolute overflow-hidden rounded-lg px-1.5 py-1 text-[11px] leading-tight ring-1 ring-white/80", tone.bubble)}
                      style={{
                        top: `${b.top}%`,
                        height: `${b.height}%`,
                        left: `calc(${(b.col / b.cols) * 100}% + 1px)`,
                        width: `calc(${100 / b.cols}% - 2px)`,
                      }}
                    >
                      <p className="truncate font-medium">{b.title}</p>
                      {b.height >= 8 && <p className="truncate opacity-80">{formatTime(b.start)}</p>}
                    </div>
                  );
                })}
              {grid.markers
                .filter((m) => m.day === day)
                .map((m) => (
                  <div
                    key={m.id}
                    title={`Deadline: ${m.title}, ${formatTime(m.at)}`}
                    className={cn(
                      "absolute inset-x-0.5 z-10 flex -translate-y-1/2 items-center gap-1 rounded-full bg-sun px-1.5 py-0.5 text-[10px] font-medium text-sun-foreground shadow-sm",
                      m.done && "opacity-50 line-through",
                    )}
                    style={{ top: `${Math.max(3, Math.min(97, m.top))}%` }}
                  >
                    <GraduationCap className="size-3 shrink-0" />
                    <span className="truncate">{m.title}</span>
                  </div>
                ))}
              {showNow && day === nowDay && (
                <div aria-hidden className="absolute inset-x-0 z-20 flex items-center" style={{ top: `${hourPct(nowHour)}%` }}>
                  <span className="-ml-1 size-2.5 rounded-full bg-rose-500 ring-2 ring-white" />
                  <span className="h-0.5 flex-1 bg-rose-500" />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}
