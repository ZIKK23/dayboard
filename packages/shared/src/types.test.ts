import { describe, expect, it } from "vitest";
import { clipText, MAX_ACK_IDS, MAX_ITEMS, MAX_TEXT, parseInboxAck, parseInboxCommand, parseSnapshotPush } from "./types";

const valid = () => ({
  generatedAt: "2026-11-10T01:00:00.000Z",
  deadlines: [{ uid: "a@lms", title: "Tugas 1", course: "Basis Data", dueAt: "2026-11-12T16:59:00.000Z" }],
  tasks: [{ num: 3, title: "Revisi bab 3", project: "TA", priority: 1, status: "todo", dueAt: null }],
  agenda: [{ title: "Kuliah", startAt: "2026-11-10T01:00:00.000Z", endAt: "2026-11-10T03:00:00.000Z", allDay: false, location: null }],
  focusToday: { minutes: 90 },
});

describe("parseSnapshotPush", () => {
  it("menerima snapshot valid", () => {
    expect(parseSnapshotPush(valid())).toEqual(valid());
  });

  it("membuang field asing (mis. deskripsi/catatan yang tak boleh ke cloud)", () => {
    const v = valid();
    (v.deadlines[0] as Record<string, unknown>).description = "rahasia";
    (v.tasks[0] as Record<string, unknown>).notes = "catatan";
    const p = parseSnapshotPush(v)!;
    expect(p.deadlines[0]).not.toHaveProperty("description");
    expect(p.tasks[0]).not.toHaveProperty("notes");
  });

  it("menolak item rusak, tipe salah, dan daftar kebanyakan", () => {
    expect(parseSnapshotPush(null)).toBeNull();
    expect(parseSnapshotPush({ ...valid(), generatedAt: "bukan tanggal" })).toBeNull();
    expect(parseSnapshotPush({ ...valid(), focusToday: { minutes: -1 } })).toBeNull();
    expect(parseSnapshotPush({ ...valid(), tasks: [{ ...valid().tasks[0], priority: 5 }] })).toBeNull();
    expect(parseSnapshotPush({ ...valid(), tasks: [{ ...valid().tasks[0], status: "done" }] })).toBeNull();
    expect(parseSnapshotPush({ ...valid(), deadlines: [{ ...valid().deadlines[0], title: "" }] })).toBeNull();
    expect(parseSnapshotPush({ ...valid(), agenda: "x" })).toBeNull();
    const many = Array.from({ length: MAX_ITEMS + 1 }, () => valid().deadlines[0]);
    expect(parseSnapshotPush({ ...valid(), deadlines: many })).toBeNull();
  });

  it("waktu wajib ISO UTC dengan Z", () => {
    for (const bad of ["1", "2026-11-10", "2026-11-10T01:00:00", "2026-11-10T01:00:00+07:00"]) {
      expect(parseSnapshotPush({ ...valid(), generatedAt: bad })).toBeNull();
    }
    expect(parseSnapshotPush({ ...valid(), generatedAt: "2026-11-10T01:00:00Z" })).not.toBeNull();
  });

  it("clipText", () => {
    expect(clipText(undefined)).toBeNull();
    expect(clipText("  ")).toBeNull();
    expect(clipText(" a ")).toBe("a");
    expect(clipText("x".repeat(MAX_TEXT + 9))).toHaveLength(MAX_TEXT);
  });

  it("menerima daftar kosong", () => {
    expect(parseSnapshotPush({ ...valid(), deadlines: [], tasks: [], agenda: [] })).not.toBeNull();
  });
});

describe("parseInboxCommand", () => {
  const base = { id: "c1", createdAt: "2026-11-10T01:00:00.000Z" };
  it("add dan done", () => {
    expect(parseInboxCommand({ ...base, type: "add", payload: { title: "Beli kertas" } })).toEqual({
      ...base,
      type: "add",
      payload: { title: "Beli kertas" },
    });
    expect(parseInboxCommand({ ...base, type: "done", payload: { num: 4 } })?.type).toBe("done");
  });
  it("menolak tipe/payload tak dikenal", () => {
    expect(parseInboxCommand({ ...base, type: "delete", payload: {} })).toBeNull();
    expect(parseInboxCommand({ ...base, type: "add", payload: { title: "" } })).toBeNull();
    expect(parseInboxCommand({ ...base, type: "done", payload: { num: 0 } })).toBeNull();
    expect(parseInboxCommand({ id: "c1", type: "add", payload: { title: "x" } })).toBeNull();
  });
});

describe("parseInboxAck", () => {
  it("dedup id", () => {
    expect(parseInboxAck({ ids: ["a", "b", "a"] })).toEqual({ ids: ["a", "b"] });
  });
  it("menolak kosong, bukan string, kebanyakan", () => {
    expect(parseInboxAck({ ids: [] })).toBeNull();
    expect(parseInboxAck({ ids: [1] })).toBeNull();
    expect(parseInboxAck({ ids: Array.from({ length: MAX_ACK_IDS + 1 }, (_, i) => `id${i}`) })).toBeNull();
  });
});
