// Logika karakter Kala (D21). Murni: semua input termasuk `now` dari parameter.
import type { TaskRow } from "@/lib/db";
import { jakartaDateKey, jakartaHour } from "@/lib/time";
import { isFinished } from "@/features/deadlines/deadlines";
import type { DeadlineListRow } from "@/features/deadlines/queries";
import type { TimerState } from "@/features/timer/machine";
import { remainingMs } from "@/features/timer/machine";

export type KalaMood = "idle" | "focus" | "paused" | "break" | "done" | "goal" | "concern" | "sleep" | "error";

export const KALA_MOODS: KalaMood[] = ["idle", "focus", "paused", "break", "done", "goal", "concern", "sleep", "error"];

const MIN = 60_000;
/** Pose "done" bertahan sebentar setelah sesi fokus tersimpan. */
export const DONE_MS = 10_000;
/** Idle lebih lama dari ini → Kala tidur. */
export const SLEEP_AFTER_MS = 30 * MIN;
/** Jam tidur Kala (WIB): 22.00 sampai sebelum 04.00. Sengaja lebih malam dari periode langit "malam" (18.00). */
const SLEEP_FROM_HOUR = 22;
const SLEEP_UNTIL_HOUR = 4;

export function isSleepHour(now: string): boolean {
  const h = jakartaHour(now);
  return h >= SLEEP_FROM_HOUR || h < SLEEP_UNTIL_HOUR;
}
const URGENT_MS = 24 * 60 * MIN;
const STORM_DAYS = 7;

export interface KalaInput {
  timer: TimerState;
  now: string;
  /** Kapan sesi fokus terakhir tersimpan (recordsVersion naik), null kalau belum ada. */
  lastRecordAt: string | null;
  /** Kapan timer terakhir berubah state / app dibuka. */
  lastActivityAt: string;
  todayMinutes: number;
  goalMinutes: number;
  deadlines: DeadlineListRow[];
  syncFailed: boolean;
}

/** Deadline belum selesai paling dekat yang due-nya ≤ 24 jam lagi (belum lewat). */
export function urgentDeadline(deadlines: DeadlineListRow[], now: string): DeadlineListRow | null {
  const t = Date.parse(now);
  return (
    deadlines
      .filter((d) => !isFinished(d) && Date.parse(d.due_at) >= t && Date.parse(d.due_at) - t <= URGENT_MS)
      .sort((a, b) => a.due_at.localeCompare(b.due_at))[0] ?? null
  );
}

/**
 * Prioritas: timer (fokus/jeda) → selesai sesi → istirahat → sync gagal → deadline ≤ 24 jam →
 * target harian → tidur (22.00–04.00 WIB / idle lama) → idle. Timer menang supaya Kala tidak mengganggu fokus.
 */
export function kalaMood(i: KalaInput): KalaMood {
  const t = Date.parse(i.now);
  if (i.timer.kind === "focusing") return "focus";
  if (i.timer.kind === "paused") return "paused";
  if (i.lastRecordAt && t - Date.parse(i.lastRecordAt) <= DONE_MS) return "done";
  if (i.timer.kind === "break") return "break";
  if (i.syncFailed) return "error";
  if (urgentDeadline(i.deadlines, i.now)) return "concern";
  if (i.goalMinutes > 0 && i.todayMinutes >= i.goalMinutes) return "goal";
  if (isSleepHour(i.now) || t - Date.parse(i.lastActivityAt) > SLEEP_AFTER_MS) return "sleep";
  return "idle";
}

/** Progres sesi fokus 0..1 (null kalau tidak sedang fokus/jeda). */
export function focusProgress(state: TimerState, now: string): number | null {
  if (state.kind !== "focusing" && state.kind !== "paused") return null;
  const planned = state.session.plannedMinutes * MIN;
  return planned > 0 ? Math.min(1, Math.max(0, 1 - remainingMs(state, now) / planned)) : null;
}

export interface LineContext {
  now: string;
  todayMinutes: number;
  goalMinutes: number;
  /** Sisa menit sesi fokus/istirahat. */
  minutesLeft?: number;
  deadline?: { title: string; course: string | null } | null;
}

const LINES: Record<KalaMood, (c: LineContext) => string[]> = {
  idle: (c) => [
    "Siap jaga hari ini. Mulai satu sesi?",
    c.todayMinutes > 0 ? `Udah ${c.todayMinutes} menit fokus hari ini. Lanjut?` : "Satu sesi kecil dulu, nanti makin enteng.",
    "Jam pasir udah siap diputar.",
  ],
  focus: (c) => [
    "Locked in. Gas.",
    c.minutesLeft !== undefined ? `${c.minutesLeft} menit lagi, tahan.` : "Fokus, gua jagain dari distraksi.",
    "Satu hal dulu, sisanya nanti.",
  ],
  paused: () => ["Gua tunggu di sini.", "Jeda sebentar boleh, jangan kelamaan ya.", "Siap lanjut kapan pun."],
  break: () => ["Istirahat dulu, armor juga butuh charge.", "Minum air, regangin badan.", "Lihat jauh sebentar, istirahatin mata."],
  done: () => ["Satu sesi beres!", "Mantap, satu bayangan kalah.", "Sesi selesai. Bangga sama lu."],
  goal: (c) => [`Target ${Math.round(c.goalMinutes / 60)} jam tercapai!`, "Matahari penuh hari ini.", "Target harian beres, sisanya bonus."],
  concern: (c) => {
    const what = c.deadline ? (c.deadline.course ?? c.deadline.title) : "tugas";
    return [`Deadline ${what} kurang dari sehari. Serang sekarang?`, `${what} udah dekat. Cicil dikit yuk.`, "Ada deadline mepet, gua siaga."];
  },
  sleep: () => ["Zzz… bangunin gua kalau mau fokus.", "Udah malam, jangan begadang kelamaan.", "Recharge dulu."],
  error: () => ["Sinyal ke markas putus. Data terakhir masih aman.", "Sync gagal, coba refresh nanti.", "Koneksi kusut, gua coba lagi nanti."],
};

/** Baris penyemangat. Deterministik: berganti tiap menit, `salt` (mis. jumlah klik) memilih baris lain. */
export function kalaLine(mood: KalaMood, ctx: LineContext, salt = 0): string {
  const lines = LINES[mood](ctx);
  const i = (Math.floor(Date.parse(ctx.now) / MIN) + salt) % lines.length;
  return lines[i]!;
}

export interface WorldState {
  /** Bintang = task selesai hari ini (WIB), maksimal 7. */
  stars: number;
  /** 0 = langit bersih, 1 = bayangan deadline sudah di depan mata (≤ 7 hari, makin dekat makin pekat). */
  storm: number;
}

export function worldState(tasks: Pick<TaskRow, "status" | "completed_at">[], deadlines: DeadlineListRow[], now: string): WorldState {
  const today = jakartaDateKey(now);
  const stars = tasks.filter((t) => t.status === "done" && t.completed_at && jakartaDateKey(t.completed_at) === today).length;
  const t = Date.parse(now);
  const next = deadlines
    .filter((d) => !isFinished(d) && Date.parse(d.due_at) >= t)
    .map((d) => (Date.parse(d.due_at) - t) / (24 * 60 * MIN))
    .sort((a, b) => a - b)[0];
  const storm = next === undefined || next > STORM_DAYS ? 0 : Math.round((1 - next / STORM_DAYS) * 100) / 100;
  return { stars: Math.min(stars, 7), storm };
}
