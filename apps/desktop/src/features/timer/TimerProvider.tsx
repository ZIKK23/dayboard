import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { nowIso } from "@/lib/time";
import { loadSettings } from "@/features/settings/queries";
import { DEFAULT_SETTINGS } from "@/features/settings/settings";
import { IDLE, transition, type FocusLink, type InterruptionChoice, type TimerAction, type TimerState } from "./machine";
import { alarmFor, persistPlan, recoverState, type DbOp } from "./runtime";
import { applyDbOp, loadActiveSession } from "./queries";
import { InterruptionDialog } from "./InterruptionDialog";

interface TimerApi {
  state: TimerState;
  /** Waktu render terakhir (diperbarui tiap detik) untuk menghitung sisa waktu. */
  now: string;
  ready: boolean;
  error: string | null;
  /** Naik setiap ada sesi fokus yang selesai tersimpan; dipakai untuk refresh statistik. */
  recordsVersion: number;
  start: (link?: Partial<FocusLink>) => Promise<void>;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  resolveInterruption: (choice: InterruptionChoice) => void;
}

const TimerContext = createContext<TimerApi | null>(null);

export function useTimer(): TimerApi {
  const ctx = useContext(TimerContext);
  if (!ctx) throw new Error("useTimer harus dipakai di dalam TimerProvider");
  return ctx;
}

// State timer hidup di level App supaya tetap jalan saat pindah halaman.
// Sumber waktu = timestamp; interval 1 detik cuma untuk render + heartbeat (D9).
export function TimerProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<TimerState>(IDLE);
  const [now, setNow] = useState(nowIso);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recordsVersion, setRecordsVersion] = useState(0);

  const stateRef = useRef<TimerState>(IDLE);
  const lastWrittenTick = useRef<string | null>(null);
  const alarmKey = useRef<string>("none");
  // Antrian supaya operasi DB dan alarm dieksekusi berurutan.
  const queue = useRef<Promise<void>>(Promise.resolve());
  const initStarted = useRef(false);

  const enqueue = useCallback((ops: DbOp[], next: TimerState) => {
    const alarm = alarmFor(next);
    const key = alarm ? String(alarm.atMs) + alarm.title : "none";
    const alarmChanged = key !== alarmKey.current;
    alarmKey.current = key;
    queue.current = queue.current
      .then(async () => {
        for (const o of ops) await applyDbOp(o);
        if (ops.some((o) => o.op === "close")) setRecordsVersion((v) => v + 1);
        if (alarmChanged) {
          await (alarm ? invoke("alarm_set", { atMs: alarm.atMs, title: alarm.title, body: alarm.body }) : invoke("alarm_cancel"));
        }
      })
      .catch((e) => setError(String(e)));
  }, []);

  const dispatch = useCallback(
    (action: TimerAction) => {
      const prev = stateRef.current;
      const result = transition(prev, action);
      if (result.state === prev && !result.record) return;
      const plan = persistPlan(prev, result, lastWrittenTick.current);
      lastWrittenTick.current = plan.lastWrittenTick;
      stateRef.current = result.state;
      setState(result.state);
      enqueue(plan.ops, result.state);
    },
    [enqueue],
  );

  // Pulihkan sesi aktif dari DB saat app dibuka (setelah di-kill / restart / crash).
  useEffect(() => {
    if (initStarted.current) return;
    initStarted.current = true;
    (async () => {
      try {
        const [row, settings] = await Promise.all([loadActiveSession(), loadSettings()]);
        const result = recoverState(row, settings.breakMinutes, nowIso());
        // Heartbeat berikutnya ditulis oleh tick biasa (sudah lewat 15 detik dari nilai di DB).
        lastWrittenTick.current = row?.last_tick_at ?? null;
        stateRef.current = result.state;
        setState(result.state);
        enqueue(result.record ? [{ op: "close", record: result.record }] : [], result.state);
      } catch (e) {
        setError(String(e));
      } finally {
        setReady(true);
      }
    })();
  }, [enqueue]);

  // Render tiap detik + tick (deteksi selesai/interupsi). Heartbeat DB disaring persistPlan.
  useEffect(() => {
    if (!ready) return;
    const id = setInterval(() => {
      const t = nowIso();
      setNow(t);
      dispatch({ type: "tick", now: t });
    }, 1000);
    return () => clearInterval(id);
  }, [ready, dispatch]);

  // Alarm dari Rust berbunyi → langsung pindah state tanpa menunggu tick.
  useEffect(() => {
    const unlisten = listen("alarm-fired", () => dispatch({ type: "finish", now: nowIso() }));
    return () => void unlisten.then((f) => f());
  }, [dispatch]);

  const start = useCallback(
    async (link?: Partial<FocusLink>) => {
      const settings = await loadSettings().catch(() => DEFAULT_SETTINGS);
      dispatch({
        type: "start",
        now: nowIso(),
        id: crypto.randomUUID(),
        focusMinutes: settings.focusMinutes,
        breakMinutes: settings.breakMinutes,
        link,
      });
    },
    [dispatch],
  );

  const api: TimerApi = {
    state,
    now,
    ready,
    error,
    recordsVersion,
    start,
    pause: () => dispatch({ type: "pause", now: nowIso() }),
    resume: () => dispatch({ type: "resume", now: nowIso() }),
    stop: () => dispatch({ type: "stop", now: nowIso() }),
    resolveInterruption: (choice) => dispatch({ type: "resolveInterruption", now: nowIso(), choice }),
  };

  return (
    <TimerContext.Provider value={api}>
      {children}
      {state.kind === "focusing" && state.interruption && (
        <InterruptionDialog
          lastTickAt={state.session.lastTickAt}
          detectedAt={state.interruption.detectedAt}
          onChoose={api.resolveInterruption}
        />
      )}
    </TimerContext.Provider>
  );
}
