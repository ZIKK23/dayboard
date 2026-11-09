import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { LmsDeadlineRow } from "@/lib/db";
import { parseLmsIcal, stripDue } from "./lmsIcal";
import { assignIdsByCmid, cmidFromUrl, deadlineLink, htmlToText, isInvalidToken, isSubmitted, parseActionEvents } from "./moodleWs";
import { planLmsSync, type LmsItem } from "./lmsSync";

const FIXTURE = readFileSync(new URL("../../../tests/fixtures/lms-ical.ics", import.meta.url), "utf8");
const NOW = "2026-11-08T08:00:00.000Z";

/** Baris DB dari item (seolah sudah tersimpan sebelumnya). */
const toRow = (i: LmsItem, over: Partial<LmsDeadlineRow> = {}): LmsDeadlineRow => ({
  id: `row-${i.sourceUid}`,
  source_uid: i.sourceUid,
  course_code: i.courseCode,
  title: i.title,
  description: i.description,
  due_at: i.dueAt,
  previous_due_at: null,
  url: i.url,
  last_modified: i.lastModified,
  first_seen_at: "2026-11-01T00:00:00.000Z",
  last_seen_at: "2026-11-01T00:00:00.000Z",
  removed_at: null,
  seen_at: null,
  done_at: null,
  submitted: null,
  ...over,
});

let n = 0;
const newId = () => `new-${++n}`;

describe("parseLmsIcal", () => {
  it("parse fixture: strip judul, due UTC, kode kelas dari CATEGORIES", () => {
    const items = parseLmsIcal(FIXTURE);
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      sourceUid: "1001@lms.example.test",
      title: "Unggah Laporan Progress",
      courseCode: "KODE-MK-A-REG-01",
      dueAt: "2026-11-27T16:59:00.000Z", // 23:59 WIB
      url: null,
      lastModified: "2026-10-01T00:00:00.000Z",
    });
    expect(items[0].description).toContain("BAB 1 - BAB 4");
    expect(items[1]).toMatchObject({ title: "Tugas Kajian Pustaka", courseCode: "KODE-MK-B-REG-02", description: null });
  });

  it("stripDue hanya menghapus suffix di akhir", () => {
    expect(stripDue("Kuis is due")).toBe("Kuis");
    expect(stripDue("This is due diligence report")).toBe("This is due diligence report");
    expect(stripDue("Tugas 1")).toBe("Tugas 1");
  });

  it("event DATE dianggap tengah malam WIB, waktu floating dianggap UTC", () => {
    const ics = FIXTURE.replace("DTSTART:20261127T165900Z", "DTSTART;VALUE=DATE:20261127").replace(
      "DTSTART:20261204T165900Z",
      "DTSTART:20261204T165900",
    );
    const [a, b] = parseLmsIcal(ics);
    expect(a.dueAt).toBe("2026-11-26T17:00:00.000Z");
    expect(b.dueAt).toBe("2026-12-04T16:59:00.000Z");
  });
});

describe("planLmsSync (iCal)", () => {
  const items = parseLmsIcal(FIXTURE);

  it("event baru → insert", () => {
    const plan = planLmsSync([], items, "ical", NOW, newId);
    expect(plan.inserts.map((i) => i.item.title)).toEqual(["Unggah Laporan Progress", "Tugas Kajian Pustaka"]);
    expect(plan.updates).toHaveLength(0);
    expect(plan.courses.map((c) => c.code)).toEqual(["KODE-MK-A-REG-01", "KODE-MK-B-REG-02"]);
  });

  it("due berubah → previous_due_at diisi due lama", () => {
    const existing = items.map((i) => toRow(i));
    const changed = parseLmsIcal(FIXTURE.replace("DTSTART:20261127T165900Z", "DTSTART:20261130T165900Z"));
    const plan = planLmsSync(existing, changed, "ical", NOW, newId);
    expect(plan.inserts).toHaveLength(0);
    const u = plan.updates.find((x) => x.sourceUid === "1001@lms.example.test")!;
    expect(u.item.dueAt).toBe("2026-11-30T16:59:00.000Z");
    expect(u.previousDueAt).toBe("2026-11-27T16:59:00.000Z");
    expect(plan.updates.find((x) => x.sourceUid === "1002@lms.example.test")!.previousDueAt).toBeNull();
  });

  it("due tidak berubah → previous_due_at lama dipertahankan", () => {
    const existing = [toRow(items[0], { previous_due_at: "2026-11-20T16:59:00.000Z" })];
    const plan = planLmsSync(existing, items.slice(0, 1), "ical", NOW, newId);
    expect(plan.updates[0].previousDueAt).toBe("2026-11-20T16:59:00.000Z");
  });

  it("event hilang dari feed → removed; yang sudah removed tidak dihitung ulang", () => {
    const existing = [toRow(items[0]), toRow(items[1]), toRow({ ...items[1], sourceUid: "old" }, { removed_at: NOW })];
    const plan = planLmsSync(existing, items.slice(0, 1), "ical", NOW, newId);
    expect(plan.removed).toEqual(["row-1002@lms.example.test"]);
  });

  it("deadline yang sudah ada dari WS (judul + due sama) tidak diinsert lagi dari iCal", () => {
    const ws = toRow({ ...items[0], sourceUid: "ws:55", url: "https://lms.example.test/mod/assign/view.php?id=9" });
    const plan = planLmsSync([ws], items, "ical", NOW, newId);
    expect(plan.inserts.map((i) => i.item.sourceUid)).toEqual(["1002@lms.example.test"]);
    expect(plan.removed).toEqual([]); // baris WS tidak disentuh oleh sync iCal
  });
});

