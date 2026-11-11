// Statistik & tata letak widget Today (logika murni, dites). Semua menerima `now` sebagai parameter.
import type { CalendarEventRow, FocusSessionRow, TaskRow } from "@/lib/db";
import { jakartaDateKey, jakartaDayRange, jakartaWeekStart } from "@/lib/time";
import { summarize } from "@/features/timer/runtime";
import { isFinished } from "@/features/deadlines/deadlines";
import type { DeadlineListRow } from "@/features/deadlines/queries";
import { priorityTasks } from "@/features/tasks/tasks";

const DAY_MS = 24 * 60 * 60_000;
export const DAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

// ---- fokus mingguan ----

export interface FocusDay {
  /** Awal hari WIB (ISO UTC). */
  start: string;
  label: (typeof DAY_SHORT)[number];
  minutes: number;
  isToday: boolean;
  isFuture: boolean;
}

/** Menit fokus per hari Senin–Minggu minggu ini (sesi yang sudah selesai, dikelompokkan per hari mulai). */
export function weeklyFocus(sessions: FocusSessionRow[], now: string): { days: FocusDay[]; totalMinutes: number } {
  const weekStart = Date.parse(jakartaWeekStart(now));
  const todayKey = jakartaDateKey(now);
  const days = DAY_SHORT.map((label, i): FocusDay => {
    const start = new Date(weekStart + i * DAY_MS).toISOString();
    const key = jakartaDateKey(start);
    return {
      start,
      label,
      minutes: summarize(sessions.filter((s) => jakartaDateKey(s.started_at) === key)).minutes,
      isToday: key === todayKey,
      isFuture: key > todayKey,
    };
  });
  return { days, totalMinutes: days.reduce((sum, d) => sum + d.minutes, 0) };
}

/** "6.1 h" / "45 m" untuk angka besar. */
export function formatHours(minutes: number): { value: string; unit: string } {
  if (minutes < 60) return { value: String(minutes), unit: "m" };
  return { value: (minutes / 60).toFixed(1), unit: "h" };
}

// ---- deadline ----

export interface DeadlineBreakdown {
  finished: number;
  week: number;
  later: number;
  overdue: number;
  total: number;
}

/** Pembagian deadline aktif: selesai/dikumpulkan, ≤ 7 hari, lebih jauh, dan lewat (belum selesai). */
export function deadlineBreakdown(rows: DeadlineListRow[], now: string): DeadlineBreakdown {
  const t = Date.parse(now);
  const out = { finished: 0, week: 0, later: 0, overdue: 0, total: rows.length };
  for (const d of rows) {
    const due = Date.parse(d.due_at);
    if (isFinished(d)) out.finished++;
    else if (due < t) out.overdue++;
    else if (due <= t + 7 * DAY_MS) out.week++;
    else out.later++;
  }
  return out;
}

// ---- checklist hari ini ----

export type ChecklistItem =
  | { kind: "deadline"; id: string; title: string; at: string; done: boolean; row: DeadlineListRow }
  | { kind: "task"; id: string; title: string; at: string | null; done: boolean; row: TaskRow };

/**
 * Checklist hari ini: deadline yang due hari ini/besok (termasuk yang sudah selesai), task prioritas,
 * dan task yang diselesaikan hari ini. Belum selesai di atas.
 */
export function todayChecklist<T extends TaskRow>(tasks: T[], deadlines: DeadlineListRow[], now: string) {
  const today = jakartaDayRange(now);
  const tomorrowEnd = jakartaDayRange(now, 1).end;
  const items: ChecklistItem[] = [
    ...deadlines
      .filter((d) => d.due_at >= today.start && d.due_at < tomorrowEnd)
      .sort((a, b) => a.due_at.localeCompare(b.due_at))
      .map((d): ChecklistItem => ({ kind: "deadline", id: d.id, title: d.title, at: d.due_at, done: isFinished(d), row: d })),
    ...priorityTasks(tasks, now).map((t): ChecklistItem => ({ kind: "task", id: t.id, title: t.title, at: t.due_at, done: false, row: t })),
    ...tasks
      .filter((t) => t.status === "done" && t.completed_at !== null && t.completed_at >= today.start && t.completed_at < today.end)
      .map((t): ChecklistItem => ({ kind: "task", id: t.id, title: t.title, at: t.due_at, done: true, row: t })),
  ];
  items.sort((a, b) => Number(a.done) - Number(b.done));
  return { items, done: items.filter((i) => i.done).length, total: items.length };
}

