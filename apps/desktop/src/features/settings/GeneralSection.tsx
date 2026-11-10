import { useEffect, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { HardDriveDownload, Power, SlidersHorizontal, Smile } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { disable as disableAutostart, enable as enableAutostart, isEnabled as autostartEnabled } from "@tauri-apps/plugin-autostart";
import { loadBackupState, runDailyBackup, BACKUP_KEEP, type BackupState } from "@/lib/backup";
import { formatRelative, nowIso } from "@/lib/time";
import { DEFAULT_SETTINGS, SETTING_LIMITS, normalizeSettings, type AppSettings } from "./settings";
import { loadSettings, saveSettings } from "./queries";
import { Section, StatusText } from "./Section";

type NumberField = keyof typeof SETTING_LIMITS;

const NUMBER_FIELDS: { field: NumberField; label: string }[] = [
  { field: "focusMinutes", label: "Focus length (min)" },
  { field: "breakMinutes", label: "Break length (min)" },
  { field: "fetchIntervalMinutes", label: "LMS & calendar fetch interval (min)" },
  { field: "dailyGoalMinutes", label: "Daily focus goal (min)" },
];

export function GeneralSection() {
  // Input disimpan sebagai string supaya user bebas mengetik; dinormalisasi saat simpan.
  const [form, setForm] = useState<Record<NumberField, string>>({
    focusMinutes: String(DEFAULT_SETTINGS.focusMinutes),
    breakMinutes: String(DEFAULT_SETTINGS.breakMinutes),
    fetchIntervalMinutes: String(DEFAULT_SETTINGS.fetchIntervalMinutes),
    dailyGoalMinutes: String(DEFAULT_SETTINGS.dailyGoalMinutes),
  });
  const [displayName, setDisplayName] = useState("");
  const [backupDir, setBackupDir] = useState<string | null>(null);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [backup, setBackup] = useState<BackupState | undefined>(undefined);
  const [autostart, setAutostart] = useState<boolean | null>(null);

  function fill(s: AppSettings) {
    setForm({
      focusMinutes: String(s.focusMinutes),
      breakMinutes: String(s.breakMinutes),
      fetchIntervalMinutes: String(s.fetchIntervalMinutes),
      dailyGoalMinutes: String(s.dailyGoalMinutes),
    });
    setDisplayName(s.displayName ?? "");
    setBackupDir(s.backupDir);
  }

  useEffect(() => {
    loadSettings()
      .then(fill)
      .catch((e) => setStatus({ ok: false, text: String(e) }));
    loadBackupState().then(setBackup).catch(() => {});
    autostartEnabled().then(setAutostart).catch(() => setAutostart(null));
  }, []);

  async function toggleAutostart(on: boolean) {
    try {
      await (on ? enableAutostart() : disableAutostart());
      setAutostart(await autostartEnabled());
    } catch (e) {
      setStatus({ ok: false, text: `Autostart failed: ${String(e)}` });
    }
  }

  async function save() {
    try {
      // Baca ulang supaya setting dari section lain (mis. sesi TA) tidak tertimpa.
      const latest = await loadSettings();
      const next = normalizeSettings({ ...latest, ...form, backupDir, displayName });
      await saveSettings(next);
      fill(next); // tampilkan nilai setelah dijepit ke batas
      setStatus({ ok: true, text: "Saved." });
      // Folder backup baru langsung dicoba (kalau hari ini belum di-backup).
      if (next.backupDir) setBackup((await runDailyBackup()) ?? undefined);
    } catch (e) {
      setStatus({ ok: false, text: String(e) });
    }
  }

  async function pickBackupDir() {
    const dir = await open({ directory: true, title: "Pick database backup folder" });
    if (typeof dir === "string") setBackupDir(dir);
  }

  return (
    <Section title="General" icon={SlidersHorizontal} tone="sky" index={1}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <label className="block space-y-1 text-sm">
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Smile className="size-3.5" /> Nickname (for the greeting on Today)
          </span>
          <Input maxLength={40} placeholder="e.g. Hilmi" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
        </label>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {NUMBER_FIELDS.map(({ field, label }) => (
            <label key={field} className="space-y-1 text-sm">
              <span className="block text-xs text-muted-foreground">{label}</span>
              <Input
                type="number"
                min={SETTING_LIMITS[field].min}
                max={SETTING_LIMITS[field].max}
                value={form[field]}
                onChange={(e) => setForm((f) => ({ ...f, [field]: e.target.value }))}
              />
            </label>
          ))}
        </div>
        <div className="space-y-1 text-sm">
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <HardDriveDownload className="size-3.5" /> Database backup folder (daily, e.g. a OneDrive folder)
          </span>
          <div className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate rounded-xl border border-white/80 bg-white/60 px-3 py-2 text-sm">
              {backupDir ?? <span className="text-muted-foreground">not picked yet</span>}
            </span>
            <Button type="button" variant="outline" onClick={() => void pickBackupDir()}>Pick folder</Button>
            {backupDir && (
              <Button type="button" variant="ghost" onClick={() => setBackupDir(null)}>Clear</Button>
            )}
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          {backup?.lastAt
            ? `Last backup: ${formatRelative(backup.lastAt, nowIso())}. Keeping the ${BACKUP_KEEP} latest files.`
            : "No backups yet."}
          {backup?.error && <span className="block text-destructive">Backup failed: {backup.error}</span>}
        </p>
        <label className="flex w-fit cursor-pointer items-center gap-2 rounded-xl bg-white/50 px-3 py-2 text-sm">
          <Power className="size-4 text-emerald-600" />
          <input
            type="checkbox"
            className="size-4 accent-sky-600"
            checked={autostart ?? false}
            disabled={autostart === null}
            onChange={(e) => void toggleAutostart(e.target.checked)}
          />
          Launch Dayboard when Windows logs in
        </label>
        <div className="flex items-center gap-3">
          <Button type="submit">Save</Button>
          <StatusText status={status} />
        </div>
      </form>
    </Section>
  );
}
