// Logika cron bot (port lms-reminder, section 0.4 & 6.1). Murni: `now` dan state selalu dari parameter.
//
// Reminder: yang dikirim hanya threshold TERKECIL yang sudah terlewati, sekali saja; semua threshold
// yang lebih besar ikut ditandai terkirim. Kunci "terkirim" memuat due_at, jadi kalau deadline
// berubah, catatan lama tidak cocok lagi dan reminder otomatis "reset".
import { wibDayNumber } from "./deadlines";
import { escapeHtml, formatDay, formatClock, formatDeadline, formatToday, type TodayInput } from "./format";
import type { SnapshotDeadline } from "./types";

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
const WIB_OFFSET_MS = 7 * HOUR;

/** Urut dari terbesar ke terkecil (sama dengan REMINDERS di lms-reminder). */
export const THRESHOLDS = [
  { key: "7d", label: "7 days", ms: 7 * DAY },
  { key: "3d", label: "3 days", ms: 3 * DAY },
  { key: "1d", label: "1 day", ms: DAY },
  { key: "6h", label: "6 hours", ms: 6 * HOUR },
  { key: "1h", label: "1 hour", ms: HOUR },
] as const;
export type ThresholdKey = (typeof THRESHOLDS)[number]["key"];

/** due_at dinormalisasi ("…:00Z" dan "…:00.000Z" = instan sama → kunci sama). */
export const normalizeDue = (dueAt: string) => new Date(dueAt).toISOString();

/** Kunci baris `reminder_sent`. */
export const sentKey = (uid: string, dueAt: string, threshold: string) => `${uid}|${normalizeDue(dueAt)}|${threshold}`;

export interface DueReminder {
  deadline: SnapshotDeadline;
  /** Threshold terkecil yang sudah terlewati: ini yang dikirim. */
  threshold: (typeof THRESHOLDS)[number];
  /** Semua threshold yang sudah terlewati (ditandai terkirim setelah pesan berhasil). */
  mark: ThresholdKey[];
}

/** Reminder yang perlu dikirim sekarang. Deadline yang sudah lewat tidak dipantau lagi. */
export function dueReminders(deadlines: SnapshotDeadline[], sent: ReadonlySet<string>, now: string): DueReminder[] {
  const t = Date.parse(now);
  const out: DueReminder[] = [];
  for (const d of [...deadlines].sort((a, b) => a.dueAt.localeCompare(b.dueAt))) {
    const left = Date.parse(d.dueAt) - t;
    if (left <= 0) continue;
    const hit = THRESHOLDS.filter((th) => left <= th.ms);
    const smallest = hit[hit.length - 1];
    if (!smallest || sent.has(sentKey(d.uid, d.dueAt, smallest.key))) continue;
    out.push({ deadline: d, threshold: smallest, mark: hit.map((th) => th.key) });
  }
  return out;
}

/** "YYYY-MM-DD" tanggal WIB, untuk meta `brief_sent_date`. */
export function wibDateKey(iso: string): string {
  return new Date(Date.parse(iso) + WIB_OFFSET_MS).toISOString().slice(0, 10);
}

/** Menit sejak 00:00 WIB. */
const wibMinutes = (iso: string) => Math.floor((Date.parse(iso) + WIB_OFFSET_MS - wibDayNumber(iso) * DAY) / 60_000);

export const BRIEF_FROM_MIN = 6 * 60 + 30; // 06:30 WIB
export const BRIEF_UNTIL_MIN = 10 * 60; // lewat 10:00 tanpa brief (mis. Worker sempat gagal) → dilewati hari itu

/** Morning brief dikirim sekali per tanggal WIB, di jendela 06:30–10:00. */
export function shouldSendBrief(lastBriefDate: string | null, now: string): boolean {
  const m = wibMinutes(now);
  return m >= BRIEF_FROM_MIN && m < BRIEF_UNTIL_MIN && lastBriefDate !== wibDateKey(now);
}

export const STALE_AFTER_MS = 3 * DAY;
export const STALE_WARN_EVERY_MS = DAY;

/** Snapshot basi (> 3 hari / belum pernah) dan belum diperingatkan dalam 24 jam terakhir. */
export function shouldWarnStale(pushedAt: string | null, staleWarnedAt: string | null, now: string): boolean {
  const t = Date.parse(now);
  if (pushedAt && t - Date.parse(pushedAt) <= STALE_AFTER_MS) return false;
  return !staleWarnedAt || t - Date.parse(staleWarnedAt) >= STALE_WARN_EVERY_MS;
}

// ---- pesan ----

export function formatReminder(r: DueReminder): string {
  return `⏳ <b>Deadline in less than ${r.threshold.label}</b>\n\n${formatDeadline(r.deadline)}`;
}

export function formatBrief(input: TodayInput): string {
  return `🌅 <b>Good morning!</b>\n\n${formatToday(input)}`;
}

export function formatStale(pushedAt: string | null): string {
  const since = pushedAt ? `${formatDay(pushedAt)} ${formatClock(pushedAt)} WIB` : "(never)";
  return `⚠️ Laptop data hasn't been updated since ${escapeHtml(since)}. Turn on the laptop and open Dayboard.`;
}

export function formatActivated(count: number): string {
  return `✅ Bot active. Watching ${count} deadline${count === 1 ? "" : "s"}.`;
}
