import { GraduationCap, Play } from "lucide-react";
import type { CalendarEventRow } from "@/lib/db";
import { formatTime, jakartaDateKey } from "@/lib/time";
import { TONE_CLASS, toneFor } from "@/lib/tones";
import { cn } from "@/lib/utils";
import type { DeadlineListRow } from "@/features/deadlines/queries";
import { DAY_SHORT, GRID_END_HOUR, GRID_START_HOUR, gridLayout } from "@/features/today/stats";
import type { SlotBlock } from "./timeline";

const DAY_MS = 24 * 60 * 60_000;
const HOURS = Array.from({ length: (GRID_END_HOUR - GRID_START_HOUR) / 2 + 1 }, (_, i) => GRID_START_HOUR + i * 2);
const hourPct = (h: number) => ((h - GRID_START_HOUR) / (GRID_END_HOUR - GRID_START_HOUR)) * 100;

/** Label hari (Mon…Sun) dari tanggal WIB. */
function dayShort(key: string) {
  return DAY_SHORT[(new Date(`${key}T00:00:00Z`).getUTCDay() + 6) % 7];
}

/**
 * Grid jam 07–21 untuk `days` hari mulai `start`: blok event, penanda deadline, garis "sekarang",
 * dan (opsional) slot kosong untuk sesi fokus. Dipakai kartu minggu di Today dan halaman Calendar.
 */
export function TimeGrid({
  events,
  deadlines,
  start,
  days,
  now,
  slots = [],
  onStartFocus,
  className = "h-[380px]",
}: {
  events: CalendarEventRow[];
  deadlines: DeadlineListRow[];
  start: string;
  days: number;
  now: string;
  slots?: SlotBlock[];
  onStartFocus?: () => void;
  className?: string;
}) {
  const grid = gridLayout(events, deadlines, start, days);
  const ws = Date.parse(start);
  const todayKey = jakartaDateKey(now);
  const nowDay = Math.floor((Date.parse(now) - ws) / DAY_MS);
  const nowHour = (Date.parse(now) - ws - nowDay * DAY_MS) / 3_600_000;
  const showNow = nowDay >= 0 && nowDay < days && nowHour >= GRID_START_HOUR && nowHour <= GRID_END_HOUR;
  const hasAllDay = grid.allDay.some((d) => d.length > 0);
  const cols = { gridTemplateColumns: `2.25rem repeat(${days}, minmax(0, 1fr))` };
  const dayIdx = Array.from({ length: days }, (_, i) => i);

  return (
    <div>
      {/* Header hari */}
      <div className="grid gap-1 pb-2" style={cols}>
        <span />
        {dayIdx.map((i) => {
          const key = jakartaDateKey(new Date(ws + i * DAY_MS).toISOString());
          const isToday = key === todayKey;
          return (
            <div key={key} className="flex flex-col items-center gap-0.5">
              <span className="text-xs text-muted-foreground">{dayShort(key)}</span>
              <span className={cn("grid size-8 place-items-center rounded-full text-sm tabular-nums", isToday ? "bg-night font-medium text-night-foreground" : "bg-white/60")}>
                {Number(key.slice(8))}
              </span>
            </div>
          );
        })}
      </div>

      {hasAllDay && (
        <div className="grid gap-1 pb-1" style={cols}>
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
      <div className={cn("grid gap-1", className)} style={cols}>
        <div className="relative">
          {HOURS.map((h) => (
            <span key={h} className="absolute -translate-y-1/2 text-[10px] tabular-nums text-muted-foreground" style={{ top: `${hourPct(h)}%` }}>
              {String(h).padStart(2, "0")}
            </span>
          ))}
        </div>
        {dayIdx.map((day) => (
          <div key={day} className={cn("relative rounded-xl", day === nowDay ? "bg-white/55" : "bg-white/25")}>
            {HOURS.map((h) => (
              <div key={h} aria-hidden className="absolute inset-x-0 border-t border-dashed border-sky-900/10" style={{ top: `${hourPct(h)}%` }} />
            ))}
            {slots
              .filter((s) => s.day === day)
              .map((s) => {
                const label = `Free ${formatTime(s.slot.start)}–${formatTime(s.slot.end)}, ${s.slot.sessions} focus session${s.slot.sessions > 1 ? "s" : ""}`;
                const tall = s.height >= 8;
                return (
                  <div
                    key={s.slot.start}
                    title={label}
                    className={cn(
                      "absolute inset-x-0.5 flex flex-col justify-center overflow-hidden rounded-lg border border-dashed px-1.5 text-[11px] leading-tight",
                      s.current ? "border-emerald-500 bg-emerald-50/70 text-emerald-800" : "border-sky-900/20 text-slate-600",
                    )}
                    style={{ top: `${s.top}%`, height: `${s.height}%` }}
                  >
                    {tall && (
                      <p className="truncate">
                        Free · {s.slot.sessions} session{s.slot.sessions > 1 ? "s" : ""}
                      </p>
                    )}
                    {s.current && onStartFocus && (
                      <button
                        type="button"
                        onClick={onStartFocus}
                        aria-label={`Start focus now, ${label}`}
                        className="mt-0.5 inline-flex w-fit items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-emerald-700"
                      >
                        <Play className="size-3" />
                        Start focus
                      </button>
                    )}
                  </div>
                );
              })}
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
                    {days === 1 && b.location && b.height >= 12 && <p className="truncate opacity-80">{b.location}</p>}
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
  );
}
