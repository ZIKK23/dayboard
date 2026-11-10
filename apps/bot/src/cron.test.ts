import { describe, expect, it } from "vitest";
import type { SnapshotDeadline } from "@dayboard/shared";
import { runCron } from "./cron";
import { createD1 } from "./test/d1-sqlite.mjs";

const H = 3_600_000;
// Sel 10 Nov 2026 12:00 WIB (di luar jendela brief)
const NOON = "2026-11-10T05:00:00.000Z";
const at = (base: string, ms: number) => new Date(Date.parse(base) + ms).toISOString();

function setup(deadlines: SnapshotDeadline[], pushedAt: string | null = NOON) {
  const db = createD1();
  if (pushedAt) {
    const put = db.raw.prepare("INSERT INTO snapshot (kind, json, pushed_at) VALUES (?, ?, ?)");
    put.run("deadlines", JSON.stringify(deadlines), pushedAt);
    put.run("tasks", "[]", pushedAt);
    put.run("agenda", "[]", pushedAt);
    put.run("focus_today", '{"minutes":0}', pushedAt);
  }
  const sent: string[] = [];
  return { db, sent };
}

const deadline = (inMs: number): SnapshotDeadline => ({ uid: "u1", title: "Quiz", course: "BD", dueAt: at(NOON, inMs) });
const sentRows = (db: ReturnType<typeof createD1>) =>
  db.raw.prepare("SELECT threshold FROM reminder_sent ORDER BY threshold").all().map((r) => r.threshold);

