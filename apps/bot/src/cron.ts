// Cron */15 (section 6.1): reminder deadline, morning brief 06:30 WIB, peringatan data basi.
// Logika keputusan murni ada di @dayboard/shared (reminders.ts); di sini cuma baca/tulis D1 + kirim.
// Prinsip: tandai "terkirim" HANYA setelah Telegram menjawab ok, supaya pesan yang gagal dicoba lagi
// di putaran berikutnya.
import {
  dueReminders,
  formatActivated,
  formatBrief,
  formatReminder,
  formatStale,
  normalizeDue,
  sentKey,
  shouldSendBrief,
  shouldWarnStale,
  wibDateKey,
} from "@dayboard/shared";
import { pendingAdds } from "./inbox";
import { readSnapshot } from "./snapshot";

/** Kirim satu pesan; true kalau Telegram menerima. */
export type Send = (text: string) => Promise<boolean>;

export interface CronEnv {
  TG_TOKEN: string;
  TG_CHAT_ID: string;
}

/** Pengirim lewat Bot API. Log hanya status code (URL memuat token, isi pesan memuat data). */
export function telegramSender(env: CronEnv): Send {
  return async (text) => {
    try {
      const res = await fetch(`https://api.telegram.org/bot${env.TG_TOKEN}/sendMessage`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          chat_id: env.TG_CHAT_ID,
          text,
          parse_mode: "HTML",
          link_preview_options: { is_disabled: true },
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) console.error("telegram send gagal", res.status);
      return res.ok;
    } catch (e) {
      console.error("telegram send gagal", e instanceof Error ? e.name : typeof e);
      return false;
    }
  };
}

const PRUNE_SENT_AFTER_MS = 24 * 60 * 60_000;

async function readMeta(db: D1Database): Promise<Map<string, string>> {
  const { results } = await db.prepare("SELECT key, value FROM meta").all<{ key: string; value: string }>();
  return new Map(results.map((r) => [r.key, r.value]));
}

const setMeta = (db: D1Database, key: string, value: string) =>
  db.prepare("INSERT INTO meta (key, value) VALUES (?1, ?2) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(key, value);

/** Jalankan satu bagian cron; gagal di satu bagian tidak menghentikan bagian lain. Log cuma tipe error. */
async function section(name: string, fn: () => Promise<void>): Promise<void> {
  try {
    await fn();
  } catch (e) {
    console.error(`cron ${name} gagal`, e instanceof Error ? e.name : typeof e);
  }
}

export async function runCron(db: D1Database, send: Send, now: string): Promise<void> {
  const [{ data, pushedAt }, meta] = await Promise.all([readSnapshot(db), readMeta(db)]);

  // ---- reminder deadline ----
  await section("reminder", async () => {
    if (!pushedAt) return;
    const { results } = await db
      .prepare("SELECT deadline_uid, due_at, threshold FROM reminder_sent")
      .all<{ deadline_uid: string; due_at: string; threshold: string }>();
    const sent = new Set(results.map((r) => sentKey(r.deadline_uid, r.due_at, r.threshold)));
    const mark = db.prepare(
      "INSERT INTO reminder_sent (deadline_uid, due_at, threshold, sent_at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT DO NOTHING",
    );
    const due = dueReminders(data.deadlines, sent, now);

    if (!meta.has("reminders_seeded")) {
      // Run pertama: jangan banjiri chat dengan reminder yang sudah dikirim lms-reminder.
      // Threshold yang SUDAH terlewati ditandai tanpa dikirim; threshold berikutnya jalan normal.
      await db.batch([
        ...due.flatMap((r) => r.mark.map((k) => mark.bind(r.deadline.uid, normalizeDue(r.deadline.dueAt), k, now))),
        setMeta(db, "reminders_seeded", now),
      ]);
      const watching = data.deadlines.filter((d) => Date.parse(d.dueAt) > Date.parse(now)).length;
      await send(formatActivated(watching));
    } else {
      for (const r of due) {
        if (await send(formatReminder(r))) {
          await db.batch(r.mark.map((k) => mark.bind(r.deadline.uid, normalizeDue(r.deadline.dueAt), k, now)));
        }
      }
    }

    // Deadline yang sudah lewat tidak dipantau lagi: catatannya dibuang.
    const pruneBefore = new Date(Date.parse(now) - PRUNE_SENT_AFTER_MS).toISOString();
    await db.prepare("DELETE FROM reminder_sent WHERE due_at < ?1").bind(pruneBefore).run();
  });

  // ---- morning brief ----
  await section("brief", async () => {
    if (!pushedAt || !shouldSendBrief(meta.get("brief_sent_date") ?? null, now)) return;
    const adds = await pendingAdds(db);
    if (await send(formatBrief({ data, pushedAt, pendingAdds: adds, now }))) {
      await setMeta(db, "brief_sent_date", wibDateKey(now)).run();
    }
  });

  // ---- peringatan data basi ----
  await section("stale", async () => {
    if (!shouldWarnStale(pushedAt, meta.get("stale_warned_at") ?? null, now)) return;
    if (await send(formatStale(pushedAt))) await setMeta(db, "stale_warned_at", now).run();
  });
}
