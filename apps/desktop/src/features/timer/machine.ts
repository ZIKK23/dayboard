// State machine timer fokus 45/15 (logika murni, tanpa I/O).
// Semua waktu berupa string ISO UTC dan `now` selalu dari parameter.
// Sisa waktu dihitung dari timestamp, bukan dari jumlah tick (D9).
// Hanya sesi fokus yang menghasilkan record; break cuma state (D8).

export const INTERRUPTION_GAP_MS = 2 * 60_000;

export interface FocusLink {
  taskId: string | null;
  projectId: string | null;
  lmsDeadlineId: string | null;
  label: string | null;
}

/** Sesi fokus yang sedang berjalan; bentuknya mengikuti tabel focus_sessions. */
export interface FocusSession extends FocusLink {
  id: string;
  plannedMinutes: number;
  startedAt: string;
  pausedAt: string | null;
  pausedMs: number;
  lastTickAt: string;
}

export type EndReason = "completed" | "stopped" | "interrupted_cut" | "interrupted_counted";

/** Sesi fokus yang sudah selesai dan siap disimpan. */
export interface FocusRecord extends FocusSession {
  endedAt: string;
  endReason: EndReason;
}

export type TimerState =
  | { kind: "idle" }
  | {
      kind: "focusing";
      session: FocusSession;
      breakMinutes: number;
      /** Terisi kalau tick mendeteksi gap > 2 menit; menunggu resolveInterruption. */
      interruption: { detectedAt: string } | null;
    }
  | { kind: "paused"; session: FocusSession; breakMinutes: number }
  | { kind: "break"; startedAt: string; plannedMinutes: number };

export type InterruptionChoice = "cut" | "counted" | "resume";

export type TimerAction =
  | {
      type: "start";
      now: string;
      id: string;
      focusMinutes: number;
      breakMinutes: number;
      link?: Partial<FocusLink>;
    }
  | { type: "pause"; now: string }
  | { type: "resume"; now: string }
  | { type: "stop"; now: string }
  | { type: "tick"; now: string }
  | { type: "finish"; now: string }
  | { type: "resolveInterruption"; now: string; choice: InterruptionChoice };

export interface TransitionResult {
  state: TimerState;
  /** Ada kalau transisi ini menutup sebuah sesi fokus. */
  record?: FocusRecord;
}

export const IDLE: TimerState = { kind: "idle" };

const ms = (iso: string) => Date.parse(iso);
const iso = (t: number) => new Date(t).toISOString();

/** Waktu selesai sesi fokus kalau berjalan tanpa pause lagi. */
export function focusEndMs(s: FocusSession): number {
  return ms(s.startedAt) + s.plannedMinutes * 60_000 + s.pausedMs;
}

/** Waktu fokus yang sudah terpakai per `now` (pause tidak dihitung). */
export function elapsedFocusMs(s: FocusSession, now: string): number {
  const until = s.pausedAt ? ms(s.pausedAt) : ms(now);
  return Math.max(0, until - ms(s.startedAt) - s.pausedMs);
}

/** Sisa waktu state saat ini dalam ms (0 untuk idle). */
export function remainingMs(state: TimerState, now: string): number {
  switch (state.kind) {
    case "idle":
      return 0;
    case "break":
      return Math.max(0, ms(state.startedAt) + state.plannedMinutes * 60_000 - ms(now));
    default:
      return Math.max(0, state.session.plannedMinutes * 60_000 - elapsedFocusMs(state.session, now));
  }
}

/** Target alarm (ISO) untuk state yang sedang berjalan, atau null kalau tidak perlu alarm. */
export function alarmAt(state: TimerState): string | null {
  if (state.kind === "focusing" && !state.interruption) return iso(focusEndMs(state.session));
  if (state.kind === "break") return iso(ms(state.startedAt) + state.plannedMinutes * 60_000);
  return null;
}

/** Durasi fokus aktual record = ended_at − started_at − paused_ms. */
export function focusDurationMs(r: FocusRecord): number {
  return Math.max(0, ms(r.endedAt) - ms(r.startedAt) - r.pausedMs);
}

function close(session: FocusSession, endedAt: string, endReason: EndReason): FocusRecord {
  return { ...session, pausedAt: null, lastTickAt: endedAt, endedAt, endReason };
}

/** Selesaikan fokus tepat di waktu target, lalu masuk break yang mulai di waktu yang sama. */
function complete(session: FocusSession, breakMinutes: number): TransitionResult {
  const end = iso(focusEndMs(session));
  return {
    state: { kind: "break", startedAt: end, plannedMinutes: breakMinutes },
    record: close(session, end, "completed"),
  };
}

