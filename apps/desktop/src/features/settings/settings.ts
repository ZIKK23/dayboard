// Logika murni Settings (tanpa I/O): nilai default, normalisasi, validasi pinned path, urutan.
import type { Place } from "@/lib/sources/weather";

export type AppSettings = {
  focusMinutes: number;
  breakMinutes: number;
  fetchIntervalMinutes: number;
  backupDir: string | null;
  /** Pinned path (file) yang dibuka tombol "Mulai sesi TA". */
  taPinnedId: string | null;
  /** Project untuk sesi TA (opsional). */
  taProjectId: string | null;
  /** Nama panggilan untuk sapaan di Today (opsional). */
  displayName: string | null;
  /** Target fokus harian (menit) untuk cincin progres Today. */
  dailyGoalMinutes: number;
  /** Efek cuaca di latar + chip Today (D27). */
  weatherEnabled: boolean;
  /** Lokasi cuaca, dipilih lewat pencarian kota di Settings. */
  weatherPlace: Place;
};

export const DEFAULT_WEATHER_PLACE: Place = { name: "Bandung", lat: -6.9175, lon: 107.6191 };

export const DEFAULT_SETTINGS: AppSettings = {
  focusMinutes: 45,
  breakMinutes: 15,
  fetchIntervalMinutes: 60,
  backupDir: null,
  taPinnedId: null,
  taProjectId: null,
  displayName: null,
  dailyGoalMinutes: 180,
  weatherEnabled: true,
  weatherPlace: DEFAULT_WEATHER_PLACE,
};

/** Lokasi tersimpan valid kalau nama terisi dan koordinat dalam rentang bumi; selain itu default. */
function normalizePlace(raw: unknown): Place {
  const p = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const name = typeof p.name === "string" ? p.name.trim().slice(0, 60) : "";
  const lat = typeof p.lat === "number" ? p.lat : NaN;
  const lon = typeof p.lon === "number" ? p.lon : NaN;
  if (!name || !(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180)) return DEFAULT_WEATHER_PLACE;
  return { name, lat, lon };
}

export const SETTING_LIMITS = {
  focusMinutes: { min: 1, max: 180 },
  breakMinutes: { min: 1, max: 60 },
  fetchIntervalMinutes: { min: 15, max: 360 },
  dailyGoalMinutes: { min: 30, max: 600 },
} as const;

function clampInt(value: unknown, fallback: number, { min, max }: { min: number; max: number }): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

/** Gabungkan nilai tersimpan (bisa rusak/kurang) dengan default, dan jepit ke batas wajar. */
export function normalizeSettings(raw: unknown): AppSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  return {
    focusMinutes: clampInt(r.focusMinutes, DEFAULT_SETTINGS.focusMinutes, SETTING_LIMITS.focusMinutes),
    breakMinutes: clampInt(r.breakMinutes, DEFAULT_SETTINGS.breakMinutes, SETTING_LIMITS.breakMinutes),
    fetchIntervalMinutes: clampInt(
      r.fetchIntervalMinutes,
      DEFAULT_SETTINGS.fetchIntervalMinutes,
      SETTING_LIMITS.fetchIntervalMinutes,
    ),
    backupDir: str(r.backupDir),
    taPinnedId: str(r.taPinnedId),
    taProjectId: str(r.taProjectId),
    displayName: str(r.displayName)?.slice(0, 40) ?? null,
    dailyGoalMinutes: clampInt(r.dailyGoalMinutes, DEFAULT_SETTINGS.dailyGoalMinutes, SETTING_LIMITS.dailyGoalMinutes),
    weatherEnabled: typeof r.weatherEnabled === "boolean" ? r.weatherEnabled : DEFAULT_SETTINGS.weatherEnabled,
    weatherPlace: normalizePlace(r.weatherPlace),
  };
}

export type PinnedKind = "file" | "folder" | "url";

export type PinnedInput = { label: string; kind: PinnedKind; value: string };

/** Pesan error (bahasa Inggris, tampil di UI) atau null kalau valid. */
export function validatePinned({ label, kind, value }: PinnedInput): string | null {
  if (!label.trim()) return "Label is required.";
  const v = value.trim();
  if (!v) return kind === "url" ? "URL is required." : "Pick a file or folder first.";
  if (kind === "url") {
    try {
      const u = new URL(v);
      if (u.protocol !== "https:" && u.protocol !== "http:") return "URL must start with http:// or https://.";
    } catch {
      return "Invalid URL.";
    }
    return null;
  }
  // Path Windows absolut: C:\... atau \\server\share
  if (!/^[a-zA-Z]:[\\/]/.test(v) && !v.startsWith("\\\\")) return "Path must be absolute, e.g. C:\\Users\\...";
  return null;
}

/**
 * Tukar urutan item dengan tetangganya. `items` sudah terurut menurut sort_order.
 * Mengembalikan dua baris dengan sort_order yang sudah ditukar, atau null di ujung daftar.
 */
export function swapOrder<T extends { id: string; sort_order: number }>(
  items: T[],
  id: string,
  direction: "up" | "down",
): [{ id: string; sort_order: number }, { id: string; sort_order: number }] | null {
  const i = items.findIndex((it) => it.id === id);
  const j = direction === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= items.length) return null;
  return [
    { id: items[i].id, sort_order: items[j].sort_order },
    { id: items[j].id, sort_order: items[i].sort_order },
  ];
}
