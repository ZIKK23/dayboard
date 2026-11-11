// State cuaca untuk seluruh app (D27): efek latar, chip Today, dan baris Kala membaca dari sini.
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { nowIso } from "@/lib/time";
import { isFresh, weatherCondition, type WeatherCondition } from "@/lib/sources/weather";
import { loadWeatherCache, runWeatherFetch, type WeatherCache } from "@/lib/sources/weatherFetch";
import { loadSettings } from "@/features/settings/queries";

interface WeatherApi {
  /** Data terakhir yang masih segar (≤ 2 jam), null kalau fitur mati / belum ada / basi. */
  weather: WeatherCache | null;
  /** Kondisi efek yang tampil: preview (kalau dipilih di Settings) atau cuaca asli. */
  condition: WeatherCondition | null;
  /** Muat ulang setelah setting cuaca berubah. */
  refresh: () => void;
  preview: WeatherCondition | null;
  setPreview: (c: WeatherCondition | null) => void;
}

const WeatherContext = createContext<WeatherApi | null>(null);

export function useWeather(): WeatherApi {
  const ctx = useContext(WeatherContext);
  if (!ctx) throw new Error("useWeather must be used inside WeatherProvider");
  return ctx;
}

const CHECK_MS = 60_000;
const FETCH_EVERY_MS = 30 * 60_000;
/** Jeda antar pengecekan yang jauh lebih besar dari CHECK_MS = laptop baru bangun dari sleep. */
const WAKE_GAP_MS = 3 * 60_000;

export function WeatherProvider({ children }: { children: ReactNode }) {
  const [cache, setCache] = useState<WeatherCache | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [preview, setPreview] = useState<WeatherCondition | null>(null);
  const [now, setNow] = useState(() => nowIso());
  const lastFetchAt = useRef(0);

  const refresh = useCallback(() => {
    lastFetchAt.current = Date.now();
    void (async () => {
      try {
        const s = await loadSettings();
        setEnabled(s.weatherEnabled);
        if (!s.weatherEnabled) return;
        // Cache lama hanya dipakai kalau lokasinya masih sama dengan setting.
        const old = await loadWeatherCache();
        if (old && old.place.lat === s.weatherPlace.lat && old.place.lon === s.weatherPlace.lon) setCache(old);
        else setCache(null);
        const fresh = await runWeatherFetch();
        if (fresh) setCache(fresh);
      } catch {
        // Offline / API gagal: tetap pakai cache sampai basi. Bukan error yang perlu ditampilkan.
      } finally {
        setNow(nowIso());
      }
    })();
  }, []);

  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    refresh();
  }, [refresh]);

  useEffect(() => {
    let lastCheck = Date.now();
    const id = setInterval(() => {
      const t = Date.now();
      const woke = t - lastCheck > WAKE_GAP_MS;
      lastCheck = t;
      setNow(nowIso());
      if (woke || t - lastFetchAt.current >= FETCH_EVERY_MS) refresh();
    }, CHECK_MS);
    return () => clearInterval(id);
  }, [refresh]);

  const weather = enabled && cache && isFresh(cache.fetchedAt, now) ? cache : null;
  const condition = preview ?? (weather ? weatherCondition(weather.now) : null);

  return (
    <WeatherContext.Provider value={{ weather, condition, refresh, preview, setPreview }}>{children}</WeatherContext.Provider>
  );
}
