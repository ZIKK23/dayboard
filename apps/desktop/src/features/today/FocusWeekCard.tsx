import type { CSSProperties } from "react";
import { BarChart3 } from "lucide-react";
import { Card } from "@/components/Card";
import { cn } from "@/lib/utils";
import { formatHours, type FocusDay } from "./stats";

/** Grafik batang fokus Senin–Minggu. Hari ini kuning, garis putus-putus = target harian. */
export function FocusWeekCard({
  days,
  totalMinutes,
  goalMinutes,
  index,
  onOpen,
}: {
  days: FocusDay[];
  totalMinutes: number;
  goalMinutes: number;
  index: number;
  onOpen: () => void;
}) {
  const max = Math.max(goalMinutes, ...days.map((d) => d.minutes));
  const total = formatHours(totalMinutes);
  return (
    <Card title="Fokus minggu ini" icon={BarChart3} tone="violet" index={index} onOpen={onOpen} openLabel="Buka Timer">
      <p className="-mt-1 mb-3 flex items-baseline gap-1.5">
        <span className="text-4xl font-light tabular-nums">{total.value}</span>
        <span className="text-muted-foreground">{total.unit === "j" ? "jam" : "menit"} total</span>
      </p>
      <ol className="flex min-h-40 flex-1 gap-1.5">
        {days.map((d, i) => {
          const h = d.minutes === 0 ? 0 : Math.max(6, (d.minutes / max) * 100);
          return (
            <li key={d.start} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1.5" title={`${d.label}: ${d.minutes} menit`}>
              <span
                className={cn(
                  "text-[11px] tabular-nums",
                  d.isToday ? "font-semibold text-amber-700" : "text-muted-foreground",
                  d.minutes === 0 && "invisible",
                )}
              >
                {d.minutes}
              </span>
              <div className="relative flex w-full flex-1 items-end">
                {/* Garis target harian */}
                <div aria-hidden className="absolute inset-x-0 border-t border-dashed border-amber-500/60" style={{ bottom: `${(goalMinutes / max) * 100}%` }} />
                {d.minutes > 0 ? (
                  <div
                    style={{ height: `${h}%`, "--i": i } as CSSProperties}
                    className={cn(
                      "grow-up relative w-full rounded-full",
                      d.isToday ? "bg-gradient-to-t from-amber-400 to-sun" : "bg-gradient-to-t from-sky-700 to-sky-400",
                    )}
                  />
                ) : (
                  <div className={cn("h-2 w-full rounded-full", d.isFuture ? "border border-dashed border-slate-400/60" : "bg-slate-300/70")} />
                )}
              </div>
              <span className={cn("rounded-full px-1.5 text-xs", d.isToday ? "bg-night text-night-foreground" : "text-muted-foreground")}>{d.label}</span>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
