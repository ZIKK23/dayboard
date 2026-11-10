import { describe, expect, it } from "vitest";
import { handleTelegram, HELP, parseCommand } from "./telegram";

describe("parseCommand", () => {
  it("command + argumen, dengan/tanpa @bot", () => {
    expect(parseCommand("/today")).toEqual({ cmd: "today", arg: "" });
    expect(parseCommand(" /ADD@DayboardBot  Revisi bab 3 ")).toEqual({ cmd: "add", arg: "Revisi bab 3" });
    expect(parseCommand("/add baris1\nbaris2")).toEqual({ cmd: "add", arg: "baris1\nbaris2" });
  });
  it("bukan command", () => {
    expect(parseCommand("halo")).toBeNull();
    expect(parseCommand("/")).toBeNull();
  });
});

const NOW = "2026-11-10T03:00:00.000Z";

/** D1 palsu: mencatat statement yang dijalankan; SELECT selalu kosong. */
function fakeDb() {
  const runs: { sql: string; args: unknown[] }[] = [];
  const stmt = (sql: string, args: unknown[] = []) => ({
    bind: (...a: unknown[]) => stmt(sql, a),
    run: async () => {
      runs.push({ sql, args });
      return {};
    },
    all: async () => ({ results: [] }),
  });
  return { db: { prepare: (sql: string) => stmt(sql) } as unknown as D1Database, runs };
}

const env = (db: D1Database) => ({ DB: db, TG_CHAT_ID: "42", TG_WEBHOOK_SECRET: "hook-secret" });
const update = (text: string, chatId = 42, secret = "hook-secret") =>
  new Request("https://x.test/telegram", {
    method: "POST",
    headers: { "x-telegram-bot-api-secret-token": secret },
    body: JSON.stringify({ update_id: 1001, message: { chat: { id: chatId }, text, date: 1762743600 } }),
  });

describe("handleTelegram", () => {
  it("tolak secret salah", async () => {
    const { db } = fakeDb();
    expect((await handleTelegram(update("/today", 42, "salah"), env(db), NOW)).status).toBe(401);
  });

  it("chat lain diabaikan tanpa balasan", async () => {
    const { db, runs } = fakeDb();
    const res = await handleTelegram(update("/add bocor", 7), env(db), NOW);
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("");
    expect(runs).toHaveLength(0);
  });

  it("/add masuk inbox_commands dan dibalas", async () => {
    const { db, runs } = fakeDb();
    const body = (await (await handleTelegram(update("/add Beli <kertas>"), env(db), NOW)).json()) as Record<string, unknown>;
    expect(runs).toHaveLength(1);
    expect(runs[0]!.args[1]).toBe(JSON.stringify({ title: "Beli <kertas>" }));
    expect(body).toMatchObject({ method: "sendMessage", chat_id: 42, parse_mode: "HTML" });
    expect(body.text).toContain("Beli &lt;kertas&gt;");
  });

  it("/add: id dari update Telegram (retry tidak dobel), baris baru dirapikan", async () => {
    const { db, runs } = fakeDb();
    await handleTelegram(update("/add baris1\n  baris2"), env(db), NOW);
    expect(runs[0]!.sql).toContain("ON CONFLICT(id) DO NOTHING");
    expect(runs[0]!.args[0]).toBe("tg-1001-1762743600");
    expect(runs[0]!.args[1]).toBe(JSON.stringify({ title: "baris1 baris2" }));
  });

  it("DB error → tetap 200 dengan pesan gagal", async () => {
    const db = {
      prepare: () => ({ bind: () => ({ run: async () => Promise.reject(new Error("d1")) }) }),
    } as unknown as D1Database;
    const res = await handleTelegram(update("/add x"), env(db), NOW);
    expect(res.status).toBe(200);
    expect(((await res.json()) as { text: string }).text).toContain("Couldn't process");
  });

  it("/add kosong → contoh format, tidak menyimpan", async () => {
    const { db, runs } = fakeDb();
    const body = (await (await handleTelegram(update("/add   "), env(db), NOW)).json()) as { text: string };
    expect(body.text).toContain("Format: /add");
    expect(runs).toHaveLength(0);
  });

  it("/today dari snapshot kosong, teks biasa → bantuan", async () => {
    const { db } = fakeDb();
    const today = (await (await handleTelegram(update("/today"), env(db), NOW)).json()) as { text: string };
    expect(today.text).toContain("never synced");
    const help = (await (await handleTelegram(update("halo"), env(db), NOW)).json()) as { text: string };
    expect(help.text).toBe(HELP);
  });
});
