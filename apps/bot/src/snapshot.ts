// PUT /snapshot: desktop mengirim salinan ringkas, Worker MENGGANTI tiap kind utuh (D6).
// Diff tugas baru/deadline berubah menyusul di task P2 "Deteksi tugas baru".
import { parseSnapshotPush, type SnapshotKind, type SnapshotPush } from "@dayboard/shared";
import { json, readJson } from "./http";

export async function putSnapshot(request: Request, db: D1Database, now: string): Promise<Response> {
  const body = parseSnapshotPush(await readJson(request));
  if (!body) return json({ error: "invalid_snapshot" }, 400);

  const kinds: Record<SnapshotKind, unknown> = {
    deadlines: body.deadlines,
    tasks: body.tasks,
    agenda: body.agenda,
    focus_today: body.focusToday,
  };
  const upsert = db.prepare(
    `INSERT INTO snapshot (kind, json, pushed_at) VALUES (?1, ?2, ?3)
     ON CONFLICT(kind) DO UPDATE SET json = excluded.json, pushed_at = excluded.pushed_at`,
  );
  const meta = db.prepare(
    "INSERT INTO meta (key, value) VALUES (?1, ?2) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  );
  // batch() di D1 = satu transaksi: semua kind terganti bersamaan atau tidak sama sekali.
  await db.batch([
    ...Object.entries(kinds).map(([kind, value]) => upsert.bind(kind, JSON.stringify(value), now)),
    meta.bind("last_push_at", now),
  ]);
  return json({ ok: true, pushedAt: now });
}


/** Baca snapshot tersimpan untuk balasan bot. Kind yang belum pernah di-push → kosong. */
export async function readSnapshot(db: D1Database): Promise<{ data: SnapshotPush; pushedAt: string | null }> {
  const { results } = await db
    .prepare("SELECT kind, json, pushed_at FROM snapshot")
    .all<{ kind: SnapshotKind; json: string; pushed_at: string }>();
  const by = new Map(results.map((r) => [r.kind, r]));
  const get = <T>(kind: SnapshotKind, fallback: T): T => {
    const row = by.get(kind);
    return row ? (JSON.parse(row.json) as T) : fallback;
  };
  const pushedAt = results.map((r) => r.pushed_at).sort().pop() ?? null;
  return {
    data: {
      generatedAt: pushedAt ?? "",
      deadlines: get("deadlines", []),
      tasks: get("tasks", []),
      agenda: get("agenda", []),
      focusToday: get("focus_today", { minutes: 0 }),
    },
    pushedAt,
  };
}
