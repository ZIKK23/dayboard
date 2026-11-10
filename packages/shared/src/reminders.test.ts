import { describe, expect, it } from "vitest";
import {
  deadlineChanges,
  dueReminders,
  formatChange,
  pruneNotified,
  seedNotified,
  formatActivated,
  formatReminder,
  formatStale,
  sentKey,
  shouldSendBrief,
  shouldWarnStale,
  wibDateKey,
} from "./reminders";
import type { SnapshotDeadline } from "./types";

const NOW = "2026-11-10T03:00:00.000Z"; // Sel 10 Nov 10:00 WIB
const H = 3_600_000;
const at = (ms: number) => new Date(Date.parse(NOW) + ms).toISOString();
const dl = (uid: string, inMs: number): SnapshotDeadline => ({ uid, title: `T ${uid}`, course: "BD", dueAt: at(inMs) });

describe("dueReminders", () => {
  it("kirim threshold terkecil yang terlewati, tandai semua yang lebih besar", () => {
    const [r] = dueReminders([dl("a", 20 * H)], new Set(), NOW);
    expect(r!.threshold.key).toBe("1d");
    expect(r!.mark).toEqual(["7d", "3d", "1d"]);
  });

  it("tidak dikirim ulang kalau threshold itu sudah terkirim", () => {
    const d = dl("a", 20 * H);
    expect(dueReminders([d], new Set([sentKey("a", d.dueAt, "1d")]), NOW)).toEqual([]);
  });

  it("naik ke threshold berikutnya", () => {
    const d = dl("a", 5 * H);
    const sent = new Set(["7d", "3d", "1d"].map((k) => sentKey("a", d.dueAt, k)));
    expect(dueReminders([d], sent, NOW)[0]!.threshold.key).toBe("6h");
  });

  it("deadline berubah → kunci lama tidak berlaku (reset)", () => {
    const old = dl("a", 20 * H);
    const moved = { ...old, dueAt: at(30 * H) };
    const sent = new Set(["7d", "3d", "1d"].map((k) => sentKey("a", old.dueAt, k)));
    expect(dueReminders([moved], sent, NOW)[0]!.threshold.key).toBe("3d");
  });

  it("lewat atau masih > 7 hari → tidak ada", () => {
    expect(dueReminders([dl("a", -H), dl("b", 8 * 24 * H)], new Set(), NOW)).toEqual([]);
  });

  it("format due berbeda tapi instan sama → dianggap sudah terkirim", () => {
    const d = { ...dl("a", 20 * H), dueAt: "2026-11-11T00:00:00Z" };
    const sent = new Set([sentKey("a", "2026-11-11T00:00:00.000Z", "1d")]);
    expect(dueReminders([d], sent, NOW)).toEqual([]);
  });

  it("tepat di batas ikut terkirim (left <= delta)", () => {
    expect(dueReminders([dl("a", H)], new Set(), NOW)[0]!.threshold.key).toBe("1h");
  });
});

describe("shouldSendBrief", () => {
  const wib = (hhmm: string) => new Date(Date.parse(`2026-11-10T${hhmm}:00.000+07:00`)).toISOString();
  it("jendela 06:30–10:00 WIB, sekali per hari", () => {
    expect(shouldSendBrief(null, wib("06:29"))).toBe(false);
    expect(shouldSendBrief(null, wib("06:30"))).toBe(true);
    expect(shouldSendBrief(null, wib("09:59"))).toBe(true);
    expect(shouldSendBrief(null, wib("10:00"))).toBe(false);
    expect(shouldSendBrief("2026-11-10", wib("06:45"))).toBe(false);
    expect(shouldSendBrief("2026-11-09", wib("06:45"))).toBe(true);
  });
  it("tanggal WIB, bukan UTC", () => {
    expect(wibDateKey("2026-11-09T23:30:00.000Z")).toBe("2026-11-10"); // 06:30 WIB
  });
});

