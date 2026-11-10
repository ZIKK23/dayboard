// Query SQLite untuk focus_sessions. SQL polos + parameter binding.
import { execute, select, type FocusSessionRow } from "@/lib/db";
import { jakartaDayRange } from "@/lib/time";
import type { DbOp } from "./runtime";

/** Sesi aktif (ended_at NULL) terbaru, kalau ada. */
export async function loadActiveSession(): Promise<FocusSessionRow | undefined> {
  const rows = await select<FocusSessionRow>(
    "SELECT * FROM focus_sessions WHERE ended_at IS NULL ORDER BY started_at DESC LIMIT 1",
  );
  return rows[0];
}

export async function applyDbOp(o: DbOp): Promise<void> {
  switch (o.op) {
    case "insert": {
      const s = o.session;
      await execute(
        `INSERT INTO focus_sessions
           (id, task_id, project_id, lms_deadline_id, label, planned_minutes, started_at, paused_at, paused_ms, last_tick_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [s.id, s.taskId, s.projectId, s.lmsDeadlineId, s.label, s.plannedMinutes, s.startedAt, s.pausedAt, s.pausedMs, s.lastTickAt],
      );
      // Task yang difokuskan otomatis jadi "doing" (kecuali sudah selesai).
      if (s.taskId) {
        await execute("UPDATE tasks SET status = 'doing', updated_at = $2 WHERE id = $1 AND status <> 'done'", [s.taskId, s.startedAt]);
      }
      return;
    }
    case "update": {
      const s = o.session;
      await execute(
        "UPDATE focus_sessions SET paused_at = $2, paused_ms = $3, last_tick_at = $4 WHERE id = $1 AND ended_at IS NULL",
        [s.id, s.pausedAt, s.pausedMs, s.lastTickAt],
      );
      return;
    }
    case "close": {
      const r = o.record;
      await execute(
        `UPDATE focus_sessions SET paused_at = NULL, paused_ms = $2, last_tick_at = $3, ended_at = $4, end_reason = $5
         WHERE id = $1`,
        [r.id, r.pausedMs, r.lastTickAt, r.endedAt, r.endReason],
      );
      return;
    }
  }
}

/** Sesi fokus yang dimulai hari ini (zona Asia/Jakarta). */
export function listTodaySessions(now: string): Promise<FocusSessionRow[]> {
  const { start, end } = jakartaDayRange(now);
  return select<FocusSessionRow>(
    "SELECT * FROM focus_sessions WHERE started_at >= $1 AND started_at < $2 ORDER BY started_at",
    [start, end],
  );
}

/** Sesi fokus yang dimulai di rentang [start, end) — untuk grafik mingguan. */
export function listSessionsBetween(start: string, end: string): Promise<FocusSessionRow[]> {
  return select<FocusSessionRow>(
    "SELECT * FROM focus_sessions WHERE started_at >= $1 AND started_at < $2 ORDER BY started_at",
    [start, end],
  );
}
