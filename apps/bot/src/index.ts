// Worker "dayboard-bot" (Phase 2): endpoint sync desktop, webhook Telegram, cron */15.
import { runCron, telegramSender } from "./cron";
import { ackInbox, getInbox } from "./inbox";
import { isAuthorized, json } from "./http";
import { putSnapshot } from "./snapshot";
import { handleTelegram } from "./telegram";

export interface Env {
  DB: D1Database;
  /** Bearer token desktop → Worker. */
  DEVICE_TOKEN: string;
  TG_TOKEN: string;
  TG_CHAT_ID: string;
  TG_WEBHOOK_SECRET: string;
}

/** Endpoint khusus desktop (Bearer DEVICE_TOKEN). */
const DEVICE_ROUTES: Record<string, (req: Request, env: Env, now: string) => Promise<Response>> = {
  "PUT /snapshot": (req, env, now) => putSnapshot(req, env.DB, now),
  "GET /inbox": (_req, env) => getInbox(env.DB),
  "POST /inbox/ack": (req, env, now) => ackInbox(req, env.DB, now),
};

export default {
  async fetch(request, env): Promise<Response> {
    const { pathname } = new URL(request.url);

    // Cek hidup + D1 terhubung & ter-migrate. Tidak mengembalikan data apa pun.
    if (request.method === "GET" && pathname === "/health") {
      try {
        await env.DB.prepare("SELECT 1 FROM snapshot LIMIT 1").all();
        return json({ ok: true });
      } catch {
        return json({ ok: false, error: "db" }, 500);
      }
    }

    const route = DEVICE_ROUTES[`${request.method} ${pathname}`];
    if (route) {
      if (!(await isAuthorized(request, env.DEVICE_TOKEN))) return json({ error: "unauthorized" }, 401);
      try {
        return await route(request, env, new Date().toISOString());
      } catch (e) {
        // Log cuma tipe error, tanpa body request.
        console.error("device route gagal", e instanceof Error ? e.name : typeof e);
        return json({ error: "internal" }, 500);
      }
    }

    if (request.method === "POST" && pathname === "/telegram") {
      try {
        return await handleTelegram(request, env, new Date().toISOString());
      } catch (e) {
        console.error("telegram gagal", e instanceof Error ? e.name : typeof e);
        // Error sebelum chat terverifikasi (mis. body rusak). 200 supaya Telegram tidak mengulang.
        return new Response(null, { status: 200 });
      }
    }

    return json({ error: "not_found" }, 404);
  },

  async scheduled(controller, env, ctx): Promise<void> {
    // Pakai waktu jadwal (bukan waktu eksekusi) supaya pemanggilan yang telat tetap masuk jendela brief.
    ctx.waitUntil(
      runCron(env.DB, telegramSender(env), new Date(controller.scheduledTime).toISOString()).catch((e) =>
        console.error("cron gagal", e instanceof Error ? e.name : typeof e),
      ),
    );
  },
} satisfies ExportedHandler<Env>;
