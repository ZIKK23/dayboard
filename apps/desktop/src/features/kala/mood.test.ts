import { describe, expect, it } from "vitest";
import type { DeadlineListRow } from "@/features/deadlines/queries";
import type { TimerState } from "@/features/timer/machine";
import { focusProgress, kalaLine, kalaMood, urgentDeadline, worldState, type KalaInput } from "./mood";

// Rabu 11 Nov 2026 10:00 WIB (siang)
const NOW = "2026-11-11T03:00:00.000Z";
const EVENING = "2026-11-11T14:00:00.000Z"; // 21:00 WIB, belum jam tidur
const NIGHT = "2026-11-11T15:00:00.000Z"; // 22:00 WIB
const ago = (ms: number) => new Date(Date.parse(NOW) - ms).toISOString();
const later = (ms: number) => new Date(Date.parse(NOW) + ms).toISOString();
const H = 60 * 60_000;

const session = { id: "s", taskId: null, projectId: null, lmsDeadlineId: null, label: null, plannedMinutes: 45, startedAt: ago(15 * 60_000), pausedAt: null, pausedMs: 0, lastTickAt: NOW };
const focusing = { kind: "focusing", session, breakMinutes: 15, interruption: null } as unknown as TimerState;
const paused = { kind: "paused", session: { ...session, pausedAt: NOW }, breakMinutes: 15 } as unknown as TimerState;
const brk: TimerState = { kind: "break", startedAt: ago(60_000), plannedMinutes: 15 };
const idle: TimerState = { kind: "idle" };

const deadline = (due_at: string, over: Partial<DeadlineListRow> = {}): DeadlineListRow => ({
  id: due_at, source_uid: due_at, course_code: null, title: "Tugas", description: null, due_at, previous_due_at: null, url: null,
  last_modified: null, first_seen_at: NOW, last_seen_at: NOW, removed_at: null, seen_at: NOW, done_at: null, submitted: null,
  course_name: "Basis Data", task_num: null, task_id: null, ...over,
});

const base = (over: Partial<KalaInput> = {}): KalaInput => ({
  timer: idle, now: NOW, lastRecordAt: null, lastActivityAt: ago(60_000), todayMinutes: 0, goalMinutes: 180, deadlines: [], syncFailed: false, ...over,
});

describe("kalaMood", () => {
  it("idle default", () => expect(kalaMood(base())).toBe("idle"));
  it("timer: fokus, jeda, istirahat", () => {
    expect(kalaMood(base({ timer: focusing }))).toBe("focus");
    expect(kalaMood(base({ timer: paused }))).toBe("paused");
    expect(kalaMood(base({ timer: brk }))).toBe("break");
  });
  it("fokus menang atas deadline mepet, sync gagal, dan malam", () => {
    expect(kalaMood(base({ timer: focusing, deadlines: [deadline(later(H))], syncFailed: true, now: NOW }))).toBe("focus");
    expect(kalaMood(base({ timer: focusing, now: NIGHT }))).toBe("focus");
  });
  it("done 10 detik setelah sesi tersimpan, mengalahkan break", () => {
    expect(kalaMood(base({ timer: brk, lastRecordAt: ago(5_000) }))).toBe("done");
    expect(kalaMood(base({ timer: brk, lastRecordAt: ago(11_000) }))).toBe("break");
  });
  it("error → concern → goal → sleep → idle", () => {
    expect(kalaMood(base({ syncFailed: true, deadlines: [deadline(later(H))] }))).toBe("error");
    expect(kalaMood(base({ deadlines: [deadline(later(H))], todayMinutes: 200 }))).toBe("concern");
    expect(kalaMood(base({ todayMinutes: 180 }))).toBe("goal");
    expect(kalaMood(base({ now: NIGHT, lastActivityAt: NIGHT }))).toBe("sleep");
    expect(kalaMood(base({ lastActivityAt: ago(31 * 60_000) }))).toBe("sleep");
  });
  it("jam tidur 22.00–04.00 WIB, bukan dari 18.00", () => {
    expect(kalaMood(base({ now: EVENING, lastActivityAt: EVENING }))).toBe("idle");
    expect(kalaMood(base({ now: "2026-11-11T14:59:00.000Z", lastActivityAt: "2026-11-11T14:59:00.000Z" }))).toBe("idle"); // 21:59
    const t0330 = "2026-11-11T20:30:00.000Z"; // 03:30 WIB
    expect(kalaMood(base({ now: t0330, lastActivityAt: t0330 }))).toBe("sleep");
    const t0400 = "2026-11-11T21:00:00.000Z"; // 04:00 WIB
    expect(kalaMood(base({ now: t0400, lastActivityAt: t0400 }))).toBe("idle");
  });
  it("deadline selesai, lewat, atau > 24 jam tidak bikin concern", () => {
    expect(kalaMood(base({ deadlines: [deadline(later(H), { done_at: NOW })] }))).toBe("idle");
    expect(kalaMood(base({ deadlines: [deadline(ago(H))] }))).toBe("idle");
    expect(kalaMood(base({ deadlines: [deadline(later(25 * H))] }))).toBe("idle");
  });
});

