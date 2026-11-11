// Logika murni cuaca Open-Meteo (D27): parse respons, kode WMO → kondisi efek, kesegaran data.

export type WeatherCondition = "clear" | "hot" | "cloudy" | "fog" | "drizzle" | "rain" | "storm";

export const WEATHER_CONDITIONS: WeatherCondition[] = ["clear", "hot", "cloudy", "fog", "drizzle", "rain", "storm"];

export interface WeatherNow {
  /** Kode cuaca WMO dari Open-Meteo. */
  code: number;
  isDay: boolean;
  tempC: number;
  apparentC: number;
}

export interface Place {
  name: string;
  lat: number;
  lon: number;
}

export interface PlaceResult extends Place {
  /** Provinsi/negara untuk membedakan kota bernama sama. */
  detail: string;
}

/** Siang cerah dengan suhu terasa ≥ ini → efek "panas". */
export const HOT_APPARENT_C = 32;
/** Data cuaca lebih tua dari ini tidak dipakai untuk efek. */
export const WEATHER_STALE_MS = 2 * 60 * 60_000;

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Ambil bagian `current` dari respons forecast. null kalau bentuknya tidak sesuai. */
export function parseForecast(json: string): WeatherNow | null {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return null;
  }
  const c = (data as { current?: Record<string, unknown> } | null)?.current;
  if (!c || typeof c !== "object") return null;
  const code = num(c.weather_code);
  const temp = num(c.temperature_2m);
  if (code === null || temp === null) return null;
  return { code, isDay: c.is_day === 1, tempC: temp, apparentC: num(c.apparent_temperature) ?? temp };
}

/** Kode WMO → kondisi efek. Salju/hujan es dianggap hujan (tidak relevan di Indonesia). */
export function weatherCondition(w: WeatherNow): WeatherCondition {
  const c = w.code;
  if (c >= 95) return "storm";
  if ((c >= 61 && c <= 67) || (c >= 71 && c <= 77) || (c >= 80 && c <= 86)) return "rain";
  if (c >= 51 && c <= 57) return "drizzle";
  if (c === 45 || c === 48) return "fog";
  if (c === 2 || c === 3) return "cloudy";
  return w.isDay && w.apparentC >= HOT_APPARENT_C ? "hot" : "clear";
}

const LABEL: Record<WeatherCondition, string> = {
  clear: "Clear",
  hot: "Hot",
  cloudy: "Cloudy",
  fog: "Foggy",
  drizzle: "Drizzle",
  rain: "Rain",
  storm: "Thunderstorm",
};

export function conditionLabel(c: WeatherCondition): string {
  return LABEL[c];
}

/** Hasil pencarian kota (maks 5). Item tanpa koordinat dibuang. */
export function parseGeocode(json: string): PlaceResult[] {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return [];
  }
  const results = (data as { results?: unknown } | null)?.results;
  if (!Array.isArray(results)) return [];
  const out: PlaceResult[] = [];
  for (const r of results as Record<string, unknown>[]) {
    const lat = num(r?.latitude);
    const lon = num(r?.longitude);
    if (typeof r?.name !== "string" || lat === null || lon === null) continue;
    const detail = [r.admin1, r.country].filter((s): s is string => typeof s === "string" && s.length > 0).join(", ");
    out.push({ name: r.name, lat, lon, detail });
    if (out.length === 5) break;
  }
  return out;
}

export function isFresh(fetchedAt: string, now: string): boolean {
  const age = Date.parse(now) - Date.parse(fetchedAt);
  return Number.isFinite(age) && age >= 0 && age <= WEATHER_STALE_MS;
}

/** Parameter query forecast untuk satu lokasi. */
export function forecastParams(p: Place): Record<string, string> {
  return {
    latitude: p.lat.toFixed(4),
    longitude: p.lon.toFixed(4),
    current: "weather_code,is_day,temperature_2m,apparent_temperature",
    timezone: "Asia/Jakarta",
  };
}
