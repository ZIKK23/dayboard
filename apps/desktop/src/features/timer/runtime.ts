// Logika murni penghubung state machine dengan DB dan alarm Rust (P1.5).
import type { FocusSessionRow } from "@/lib/db";
import {
  alarmAt,
  focusDurationMs,
  remainingMs,
  transition,
  type FocusRecord,
  type FocusSession,
  type TimerState,
  type TransitionResult,
} from "./machine";

/** Heartbeat last_tick_at ditulis ke DB paling cepat tiap 15 detik (D9). */
export const HEARTBEAT_MS = 15_000;

export function rowToSession(r: FocusSessionRow): FocusSession {
  return {
    id: r.id,
    taskId: r.task_id,
    projectId: r.project_id,
    lmsDeadlineId: r.lms_deadline_id,
    label: r.label,
    plannedMinutes: r.planned_minutes,
    startedAt: r.started_at,
    pausedAt: r.paused_at,
    pausedMs: r.paused_ms,
    lastTickAt: r.last_tick_at,
  };
}

/**
 * Pulihkan state dari sesi aktif di DB (app di-kill / restart), lalu langsung tick
 * supaya gap > 2 menit memunculkan dialog interupsi.
 */
export function recoverState(row: FocusSessionRow | undefined, breakMinutes: number, now: string): TransitionResult {
  if (!row) return { state: { kind: "idle" } };
  const session = rowToSession(row);
  const state: TimerState = session.pausedAt
    ? { kind: "paused", session, breakMinutes }
    : { kind: "focusing", session, breakMinutes, interruption: null };
  return transition(state, { type: "tick", now });
}

export type DbOp =
  | { op: "insert"; session: FocusSession }
  | { op: "update"; session: FocusSession }
  | { op: "close"; record: FocusRecord };

function sessionOf(s: TimerState): FocusSession | null {
  return s.kind === "focusing" || s.kind === "paused" ? s.session : null;
}

/**
 * Tentukan operasi DB untuk satu transisi. `lastWrittenTick` = last_tick_at yang
 * terakhir ditulis; heartbeat murni hanya ditulis kalau sudah lewat HEARTBEAT_MS.
 */
export function persistPlan(
  prev: TimerState,
  result: TransitionResult,
  lastWrittenTick: string | null,
): { ops: DbOp[]; lastWrittenTick: string | null } {
  const ops: DbOp[] = [];
  let written = lastWrittenTick;
  if (result.record) {
    ops.push({ op: "close", record: result.record });
    written = null;
  }
  const before = sessionOf(prev);
  const after = sessionOf(result.state);
  if (after) {
    if (!before || before.id !== after.id) {
      ops.push({ op: "insert", session: after });
      written = after.lastTickAt;
    } else {
      const pauseChanged = before.pausedAt !== after.pausedAt || before.pausedMs !== after.pausedMs;
      const heartbeatDue = !written || Date.parse(after.lastTickAt) - Date.parse(written) >= HEARTBEAT_MS;
      if (pauseChanged || (after.lastTickAt !== before.lastTickAt && heartbeatDue)) {
        ops.push({ op: "update", session: after });
        written = after.lastTickAt;
      }
    }
  }
  return { ops, lastWrittenTick: written };
}

export interface AlarmSpec {
  atMs: number;
  title: string;
  body: string;
}

/** Alarm yang seharusnya terpasang untuk state ini (null = tidak ada alarm). */
export function alarmFor(state: TimerState): AlarmSpec | null {
  const at = alarmAt(state);
  if (!at) return null;
  if (state.kind === "break") {
    return { atMs: Date.parse(at), title: "Break over", body: "Ready for the next focus session." };
  }
  if (state.kind !== "focusing") return null;
  const what = state.session.label ? `"${state.session.label}" ` : "";
  return {
    atMs: Date.parse(at),
    title: "Focus done",
    body: `${state.session.plannedMinutes}-min session ${what}done. Take a ${state.breakMinutes}-min break.`,
  };
}

/** Sisa waktu untuk ditampilkan. Selama dialog interupsi terbuka, waktu ditahan di heartbeat terakhir. */
export function displayRemainingMs(state: TimerState, now: string): number {
  if (state.kind === "focusing" && state.interruption) return remainingMs(state, state.session.lastTickAt);
  return remainingMs(state, now);
}

/** Hitung mundur "MM:SS", atau "H:MM:SS" kalau ≥ 1 jam. Dibulatkan ke atas per detik. */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

/** Sesi selesai yang fokusnya ≥ 1 menit. Sesi tes beberapa detik tidak dihitung sebagai sesi di Stats/Tasks. */
export function isCountable(r: FocusSessionRow): boolean {
  if (!r.ended_at || !r.end_reason) return false;
  return focusDurationMs({ ...rowToSession(r), endedAt: r.ended_at, endReason: r.end_reason }) >= 60_000;
}

/** Jumlah sesi dan total menit fokus dari record yang sudah selesai. */
export function summarize(rows: FocusSessionRow[]): { sessions: number; minutes: number } {
  let total = 0;
  let sessions = 0;
  for (const r of rows) {
    if (!r.ended_at || !r.end_reason) continue;
    sessions++;
    total += focusDurationMs({ ...rowToSession(r), endedAt: r.ended_at, endReason: r.end_reason });
  }
  return { sessions, minutes: Math.round(total / 60_000) };
}
