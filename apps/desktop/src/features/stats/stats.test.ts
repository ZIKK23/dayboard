import { describe, expect, it } from "vitest";
import { breakdown, bucketTotals, elapsedDays, rangeBuckets, streak, type StatSession } from "./stats";

// Rabu 11 Nov 2026 10:00 WIB. Awal hari WIB = 10 Nov 17:00Z.
const NOW = "2026-11-11T03:00:00.000Z";
const TODAY = Date.parse("2026-11-10T17:00:00.000Z");
const DAY = 24 * 60 * 60_000;
/** Jam `h` WIB pada hari ke-`d` relatif hari ini. */
const at = (d: number, h = 9) => new Date(TODAY + d * DAY + h * 3_600_000).toISOString();

const session = (started: string, minutes: number, over: Partial<StatSession> = {}): StatSession => ({
  id: crypto.randomUUID(),
  task_id: null,
  project_id: null,
  lms_deadline_id: null,
  label: null,
  planned_minutes: 45,
  started_at: started,
  paused_at: null,
  paused_ms: 0,
  last_tick_at: started,
  ended_at: new Date(Date.parse(started) + minutes * 60_000).toISOString(),
  end_reason: "completed",
  project_name: null,
  course_name: null,
  ...over,
});

describe("rangeBuckets", () => {
  it("7d: 7 hari berakhir hari ini, label hari", () => {
    const b = rangeBuckets(NOW, "7d");
    expect(b).toHaveLength(7);
    expect(b[6]).toMatchObject({ start: at(0, 0), label: "Wed", isCurrent: true });
    expect(b[0].label).toBe("Thu");
  });
  it("30d: label tanggal", () => {
    const b = rangeBuckets(NOW, "30d");
    expect(b).toHaveLength(30);
    expect(b[29].label).toBe("11");
    expect(b[0].start).toBe(at(-29, 0));
  });
  it("12w: minggu Senin, berakhir minggu ini", () => {
    const b = rangeBuckets(NOW, "12w");
    expect(b).toHaveLength(12);
    expect(b[11]).toMatchObject({ start: at(-2, 0), label: "9 Nov", isCurrent: true });
    expect(b[10].label).toBe("2 Nov");
  });
});

describe("bucketTotals", () => {
  it("sesi masuk ember hari mulainya; sesi aktif tidak dihitung", () => {
    const active = { ...session(at(0), 45), ended_at: null, end_reason: null };
    const totals = bucketTotals([session(at(0), 45), session(at(-1, 23), 30), session(at(-8), 60), active], rangeBuckets(NOW, "7d"));
    expect(totals.map((b) => b.minutes)).toEqual([0, 0, 0, 0, 0, 30, 45]);
  });
});

describe("breakdown", () => {
  it("per project/matkul, terbesar dulu, tanpa keterkaitan = Other", () => {
    const rows = [
      session(at(0), 45, { project_name: "TA" }),
      session(at(0), 45, { project_name: "TA", course_name: "Big Data" }),
      session(at(0), 60),
      session(at(0), 20, { project_name: "PPL" }),
    ];
    expect(breakdown(rows, "project")).toEqual([
      { label: "TA", minutes: 90, sessions: 2 },
      { label: "Other", minutes: 60, sessions: 1 },
      { label: "PPL", minutes: 20, sessions: 1 },
    ]);
    expect(breakdown(rows, "course").map((x) => x.label)).toEqual(["Other", "Big Data"]);
  });
});

describe("streak", () => {
  it("hari ini belum fokus tidak memutus streak", () => {
    const rows = [session(at(-1), 45), session(at(-2), 45), session(at(-3), 10)];
    expect(streak(rows, NOW)).toEqual({ current: 3, best: 3 });
  });
  it("hari ini ikut dihitung; streak terbaik di masa lalu", () => {
    const rows = [session(at(0), 45), session(at(-1), 45), ...[-10, -9, -8, -7].map((d) => session(at(d), 45))];
    expect(streak(rows, NOW)).toEqual({ current: 2, best: 4 });
  });
  it("bolong kemarin = streak sekarang 0; dua sesi sehari dihitung 1 hari", () => {
    const rows = [session(at(-2), 45), session(at(-2, 15), 45)];
    expect(streak(rows, NOW)).toEqual({ current: 0, best: 1 });
    expect(streak([], NOW)).toEqual({ current: 0, best: 0 });
  });
  it("sesi tes < 1 menit tidak dihitung", () => {
    expect(streak([session(at(-1), 0.05)], NOW)).toEqual({ current: 0, best: 0 });
    expect(breakdown([session(at(0), 0.05, { project_name: "TA" })], "project")).toEqual([]);
  });
  it("hari pakai zona WIB: 23:30 WIB masih hari itu", () => {
    expect(streak([session(at(-1, 23.5), 20), session(at(0, 0.25), 20)], NOW).current).toBe(2);
  });
});

describe("elapsedDays", () => {
  it("7d/30d = jumlah hari, 12w = hari sampai hari ini", () => {
    expect(elapsedDays(rangeBuckets(NOW, "7d"), "7d", NOW)).toBe(7);
    // 11 minggu penuh + Senin–Rabu
    expect(elapsedDays(rangeBuckets(NOW, "12w"), "12w", NOW)).toBe(80);
  });
});
