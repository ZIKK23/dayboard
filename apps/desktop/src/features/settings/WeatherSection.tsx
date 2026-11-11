import { useEffect, useState } from "react";
import { CloudSun, MapPin, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useWeather } from "@/components/WeatherProvider";
import { formatRelative, nowIso } from "@/lib/time";
import { WEATHER_CONDITIONS, conditionLabel, weatherCondition, type Place, type PlaceResult, type WeatherCondition } from "@/lib/sources/weather";
import { searchPlaces } from "@/lib/sources/weatherFetch";
import { DEFAULT_SETTINGS } from "./settings";
import { loadSettings, saveSettings } from "./queries";
import { Section, StatusText } from "./Section";

export function WeatherSection() {
  const { weather, refresh, preview, setPreview } = useWeather();
  const [enabled, setEnabled] = useState(DEFAULT_SETTINGS.weatherEnabled);
  const [place, setPlace] = useState<Place>(DEFAULT_SETTINGS.weatherPlace);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PlaceResult[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    loadSettings()
      .then((s) => {
        setEnabled(s.weatherEnabled);
        setPlace(s.weatherPlace);
      })
      .catch((e) => setStatus({ ok: false, text: String(e) }));
  }, []);

  // Baca ulang dulu supaya setting dari section lain tidak tertimpa.
  async function save(patch: { weatherEnabled?: boolean; weatherPlace?: Place }) {
    try {
      const latest = await loadSettings();
      await saveSettings({ ...latest, ...patch });
      setStatus({ ok: true, text: "Saved." });
      refresh();
    } catch (e) {
      setStatus({ ok: false, text: String(e) });
    }
  }

  async function search() {
    if (query.trim().length < 2) return;
    setSearching(true);
    try {
      setResults(await searchPlaces(query));
    } catch (e) {
      setResults(null);
      setStatus({ ok: false, text: `City search failed: ${String(e)}` });
    } finally {
      setSearching(false);
    }
  }

  function pick(r: PlaceResult) {
    const next = { name: r.name, lat: r.lat, lon: r.lon };
    setPlace(next);
    setResults(null);
    setQuery("");
    void save({ weatherPlace: next });
  }

  return (
    <Section title="Weather" icon={CloudSun} tone="sky" index={2} description="Live weather effects on the background (Open-Meteo, no account needed).">
      <div className="space-y-3">
        <label className="flex w-fit cursor-pointer items-center gap-2 rounded-xl bg-white/50 px-3 py-2 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-sky-600"
            checked={enabled}
            onChange={(e) => {
              setEnabled(e.target.checked);
              void save({ weatherEnabled: e.target.checked });
            }}
          />
          Weather effects
        </label>

        <p className="flex items-center gap-1.5 text-sm">
          <MapPin className="size-4 text-rose-500" /> {place.name}
          <span className="text-xs text-muted-foreground">
            {weather
              ? `· ${Math.round(weather.now.tempC)}° ${conditionLabel(weatherCondition(weather.now))}, updated ${formatRelative(weather.fetchedAt, nowIso())}`
              : enabled
                ? "· no data yet"
                : ""}
          </span>
        </p>

        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void search();
          }}
        >
          <Input placeholder="Search city, e.g. Jakarta" value={query} onChange={(e) => setQuery(e.target.value)} maxLength={60} />
          <Button type="submit" variant="outline" disabled={searching || query.trim().length < 2}>
            <Search /> Search
          </Button>
        </form>
        {results && (
          <ul className="space-y-1">
            {results.length === 0 && <li className="text-sm text-muted-foreground">No city found.</li>}
            {results.map((r) => (
              <li key={`${r.lat},${r.lon}`}>
                <button
                  type="button"
                  onClick={() => pick(r)}
                  className="w-full rounded-xl bg-white/50 px-3 py-2 text-left text-sm transition hover:bg-white"
                >
                  {r.name} <span className="text-xs text-muted-foreground">{r.detail}</span>
                </button>
              </li>
            ))}
          </ul>
        )}

        <label className="flex items-center gap-2 text-sm">
          <span className="text-xs text-muted-foreground">Preview effect (not saved)</span>
          <select
            className="rounded-xl border border-white/80 bg-white/60 px-3 py-1.5 text-sm"
            value={preview ?? ""}
            onChange={(e) => setPreview((e.target.value || null) as WeatherCondition | null)}
          >
            <option value="">Live weather</option>
            {WEATHER_CONDITIONS.map((c) => (
              <option key={c} value={c}>
                {conditionLabel(c)}
              </option>
            ))}
          </select>
        </label>
        <StatusText status={status} />
      </div>
    </Section>
  );
}
