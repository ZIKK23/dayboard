// Logika tampilan deadline (murni). Urgensi ada di @dayboard/shared.
import type { DeadlineListRow } from "./queries";

/** Baru masuk dan belum pernah dilihat. */
export const isNew = (d: DeadlineListRow) => d.seen_at === null && d.previous_due_at === null;
/** Due berubah sejak terakhir dilihat. */
export const isChanged = (d: DeadlineListRow) => d.seen_at === null && d.previous_due_at !== null;
export const isFinished = (d: DeadlineListRow) => d.done_at !== null || d.submitted === 1;

/** Filter default: sembunyikan yang selesai/dikumpulkan dan yang sudah lewat. */
export function filterDeadlines(rows: DeadlineListRow[], now: string, showAll: boolean): DeadlineListRow[] {
  if (showAll) return rows;
  return rows.filter((d) => !isFinished(d) && Date.parse(d.due_at) >= Date.parse(now));
}

export interface CourseGroup {
  key: string;
  label: string;
  items: DeadlineListRow[];
}

/** Kelompokkan per matkul (nama alias → kode → "Tanpa matkul"); grup diurutkan dari due terdekat. */
export function groupByCourse(rows: DeadlineListRow[]): CourseGroup[] {
  const sorted = [...rows].sort((a, b) => a.due_at.localeCompare(b.due_at));
  const groups = new Map<string, CourseGroup>();
  for (const d of sorted) {
    const key = d.course_code ?? "";
    let g = groups.get(key);
    if (!g) {
      g = { key, label: d.course_name ?? d.course_code ?? "Tanpa matkul", items: [] };
      groups.set(key, g);
    }
    g.items.push(d);
  }
  return [...groups.values()];
}

/** Untuk Today: belum selesai, belum lewat, due ≤ `days` hari ke depan, urut due terdekat. */
export function upcomingDeadlines(rows: DeadlineListRow[], now: string, days = 7): DeadlineListRow[] {
  const limit = Date.parse(now) + days * 24 * 60 * 60_000;
  return filterDeadlines(rows, now, false)
    .filter((d) => Date.parse(d.due_at) <= limit)
    .sort((a, b) => a.due_at.localeCompare(b.due_at));
}