describe("parseActionEvents", () => {
  const res = {
    events: [
      {
        id: 55,
        name: "Unggah Laporan Progress is due",
        activityname: "Unggah Laporan Progress",
        modulename: "assign",
        instance: 9,
        timesort: Date.parse("2026-11-27T16:59:00Z") / 1000,
        url: "https://lms.example.test/mod/assign/view.php?id=9",
        description: "<p>Kumpulkan <b>PDF</b>&nbsp;ya</p>",
        course: { id: 7, fullname: "Matkul A", shortname: "KODE-MK-A-REG-01" },
      },
      { id: 56, name: "Kuis 1 closes", timesort: 1795000000 },
    ],
  };

  it("map field WS ke LmsItem", () => {
    const [a, b] = parseActionEvents(res);
    expect(a).toMatchObject({
      sourceUid: "ws:55",
      title: "Unggah Laporan Progress",
      courseCode: "KODE-MK-A-REG-01",
      courseName: "Matkul A",
      moodleCourseId: 7,
      dueAt: "2026-11-27T16:59:00.000Z",
      url: "https://lms.example.test/mod/assign/view.php?id=9",
      description: "Kumpulkan PDF ya",
      modulename: "assign",
    });
    expect(b).toMatchObject({ sourceUid: "ws:56", title: "Kuis 1 closes", courseCode: null, url: null });
  });

  it("helper WS", () => {
    expect(cmidFromUrl("https://x/mod/assign/view.php?id=123")).toBe(123);
    expect(cmidFromUrl(null)).toBeNull();
    expect(htmlToText("")).toBeNull();
    expect(assignIdsByCmid({ courses: [{ assignments: [{ id: 3, cmid: 9 }] }] }).get(9)).toBe(3);
    expect(isSubmitted({ lastattempt: { submission: { status: "submitted" } } })).toBe(true);
    expect(isSubmitted({ lastattempt: { submission: { status: "new" } } })).toBe(false);
    expect(isSubmitted({})).toBe(false);
    expect(isInvalidToken("moodle: invalidtoken")).toBe(true);
    expect(isInvalidToken("HTTP 500")).toBe(false);
    expect(deadlineLink("https://x/mod/assign/view.php?id=1", "2026-11-27T16:59:00.000Z")).toBe("https://x/mod/assign/view.php?id=1");
    expect(deadlineLink(null, "2026-11-27T16:59:00.000Z")).toBe(
      "https://lms.telkomuniversity.ac.id/calendar/view.php?view=day&time=1795798740",
    );
  });
});

describe("planLmsSync (WS)", () => {
  const ical = parseLmsIcal(FIXTURE);
  const ws = parseActionEvents({
    events: [
      {
        id: 55,
        name: "x",
        activityname: "Unggah Laporan Progress",
        timesort: Date.parse("2026-11-27T16:59:00Z") / 1000,
        url: "https://lms.example.test/mod/assign/view.php?id=9",
        course: { id: 7, fullname: "Matkul A", shortname: "KODE-MK-A-REG-01" },
      },
    ],
  });

  it("baris iCal dengan judul + due sama diadopsi WS (bukan insert baru)", () => {
    const existing = [toRow(ical[0], { done_at: "2026-11-05T00:00:00.000Z" })];
    const plan = planLmsSync(existing, ws, "ws", NOW, newId);
    expect(plan.inserts).toHaveLength(0);
    expect(plan.updates[0]).toMatchObject({ id: "row-1001@lms.example.test", sourceUid: "ws:55", url: ws[0].url });
    expect(plan.courses).toEqual([{ code: "KODE-MK-A-REG-01", name: "Matkul A", moodleCourseId: 7 }]);
  });

  it("deadline WS yang hilang sebelum lewat jendela → kandidat cek submission; baris iCal tidak disentuh", () => {
    const gone = toRow({ ...ws[0], sourceUid: "ws:60", title: "Tugas Lain", dueAt: "2026-11-20T16:59:00.000Z" });
    const old = toRow({ ...ws[0], sourceUid: "ws:61", title: "Lama", dueAt: "2026-10-01T16:59:00.000Z" });
    const done = toRow({ ...ws[0], sourceUid: "ws:62", title: "Sudah", dueAt: "2026-11-20T16:59:00.000Z" }, { submitted: 1 });
    const plan = planLmsSync([gone, old, done, toRow(ical[1])], ws, "ws", NOW, newId);
    expect(plan.missing.map((r) => r.source_uid)).toEqual(["ws:60"]);
    expect(plan.removed).toEqual([]);
    expect(plan.inserts.map((i) => i.item.sourceUid)).toEqual(["ws:55"]);
  });
});
