import type { ReactNode } from "react";
import { Brain, Coffee, Pause, Play, Square, Target, type LucideIcon } from "lucide-react";
import { Card } from "@/components/Card";
import { ProgressRing } from "@/components/ProgressRing";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { displayRemainingMs, formatCountdown } from "@/features/timer/runtime";
import { useTimer } from "@/features/timer/TimerProvider";
import { formatHours } from "./stats";

/** Cincin timer: progres sesi saat berjalan, progres target harian saat idle. Kontrol langsung di kartu. */
export function TimerRingCard({
  todayMinutes,
  goalMinutes,
  index,
  onOpen,
}: {
  todayMinutes: number;
  goalMinutes: number;
  index: number;
  onOpen: () => void;
}) {
  const timer = useTimer();
  const { state, now } = timer;
  const remaining = displayRemainingMs(state, now);
  const countdown = <span className="font-mono text-4xl font-light tabular-nums">{formatCountdown(remaining)}</span>;

  let value: number;
  let center: ReactNode;
  let status: { icon: LucideIcon; text: string; cls: string };
  if (state.kind === "focusing" || state.kind === "paused") {
    value = 1 - remaining / (state.session.plannedMinutes * 60_000);
    center = countdown;
    status =
      state.kind === "paused"
        ? { icon: Pause, text: "Paused", cls: "bg-slate-200 text-slate-700" }
        : { icon: Brain, text: state.session.label ?? "Focus", cls: "bg-sky-100 text-sky-800" };
  } else if (state.kind === "break") {
    value = 1 - remaining / (state.plannedMinutes * 60_000);
    center = countdown;
    status = { icon: Coffee, text: "Break", cls: "bg-emerald-100 text-emerald-800" };
  } else {
    const h = formatHours(todayMinutes);
    const g = formatHours(goalMinutes);
    value = todayMinutes / goalMinutes;
    center = (
      <span className="flex flex-col items-center">
        <span className="text-4xl font-light tabular-nums">
          {h.value}
          <span className="ml-0.5 text-base text-muted-foreground">{h.unit}</span>
        </span>
        <span className="text-xs text-muted-foreground">
          of {g.value} {g.unit} goal
        </span>
      </span>
    );
    status =
      value >= 1
        ? { icon: Target, text: "Goal reached!", cls: "bg-amber-100 text-amber-800" }
        : { icon: Target, text: "Focus today", cls: "bg-white/80 text-slate-700" };
  }
  const StatusIcon = status.icon;
  const stopLabel = state.kind === "break" ? "Skip break" : "Stop";

  return (
    <Card title="Timer" icon={Brain} tone="sky" index={index} onOpen={onOpen} openLabel="Open Timer">
      <div className="flex flex-1 flex-col items-center justify-center gap-3">
        <span className={cn("inline-flex max-w-full items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium", status.cls)}>
          <StatusIcon className="size-3.5 shrink-0" />
          <span className="truncate">{status.text}</span>
        </span>
        <ProgressRing value={value} size={164} label={status.text}>
          {center}
        </ProgressRing>
        <div className="flex items-center gap-2">
          {state.kind === "idle" && (
            <Button variant="night" onClick={() => void timer.start()}>
              <Play /> Start focus
            </Button>
          )}
          {state.kind === "focusing" && (
            <Button size="icon-lg" variant="night" aria-label="Pause" title="Pause" onClick={timer.pause}>
              <Pause />
            </Button>
          )}
          {state.kind === "paused" && (
            <Button size="icon-lg" variant="sun" aria-label="Resume" title="Resume" onClick={timer.resume}>
              <Play />
            </Button>
          )}
          {state.kind !== "idle" && (
            <Button size="icon-lg" variant="outline" aria-label={stopLabel} title={stopLabel} onClick={timer.stop}>
              <Square />
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}