export function transition(state: TimerState, action: TimerAction): TransitionResult {
  const same = { state };
  const now = action.now;

  // Selama dialog interupsi terbuka, hanya pilihan user yang diproses.
  if (state.kind === "focusing" && state.interruption && action.type !== "resolveInterruption") return same;

  switch (action.type) {
    case "start": {
      if (state.kind !== "idle" && state.kind !== "break") return same;
      const link = action.link ?? {};
      return {
        state: {
          kind: "focusing",
          breakMinutes: action.breakMinutes,
          interruption: null,
          session: {
            id: action.id,
            taskId: link.taskId ?? null,
            projectId: link.projectId ?? null,
            lmsDeadlineId: link.lmsDeadlineId ?? null,
            label: link.label?.trim() || null,
            plannedMinutes: action.focusMinutes,
            startedAt: now,
            pausedAt: null,
            pausedMs: 0,
            lastTickAt: now,
          },
        },
      };
    }

    case "pause":
      if (state.kind !== "focusing") return same;
      return {
        state: { kind: "paused", breakMinutes: state.breakMinutes, session: { ...state.session, pausedAt: now, lastTickAt: now } },
      };

    case "resume": {
      if (state.kind !== "paused" || !state.session.pausedAt) return same;
      const s = state.session;
      return {
        state: {
          kind: "focusing",
          breakMinutes: state.breakMinutes,
          interruption: null,
          session: { ...s, pausedAt: null, pausedMs: s.pausedMs + Math.max(0, ms(now) - ms(s.pausedAt!)), lastTickAt: now },
        },
      };
    }

    case "stop": {
      if (state.kind === "break") return { state: IDLE };
      if (state.kind !== "focusing" && state.kind !== "paused") return same;
      const s = state.session;
      // Pause yang sedang berjalan ikut masuk paused_ms supaya durasi aktual benar.
      const pausedMs = s.pausedAt ? s.pausedMs + Math.max(0, ms(now) - ms(s.pausedAt)) : s.pausedMs;
      const session = { ...s, pausedMs };
      // Kalau stop telat (target sudah lewat), anggap selesai normal.
      if (ms(now) >= focusEndMs(session)) return { state: IDLE, record: close(session, iso(focusEndMs(session)), "completed") };
      return { state: IDLE, record: close(session, now, "stopped") };
    }

    case "tick":
    case "finish": {
      // finish = alarm berbunyi; diabaikan kalau target belum tercapai.
      if (state.kind === "break") return ms(now) >= ms(alarmAt(state)!) ? { state: IDLE } : same;
      if (state.kind === "paused") {
        return action.type === "tick" ? { state: { ...state, session: { ...state.session, lastTickAt: now } } } : same;
      }
      if (state.kind !== "focusing") return same;
      // Gap heartbeat > 2 menit = laptop sleep / app mati; user yang memutuskan (D9).
      // Dicek juga untuk finish, karena alarm Rust bisa berbunyi duluan saat laptop bangun.
      if (ms(now) - ms(state.session.lastTickAt) > INTERRUPTION_GAP_MS) {
        return { state: { ...state, interruption: { detectedAt: now } } };
      }
      if (ms(now) >= focusEndMs(state.session)) return complete(state.session, state.breakMinutes);
      if (action.type === "finish") return same;
      return { state: { ...state, session: { ...state.session, lastTickAt: now } } };
    }

    case "resolveInterruption": {
      if (state.kind !== "focusing" || !state.interruption) return same;
      const s = state.session;
      const detectedAt = state.interruption.detectedAt;
      switch (action.choice) {
        case "cut":
          // Potong di heartbeat terakhir: waktu selama gap tidak dihitung.
          return { state: IDLE, record: close(s, s.lastTickAt, "interrupted_cut") };
        case "counted": {
          // Hitung gap sebagai fokus, tapi tidak melebihi durasi rencana.
          const end = Math.min(ms(detectedAt), focusEndMs(s));
          return { state: IDLE, record: close(s, iso(end), "interrupted_counted") };
        }
        case "resume": {
          // Lanjutkan sisa: gap diperlakukan seperti pause.
          const gap = Math.max(0, ms(now) - ms(s.lastTickAt));
          return {
            state: { ...state, interruption: null, session: { ...s, pausedMs: s.pausedMs + gap, lastTickAt: now } },
          };
        }
      }
    }
  }
}
