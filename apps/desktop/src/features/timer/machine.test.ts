import { describe, expect, it } from "vitest";
import {
  IDLE,
  alarmAt,
  focusDurationMs,
  remainingMs,
  transition,
  type TimerAction,
  type TimerState,
  type TransitionResult,
} from "./machine";

const T0 = Date.parse("2026-11-08T01:00:00.000Z");
/** Waktu ISO pada menit ke-m (boleh pecahan) setelah T0. */
const at = (m: number) => new Date(T0 + m * 60_000).toISOString();
const MIN = 60_000;

/** Jalankan beberapa aksi berurutan, kumpulkan record yang dihasilkan. */
function run(actions: TimerAction[], state: TimerState = IDLE) {
  const records: NonNullable<TransitionResult["record"]>[] = [];
  for (const a of actions) {
    const r = transition(state, a);
    state = r.state;
    if (r.record) records.push(r.record);
  }
  return { state, records };
}

const start = (m = 0, link?: { label?: string }): TimerAction => ({
  type: "start",
  now: at(m),
  id: "s1",
  focusMinutes: 45,
  breakMinutes: 15,
  link,
});
const tick = (m: number): TimerAction => ({ type: "tick", now: at(m) });
/** Heartbeat tiap 15 detik dari menit `from` (eksklusif) sampai `to` (inklusif). */
const beats = (from: number, to: number): TimerAction[] => {
  const out: TimerAction[] = [];
  for (let m = from + 0.25; m <= to + 1e-9; m += 0.25) out.push(tick(m));
  return out;
};

describe("start → finish", () => {
  it("fokus 45 menit selesai, record completed, lanjut break", () => {
    const { state, records } = run([start(0, { label: "  TA bab 3 " }), ...beats(0, 44.75), { type: "finish", now: at(45) }]);
    expect(state).toMatchObject({ kind: "break", startedAt: at(45), plannedMinutes: 15 });
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ id: "s1", label: "TA bab 3", endReason: "completed", endedAt: at(45), pausedMs: 0 });
    expect(focusDurationMs(records[0])).toBe(45 * MIN);
  });

  it("label kosong jadi null, link lain default null", () => {
    const { state } = run([start(0, { label: "   " })]);
    expect(state.kind === "focusing" && state.session).toMatchObject({ label: null, taskId: null, projectId: null, lmsDeadlineId: null });
  });

  it("finish sebelum waktunya diabaikan", () => {
    const s = run([start(), ...beats(0, 43.75)]).state;
    expect(transition(s, { type: "finish", now: at(44) }).state).toBe(s);
  });

  it("tick yang melewati target juga menyelesaikan sesi tepat di target", () => {
    const { state, records } = run([start(), ...beats(0, 44.75), tick(45.1)]);
    expect(records[0]).toMatchObject({ endReason: "completed", endedAt: at(45) });
    expect(state.kind).toBe("break");
  });

  it("sisa waktu dan target alarm dihitung dari timestamp", () => {
    const s = run([start()]).state;
    expect(remainingMs(s, at(10))).toBe(35 * MIN);
    expect(alarmAt(s)).toBe(at(45));
    expect(remainingMs(s, at(50))).toBe(0);
  });
});

describe("pause / resume", () => {
  it("paused_ms benar dan target alarm mundur sebesar lama pause", () => {
    const { state } = run([start(), { type: "pause", now: at(10) }, { type: "resume", now: at(15) }]);
    expect(state.kind).toBe("focusing");
    if (state.kind !== "focusing") return;
    expect(state.session.pausedMs).toBe(5 * MIN);
    expect(state.session.pausedAt).toBeNull();
    expect(alarmAt(state)).toBe(at(50));
    expect(remainingMs(state, at(20))).toBe(30 * MIN);
  });

  it("selama pause sisa waktu tidak berkurang dan tidak ada alarm", () => {
    const { state } = run([start(), { type: "pause", now: at(10) }]);
    expect(remainingMs(state, at(10))).toBe(35 * MIN);
    expect(remainingMs(state, at(40))).toBe(35 * MIN);
    expect(alarmAt(state)).toBeNull();
  });

  it("pause lama (lebih dari 2 menit tanpa tick) bukan interupsi", () => {
    const { state } = run([start(), { type: "pause", now: at(10) }, tick(30), { type: "resume", now: at(30) }, tick(30.25)]);
    expect(state).toMatchObject({ kind: "focusing", interruption: null });
  });

  it("pause berkali-kali terakumulasi, durasi record benar", () => {
    const { records } = run([
      start(),
      { type: "pause", now: at(5) },
      { type: "resume", now: at(7) },
      { type: "pause", now: at(20) },
      { type: "resume", now: at(23) },
      ...beats(23, 49.75),
      { type: "finish", now: at(50) },
    ]);
    expect(records[0]).toMatchObject({ pausedMs: 5 * MIN, endedAt: at(50), endReason: "completed" });
    expect(focusDurationMs(records[0])).toBe(45 * MIN);
  });
});

describe("stop lebih awal", () => {
  it("record stopped dengan durasi aktual", () => {
    const { state, records } = run([start(), tick(0.25), { type: "stop", now: at(20) }]);
    expect(state).toEqual(IDLE);
    expect(records[0]).toMatchObject({ endReason: "stopped", endedAt: at(20) });
    expect(focusDurationMs(records[0])).toBe(20 * MIN);
  });

  it("stop saat pause: pause yang berjalan tidak dihitung sebagai fokus", () => {
    const { records } = run([start(), { type: "pause", now: at(10) }, { type: "stop", now: at(25) }]);
    expect(records[0]).toMatchObject({ endReason: "stopped", pausedMs: 15 * MIN, pausedAt: null });
    expect(focusDurationMs(records[0])).toBe(10 * MIN);
  });

  it("stop setelah target lewat dicatat completed di waktu target", () => {
    const { records } = run([start(), { type: "stop", now: at(46) }]);
    expect(records[0]).toMatchObject({ endReason: "completed", endedAt: at(45) });
  });

  it("stop saat idle tidak melakukan apa-apa", () => {
    expect(transition(IDLE, { type: "stop", now: at(0) })).toEqual({ state: IDLE });
  });
});

