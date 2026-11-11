// Semua waktu disimpan sebagai ISO-8601 UTC (D12) dan ditampilkan dalam Asia/Jakarta.
// Komponen tidak boleh memformat tanggal sendiri — selalu lewat modul ini.

export const TIME_ZONE = "Asia/Jakarta";
// WIB = UTC+7 tetap (Indonesia tidak memakai DST), jadi offset boleh konstan.
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Waktu sekarang (atau `now`) sebagai ISO UTC, mis. "2026-11-08T03:00:00.000Z". */
export function nowIso(now: Date = new Date()): string {
  return now.toISOString();
}

/** Kunci tanggal WIB "YYYY-MM-DD" dari ISO UTC. Dipakai untuk grup per hari. */
export function jakartaDateKey(iso: string): string {
  return new Date(Date.parse(iso) + WIB_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * Rentang satu hari WIB dalam ISO UTC: [start, end).
 * `offsetDays` = 0 untuk hari ini, 1 untuk besok, -1 untuk kemarin.
 * Contoh: hari WIB 2026-11-09 → start "2026-11-08T17:00:00.000Z".
 */
export function jakartaDayRange(nowIsoValue: string, offsetDays = 0): { start: string; end: string } {
  const key = jakartaDateKey(nowIsoValue);
  const startMs = Date.parse(`${key}T00:00:00.000Z`) - WIB_OFFSET_MS + offsetDays * DAY_MS;
  return { start: new Date(startMs).toISOString(), end: new Date(startMs + DAY_MS).toISOString() };
}

const dateFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: TIME_ZONE,
  weekday: "long",
  day: "numeric",
  month: "short",
  year: "numeric",
});

const timeFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** "Monday, 9 Nov 2026" */
export function formatDate(iso: string): string {
  const parts = Object.fromEntries(dateFmt.formatToParts(new Date(iso)).map((p) => [p.type, p.value]));
  return `${parts.weekday}, ${parts.day} ${parts.month} ${parts.year}`;
}

/** "9 Nov" (WIB), untuk label sumbu grafik. */
export function formatDayMonth(iso: string): string {
  const parts = Object.fromEntries(dateFmt.formatToParts(new Date(iso)).map((p) => [p.type, p.value]));
  return `${parts.day} ${parts.month}`;
}

/** "07:00" (24 jam, WIB) */
export function formatTime(iso: string): string {
  const parts = Object.fromEntries(timeFmt.formatToParts(new Date(iso)).map((p) => [p.type, p.value]));
  return `${parts.hour}:${parts.minute}`;
}

/** "Monday, 9 Nov 2026 07:00" */
export function formatDateTime(iso: string): string {
  return `${formatDate(iso)} ${formatTime(iso)}`;
}

/**
 * Label relatif untuk "update terakhir": "just now", "5 min ago", "3 h ago",
 * "yesterday 21:00", atau tanggal lengkap kalau lebih lama.
 */
export function formatRelative(iso: string, nowIsoValue: string): string {
  const diffMs = Date.parse(nowIsoValue) - Date.parse(iso);
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (jakartaDateKey(iso) === jakartaDateKey(nowIsoValue)) return `${Math.floor(minutes / 60)} h ago`;
  if (jakartaDateKey(iso) === jakartaDateKey(jakartaDayRange(nowIsoValue, -1).start)) {
    return `yesterday ${formatTime(iso)}`;
  }
  return formatDateTime(iso);
}

/** ISO UTC → nilai `<input type="datetime-local">` dalam WIB, mis. "2026-11-09T23:59". */
export function toJakartaInput(iso: string): string {
  return new Date(Date.parse(iso) + WIB_OFFSET_MS).toISOString().slice(0, 16);
}

/** Nilai `datetime-local` (dianggap WIB) → ISO UTC. String kosong/tidak valid → null. */
export function fromJakartaInput(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const ms = Date.parse(`${value}:00.000Z`) - WIB_OFFSET_MS;
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

export type SkyPeriod = "morning" | "afternoon" | "evening" | "night";

/** Jam WIB (0–23) dari ISO UTC. */
export function jakartaHour(iso: string): number {
  return new Date(Date.parse(iso) + WIB_OFFSET_MS).getUTCHours();
}

/** Periode langit WIB: morning 04–10, afternoon 10–15, evening 15–18, night 18–04. */
export function skyPeriod(nowIsoValue: string): SkyPeriod {
  const h = jakartaHour(nowIsoValue);
  if (h >= 4 && h < 10) return "morning";
  if (h >= 10 && h < 15) return "afternoon";
  if (h >= 15 && h < 18) return "evening";
  return "night";
}

// "Good night" dalam bahasa Inggris berarti pamit, jadi periode malam tetap disapa "Good evening".
const GREETING: Record<SkyPeriod, string> = {
  morning: "Good morning",
  afternoon: "Good afternoon",
  evening: "Good evening",
  night: "Good evening",
};

/** "Good morning, Hilmi" atau "Good morning" kalau nama kosong. */
export function greeting(period: SkyPeriod, name: string | null): string {
  return name?.trim() ? `${GREETING[period]}, ${name.trim()}` : GREETING[period];
}

/** Senin 00:00 WIB minggu ini (ISO UTC). */
export function jakartaWeekStart(nowIsoValue: string): string {
  const today = jakartaDayRange(nowIsoValue).start;
  // getUTCDay pada waktu WIB-geser: 0 = Minggu … 6 = Sabtu
  const dow = new Date(Date.parse(nowIsoValue) + WIB_OFFSET_MS).getUTCDay();
  const sinceMonday = (dow + 6) % 7;
  return new Date(Date.parse(today) - sinceMonday * DAY_MS).toISOString();
}
