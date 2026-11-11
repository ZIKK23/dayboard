import { useEffect, useState } from "react";
import {
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  File,
  Folder,
  Globe,
  Link2,
  Moon,
  Play,
  Sun,
  Sunrise,
  Sunset,
  ThermometerSun,
  Timer,
  type LucideIcon,
} from "lucide-react";
import { deadlineUrgency, urgencyLabel } from "@dayboard/shared";
import { Badge, URGENCY_ICON, URGENCY_STYLE } from "@/components/Badge";
import { Card } from "@/components/Card";
import { EmptyState } from "@/components/EmptyState";
import { IconBubble } from "@/components/IconBubble";
import { useNavigate } from "@/components/Nav";
import { useSkyPeriod } from "@/components/SkyBackground";
import { SegmentedBar, StatNumber } from "@/components/Stats";
import { useSync } from "@/components/SyncProvider";
import { useWeather } from "@/components/WeatherProvider";
import { conditionLabel, weatherCondition, type WeatherCondition } from "@/lib/sources/weather";
import { Button } from "@/components/ui/button";
import type { CalendarEventRow, FocusSessionRow, PinnedPathRow } from "@/lib/db";
import { formatDate, formatDateTime, greeting, jakartaWeekStart, nowIso } from "@/lib/time";
import { toneFor } from "@/lib/tones";
import { WS_LOOKBACK_MS } from "@/lib/sources/lmsSync";
import { listAgenda } from "@/features/agenda/queries";
import { upcomingDeadlines } from "@/features/deadlines/deadlines";
import { listDeadlines, setDeadlineDone, type DeadlineListRow } from "@/features/deadlines/queries";
import { listPinned, loadSettings } from "@/features/settings/queries";
import { openPinned } from "@/features/settings/PinnedSection";
import { DEFAULT_SETTINGS, type AppSettings } from "@/features/settings/settings";
import { listTasks, setTaskStatus, type TaskListRow } from "@/features/tasks/queries";
import { listSessionsBetween } from "@/features/timer/queries";
import { summarize } from "@/features/timer/runtime";
import { useTimer } from "@/features/timer/TimerProvider";
import { ChecklistCard } from "./ChecklistCard";
import { FocusWeekCard } from "./FocusWeekCard";
import { TimerRingCard } from "./TimerRingCard";
import { WeekCalendarCard } from "./WeekCalendarCard";
import { Kala } from "@/features/kala/Kala";
import { deadlineBreakdown, formatHours, todayChecklist, weeklyFocus, type ChecklistItem } from "./stats";

const KIND_ICON = { file: File, folder: Folder, url: Globe } as const;
const PERIOD_ICON = { morning: Sunrise, afternoon: Sun, evening: Sunset, night: Moon } as const;
const WEATHER_ICON: Record<WeatherCondition, { icon: LucideIcon; className: string }> = {
  clear: { icon: Sun, className: "text-amber-500" },
  hot: { icon: ThermometerSun, className: "text-orange-500" },
  cloudy: { icon: Cloud, className: "text-slate-500" },
  fog: { icon: CloudFog, className: "text-slate-400" },
  drizzle: { icon: CloudDrizzle, className: "text-sky-600" },
  rain: { icon: CloudRain, className: "text-sky-700" },
  storm: { icon: CloudLightning, className: "text-indigo-700" },
};

/** Suhu + kondisi + kota di baris tanggal hero (D27). */
function WeatherChip({ temp, condition, place }: { temp: number; condition: WeatherCondition; place: string }) {
  const { icon: Icon, className } = WEATHER_ICON[condition];
  return (
    <span className="ml-1 inline-flex items-center gap-1.5 rounded-full bg-white/60 px-2.5 py-0.5 text-xs text-slate-700">
      <Icon className={`size-3.5 ${className}`} />
      {Math.round(temp)}° {conditionLabel(condition)} · {place}
    </span>
  );
}
const WEEK_MS = 7 * 24 * 60 * 60_000;

