// Fetch cuaca Open-Meteo lewat command Rust `weather_fetch` (D27). Cache terakhir disimpan di
// setting `weather` supaya efek langsung tampil saat app dibuka. Tidak dicatat di fetch_log.
import { invoke } from "@tauri-apps/api/core";
import { getSetting, setSetting } from "@/lib/db";
import { nowIso } from "@/lib/time";
import { loadSettings } from "@/features/settings/queries";
import { forecastParams, parseForecast, parseGeocode, type Place, type PlaceResult, type WeatherNow } from "./weather";

export interface WeatherCache {
  fetchedAt: string;
  now: WeatherNow;
  place: Place;
}

const CACHE_KEY = "weather";

export function loadWeatherCache(): Promise<WeatherCache | undefined> {
  return getSetting<WeatherCache>(CACHE_KEY);
}

/** Ambil cuaca terbaru untuk lokasi di Settings. null kalau fitur mati. Melempar Error kalau gagal. */
async function run(): Promise<WeatherCache | null> {
  const { weatherEnabled, weatherPlace } = await loadSettings();
  if (!weatherEnabled) return null;
  const body = await invoke<string>("weather_fetch", { endpoint: "forecast", params: forecastParams(weatherPlace) });
  const now = parseForecast(body);
  if (!now) throw new Error("unreadable weather response");
  const cache: WeatherCache = { fetchedAt: nowIso(), now, place: weatherPlace };
  await setSetting(CACHE_KEY, cache);
  return cache;
}

let inflight: Promise<WeatherCache | null> | null = null;

export function runWeatherFetch(): Promise<WeatherCache | null> {
  inflight ??= run().finally(() => {
    inflight = null;
  });
  return inflight;
}

export async function searchPlaces(query: string): Promise<PlaceResult[]> {
  const body = await invoke<string>("weather_fetch", {
    endpoint: "geocode",
    params: { name: query.trim(), count: "5", language: "en", format: "json" },
  });
  return parseGeocode(body);
}
