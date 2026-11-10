// PUT /snapshot: desktop mengirim salinan ringkas, Worker MENGGANTI tiap kind utuh (D6).
// Diff tugas baru/deadline berubah menyusul di task P2 "Deteksi tugas baru".
import { parseSnapshotPush, type SnapshotKind } from "@dayboard/shared";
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

