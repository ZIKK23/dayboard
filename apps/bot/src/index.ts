// Worker "dayboard-bot" (Phase 2). Endpoint snapshot/inbox/telegram dan isi cron menyusul di task P2 berikutnya.

export interface Env {
  DB: D1Database;
  /** Bearer token desktop → Worker. */
  DEVICE_TOKEN: string;
  TG_TOKEN: string;
  TG_CHAT_ID: string;
  TG_WEBHOOK_SECRET: string;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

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

    return json({ error: "not_found" }, 404);
  },

  async scheduled(_controller, _env, _ctx): Promise<void> {
    // Cron */15: brief pagi, reminder deadline, peringatan basi (task P2 cron).
  },
} satisfies ExportedHandler<Env>;
