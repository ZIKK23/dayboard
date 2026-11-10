// Urgensi deadline (dipakai desktop dan bot). Logika murni; `now` selalu dari parameter.
// Batas hari dihitung dalam WIB (Asia/Jakarta, UTC+7 tetap, tanpa DST).

const WIB_OFFSET_MS = 7 * 60 * 60_000;
const DAY_MS = 24 * 60 * 60_000;

export type Urgency = "overdue" | "today" | "tomorrow" | "soon" | "week" | "later";

/** Nomor hari kalender WIB (hari sejak epoch). */
export function wibDayNumber(iso: string): number {
  return Math.floor((Date.parse(iso) + WIB_OFFSET_MS) / DAY_MS);
}

/** Selisih hari kalender WIB dari `now` ke `due` (0 = hari ini, 1 = besok). */
export function daysUntil(dueIso: string, nowIso: string): number {
  return wibDayNumber(dueIso) - wibDayNumber(nowIso);
}

/**
 * overdue: due sudah lewat · today: hari ini (WIB) · tomorrow: H-1 ·
 * soon: H-2..H-3 · week: H-4..H-7 · later: lebih jauh.
 */
export function deadlineUrgency(dueIso: string, nowIso: string): Urgency {
  if (Date.parse(dueIso) < Date.parse(nowIso)) return "overdue";
  const d = daysUntil(dueIso, nowIso);
  if (d <= 0) return "today";
  if (d === 1) return "tomorrow";
  if (d <= 3) return "soon";
  if (d <= 7) return "week";
  return "later";
}

/** Label badge singkat (bahasa Inggris, D24); null untuk "later" (tanpa badge). */
export function urgencyLabel(dueIso: string, nowIso: string): string | null {
  switch (deadlineUrgency(dueIso, nowIso)) {
    case "overdue":
      return "Overdue";
    case "today":
      return "Today";
    case "tomorrow":
      return "Tomorrow";
    case "soon":
      return `In ${daysUntil(dueIso, nowIso)} days`;
    case "week":
      return "This week";
    case "later":
      return null;
  }
}
