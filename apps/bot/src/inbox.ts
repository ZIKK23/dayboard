// GET /inbox & POST /inbox/ack: command dari bot (/add, /done) yang menunggu diterapkan desktop.
// Desktop menjaga idempotensi lewat tabel lokal `inbox_applied`, jadi pull ulang aman.
import { parseInboxAck, parseInboxCommand, type InboxCommand } from "@dayboard/shared";
import { json, readJson } from "./http";

const PRUNE_AFTER_MS = 30 * 24 * 60 * 60_000;

export async function getInbox(db: D1Database): Promise<Response> {
  const { results } = await db
    .prepare(
      `SELECT id, type, payload, created_at FROM inbox_commands
       WHERE acked_at IS NULL ORDER BY created_at LIMIT 100`,
    )
    .all<{ id: string; type: string; payload: string; created_at: string }>();
  const commands: InboxCommand[] = [];
  for (const r of results) {
    let payload: unknown;
    try {
      payload = JSON.parse(r.payload);
    } catch {
      continue;
    }
    const c = parseInboxCommand({ id: r.id, type: r.type, payload, createdAt: r.created_at });
    if (c) commands.push(c);
  }
  return json({ commands });
}

export async function ackInbox(request: Request, db: D1Database, now: string): Promise<Response> {
  const body = parseInboxAck(await readJson(request, 64 * 1024));
  if (!body) return json({ error: "invalid_ack" }, 400);
  const pruneBefore = new Date(Date.parse(now) - PRUNE_AFTER_MS).toISOString();
  const [update] = await db.batch([
    // Satu statement untuk semua id: json_each mengurai array id yang di-bind sebagai teks JSON.
    db
      .prepare(
        `UPDATE inbox_commands SET acked_at = ?1
         WHERE acked_at IS NULL AND id IN (SELECT value FROM json_each(?2))`,
      )
      .bind(now, JSON.stringify(body.ids)),
    // Buang yang sudah di-ack lama, juga command rusak yang tak pernah bisa diterapkan (tak pernah di-ack).
    db.prepare("DELETE FROM inbox_commands WHERE COALESCE(acked_at, created_at) < ?1").bind(pruneBefore),
  ]);
  return json({ acked: update?.meta.changes ?? 0 });
}

/** Judul /add yang belum diterapkan desktop (tampil di /today & brief sebagai inbox belum sinkron). */
export async function pendingAdds(db: D1Database): Promise<string[]> {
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
