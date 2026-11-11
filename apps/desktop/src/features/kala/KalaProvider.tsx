// State karakter Kala untuk seluruh app (satu sumber, dipakai hero Today, Timer, dan nav).
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useSync } from "@/components/SyncProvider";
import { useWeather } from "@/components/WeatherProvider";
import type { TaskRow } from "@/lib/db";
import { nowIso } from "@/lib/time";
import { listDeadlines, type DeadlineListRow } from "@/features/deadlines/queries";
import { loadSettings } from "@/features/settings/queries";
import { DEFAULT_SETTINGS } from "@/features/settings/settings";
import { listTasks } from "@/features/tasks/queries";
import { listTodaySessions } from "@/features/timer/queries";
import { remainingMs } from "@/features/timer/machine";
import { summarize } from "@/features/timer/runtime";
import { useTimer } from "@/features/timer/TimerProvider";
import { focusProgress, kalaLine, kalaMood, urgentDeadline, worldState, type KalaMood, type WorldState } from "./mood";

interface KalaApi {
  mood: KalaMood;
  /** Baris penyemangat; `salt` berbeda → baris berbeda. */
  line: (salt?: number) => string;
  /** Progres sesi fokus 0..1, null kalau tidak fokus. */
  progress: number | null;
  world: WorldState;
}

const KalaContext = createContext<KalaApi | null>(null);

export function useKala(): KalaApi {
  const ctx = useContext(KalaContext);
  if (!ctx) throw new Error("useKala must be used inside KalaProvider");
  return ctx;
}

const RELOAD_MS = 60_000;

export function KalaProvider({ children }: { children: ReactNode }) {
  const timer = useTimer();
  const { lms, calendar, bot, version } = useSync();
  const { condition } = useWeather();
  const [deadlines, setDeadlines] = useState<DeadlineListRow[]>([]);
  const [tasks, setTasks] = useState<Pick<TaskRow, "status" | "completed_at">[]>([]);
  const [todayMinutes, setTodayMinutes] = useState(0);
  const [goalMinutes, setGoalMinutes] = useState(DEFAULT_SETTINGS.dailyGoalMinutes);
  const [lastRecordAt, setLastRecordAt] = useState<string | null>(null);
  const [lastActivityAt, setLastActivityAt] = useState(() => nowIso());
  const [tick, setTick] = useState(0);
  const firstRecords = useRef(true);

  // Sesi fokus baru tersimpan → pose "done" sebentar.
  useEffect(() => {
    if (firstRecords.current) {
      firstRecords.current = false;
      return;
    }
    setLastRecordAt(nowIso());
  }, [timer.recordsVersion]);

  useEffect(() => setLastActivityAt(nowIso()), [timer.state.kind]);

  useEffect(() => {
    const id = setInterval(() => setTick((v) => v + 1), RELOAD_MS);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const now = nowIso();
    Promise.all([listDeadlines(now), listTasks(), listTodaySessions(now), loadSettings()])
      .then(([d, t, s, settings]) => {
        setDeadlines(d);
        setTasks(t);
        setTodayMinutes(summarize(s).minutes);
        setGoalMinutes(settings.dailyGoalMinutes);
      })
      .catch(() => {
        // DB belum siap: Kala tetap tampil dengan data kosong, dicoba lagi di reload berikutnya.
      });
  }, [version, timer.recordsVersion, timer.state.kind, tick]);

  const now = timer.now;
  const syncFailed = Boolean((lms && !lms.ok) || (calendar && !calendar.ok) || (bot && !bot.ok && !bot.skipped));
  const mood = kalaMood({ timer: timer.state, now, lastRecordAt, lastActivityAt, todayMinutes, goalMinutes, deadlines, syncFailed });
  const urgent = urgentDeadline(deadlines, now);
  const left = timer.state.kind === "idle" ? undefined : Math.ceil(remainingMs(timer.state, now) / 60_000);

  const api: KalaApi = {
    mood,
    line: (salt = 0) =>
      kalaLine(
        mood,
        {
          now,
          todayMinutes,
          goalMinutes,
          minutesLeft: left,
          deadline: urgent && { title: urgent.title, course: urgent.course_name ?? urgent.course_code },
          weather: condition,
        },
        salt,
      ),
    progress: focusProgress(timer.state, now),
    world: worldState(tasks, deadlines, now),
  };

  return <KalaContext.Provider value={api}>{children}</KalaContext.Provider>;
}