describe("urgentDeadline", () => {
  it("ambil yang paling dekat", () => {
    const a = deadline(later(5 * H));
    const b = deadline(later(2 * H));
    expect(urgentDeadline([a, b], NOW)).toBe(b);
  });
});

describe("focusProgress", () => {
  it("15 dari 45 menit = 1/3; idle/break null", () => {
    expect(focusProgress(focusing, NOW)).toBeCloseTo(1 / 3, 2);
    expect(focusProgress(idle, NOW)).toBeNull();
    expect(focusProgress(brk, NOW)).toBeNull();
  });
});

describe("kalaLine", () => {
  const ctx = { now: NOW, todayMinutes: 30, goalMinutes: 180, minutesLeft: 12, deadline: { title: "Tugas", course: "Basis Data" } };
  it("deterministik untuk now yang sama, salt memilih baris lain", () => {
    expect(kalaLine("focus", ctx)).toBe(kalaLine("focus", ctx));
    expect(kalaLine("focus", ctx, 1)).not.toBe(kalaLine("focus", ctx));
  });
  it("setiap mood punya baris, dan konteks ikut masuk", () => {
    const all = [0, 1, 2].map((s) => kalaLine("concern", ctx, s)).join(" ");
    expect(all).toContain("Basis Data");
    expect([0, 1, 2].map((s) => kalaLine("goal", ctx, s)).join(" ")).toContain("3h goal");
  });
  it("cuaca menambah baris di idle/break saja", () => {
    const lines = (mood: "idle" | "break" | "focus", weather: "rain" | "clear") =>
      [0, 1, 2, 3, 4].map((s) => kalaLine(mood, { ...ctx, weather }, s)).join(" ");
    expect(lines("idle", "rain")).toMatch(/Rain/i);
    expect(lines("break", "rain")).toMatch(/Rain/i);
    expect(lines("focus", "rain")).not.toMatch(/Rain/i);
    expect(lines("idle", "clear")).not.toMatch(/Rain|scorching/i);
  });
});

describe("worldState", () => {
  it("bintang = task selesai hari ini (maks 7)", () => {
    const t = (completed_at: string | null, status: "done" | "todo" = "done") => ({ status, completed_at });
    expect(worldState([t(ago(H)), t(ago(30 * H)), t(null, "todo")], [], NOW).stars).toBe(1);
    expect(worldState(Array.from({ length: 9 }, () => t(ago(H))), [], NOW).stars).toBe(7);
  });
  it("badai makin pekat saat deadline makin dekat", () => {
    expect(worldState([], [], NOW).storm).toBe(0);
    expect(worldState([], [deadline(later(10 * 24 * H))], NOW).storm).toBe(0);
    const far = worldState([], [deadline(later(6 * 24 * H))], NOW).storm;
    const near = worldState([], [deadline(later(12 * H))], NOW).storm;
    expect(near).toBeGreaterThan(far);
    expect(near).toBeLessThanOrEqual(1);
  });
});