describe("shouldWarnStale", () => {
  it("> 3 hari basi, maksimal sekali per 24 jam", () => {
    expect(shouldWarnStale(at(-2 * 24 * H), null, NOW)).toBe(false);
    expect(shouldWarnStale(at(-4 * 24 * H), null, NOW)).toBe(true);
    expect(shouldWarnStale(at(-4 * 24 * H), at(-23 * H), NOW)).toBe(false);
    expect(shouldWarnStale(at(-4 * 24 * H), at(-24 * H), NOW)).toBe(true);
    expect(shouldWarnStale(null, null, NOW)).toBe(true);
  });
});

describe("pesan", () => {
  it("reminder setara lms-reminder", () => {
    const [r] = dueReminders([{ uid: "a", title: "Quiz <1>", course: null, dueAt: "2026-11-10T16:59:00.000Z" }], new Set(), NOW);
    expect(formatReminder(r!)).toBe(
      "⏳ <b>Deadline in less than 1 day</b>\n\n<b>Quiz &lt;1&gt;</b>\n📚 No course\n⏰ Tue, 10 Nov 2026 23:59 WIB",
    );
  });
  it("basi & aktif", () => {
    expect(formatStale("2026-11-06T03:00:00.000Z")).toContain("since Fri, 6 Nov 10:00 WIB");
    expect(formatStale(null)).toContain("(never)");
    expect(formatActivated(1)).toBe("✅ Bot active. Watching 1 deadline.");
  });
});

describe("deadlineChanges", () => {
  const d = (uid: string, inMs: number) => dl(uid, inMs);
  it("baru, berubah, sama, lewat", () => {
    const a = d("a", 20 * H);
    const b = d("b", 30 * H);
    const notified = seedNotified([a, b]);
    const moved = { ...b, dueAt: at(40 * H) };
    const out = deadlineChanges(notified, [a, moved, d("c", 50 * H), d("old", -H)], NOW);
    expect(out.map((c) => [c.kind, c.deadline.uid])).toEqual([
      ["changed", "b"],
      ["new", "c"],
    ]);
    expect(out[0]!.previousDueAt).toBe(b.dueAt);
  });

  it("format waktu beda tapi instan sama → tidak berubah", () => {
    const notified = { a: "2026-11-11T00:00:00.000Z" };
    expect(deadlineChanges(notified, [{ ...d("a", 0), dueAt: "2026-11-11T00:00:00Z" }], NOW)).toEqual([]);
  });

  it("hilang lalu muncul lagi dengan due sama → bukan tugas baru", () => {
    const a = d("a", 20 * H);
    const notified = seedNotified([a]);
    expect(deadlineChanges(notified, [], NOW)).toEqual([]);
    expect(deadlineChanges(notified, [a], NOW)).toEqual([]);
  });

  it("prune entri yang lewat > 7 hari", () => {
    expect(pruneNotified({ a: at(-169 * H), b: at(-167 * H), c: at(H) }, NOW)).toEqual({ b: at(-167 * H), c: at(H) });
  });

  it("pesan setara lms-reminder", () => {
    const x = { uid: "x", title: "Essay", course: "BD", dueAt: "2026-11-12T16:59:00.000Z" };
    expect(formatChange({ kind: "new", deadline: x })).toBe(
      "🆕 <b>New assignment</b>\n\n<b>Essay</b>\n📚 BD\n⏰ Thu, 12 Nov 2026 23:59 WIB",
    );
    expect(formatChange({ kind: "changed", deadline: x, previousDueAt: "2026-11-11T16:59:00.000Z" })).toBe(
      "✏️ <b>Deadline changed</b>\n\n<b>Essay</b>\n📚 BD\n⏰ Thu, 12 Nov 2026 23:59 WIB\n<i>was Wed, 11 Nov 2026 23:59 WIB</i>",
    );
  });
});
