import { describe, expect, it } from "vitest";
import { conditionLabel, forecastParams, isFresh, parseForecast, parseGeocode, weatherCondition, type WeatherNow } from "./weather";

const w = (code: number, over: Partial<WeatherNow> = {}): WeatherNow => ({ code, isDay: true, tempC: 27, apparentC: 29, ...over });

describe("parseForecast", () => {
  it("membaca bagian current", () => {
    const json = JSON.stringify({ current: { weather_code: 63, is_day: 1, temperature_2m: 23.4, apparent_temperature: 25.1 } });
    expect(parseForecast(json)).toEqual({ code: 63, isDay: true, tempC: 23.4, apparentC: 25.1 });
  });
  it("apparent kosong → pakai suhu biasa; is_day 0 → malam", () => {
    const json = JSON.stringify({ current: { weather_code: 0, is_day: 0, temperature_2m: 20 } });
    expect(parseForecast(json)).toEqual({ code: 0, isDay: false, tempC: 20, apparentC: 20 });
  });
  it("respons rusak → null", () => {
    expect(parseForecast("bukan json")).toBeNull();
    expect(parseForecast("{}")).toBeNull();
    expect(parseForecast(JSON.stringify({ current: { weather_code: "x", temperature_2m: 20 } }))).toBeNull();
    expect(parseForecast("null")).toBeNull();
  });
});

describe("weatherCondition", () => {
  it("kode WMO → kondisi", () => {
    expect(weatherCondition(w(0))).toBe("clear");
    expect(weatherCondition(w(1))).toBe("clear");
    expect(weatherCondition(w(2))).toBe("cloudy");
    expect(weatherCondition(w(3))).toBe("cloudy");
    expect(weatherCondition(w(45))).toBe("fog");
    expect(weatherCondition(w(53))).toBe("drizzle");
    expect(weatherCondition(w(61))).toBe("rain");
    expect(weatherCondition(w(81))).toBe("rain");
    expect(weatherCondition(w(95))).toBe("storm");
    expect(weatherCondition(w(99))).toBe("storm");
  });
  it("panas hanya saat siang cerah dengan suhu terasa ≥ 32", () => {
    expect(weatherCondition(w(0, { apparentC: 32 }))).toBe("hot");
    expect(weatherCondition(w(1, { apparentC: 35 }))).toBe("hot");
    expect(weatherCondition(w(0, { apparentC: 31.9 }))).toBe("clear");
    expect(weatherCondition(w(0, { apparentC: 35, isDay: false }))).toBe("clear");
    expect(weatherCondition(w(3, { apparentC: 35 }))).toBe("cloudy");
  });
  it("label Inggris", () => {
    expect(conditionLabel("storm")).toBe("Thunderstorm");
    expect(conditionLabel("fog")).toBe("Foggy");
  });
});

describe("parseGeocode", () => {
  it("ambil maks 5 hasil dengan detail provinsi + negara", () => {
    const results = Array.from({ length: 7 }, (_, i) => ({ name: `Kota${i}`, latitude: -6 - i, longitude: 107, admin1: "Jawa Barat", country: "Indonesia" }));
    const out = parseGeocode(JSON.stringify({ results }));
    expect(out).toHaveLength(5);
    expect(out[0]).toEqual({ name: "Kota0", lat: -6, lon: 107, detail: "Jawa Barat, Indonesia" });
  });
  it("tanpa hasil / item rusak dibuang", () => {
    expect(parseGeocode("{}")).toEqual([]);
    expect(parseGeocode("x")).toEqual([]);
    expect(parseGeocode(JSON.stringify({ results: [{ name: "A" }, { name: "B", latitude: 1, longitude: 2 }] }))).toEqual([
      { name: "B", lat: 1, lon: 2, detail: "" },
    ]);
  });
});

describe("isFresh / forecastParams", () => {
  it("segar sampai 2 jam", () => {
    expect(isFresh("2026-11-11T00:00:00.000Z", "2026-11-11T02:00:00.000Z")).toBe(true);
    expect(isFresh("2026-11-11T00:00:00.000Z", "2026-11-11T02:00:01.000Z")).toBe(false);
    expect(isFresh("rusak", "2026-11-11T00:00:00.000Z")).toBe(false);
  });
  it("koordinat 4 desimal", () => {
    expect(forecastParams({ name: "Bandung", lat: -6.917464, lon: 107.619123 })).toMatchObject({ latitude: "-6.9175", longitude: "107.6191" });
  });
});