export function TodayPage() {
  const timer = useTimer();
  const navigate = useNavigate();
  const { version } = useSync();
  const period = useSkyPeriod();
  const { weather } = useWeather();
  const [deadlines, setDeadlines] = useState<DeadlineListRow[]>([]);
  const [tasks, setTasks] = useState<TaskListRow[]>([]);
  const [pinned, setPinned] = useState<PinnedPathRow[]>([]);
  const [sessions, setSessions] = useState<FocusSessionRow[]>([]);
  const [events, setEvents] = useState<CalendarEventRow[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [reload, setReload] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const now = nowIso();
  const weekStart = jakartaWeekStart(now);
  const weekEnd = new Date(Date.parse(weekStart) + WEEK_MS).toISOString();

  useEffect(() => {
    const since = new Date(Date.parse(nowIso()) - WS_LOOKBACK_MS).toISOString();
    Promise.all([listDeadlines(since), listTasks(), listPinned(), loadSettings(), listAgenda(weekStart, weekEnd)])
      .then(([d, t, p, s, e]) => {
        setDeadlines(d);
        setTasks(t);
        setPinned(p);
        setSettings(s);
        setEvents(e);
      })
      .catch((e) => setError(String(e)));
  }, [version, timer.state.kind, reload, weekStart, weekEnd]);

  useEffect(() => {
    listSessionsBetween(weekStart, weekEnd)
      .then(setSessions)
      .catch(() => {});
  }, [timer.recordsVersion, weekStart, weekEnd]);

  async function act(fn: () => Promise<unknown>) {
    try {
      setError(null);
      setNotice(null);
      await fn();
    } catch (e) {
      setError(String(e));
    }
  }

  const timerBusy = timer.state.kind === "focusing" || timer.state.kind === "paused";
  const week = weeklyFocus(sessions, now);
  const todayMinutes = week.days.find((d) => d.isToday)?.minutes ?? 0;
  const weekTotal = formatHours(week.totalMinutes);
  const taMinutes = summarize(sessions.filter((s) => s.label === "TA")).minutes;
  const breakdown = deadlineBreakdown(deadlines, now);
  const upcoming = upcomingDeadlines(deadlines, now);
  const checklist = todayChecklist(tasks, deadlines, now);
  const activeTasks = tasks.filter((t) => t.status !== "done").length;
  const taFile = pinned.find((p) => p.id === settings.taPinnedId);
  const PeriodIcon = PERIOD_ICON[period];

  /** Buka file TA utama di app default (Word), lalu mulai timer berlabel TA. */
  async function startTa() {
    if (!taFile) {
      setError("No main TA file picked yet. Set it in Settings → TA session.");
      return;
    }
    await openPinned(taFile);
    if (timerBusy) {
      setNotice("TA file opened. Timer is already running, so no new session was started.");
      return;
    }
    await timer.start({ label: "TA", projectId: settings.taProjectId });
    setNotice("TA file opened and TA focus session started.");
  }

  async function toggle(item: ChecklistItem) {
    const t = nowIso();
    if (item.kind === "deadline") await setDeadlineDone(item.id, item.done ? null : t);
    else await setTaskStatus(item.row, item.done ? "todo" : "done", t);
    setReload((v) => v + 1);
  }

  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 pb-10 sm:px-6">
      {/* Hero: sapaan + angka besar + pembagian deadline */}
      <section className="rise mb-6 space-y-6 pt-2">
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
          <div className="flex min-w-0 items-end gap-4 sm:gap-6">
            <Kala world bubbleAt="right" />
            <div className="min-w-0 pb-2">
              <p className="mb-1 flex items-center gap-2 text-sm text-muted-foreground">
                <PeriodIcon className="size-4 text-amber-500" /> {formatDate(now)}
                {weather && <WeatherChip temp={weather.now.tempC} condition={weatherCondition(weather.now)} place={weather.place.name} />}
              </p>
              <h1 className="text-4xl font-light tracking-tight sm:text-5xl">{greeting(period, settings.displayName)}</h1>
            </div>
          </div>
          <div className="flex flex-wrap gap-x-10 gap-y-4">
            <StatNumber icon={Timer} tone="violet" value={weekTotal.value} unit={weekTotal.unit} label="Focus this week" onClick={() => navigate("timer")} />
            <StatNumber icon={CalendarClock} tone="rose" value={breakdown.week + breakdown.overdue} label="Deadlines in 7 days" onClick={() => navigate("deadlines")} />
            <StatNumber icon={CheckCircle2} tone="emerald" value={activeTasks} label="Active tasks" onClick={() => navigate("tasks")} />
          </div>
        </div>
        <SegmentedBar
          emptyLabel="No LMS deadlines yet. Sync first with the button at the top right."
          segments={[
            { key: "finished", label: "Done", value: breakdown.finished, className: "bg-night text-night-foreground" },
            { key: "week", label: "≤ 7 days", value: breakdown.week, className: "bg-sun text-sun-foreground" },
            { key: "later", label: "Later", value: breakdown.later, className: "bg-white/70 text-slate-700 bg-[repeating-linear-gradient(135deg,transparent_0_6px,rgb(14_165_233/0.12)_6px_12px)]" },
            { key: "overdue", label: "Overdue", value: breakdown.overdue, className: "bg-rose-200 text-rose-900" },
          ]}
        />
      </section>

      {(error || notice) && (
        <p className={`glass mb-4 rounded-2xl px-4 py-2.5 text-sm ${error ? "text-destructive" : "text-muted-foreground"}`}>{error ?? notice}</p>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {/* Sesi TA + quick links */}
        <Card title="TA session" icon={BookOpen} tone="amber" index={0}>
          <p className="mb-1 truncate text-sm text-muted-foreground" title={taFile?.value}>
            {taFile ? taFile.label : "No TA file picked"}
          </p>
          <p className="mb-4 text-sm">
            <span className="text-2xl font-light tabular-nums">{taMinutes}</span> <span className="text-muted-foreground">TA minutes this week</span>
          </p>
          <Button variant="sun" size="lg" className="w-full" onClick={() => void act(startTa)}>
            <Play /> Start TA session
          </Button>
          <div className="mt-5 border-t border-white/70 pt-4">
            <p className="mb-2 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              <Link2 className="size-3.5" /> Quick links
            </p>
            {pinned.length === 0 ? (
              <p className="text-sm text-muted-foreground">Add some in Settings → Quick access.</p>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {pinned.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    title={p.value}
                    onClick={() => void act(() => openPinned(p))}
                    className="flex min-w-0 items-center gap-2 rounded-2xl bg-white/60 p-2 text-left text-sm transition hover:-translate-y-0.5 hover:bg-white motion-reduce:transition-none"
                  >
                    <IconBubble icon={KIND_ICON[p.kind]} tone={toneFor(p.id)} size="sm" />
                    <span className="truncate">{p.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </Card>

        <FocusWeekCard days={week.days} totalMinutes={week.totalMinutes} goalMinutes={settings.dailyGoalMinutes} index={1} onOpen={() => navigate("timer")} />
        <TimerRingCard todayMinutes={todayMinutes} goalMinutes={settings.dailyGoalMinutes} index={2} onOpen={() => navigate("timer")} />
        <ChecklistCard
          items={checklist.items}
          done={checklist.done}
          total={checklist.total}
          index={3}
          className="lg:col-span-2 xl:col-span-1 xl:row-span-2"
          onToggle={(it) => void act(() => toggle(it))}
          onOpen={() => navigate("tasks")}
        />

        {/* Deadline 7 hari */}
        <Card title="Deadlines in 7 days" icon={CalendarClock} tone="rose" index={4} className="md:col-span-2 lg:col-span-1" onOpen={() => navigate("deadlines")} openLabel="Open Deadlines">
          {upcoming.length === 0 ? (
            <EmptyState icon={CalendarClock} tone="emerald" title="All clear!">
              No deadlines in the next 7 days.
            </EmptyState>
          ) : (
            <ul className="-mx-1 max-h-[26rem] space-y-1 overflow-y-auto">
              {upcoming.map((d) => {
                const urgency = deadlineUrgency(d.due_at, now);
                const label = urgencyLabel(d.due_at, now);
                return (
                  <li key={d.id} className="flex items-center gap-2.5 rounded-2xl px-1.5 py-1.5 transition hover:bg-white/60">
                    <IconBubble icon={URGENCY_ICON[urgency]} tone={toneFor(d.course_code)} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm">{d.title}</p>
                      <p className="flex items-center gap-1.5 truncate text-xs text-muted-foreground">
                        {label && <Badge className={URGENCY_STYLE[urgency]}>{label}</Badge>}
                        <span className="truncate">
                          {d.course_name ?? d.course_code ?? "No course"} · {formatDateTime(d.due_at)}
                        </span>
                      </p>
                    </div>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label="Start focus"
                      title={timerBusy ? "Timer is running" : "Start focus"}
                      disabled={timerBusy}
                      onClick={() =>
                        void act(async () => {
                          await timer.start({ lmsDeadlineId: d.id, taskId: d.task_id, label: d.title });
                          navigate("timer");
                        })
                      }
                    >
                      <Play />
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <WeekCalendarCard
          events={events}
          deadlines={deadlines}
          weekStart={weekStart}
          now={now}
          index={5}
          className="md:col-span-2 lg:col-span-3 xl:col-span-2"
          onOpen={() => navigate("deadlines")}
        />
      </div>
    </div>
  );
}