describe("runCron", () => {
  it("run pertama: tidak membanjiri, cuma pesan aktif; threshold terlewati ditandai", async () => {
    const { db, sent } = setup([deadline(20 * H)]);
    await runCron(db, async (t) => (sent.push(t), true), NOON);
    expect(sent).toEqual(["✅ Bot active. Watching 1 deadline."]);
    expect(sentRows(db)).toEqual(["1d", "3d", "7d"]);
  });

  it("run berikutnya: kirim threshold baru sekali saja", async () => {
    const { db, sent } = setup([deadline(20 * H)]);
    const send = async (t: string) => (sent.push(t), true);
    await runCron(db, send, NOON);
    const later = at(NOON, 15 * H); // sisa 5 jam
    await runCron(db, send, later);
    await runCron(db, send, at(later, 15 * 60_000));
    expect(sent.filter((t) => t.includes("less than 6 hours"))).toHaveLength(1);
  });

  it("gagal kirim → tidak ditandai, dicoba lagi putaran berikutnya", async () => {
    const { db, sent } = setup([deadline(20 * H)]);
    await runCron(db, async () => true, NOON); // seed
    const later = at(NOON, 15 * H); // sisa 5 jam → 6h
    await runCron(db, async (t) => (sent.push(t), false), later);
    expect(sentRows(db)).not.toContain("6h");
    await runCron(db, async (t) => (sent.push(t), true), at(later, 15 * 60_000));
    expect(sentRows(db)).toContain("6h");
    expect(sent.filter((t) => t.includes("less than 6 hours"))).toHaveLength(2); // gagal + ulang
  });

  it("deadline berubah → reminder mulai lagi dari threshold yang sesuai", async () => {
    const { db, sent } = setup([deadline(20 * H)]);
    const send = async (t: string) => (sent.push(t), true);
    await runCron(db, send, NOON);
    db.raw.prepare("UPDATE snapshot SET json = ? WHERE kind = 'deadlines'").run(JSON.stringify([deadline(50 * H)]));
    await runCron(db, send, at(NOON, 15 * 60_000));
    expect(sent.at(-1)).toContain("less than 3 days");
  });

  it("catatan reminder deadline yang lewat > 24 jam dibuang", async () => {
    const { db } = setup([deadline(20 * H)]);
    await runCron(db, async () => true, NOON);
    expect(sentRows(db)).toHaveLength(3);
    await runCron(db, async () => true, at(NOON, 45 * H)); // due + 25 jam
    expect(sentRows(db)).toEqual([]);
  });

  it("snapshot pertama datang belakangan → seeding terjadi saat itu, bukan banjir reminder", async () => {
    const { db, sent } = setup([], null);
    const send = async (t: string) => (sent.push(t), true);
    await runCron(db, send, NOON); // belum ada snapshot
    const put = db.raw.prepare("INSERT INTO snapshot (kind, json, pushed_at) VALUES (?, ?, ?)");
    put.run("deadlines", JSON.stringify([deadline(20 * H), { ...deadline(2 * H), uid: "u2" }]), NOON);
    await runCron(db, send, at(NOON, 15 * 60_000));
    expect(sent.filter((t) => t.startsWith("⏳"))).toHaveLength(0);
    expect(sent.at(-1)).toBe("✅ Bot active. Watching 2 deadlines.");
  });

  it("D1 error di bagian reminder tidak menghentikan peringatan basi", async () => {
    const { db, sent } = setup([deadline(20 * H)], at(NOON, -4 * 24 * H));
    const real = db.prepare.bind(db);
    (db as { prepare: unknown }).prepare = (sql: string) => {
      if (sql.includes("FROM reminder_sent")) throw new Error("d1");
      return real(sql);
    };
    await runCron(db, async (t) => (sent.push(t), true), NOON);
    expect(sent.some((t) => t.startsWith("⚠️"))).toBe(true);
  });

  it("tugas baru & deadline berubah: run pertama diam, berikutnya dikabarkan sekali", async () => {
    const { db, sent } = setup([deadline(20 * H)]);
    const send = async (t: string) => (sent.push(t), true);
    await runCron(db, send, NOON);
    expect(sent.some((t) => t.startsWith("🆕") || t.startsWith("✏️"))).toBe(false);

    const added = { uid: "u9", title: "Essay", course: "BD", dueAt: at(NOON, 100 * H) };
    db.raw
      .prepare("UPDATE snapshot SET json = ? WHERE kind = 'deadlines'")
      .run(JSON.stringify([deadline(30 * H), added]));
    const t2 = at(NOON, 15 * 60_000);
    await runCron(db, send, t2);
    await runCron(db, send, at(t2, 15 * 60_000));
    expect(sent.filter((t) => t.startsWith("🆕"))).toHaveLength(1);
    expect(sent.filter((t) => t.startsWith("✏️"))).toHaveLength(1);
  });

  it("kabar tugas baru yang gagal terkirim dicoba lagi", async () => {
    const { db, sent } = setup([deadline(200 * H)]);
    await runCron(db, async () => true, NOON); // seed
    const added = { uid: "u2", title: "Essay", course: null, dueAt: at(NOON, 100 * H) };
    db.raw.prepare("UPDATE snapshot SET json = ? WHERE kind = 'deadlines'").run(JSON.stringify([deadline(200 * H), added]));
    await runCron(db, async () => false, at(NOON, 15 * 60_000));
    await runCron(db, async (t) => (sent.push(t), true), at(NOON, 30 * 60_000));
    await runCron(db, async (t) => (sent.push(t), true), at(NOON, 45 * 60_000));
    expect(sent.filter((t) => t.startsWith("🆕"))).toHaveLength(1);
  });

  it("snapshot kosong tidak di-seed → push pertama berisi tidak membanjiri", async () => {
    const { db, sent } = setup([]);
    const send = async (t: string) => (sent.push(t), true);
    await runCron(db, send, NOON);
    db.raw.prepare("UPDATE snapshot SET json = ? WHERE kind = 'deadlines'").run(JSON.stringify([deadline(20 * H), { ...deadline(100 * H), uid: "u2" }]));
    await runCron(db, send, at(NOON, 15 * 60_000));
    expect(sent.filter((t) => t.startsWith("🆕") || t.startsWith("⏳"))).toHaveLength(0);
    expect(sent.at(-1)).toBe("✅ Bot active. Watching 2 deadlines.");
  });

  it("meta rusak → seed ulang diam-diam, bukan macet", async () => {
    const { db, sent } = setup([deadline(100 * H)]);
    db.raw.prepare("INSERT INTO meta (key, value) VALUES ('notified_deadlines', '{rusak')").run();
    db.raw.prepare("INSERT INTO meta (key, value) VALUES ('reminders_seeded', 'x')").run();
    await runCron(db, async (t) => (sent.push(t), true), NOON);
    expect(sent.some((t) => t.startsWith("🆕"))).toBe(false);
    const row = db.raw.prepare("SELECT value FROM meta WHERE key = 'notified_deadlines'").all()[0] as { value: string };
    expect(JSON.parse(row.value)).toHaveProperty("u1");
  });

  it("deadline hilang (selesai) lalu muncul lagi dengan due sama → tidak diumumkan ulang", async () => {
    const { db, sent } = setup([deadline(100 * H)]);
    const send = async (t: string) => (sent.push(t), true);
    await runCron(db, send, NOON);
    const set = (json: string) => db.raw.prepare("UPDATE snapshot SET json = ? WHERE kind = 'deadlines'").run(json);
    set(JSON.stringify([{ ...deadline(200 * H), uid: "other", title: "Other" }]));
    await runCron(db, send, at(NOON, 15 * 60_000));
    set(JSON.stringify([{ ...deadline(200 * H), uid: "other", title: "Other" }, deadline(100 * H)]));
    await runCron(db, send, at(NOON, 30 * 60_000));
    expect(sent.filter((t) => t.includes("<b>Quiz</b>") && t.startsWith("🆕"))).toHaveLength(0);
  });

  it("morning brief 06:30 WIB sekali per hari", async () => {
    const { db, sent } = setup([]);
    const send = async (t: string) => (sent.push(t), true);
    const brief = "2026-11-10T23:30:00.000Z"; // Rab 11 Nov 06:30 WIB
    db.raw.prepare("UPDATE snapshot SET pushed_at = ?").run(at(brief, -H));
    db.raw.prepare("INSERT INTO inbox_commands (id, type, payload, created_at) VALUES (?, 'add', ?, ?)").run("c1", '{"title":"Buy paper"}', brief);
    await runCron(db, send, brief);
    await runCron(db, send, at(brief, 15 * 60_000));
    const briefs = sent.filter((t) => t.startsWith("🌅"));
    expect(briefs).toHaveLength(1);
    expect(briefs[0]).toContain("Buy paper");
  });

  it("data basi > 3 hari: peringatan maksimal sekali per 24 jam", async () => {
    const { db, sent } = setup([], at(NOON, -4 * 24 * H));
    const send = async (t: string) => (sent.push(t), true);
    await runCron(db, send, NOON);
    await runCron(db, send, at(NOON, 2 * H));
    await runCron(db, send, at(NOON, 24 * H));
    expect(sent.filter((t) => t.startsWith("⚠️"))).toHaveLength(2);
  });

  it("belum pernah ada snapshot: tidak ada reminder/brief, cuma peringatan basi", async () => {
    const { db, sent } = setup([], null);
    await runCron(db, async (t) => (sent.push(t), true), NOON);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toContain("(never)");
  });
});
