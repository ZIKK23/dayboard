import { describe, expect, it } from "vitest";
import type { FocusSessionRow } from "@/lib/db";
import { IDLE, transition, type TimerState } from "./machine";
import { alarmFor, displayRemainingMs, formatCountdown, persistPlan, recoverState, summarize } from "./runtime";

const T0 = Date.parse("2026-11-08T01:00:00.000Z");
const at = (m: number) => new Date(T0 + m * 60_000).toISOString();

const row = (over: Partial<FocusSessionRow> = {}): FocusSessionRow => ({
  id: "s1",
  task_id: null,
  project_id: null,
  lms_deadline_id: null,
  label: "TA",
  planned_minutes: 45,
  started_at: at(0),
  paused_at: null,
  paused_ms: 0,
  last_tick_at: at(10),
  ended_at: null,
  end_reason: null,
  ...over,
});

const started = () =>
  transition(IDLE, { type: "start", now: at(0), id: "s1", focusMinutes: 45, breakMinutes: 15, link: { label: "TA" } });

describe("recoverState", () => {
  it("tanpa sesi aktif → idle", () => {
    expect(recoverState(undefined, 15, at(0)).state).toEqual(IDLE);
  });
  it("app dibuka lagi < 2 menit → lanjut fokus", () => {
    const { state } = recoverState(row(), 15, at(11));
    expect(state).toMatchObject({ kind: "focusing", interruption: null, breakMinutes: 15, session: { lastTickAt: at(11) } });
  });
  it("app dibuka lagi > 2 menit → dialog interupsi", () => {
    expect(recoverState(row(), 15, at(30)).state).toMatchObject({ kind: "focusing", interruption: { detectedAt: at(30) } });
  });
  it("sesi yang di-pause dipulihkan sebagai paused tanpa interupsi", () => {
    expect(recoverState(row({ paused_at: at(10) }), 15, at(300)).state).toMatchObject({ kind: "paused" });
  });
});

describe("persistPlan", () => {
  it("start → insert", () => {
    const r = started();
    expect(persistPlan(IDLE, r, null)).toEqual({
      ops: [{ op: "insert", session: (r.state as Extract<TimerState, { kind: "focusing" }>).session }],
      lastWrittenTick: at(0),
    });
  });
  it("heartbeat hanya ditulis tiap ≥ 15 detik", () => {
    const s0 = started().state;
    const r1 = transition(s0, { type: "tick", now: at(0.1) });
    expect(persistPlan(s0, r1, at(0)).ops).toHaveLength(0);
    const r2 = transition(r1.state, { type: "tick", now: at(0.25) });
    expect(persistPlan(r1.state, r2, at(0))).toMatchObject({ ops: [{ op: "update" }], lastWrittenTick: at(0.25) });
  });
  it("pause/resume selalu ditulis", () => {
    const s0 = started().state;
    const r = transition(s0, { type: "pause", now: at(0.05) });
    expect(persistPlan(s0, r, at(0)).ops).toMatchObject([{ op: "update", session: { pausedAt: at(0.05) } }]);
  });
  it("stop → close, dan break tidak menulis apa-apa", () => {
    const s0 = started().state;
    const stop = transition(s0, { type: "stop", now: at(5) });
    expect(persistPlan(s0, stop, at(0)).ops).toMatchObject([{ op: "close", record: { endReason: "stopped" } }]);

    const brk: TimerState = { kind: "break", startedAt: at(45), plannedMinutes: 15 };
    expect(persistPlan(brk, transition(brk, { type: "tick", now: at(50) }), null).ops).toHaveLength(0);
    expect(persistPlan(brk, transition(brk, { type: "tick", now: at(60) }), null).ops).toHaveLength(0);
  });
});

describe("alarmFor", () => {
  it("fokus → alarm di target dengan label", () => {
    const a = alarmFor(started().state);
    expect(a).toMatchObject({ atMs: Date.parse(at(45)), title: "Fokus selesai" });
    expect(a?.body).toContain('"TA"');
  });
  it("break → alarm istirahat; idle/pause → null", () => {
    expect(alarmFor({ kind: "break", startedAt: at(45), plannedMinutes: 15 })).toMatchObject({
      atMs: Date.parse(at(60)),
      title: "Istirahat selesai",
    });
    expect(alarmFor(IDLE)).toBeNull();
    expect(alarmFor(transition(started().state, { type: "pause", now: at(1) }).state)).toBeNull();
  });
});

describe("displayRemainingMs", () => {
  it("selama interupsi, sisa waktu ditahan di heartbeat terakhir", () => {
    const { state } = recoverState(row(), 15, at(30));
    expect(displayRemainingMs(state, at(31))).toBe(35 * 60_000);
    expect(displayRemainingMs(started().state, at(5))).toBe(40 * 60_000);
  });
});

describe("formatCountdown", () => {
  it("format MM:SS dan H:MM:SS, dibulatkan ke atas", () => {
    expect(formatCountdown(45 * 60_000)).toBe("45:00");
    expect(formatCountdown(59_001)).toBe("01:00");
    expect(formatCountdown(0)).toBe("00:00");
    expect(formatCountdown(-5)).toBe("00:00");
    expect(formatCountdown(90 * 60_000)).toBe("1:30:00");
  });
});

describe("summarize", () => {
  it("hitung sesi selesai saja, durasi dikurangi pause", () => {
    expect(
      summarize([
        row({ ended_at: at(45), end_reason: "completed" }),
        row({ id: "s2", started_at: at(60), paused_ms: 5 * 60_000, ended_at: at(85), end_reason: "stopped" }),
        row({ id: "s3" }), // masih aktif
      ]),
    ).toEqual({ sessions: 2, minutes: 65 });
  });
});
