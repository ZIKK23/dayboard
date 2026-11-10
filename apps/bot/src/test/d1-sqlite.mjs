// D1 tiruan di atas node:sqlite KHUSUS untuk test: skema diambil dari migration asli, jadi SQL
// cron/inbox/snapshot dites terhadap database sungguhan, bukan mock. Hanya API D1 yang dipakai bot.
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const MIGRATION = fileURLToPath(new URL("../../migrations/0001_init.sql", import.meta.url));

export function createD1() {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(MIGRATION, "utf-8"));

  const statement = (sql, args = []) => ({
    sql,
    args,
    bind: (...a) => statement(sql, a),
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    first: async () => db.prepare(sql).get(...args) ?? null,
    run: async () => {
      const r = db.prepare(sql).run(...args);
      return { meta: { changes: Number(r.changes) } };
    },
  });

  return {
    prepare: (sql) => statement(sql),
    batch: async (stmts) => {
      db.exec("BEGIN");
      try {
        const out = [];
        for (const s of stmts) out.push(await s.run());
        db.exec("COMMIT");
        return out;
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
    /** Akses mentah untuk assert di test. */
    raw: db,
  };
}
