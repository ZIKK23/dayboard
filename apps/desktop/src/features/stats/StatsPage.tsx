import { useEffect, useState, type CSSProperties } from "react";
import { BarChart3, CheckCircle2, ChartColumn, Clock, Flame, FolderKanban, GraduationCap, Trophy, TrendingUp } from "lucide-react";
import { Card } from "@/components/Card";
import { Page } from "@/components/Page";
import { StatNumber } from "@/components/Stats";
import { nowIso } from "@/lib/time";
import { cn } from "@/lib/utils";
import { loadSettings } from "@/features/settings/queries";
import { DEFAULT_SETTINGS } from "@/features/settings/settings";
import { useTimer } from "@/features/timer/TimerProvider";
import { formatHours } from "@/features/today/stats";
import { countTasksDone, listFocusDays, listStatSessions } from "./queries";
import {
  breakdown,
  bucketTotals,
  elapsedDays,
  RANGE_LABEL,
  rangeBuckets,
  streak,
  type Bucket,
  type Share,
  type StatSession,
  type StatsRange,
} from "./stats";

const RANGES: StatsRange[] = ["7d", "30d", "12w"];

const hoursText = (minutes: number) => {
  const h = formatHours(minutes);
  return `${h.value} ${h.unit}`;
};

/** Grafik batang menit fokus per ember; garis putus-putus = target harian (hanya untuk ember harian). */
function FocusBars({ buckets, goalMinutes }: { buckets: Bucket[]; goalMinutes: number | null }) {
  const max = Math.max(goalMinutes ?? 0, ...buckets.map((b) => b.minutes), 1);
  const dense = buckets.length > 12;
  return (
    <ol className="flex h-56 gap-1" aria-label="Focus minutes per period">
      {buckets.map((b, i) => {
        const h = b.minutes === 0 ? 0 : Math.max(4, (b.minutes / max) * 100);
        // Label sumbu tiap 5 ember di grafik rapat (plus ember sekarang) supaya tidak berdesakan.
        const showLabel = !dense || b.isCurrent || (buckets.length - 1 - i) % 5 === 0;
        return (
          <li key={b.start} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1.5" title={`${b.label}: ${hoursText(b.minutes)}`}>
            {!dense && (
              <span className={cn("text-[11px] tabular-nums", b.isCurrent ? "font-semibold text-amber-700" : "text-muted-foreground", b.minutes === 0 && "invisible")}>
                {b.minutes}
              </span>
            )}
            <div className="relative flex w-full flex-1 items-end justify-center">
              {goalMinutes !== null && (
                <div aria-hidden className="absolute inset-x-0 border-t border-dashed border-amber-500/60" style={{ bottom: `${(goalMinutes / max) * 100}%` }} />
              )}
              {b.minutes > 0 ? (
                <div
                  style={{ height: `${h}%`, "--i": i } as CSSProperties}
                  className={cn(
                    "grow-up relative w-full max-w-11 rounded-xl",
                    b.isCurrent ? "bg-gradient-to-t from-amber-400 to-sun" : "bg-gradient-to-t from-sky-700 to-sky-400",
                  )}
                />
              ) : (
                <div className="h-1.5 w-full max-w-11 rounded-full bg-slate-300/70" />
              )}
            </div>
            <span
              className={cn(
                "whitespace-nowrap rounded-full px-1 text-[11px]",
                b.isCurrent ? "bg-night text-night-foreground" : "text-muted-foreground",
                !showLabel && "invisible",
              )}
            >
              {b.label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** Daftar rincian: label, bar sebanding, jam. */
function ShareList({ items, empty }: { items: Share[]; empty: string }) {
  if (items.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>;
  const max = items[0].minutes || 1;
  return (
    <ul className="space-y-2.5">
      {items.map((s) => (
        <li key={s.label}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className={cn("truncate", s.label === "Other" && "text-muted-foreground")}>{s.label}</span>
            <span className="shrink-0 tabular-nums text-muted-foreground">
              {hoursText(s.minutes)} · {s.sessions} session{s.sessions === 1 ? "" : "s"}
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-white/60">
            <div
              className={cn("h-full rounded-full", s.label === "Other" ? "bg-slate-400/70" : "bg-gradient-to-r from-sky-500 to-sky-400")}
              style={{ width: `${Math.max(2, (s.minutes / max) * 100)}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function StatsPage() {
  const timer = useTimer();
  const [range, setRange] = useState<StatsRange>("7d");
  const [sessions, setSessions] = useState<StatSession[]>([]);
  const [allDays, setAllDays] = useState<Awaited<ReturnType<typeof listFocusDays>>>([]);
  const [tasksDone, setTasksDone] = useState(0);
  const [goal, setGoal] = useState(DEFAULT_SETTINGS.dailyGoalMinutes);
  const [error, setError] = useState<string | null>(null);

  const now = nowIso();
  const buckets = rangeBuckets(now, range);
  const start = buckets[0].start;
  const end = buckets[buckets.length - 1].end;

  useEffect(() => {
    Promise.all([listStatSessions(start, end), listFocusDays(), countTasksDone(start, end), loadSettings()])
      .then(([s, d, n, settings]) => {
        setSessions(s);
        setAllDays(d);
        setTasksDone(n);
        setGoal(settings.dailyGoalMinutes);
        setError(null);
      })
      .catch((e) => setError(String(e)));
  }, [start, end, timer.recordsVersion]);

  const totals = bucketTotals(sessions, buckets);
  const totalMinutes = totals.reduce((n, b) => n + b.minutes, 0);
  const avg = Math.round(totalMinutes / elapsedDays(buckets, range, now));
  const total = formatHours(totalMinutes);
  const average = formatHours(avg);
  const days = streak(allDays, now);
  const byProject = breakdown(sessions, "project");
  const byCourse = breakdown(sessions, "course");

  return (
    <Page
      title="Stats"
      icon={ChartColumn}
      tone="violet"
      subtitle={`Focus over the last ${RANGE_LABEL[range]}`}
      actions={
        <div role="group" aria-label="Range" className="glass-strong flex rounded-full p-1">
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={range === r}
              onClick={() => setRange(r)}
              className={cn(
                "h-8 rounded-full px-4 text-sm font-medium transition-colors",
                range === r ? "bg-night text-night-foreground" : "text-slate-700 hover:bg-white/80",
              )}
            >
              {RANGE_LABEL[r]}
            </button>
          ))}
        </div>
      }
    >
      {error && <p className="glass mb-4 rounded-2xl px-4 py-2.5 text-sm text-destructive">{error}</p>}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-3" index={0}>
          <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 xl:grid-cols-5">
            <StatNumber icon={Clock} tone="sky" value={total.value} unit={total.unit} label="Total focus" />
            <StatNumber icon={TrendingUp} tone="teal" value={average.value} unit={average.unit} label="Daily average" />
            <StatNumber icon={Flame} tone="amber" value={days.current} unit={days.current === 1 ? "day" : "days"} label="Current streak" />
            <StatNumber icon={Trophy} tone="violet" value={days.best} unit={days.best === 1 ? "day" : "days"} label="Best streak" />
            <StatNumber icon={CheckCircle2} tone="emerald" value={tasksDone} label="Tasks done" />
          </div>
        </Card>

        <Card className="lg:col-span-3" title={range === "12w" ? "Focus per week" : "Focus per day"} icon={BarChart3} tone="violet" index={1}>
          <FocusBars buckets={totals} goalMinutes={range === "12w" ? null : goal} />
          {range !== "12w" && <p className="mt-2 text-xs text-muted-foreground">Dashed line: daily goal ({hoursText(goal)}).</p>}
        </Card>

        <Card className="lg:col-span-1" title="By project" icon={FolderKanban} tone="sky" index={2}>
          <ShareList items={byProject} empty="No focus sessions in this range." />
        </Card>
        <Card className="lg:col-span-2" title="By course" icon={GraduationCap} tone="teal" index={3}>
          <ShareList items={byCourse} empty="No focus sessions in this range." />
        </Card>
      </div>
    </Page>
  );
}