// ---- kalender minggu ----

export const GRID_START_HOUR = 7;
export const GRID_END_HOUR = 21;

export interface GridBlock {
  id: string;
  day: number;
  /** Posisi & tinggi dalam persen tinggi kolom hari. */
  top: number;
  height: number;
  col: number;
  cols: number;
  title: string;
  start: string;
  end: string;
  location: string | null;
}

export interface GridMarker {
  id: string;
  day: number;
  top: number;
  title: string;
  at: string;
  done: boolean;
}

export interface WeekGrid {
  blocks: GridBlock[];
  markers: GridMarker[];
  /** Event seharian per hari (0 = hari pertama grid). */
  allDay: CalendarEventRow[][];
}

/** Persen posisi waktu `t` dalam jendela jam tampilan hari `dayStartMs`, dijepit 0–100. */
export function gridPct(t: number, dayStartMs: number): number {
  const from = dayStartMs + GRID_START_HOUR * 3_600_000;
  const span = (GRID_END_HOUR - GRID_START_HOUR) * 3_600_000;
  return Math.min(100, Math.max(0, ((t - from) / span) * 100));
}

/** Tata letak grid jam Senin–Minggu: blok kuliah (overlap berdampingan) dan penanda deadline. */
export function weekGridLayout(events: CalendarEventRow[], deadlines: DeadlineListRow[], weekStart: string): WeekGrid {
  return gridLayout(events, deadlines, weekStart, 7);
}

/** Tata letak grid jam untuk `days` hari mulai `start` (awal hari WIB). Dipakai Today dan Calendar. */
export function gridLayout(events: CalendarEventRow[], deadlines: DeadlineListRow[], start: string, days: number): WeekGrid {
  const ws = Date.parse(start);
  const blocks: GridBlock[] = [];
  const markers: GridMarker[] = [];
  const allDay: CalendarEventRow[][] = Array.from({ length: days }, () => []);

  for (let day = 0; day < days; day++) {
    const dayStart = ws + day * DAY_MS;
    const dayEnd = dayStart + DAY_MS;
    const inDay = events
      .filter((e) => Date.parse(e.start_at) < dayEnd && Date.parse(e.end_at) > dayStart)
      .sort((a, b) => a.start_at.localeCompare(b.start_at) || b.end_at.localeCompare(a.end_at));

    allDay[day] = inDay.filter((e) => e.all_day === 1);

    // Susun overlap per klaster: tiap event dapat kolom pertama yang sudah kosong.
    let cluster: GridBlock[] = [];
    let clusterEnd = -Infinity;
    const colEnds: number[] = [];
    const flush = () => {
      const cols = Math.max(1, ...cluster.map((b) => b.col + 1));
      for (const b of cluster) b.cols = cols;
      cluster = [];
      colEnds.length = 0;
    };
    for (const e of inDay) {
      if (e.all_day === 1) continue;
      const s = Math.max(Date.parse(e.start_at), dayStart);
      const en = Math.min(Date.parse(e.end_at), dayEnd);
      const top = gridPct(s, dayStart);
      const bottom = gridPct(en, dayStart);
      // Di luar jendela jam tampilan (mis. 23:00) tidak digambar.
      if (en <= dayStart + GRID_START_HOUR * 3_600_000 || s >= dayStart + GRID_END_HOUR * 3_600_000) continue;
      if (s >= clusterEnd) flush();
      let col = colEnds.findIndex((end) => end <= s);
      if (col === -1) col = colEnds.length;
      colEnds[col] = en;
      clusterEnd = Math.max(clusterEnd, en);
      const block: GridBlock = {
        id: `${e.id}-${day}`,
        day,
        top,
        height: Math.max(bottom - top, 4),
        col,
        cols: 1,
        title: e.title,
        start: e.start_at,
        end: e.end_at,
        location: e.location,
      };
      cluster.push(block);
      blocks.push(block);
    }
    flush();

    for (const d of deadlines) {
      const t = Date.parse(d.due_at);
      if (t >= dayStart && t < dayEnd) {
        markers.push({ id: d.id, day, top: gridPct(t, dayStart), title: d.title, at: d.due_at, done: isFinished(d) });
      }
    }
  }
  return { blocks, markers, allDay };
}
