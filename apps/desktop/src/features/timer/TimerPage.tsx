import { useEffect, useState } from "react";
import { Brain, CheckCircle2, CircleSlash, Coffee, History, Pause, Play, Scissors, Sparkles, Square, Timer, type LucideIcon } from "lucide-react";
import { Card } from "@/components/Card";
import { EmptyState } from "@/components/EmptyState";
import { IconBubble } from "@/components/IconBubble";
import { Page } from "@/components/Page";
import { ProgressRing } from "@/components/ProgressRing";
import { Kala } from "@/features/kala/Kala";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { FocusEndReason, FocusSessionRow } from "@/lib/db";
import { formatTime, nowIso } from "@/lib/time";
import type { Tone } from "@/lib/tones";
import { cn } from "@/lib/utils";
import { loadSettings } from "@/features/settings/queries";
import { DEFAULT_SETTINGS, type AppSettings } from "@/features/settings/settings";
import { focusDurationMs } from "./machine";
import { displayRemainingMs, formatCountdown, rowToSession, summarize } from "./runtime";
import { listTodaySessions } from "./queries";
import { useTimer } from "./TimerProvider";

const STATUS: Record<"idle" | "focusing" | "paused" | "break", { text: string; icon: LucideIcon; cls: string }> = {
  idle: { text: "Ready", icon: Sparkles, cls: "bg-white/80 text-slate-700" },
  focusing: { text: "Focus", icon: Brain, cls: "bg-sky-100 text-sky-800" },
  paused: { text: "Paused", icon: Pause, cls: "bg-slate-200 text-slate-700" },
  break: { text: "Break", icon: Coffee, cls: "bg-emerald-100 text-emerald-800" },
};

const REASON: Record<FocusEndReason, { text: string; icon: LucideIcon; tone: Tone }> = {
  completed: { text: "completed", icon: CheckCircle2, tone: "emerald" },
  stopped: { text: "stopped", icon: CircleSlash, tone: "orange" },
  interrupted_cut: { text: "interrupted, cut", icon: Scissors, tone: "rose" },
  interrupted_counted: { text: "interrupted, counted", icon: Scissors, tone: "amber" },
};

export function TimerPage() {
  const timer = useTimer();
  const { state, now } = timer;
  const [label, setLabel] = useState("");
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [today, setToday] = useState<FocusSessionRow[]>([]);

  useEffect(() => {
    loadSettings().then(setSettings).catch(() => {});
  }, []);

  useEffect(() => {
    listTodaySessions(nowIso())
      .then(setToday)
      .catch(() => {});
  }, [timer.recordsVersion]);

  const summary = summarize(today);
  const finished = today.filter((r) => r.ended_at && r.end_reason);
  const remaining = state.kind === "idle" ? settings.focusMinutes * 60_000 : displayRemainingMs(state, now);
  const planned =
    state.kind === "focusing" || state.kind === "paused"
      ? state.session.plannedMinutes * 60_000
      : state.kind === "break"
        ? state.plannedMinutes * 60_000
        : remaining;
  const sessionLabel = state.kind === "focusing" || state.kind === "paused" ? state.session.label : null;
  const status = STATUS[state.kind];
  const StatusIcon = status.icon;
  const goalPct = Math.min(100, Math.round((summary.minutes / settings.dailyGoalMinutes) * 100));

  return (
    <Page title="Timer" icon={Timer} tone="sky" subtitle={`Focus ${settings.focusMinutes} min, break ${settings.breakMinutes} min. Change it in Settings.`}>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card index={0} className="items-center py-8 text-center">
          <span className={cn("mb-4 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium", status.cls)}>
            <StatusIcon className="size-4" /> {status.text}
          </span>
          <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-10">
            <ProgressRing value={state.kind === "idle" ? 0 : 1 - remaining / planned} size={260} stroke={18} label={`Timer ${status.text}`}>
              <span className="flex flex-col items-center">
                <span className="font-mono text-6xl font-light tabular-nums">{formatCountdown(remaining)}</span>
                {sessionLabel && <span className="mt-1 max-w-44 truncate text-sm text-muted-foreground">{sessionLabel}</span>}
              </span>
            </ProgressRing>
            <Kala size="md" className="mt-8" />
          </div>

          <div className="mt-6 flex w-full flex-wrap items-center justify-center gap-2">
            {(state.kind === "idle" || state.kind === "break") && (
              <form
                className="flex w-full max-w-md gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void timer.start({ label }).then(() => setLabel(""));
                }}
              >
                <Input aria-label="Session label" placeholder="Label (optional), e.g. TA chapter 3" value={label} onChange={(e) => setLabel(e.target.value)} />
                <Button type="submit" variant="night" disabled={!timer.ready}>
                  <Play /> Start focus
                </Button>
              </form>
            )}
            {state.kind === "focusing" && (
              <Button size="lg" variant="night" onClick={timer.pause}>
                <Pause /> Pause
              </Button>
            )}
            {state.kind === "paused" && (
              <Button size="lg" variant="sun" onClick={timer.resume}>
                <Play /> Resume
              </Button>
            )}
            {state.kind !== "idle" && (
              <Button size={state.kind === "break" ? "default" : "lg"} variant="outline" onClick={timer.stop}>
                <Square /> {state.kind === "break" ? "Skip break" : "Stop"}
              </Button>
            )}
          </div>
          {timer.error && <p className="mt-3 text-sm text-destructive">{timer.error}</p>}
        </Card>

        <Card title="Today" icon={History} tone="violet" index={1}>
          <div className="mb-4 grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-white/60 p-3">
              <p className="text-3xl font-light tabular-nums">{summary.sessions}</p>
              <p className="text-xs text-muted-foreground">sessions done</p>
            </div>
            <div className="rounded-2xl bg-white/60 p-3">
              <p className="text-3xl font-light tabular-nums">
                {summary.minutes}
                <span className="ml-1 text-sm text-muted-foreground">min</span>
              </p>
              <p className="text-xs text-muted-foreground">{goalPct}% of goal</p>
            </div>
          </div>
          {finished.length === 0 ? (
            <EmptyState icon={Brain} tone="sky" title="No sessions yet">
              Sessions you finish today show up here.
            </EmptyState>
          ) : (
            <ul className="-mx-1 space-y-1">
              {finished.map((r) => {
                const reason = REASON[r.end_reason!];
                const minutes = Math.round(focusDurationMs({ ...rowToSession(r), endedAt: r.ended_at!, endReason: r.end_reason! }) / 60_000);
                return (
                  <li key={r.id} className="flex items-center gap-3 rounded-2xl px-1.5 py-1.5 hover:bg-white/60">
                    <IconBubble icon={reason.icon} tone={reason.tone} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm">{r.label ?? "No label"}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatTime(r.started_at)}–{formatTime(r.ended_at!)} · {reason.text}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm tabular-nums">{minutes} min</span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </Page>
  );
}
