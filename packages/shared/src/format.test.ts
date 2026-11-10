import { describe, expect, it } from "vitest";
import {
  escapeHtml,
  eventsToday,
  formatDeadline,
  formatDeadlineList,
  formatLastUpdate,
  formatToday,
  formatWib,
  priorityOf,
} from "./format";
import type { SnapshotPush, SnapshotTask } from "./types";

// Selasa 10 Nov 2026 10:00 WIB
const NOW = "2026-11-10T03:00:00.000Z";

const task = (num: number, over: Partial<SnapshotTask> = {}): SnapshotTask => ({
  num,
  title: `Task ${num}`,
  project: null,
  priority: 2,
  status: "todo",
  dueAt: null,
  ...over,
});

const data = (over: Partial<SnapshotPush> = {}): SnapshotPush => ({
  generatedAt: NOW,
  deadlines: [],
  tasks: [],
  agenda: [],
  focusToday: { minutes: 0 },
  ...over,
});

/** Panjang teks seperti dihitung Telegram: setelah parsing HTML (tag hilang, entitas = 1 karakter). */
const parsedLength = (html: string) => html.replace(/<[^>]+>/g, "").replace(/&\w+;/g, "x").length;

describe("format dasar", () => {
  it("escape HTML", () => {
    expect(escapeHtml("a<b>&c")).toBe("a&lt;b&gt;&amp;c");
  });

  it("waktu WIB", () => {
    expect(formatWib("2026-11-12T16:59:00.000Z")).toBe("Kam, 12 Nov 2026 23:59 WIB");
  });

  it("deadline setara lms-reminder", () => {
    expect(formatDeadline({ uid: "u", title: "Kuis <1>", course: null, dueAt: "2026-11-12T16:59:00.000Z" })).toBe(
      "<b>Kuis &lt;1&gt;</b>\n📚 Tanpa matkul\n⏰ Kam, 12 Nov 2026 23:59 WIB",
    );
  });

  it("update terakhir", () => {
    expect(formatLastUpdate(null, NOW)).toContain("belum pernah sinkron");
    expect(formatLastUpdate("2026-11-10T02:55:00.000Z", NOW)).toBe("<i>update terakhir: Sel, 10 Nov 09:55 (5 menit lalu)</i>");
    expect(formatLastUpdate("2026-11-07T03:00:00.000Z", NOW)).toContain("(3 hari lalu)");
  });
});

describe("priorityOf", () => {
  it("doing, due hari ini, lalu prioritas 1", () => {
    const out = priorityOf(
      [
        task(1),
        task(2, { priority: 1 }),
        task(3, { status: "doing", priority: 3 }),
        task(4, { dueAt: "2026-11-10T10:00:00.000Z" }),
        task(5, { dueAt: "2026-11-11T10:00:00.000Z" }),
      ],
      NOW,
    );
    expect(out.map((t) => t.num)).toEqual([3, 4, 2]);
  });
});

describe("eventsToday", () => {
  it("hanya yang beririsan dengan hari WIB ini", () => {
    const ev = (startAt: string, endAt: string, title: string) => ({ title, startAt, endAt, allDay: false, location: null });
    const out = eventsToday(
      [
        ev("2026-11-10T08:00:00.000Z", "2026-11-10T09:00:00.000Z", "sore"),
        ev("2026-11-10T01:00:00.000Z", "2026-11-10T03:00:00.000Z", "pagi"),
        ev("2026-11-09T15:00:00.000Z", "2026-11-09T16:00:00.000Z", "kemarin 23 WIB"),
        ev("2026-11-10T17:00:00.000Z", "2026-11-10T18:00:00.000Z", "besok 00 WIB"),
      ],
      NOW,
    );
    expect(out.map((e) => e.title)).toEqual(["pagi", "sore"]);
  });
});

