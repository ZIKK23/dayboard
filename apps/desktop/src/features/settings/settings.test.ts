import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, normalizeSettings, swapOrder, validatePinned } from "./settings";

describe("normalizeSettings", () => {
  it("nilai kosong/rusak → default", () => {
    expect(normalizeSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings("x")).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings({ focusMinutes: "abc" }).focusMinutes).toBe(45);
  });
  it("menjepit ke batas dan membulatkan", () => {
    expect(normalizeSettings({ focusMinutes: 0, breakMinutes: 999, fetchIntervalMinutes: 30.6 })).toMatchObject({
      focusMinutes: 1,
      breakMinutes: 60,
      fetchIntervalMinutes: 31,
    });
  });
  it("menerima angka dari input teks", () => {
    expect(normalizeSettings({ focusMinutes: "50" }).focusMinutes).toBe(50);
  });
  it("backupDir kosong → null, spasi dipangkas", () => {
    expect(normalizeSettings({ backupDir: "   " }).backupDir).toBeNull();
    expect(normalizeSettings({ backupDir: " D:\\Backup " }).backupDir).toBe("D:\\Backup");
  });
});

describe("validatePinned", () => {
  it("label wajib", () => {
    expect(validatePinned({ label: " ", kind: "url", value: "https://a.b" })).toMatch(/Label/);
  });
  it("URL harus http(s)", () => {
    expect(validatePinned({ label: "Drive", kind: "url", value: "https://drive.google.com/x" })).toBeNull();
    expect(validatePinned({ label: "x", kind: "url", value: "file:///C:/a" })).toMatch(/http/);
    expect(validatePinned({ label: "x", kind: "url", value: "bukan url" })).toMatch(/Invalid/);
  });
  it("file/folder harus path absolut Windows", () => {
    expect(validatePinned({ label: "TA", kind: "folder", value: "C:\\Users\\me\\TA" })).toBeNull();
    expect(validatePinned({ label: "TA", kind: "file", value: "\\\\server\\share\\a.docx" })).toBeNull();
    expect(validatePinned({ label: "TA", kind: "file", value: "relatif\\a.docx" })).toMatch(/absolute/);
    expect(validatePinned({ label: "TA", kind: "folder", value: "" })).toMatch(/Pick/);
  });
});

describe("swapOrder", () => {
  const items = [
    { id: "a", sort_order: 1 },
    { id: "b", sort_order: 4 },
    { id: "c", sort_order: 7 },
  ];
  it("naik: tukar dengan item sebelumnya", () => {
    expect(swapOrder(items, "b", "up")).toEqual([
      { id: "b", sort_order: 1 },
      { id: "a", sort_order: 4 },
    ]);
  });
  it("turun: tukar dengan item berikutnya", () => {
    expect(swapOrder(items, "b", "down")).toEqual([
      { id: "b", sort_order: 7 },
      { id: "c", sort_order: 4 },
    ]);
  });
  it("di ujung atau id tidak ada → null", () => {
    expect(swapOrder(items, "a", "up")).toBeNull();
    expect(swapOrder(items, "c", "down")).toBeNull();
    expect(swapOrder(items, "z", "up")).toBeNull();
  });
});

describe("normalizeSettings: sesi TA", () => {
  it("id kosong → null, id terisi dipertahankan", () => {
    expect(normalizeSettings({ taPinnedId: "" }).taPinnedId).toBeNull();
    expect(normalizeSettings({ taPinnedId: "p1", taProjectId: "j1" })).toMatchObject({ taPinnedId: "p1", taProjectId: "j1" });
  });
});

describe("normalizeSettings: cuaca", () => {
  it("default aktif di Bandung", () => {
    expect(normalizeSettings(undefined)).toMatchObject({ weatherEnabled: true, weatherPlace: { name: "Bandung" } });
    expect(normalizeSettings({ weatherEnabled: false }).weatherEnabled).toBe(false);
    expect(normalizeSettings({ weatherEnabled: "no" }).weatherEnabled).toBe(true);
  });
  it("lokasi valid dipertahankan, yang rusak → default", () => {
    expect(normalizeSettings({ weatherPlace: { name: " Jakarta ", lat: -6.2, lon: 106.8 } }).weatherPlace).toEqual({ name: "Jakarta", lat: -6.2, lon: 106.8 });
    expect(normalizeSettings({ weatherPlace: { name: "X", lat: 100, lon: 0 } }).weatherPlace.name).toBe("Bandung");
    expect(normalizeSettings({ weatherPlace: { name: "", lat: 0, lon: 0 } }).weatherPlace.name).toBe("Bandung");
    expect(normalizeSettings({ weatherPlace: { name: "X", lat: "1", lon: 0 } }).weatherPlace.name).toBe("Bandung");
  });
});

describe("normalizeSettings: nama & target harian", () => {
  it("default dan batas", () => {
    expect(normalizeSettings(undefined)).toMatchObject({ displayName: null, dailyGoalMinutes: 180 });
    expect(normalizeSettings({ dailyGoalMinutes: 5 }).dailyGoalMinutes).toBe(30);
    expect(normalizeSettings({ dailyGoalMinutes: "240" }).dailyGoalMinutes).toBe(240);
    expect(normalizeSettings({ displayName: "  Hilmi " }).displayName).toBe("Hilmi");
  });
});