describe("interupsi (gap heartbeat > 2 menit)", () => {
  // Fokus mulai menit 0, heartbeat terakhir menit 10, laptop bangun menit 30.
  const interrupted = () => run([start(), ...beats(0, 10), tick(30)]).state;

  it("gap ≤ 2 menit bukan interupsi", () => {
    const { state } = run([start(), ...beats(0, 10), tick(12)]);
    expect(state).toMatchObject({ kind: "focusing", interruption: null });
  });

  it("gap > 2 menit memunculkan interupsi dan menahan aksi lain", () => {
    const s = interrupted();
    expect(s).toMatchObject({ kind: "focusing", interruption: { detectedAt: at(30) } });
    expect(alarmAt(s)).toBeNull();
    for (const type of ["pause", "stop", "tick", "finish"] as const) {
      expect(transition(s, { type, now: at(31) }).state).toBe(s);
    }
  });

  it("cut: sesi dipotong di heartbeat terakhir", () => {
    const { state, records } = run([{ type: "resolveInterruption", now: at(31), choice: "cut" }], interrupted());
    expect(state).toEqual(IDLE);
    expect(records[0]).toMatchObject({ endReason: "interrupted_cut", endedAt: at(10) });
    expect(focusDurationMs(records[0])).toBe(10 * MIN);
  });

  it("counted: gap ikut dihitung sampai app hidup lagi", () => {
    const { state, records } = run([{ type: "resolveInterruption", now: at(31), choice: "counted" }], interrupted());
    expect(state).toEqual(IDLE);
    expect(records[0]).toMatchObject({ endReason: "interrupted_counted", endedAt: at(30) });
    expect(focusDurationMs(records[0])).toBe(30 * MIN);
  });

  it("counted: tidak melebihi durasi rencana", () => {
    const s = run([start(), ...beats(0, 10), tick(120)]).state;
    const { records } = run([{ type: "resolveInterruption", now: at(121), choice: "counted" }], s);
    expect(records[0]).toMatchObject({ endReason: "interrupted_counted", endedAt: at(45) });
    expect(focusDurationMs(records[0])).toBe(45 * MIN);
  });

  it("resume: gap dianggap pause, sisa waktu sama seperti saat heartbeat terakhir", () => {
    const { state, records } = run([{ type: "resolveInterruption", now: at(31), choice: "resume" }], interrupted());
    expect(records).toHaveLength(0);
    expect(state).toMatchObject({ kind: "focusing", interruption: null });
    expect(remainingMs(state, at(31))).toBe(35 * MIN);
    expect(alarmAt(state)).toBe(at(66));
    const done = run([...beats(31, 65.75), { type: "finish", now: at(66) }], state);
    expect(done.records[0]).toMatchObject({ endReason: "completed", pausedMs: 21 * MIN });
    expect(focusDurationMs(done.records[0])).toBe(45 * MIN);
  });

  it("alarm (finish) yang datang duluan setelah sleep tetap memunculkan interupsi", () => {
    const s = run([start(), ...beats(0, 10), { type: "finish", now: at(50) }]).state;
    expect(s).toMatchObject({ kind: "focusing", interruption: { detectedAt: at(50) } });
  });

  it("app dibuka lagi jauh setelah target: interupsi dulu, bukan otomatis completed", () => {
    const s = run([start(), ...beats(0, 10), tick(90)]).state;
    expect(s).toMatchObject({ kind: "focusing", interruption: { detectedAt: at(90) } });
  });
});

describe("fokus → break → idle", () => {
  const focusDone = () => run([start(), ...beats(0, 44.75), { type: "finish", now: at(45) }]).state;

  it("break berakhir lewat finish atau tick, tanpa record", () => {
    const afterFocus = focusDone();
    expect(alarmAt(afterFocus)).toBe(at(60));
    expect(remainingMs(afterFocus, at(50))).toBe(10 * MIN);

    expect(transition(afterFocus, { type: "finish", now: at(59) }).state).toBe(afterFocus);
    const viaFinish = transition(afterFocus, { type: "finish", now: at(60) });
    expect(viaFinish).toEqual({ state: IDLE });

    const viaTick = run(beats(45, 60), afterFocus);
    expect(viaTick).toEqual({ state: IDLE, records: [] });
  });

  it("break tidak terkena deteksi interupsi dan tidak menghasilkan record", () => {
    const afterFocus = focusDone();
    expect(run([tick(200)], afterFocus)).toEqual({ state: IDLE, records: [] });
  });

  it("stop saat break langsung idle tanpa record", () => {
    const afterFocus = focusDone();
    expect(transition(afterFocus, { type: "stop", now: at(50) })).toEqual({ state: IDLE });
  });

  it("start saat break melewati break dan memulai fokus baru", () => {
    const afterFocus = focusDone();
    const { state } = run([{ ...start(50), id: "s2" } as TimerAction], afterFocus);
    expect(state).toMatchObject({ kind: "focusing", session: { id: "s2", startedAt: at(50) } });
  });

  it("start saat fokus berjalan diabaikan", () => {
    const s = run([start()]).state;
    expect(transition(s, start(5)).state).toBe(s);
  });
});