describe("formatToday", () => {
  it("lengkap", () => {
    const text = formatToday({
      now: NOW,
      pushedAt: "2026-11-10T02:55:00.000Z",
      pendingAdds: ["Beli <kertas>"],
      data: data({
        agenda: [{ title: "Kuliah", startAt: "2026-11-10T01:00:00.000Z", endAt: "2026-11-10T03:00:00.000Z", allDay: false, location: "R.1" }],
        deadlines: [{ uid: "u", title: "Tugas", course: "Basis Data", dueAt: "2026-11-10T16:59:00.000Z" }],
        tasks: [task(7, { priority: 1, project: "TA" })],
        focusToday: { minutes: 45 },
      }),
    });
    expect(text).toContain("☀️ <b>Sel, 10 Nov</b>");
    expect(text).toContain("• 08:00–10:00 Kuliah · R.1");
    expect(text).toContain("• <b>Tugas</b> · Basis Data\n   Sel, 10 Nov 2026 23:59 WIB · Hari ini");
    expect(text).toContain("• 🔴 #7 Task 7 · TA");
    expect(text).toContain("• Beli &lt;kertas&gt;");
    expect(text).toContain("Fokus hari ini: 45 menit");
    expect(text).toContain("update terakhir");
  });

  it("muat 4096 walau agenda padat dan judul maksimal", () => {
    const agenda = Array.from({ length: 30 }, (_, i) => ({
      title: "x".repeat(500),
      startAt: new Date(Date.parse("2026-11-09T17:00:00.000Z") + i * 60_000).toISOString(),
      endAt: "2026-11-10T16:00:00.000Z",
      allDay: false,
      location: "<".repeat(500),
    }));
    const deadlines = Array.from({ length: 10 }, (_, i) => ({
      uid: `u${i}`,
      title: "&".repeat(500),
      course: "c".repeat(500),
      dueAt: "2026-11-11T03:00:00.000Z",
    }));
    const tasks = Array.from({ length: 10 }, (_, i) => task(i + 1, { priority: 1, title: "t".repeat(500) }));
    const text = formatToday({
      now: NOW,
      pushedAt: NOW,
      pendingAdds: Array.from({ length: 20 }, () => "a".repeat(500)),
      data: data({ agenda, deadlines, tasks }),
    });
    expect(text).toContain("…dan 22 lagi");
    expect(parsedLength(text)).toBeLessThan(4096);
  });

  it("tidak memotong emoji jadi surrogate tunggal", () => {
    const text = formatToday({ now: NOW, pushedAt: NOW, pendingAdds: ["😀".repeat(200)], data: data() });
    const loneSurrogate = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
    expect(loneSurrogate.test(text)).toBe(false);
    expect(text).toContain("😀".repeat(79) + "…");
  });

  it("kosong", () => {
    const text = formatToday({ now: NOW, pushedAt: null, pendingAdds: [], data: data() });
    expect(text).toContain("Kosong");
    expect(text).toContain("Aman, tidak ada");
    expect(text).not.toContain("Task prioritas");
    expect(text).toContain("belum pernah sinkron");
  });
});

describe("formatDeadlineList", () => {
  it("buang yang lewat, potong di 15", () => {
    const many = Array.from({ length: 17 }, (_, i) => ({
      uid: `u${i}`,
      title: `T${i}`,
      course: null,
      dueAt: new Date(Date.parse(NOW) + (i + 1) * 3_600_000).toISOString(),
    }));
    const past = { uid: "p", title: "Lewat", course: null, dueAt: "2026-11-09T00:00:00.000Z" };
    const text = formatDeadlineList([past, ...many], null, NOW);
    expect(text).not.toContain("Lewat</b>");
    expect(text).toContain("…dan 2 lagi");
    expect(formatDeadlineList([], null, NOW)).toContain("Tidak ada deadline aktif");
  });

  it("muat di batas 4096 karakter Telegram walau judul maksimal", () => {
    const long = Array.from({ length: 20 }, (_, i) => ({
      uid: `u${i}`,
      title: "&".repeat(500),
      course: "<".repeat(500),
      dueAt: new Date(Date.parse(NOW) + (i + 1) * 3_600_000).toISOString(),
    }));
    expect(parsedLength(formatDeadlineList(long, NOW, NOW))).toBeLessThan(4096);
  });
});
