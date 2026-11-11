// Statistik fokus (Phase 3): total per hari/minggu, rincian per project/matkul, dan streak. Logika murni, dites.
import type { FocusSessionRow } from "@/lib/db";
import { formatDayMonth, jakartaDateKey, jakartaDayRange, jakartaWeekStart } from "@/lib/time";
import { isCountable, summarize } from "@/features/timer/runtime";
import { DAY_SHORT } from "@/features/today/stats";

const DAY_MS = 24 * 60 * 60_000;

export type StatsRange = "7d" | "30d" | "12w";
export const RANGE_LABEL: Record<StatsRange, string> = { "7d": "7 days", "30d": "30 days", "12w": "12 weeks" };

/** Sesi + nama project/matkul hasil join (lihat queries.ts). */
export type StatSession = FocusSessionRow & { project_name: string | null; course_name: string | null };

export interface Bucket {
  start: string;
  end: string;
  label: string;
  /** Hari ini / minggu ini. */
  isCurrent: boolean;
  minutes: number;
}

/** Ember waktu yang berakhir di hari/minggu ini: 7 atau 30 hari, atau 12 minggu Senin–Minggu. */
export function rangeBuckets(now: string, range: StatsRange): Omit<Bucket, "minutes">[] {
  if (range === "12w") {
    const thisWeek = Date.parse(jakartaWeekStart(now));
    return Array.from({ length: 12 }, (_, i) => {
      const start = thisWeek - (11 - i) * 7 * DAY_MS;
      const iso = new Date(start).toISOString();
      return { start: iso, end: new Date(start + 7 * DAY_MS).toISOString(), label: formatDayMonth(iso), isCurrent: i === 11 };
    });
  }
  const days = range === "7d" ? 7 : 30;
  return Array.from({ length: days }, (_, i) => {
    const { start, end } = jakartaDayRange(now, i - (days - 1));
    const key = jakartaDateKey(start);
    const dow = (new Date(`${key}T00:00:00Z`).getUTCDay() + 6) % 7;
    return { start, end, label: range === "7d" ? DAY_SHORT[dow] : String(Number(key.slice(8))), isCurrent: i === days - 1 };
  });
}

/** Menit fokus per ember (sesi dihitung di ember tempat ia dimulai). */
export function bucketTotals(sessions: FocusSessionRow[], buckets: Omit<Bucket, "minutes">[]): Bucket[] {
  return buckets.map((b) => ({
    ...b,
    minutes: summarize(sessions.filter((s) => s.started_at >= b.start && s.started_at < b.end)).minutes,
  }));
}

export interface Share {
  label: string;
  minutes: number;
  sessions: number;
}

/** Rincian menit per project atau per matkul, terbesar dulu. Sesi tanpa keterkaitan masuk "Other". */
export function breakdown(sessions: StatSession[], by: "project" | "course"): Share[] {
  const groups = new Map<string, StatSession[]>();
  for (const s of sessions) {
    if (!isCountable(s)) continue;
    const key = (by === "project" ? s.project_name : s.course_name) ?? "Other";
    groups.set(key, [...(groups.get(key) ?? []), s]);
  }
  return [...groups]
    .map(([label, list]) => ({ label, ...summarize(list) }))
    .filter((x) => x.sessions > 0)
    .sort((a, b) => b.minutes - a.minutes || Number(a.label === "Other") - Number(b.label === "Other") || a.label.localeCompare(b.label));
}

const dayNumber = (key: string) => Math.round(Date.parse(`${key}T00:00:00Z`) / DAY_MS);

/**
 * Streak hari (WIB) dengan minimal 1 sesi fokus selesai (≥ 1 menit). Hari ini yang belum ada sesinya
 * tidak memutus streak: hitungan sekarang dimulai dari kemarin.
 */
export function streak(sessions: FocusSessionRow[], now: string): { current: number; best: number } {
  const days = new Set(sessions.filter(isCountable).map((s) => dayNumber(jakartaDateKey(s.started_at))));
  const today = dayNumber(jakartaDateKey(now));
  let cursor = days.has(today) ? today : today - 1;
  let current = 0;
  while (days.has(cursor)) {
    current++;
    cursor--;
  }
  let best = 0;
  let run = 0;
  let prev = Number.NaN;
  for (const d of [...days].sort((a, b) => a - b)) {
    run = d === prev + 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return { current, best };
}

/** Jumlah hari yang sudah berjalan di rentang (untuk rata-rata per hari). */
export function elapsedDays(buckets: Omit<Bucket, "minutes">[], range: StatsRange, now: string): number {
  if (range !== "12w") return buckets.length;
  const first = Date.parse(buckets[0].start);
  return Math.max(1, Math.round((Date.parse(jakartaDayRange(now).end) - first) / DAY_MS));
}
