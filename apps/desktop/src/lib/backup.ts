// Backup harian SQLite: `VACUUM INTO <folder backup>\dayboard-YYYY-MM-DD.db` (tanggal WIB),
// lalu file lama dipangkas di Rust (`backup_prune`) supaya tersisa 7 file terbaru.
import { invoke } from "@tauri-apps/api/core";
import { execute, getSetting, setSetting } from "./db";
import { jakartaDateKey, nowIso } from "./time";
import { loadSettings } from "@/features/settings/queries";

export const BACKUP_KEEP = 7;
const STATE_KEY = "backup";

export type BackupState = {
  /** Tanggal WIB backup sukses terakhir, "YYYY-MM-DD". */
  lastDate: string | null;
  lastAt: string | null;
  error: string | null;
};

export const backupFileName = (now: string) => `dayboard-${jakartaDateKey(now)}.db`;

export function backupPath(dir: string, now: string): string {
  return `${dir.replace(/[\\/]+$/, "")}\\${backupFileName(now)}`;
}

/** Backup perlu dibuat kalau belum ada backup sukses untuk tanggal WIB hari ini. */
export function shouldBackup(state: BackupState | undefined, now: string): boolean {
  return state?.lastDate !== jakartaDateKey(now);
}

export function loadBackupState(): Promise<BackupState | undefined> {
  return getSetting<BackupState>(STATE_KEY);
}

let inflight: Promise<BackupState | null> | null = null;

/** Jalankan backup kalau folder sudah diatur dan hari ini belum di-backup. null = folder belum diatur. */
export function runDailyBackup(): Promise<BackupState | null> {
  inflight ??= run().finally(() => {
    inflight = null;
  });
  return inflight;
}

async function run(): Promise<BackupState | null> {
  const now = nowIso();
  const { backupDir } = await loadSettings();
  if (!backupDir) return null;
  const prev = await loadBackupState();
  if (!shouldBackup(prev, now)) return prev ?? null;

  let next: BackupState;
  try {
    await execute("VACUUM INTO $1", [backupPath(backupDir, now)]);
    await invoke<number>("backup_prune", { dir: backupDir, keep: BACKUP_KEEP });
    next = { lastDate: jakartaDateKey(now), lastAt: now, error: null };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    // File hari ini sudah ada (mis. state hilang): anggap sudah di-backup.
    next = /already exists/i.test(msg)
      ? { lastDate: jakartaDateKey(now), lastAt: prev?.lastAt ?? now, error: null }
      : { lastDate: prev?.lastDate ?? null, lastAt: prev?.lastAt ?? null, error: msg };
  }
  await setSetting(STATE_KEY, next);
  return next;
}
