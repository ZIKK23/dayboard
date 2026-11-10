// Webhook Telegram (POST /telegram). Diverifikasi lewat header secret token, hanya melayani TG_CHAT_ID.
// Balasan dikirim sebagai isi respons webhook (method sendMessage), jadi tidak perlu fetch ke API
// Telegram dan TG_TOKEN tidak dipakai di sini.
import { clipText, escapeHtml, formatDeadlineList, formatToday } from "@dayboard/shared";
import { json, readJson, secretEquals } from "./http";
import { readSnapshot } from "./snapshot";

export interface TelegramEnv {
  DB: D1Database;
  TG_CHAT_ID: string;
  TG_WEBHOOK_SECRET: string;
}

export const HELP = [
  "<b>Dayboard</b>",
  "/today — agenda, deadlines in 7 days, priority tasks",
  "/deadline — all active deadlines",
  "/add &lt;title&gt; — add a task to the laptop inbox",
].join("\n");

/** "/add@DayboardBot Revisi bab 3" → { cmd: "add", arg: "Revisi bab 3" }. Bukan command → null. */
export function parseCommand(text: string): { cmd: string; arg: string } | null {
  const m = /^\/([a-z]+)(?:@\w+)?(?:\s+([\s\S]*))?$/i.exec(text.trim());
  if (!m) return null;
  return { cmd: m[1]!.toLowerCase(), arg: (m[2] ?? "").trim() };
}

const reply = (chatId: number | string, text: string) =>
  json({
    method: "sendMessage",
    chat_id: chatId,
    text,
    parse_mode: "HTML",
    link_preview_options: { is_disabled: true },
  });

/** Respons kosong 200: Telegram tidak mengulang kiriman, dan tidak ada apa pun yang dibalas. */
const ignore = () => new Response(null, { status: 200 });

async function pendingAdds(db: D1Database): Promise<string[]> {
  const { results } = await db
    .prepare("SELECT payload FROM inbox_commands WHERE type = 'add' AND acked_at IS NULL ORDER BY created_at")
    .all<{ payload: string }>();
  return results.flatMap((r) => {
    try {
      const title = (JSON.parse(r.payload) as { title?: unknown }).title;
      return typeof title === "string" ? [title] : [];
    } catch {
      return [];
    }
  });
}

export async function handleTelegram(request: Request, env: TelegramEnv, now: string): Promise<Response> {
  const secret = request.headers.get("x-telegram-bot-api-secret-token") ?? "";
  if (!(await secretEquals(secret, env.TG_WEBHOOK_SECRET))) return json({ error: "unauthorized" }, 401);

  const update = (await readJson(request, 64 * 1024)) as
    | { update_id?: number; message?: { chat?: { id?: number }; text?: string; date?: number } }
    | undefined;
  const chatId = update?.message?.chat?.id;
  const text = update?.message?.text;
  // Hanya chat milik sendiri; selain itu diam (tanpa balasan, tanpa log isi).
  if (chatId === undefined || String(chatId) !== env.TG_CHAT_ID?.trim() || typeof text !== "string") return ignore();

  try {
    return await runCommand(text, chatId, `tg-${update?.update_id}-${update?.message?.date}`, env, now);
  } catch (e) {
    // Tetap 200 supaya Telegram tidak mengulang, tapi user diberi tahu. Log cuma tipe error.
    console.error("telegram command gagal", e instanceof Error ? e.name : typeof e);
    return reply(chatId, "⚠️ Couldn't process that, try again in a bit.");
  }
}

/**
 * `commandId` diturunkan dari update Telegram (update_id + waktu pesan), jadi kiriman ulang update
 * yang sama tidak membuat command kedua (desktop memakai id ini sebagai id task).
 */
async function runCommand(text: string, chatId: number, commandId: string, env: TelegramEnv, now: string): Promise<Response> {
  const command = parseCommand(text);
  if (!command) return reply(chatId, HELP);

  switch (command.cmd) {
    case "today": {
      const [{ data, pushedAt }, adds] = await Promise.all([readSnapshot(env.DB), pendingAdds(env.DB)]);
      return reply(chatId, formatToday({ data, pushedAt, pendingAdds: adds, now }));
    }
    case "deadline": {
      const { data, pushedAt } = await readSnapshot(env.DB);
      return reply(chatId, formatDeadlineList(data.deadlines, pushedAt, now));
    }
    case "add": {
      const title = clipText(command.arg.replace(/\s+/g, " "));
      if (!title) return reply(chatId, "Format: /add &lt;title&gt;\nExample: /add Revise chapter 3");
      await env.DB.prepare(
        "INSERT INTO inbox_commands (id, type, payload, created_at) VALUES (?1, 'add', ?2, ?3) ON CONFLICT(id) DO NOTHING",
      )
        .bind(commandId, JSON.stringify({ title }), now)
        .run();
      return reply(chatId, `📥 Added to inbox: <b>${escapeHtml(title)}</b>\nSyncs when the laptop is online.`);
    }
    default:
      return reply(chatId, HELP);
  }
}
