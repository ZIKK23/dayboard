import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime, formatRelative, formatTime, fromJakartaInput, jakartaDateKey, jakartaDayRange, greeting, jakartaWeekStart, nowIso, skyPeriod, toJakartaInput } from "./time";

describe("nowIso", () => {
  it("mengembalikan ISO UTC dari Date yang diberikan", () => {
    expect(nowIso(new Date(Date.UTC(2026, 10, 8, 3, 0, 0)))).toBe("2026-11-08T03:00:00.000Z");
  });
});

describe("jakartaDateKey", () => {
  it("16:59Z masih hari yang sama di WIB (23:59)", () => {
    expect(jakartaDateKey("2026-11-27T16:59:00Z")).toBe("2026-11-27");
  });
  it("17:00Z sudah ganti hari di WIB (00:00)", () => {
    expect(jakartaDateKey("2026-11-27T17:00:00Z")).toBe("2026-11-28");
  });
});

describe("jakartaDayRange", () => {
  it("hari ini WIB dimulai 17:00Z hari sebelumnya", () => {
    expect(jakartaDayRange("2026-11-09T02:00:00Z")).toEqual({
      start: "2026-11-08T17:00:00.000Z",
      end: "2026-11-09T17:00:00.000Z",
    });
  });
  it("tengah malam WIB (setelah 17:00Z) dihitung hari berikutnya", () => {
    expect(jakartaDayRange("2026-11-08T18:30:00Z").start).toBe("2026-11-08T17:00:00.000Z");
  });
  it("offset hari (besok, kemarin) melintasi batas bulan", () => {
    expect(jakartaDayRange("2026-11-30T10:00:00Z", 1).start).toBe("2026-11-30T17:00:00.000Z");
    expect(jakartaDayRange("2026-12-01T10:00:00Z", -1).start).toBe("2026-11-29T17:00:00.000Z");
  });
});

describe("format (Asia/Jakarta, bahasa Inggris)", () => {
  it("deadline Moodle 16:59Z tampil 23:59 WIB", () => {
    expect(formatTime("2026-11-27T16:59:00Z")).toBe("23:59");
    expect(formatDate("2026-11-27T16:59:00Z")).toBe("Friday, 27 Nov 2026");
  });
  it("kuliah 07:00 WIB = 00:00Z", () => {
    expect(formatDateTime("2026-11-09T00:00:00Z")).toBe("Monday, 9 Nov 2026 07:00");
  });
  it("jam setelah tengah malam WIB tidak tampil 24:xx", () => {
    expect(formatTime("2026-11-08T17:05:00Z")).toBe("00:05");
  });
});

describe("formatRelative", () => {
  const now = "2026-11-09T05:00:00Z"; // Senin 9 Nov 12:00 WIB
  it("di bawah 1 menit", () => {
    expect(formatRelative("2026-11-09T04:59:30Z", now)).toBe("just now");
  });
  it("menit", () => {
    expect(formatRelative("2026-11-09T04:15:00Z", now)).toBe("45 min ago");
  });
  it("jam, masih hari yang sama di WIB", () => {
    expect(formatRelative("2026-11-09T01:30:00Z", now)).toBe("3 h ago");
  });
  it("kemarin (WIB)", () => {
    expect(formatRelative("2026-11-08T14:00:00Z", now)).toBe("yesterday 21:00");
  });
  it("lebih lama → tanggal lengkap", () => {
    expect(formatRelative("2026-11-06T02:00:00Z", now)).toBe("Friday, 6 Nov 2026 09:00");
  });
});

describe("toJakartaInput / fromJakartaInput", () => {
  it("bolak-balik WIB", () => {
    expect(toJakartaInput("2026-11-09T16:59:00.000Z")).toBe("2026-11-09T23:59");
    expect(fromJakartaInput("2026-11-09T23:59")).toBe("2026-11-09T16:59:00.000Z");
  });
  it("kosong / rusak → null", () => {
    expect(fromJakartaInput("")).toBeNull();
    expect(fromJakartaInput("2026-11-09")).toBeNull();
  });
});

describe("skyPeriod / greeting / jakartaWeekStart", () => {
  it("periode berdasarkan jam WIB", () => {
    expect(skyPeriod("2026-11-08T21:00:00.000Z")).toBe("morning"); // 04:00 WIB
    expect(skyPeriod("2026-11-09T02:59:00.000Z")).toBe("morning"); // 09:59
    expect(skyPeriod("2026-11-09T03:00:00.000Z")).toBe("afternoon"); // 10:00
    expect(skyPeriod("2026-11-09T08:00:00.000Z")).toBe("evening"); // 15:00
    expect(skyPeriod("2026-11-09T11:00:00.000Z")).toBe("night"); // 18:00
    expect(skyPeriod("2026-11-08T20:59:00.000Z")).toBe("night"); // 03:59
  });
  it("sapaan dengan dan tanpa nama", () => {
    expect(greeting("afternoon", " Hilmi ")).toBe("Good afternoon, Hilmi");
    expect(greeting("night", null)).toBe("Good evening");
  });
  it("awal minggu = Senin 00:00 WIB", () => {
    // Senin 9 Nov 10:00 WIB
    expect(jakartaWeekStart("2026-11-09T03:00:00.000Z")).toBe("2026-11-08T17:00:00.000Z");
    // Minggu 15 Nov 23:00 WIB → masih minggu yang sama
    expect(jakartaWeekStart("2026-11-15T16:00:00.000Z")).toBe("2026-11-08T17:00:00.000Z");
    // Senin 16 Nov 00:30 WIB → minggu baru
    expect(jakartaWeekStart("2026-11-15T17:30:00.000Z")).toBe("2026-11-15T17:00:00.000Z");
  });
});
