import { useEffect, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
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
  { field: "focusMinutes", label: "Durasi fokus (menit)" },
  { field: "breakMinutes", label: "Durasi istirahat (menit)" },
  { field: "fetchIntervalMinutes", label: "Interval fetch LMS & kalender (menit)" },
];

export function GeneralSection() {
  // Input disimpan sebagai string supaya user bebas mengetik; dinormalisasi saat simpan.
  const [form, setForm] = useState<Record<NumberField, string>>({
    focusMinutes: String(DEFAULT_SETTINGS.focusMinutes),
    breakMinutes: String(DEFAULT_SETTINGS.breakMinutes),
    fetchIntervalMinutes: String(DEFAULT_SETTINGS.fetchIntervalMinutes),
  });
  const [backupDir, setBackupDir] = useState<string | null>(null);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [backup, setBackup] = useState<BackupState | undefined>(undefined);
  const [autostart, setAutostart] = useState<boolean | null>(null);

  function fill(s: AppSettings) {
    setForm({
      focusMinutes: String(s.focusMinutes),
      breakMinutes: String(s.breakMinutes),
      fetchIntervalMinutes: String(s.fetchIntervalMinutes),
    });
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
      setStatus({ ok: false, text: `Autostart gagal: ${String(e)}` });
    }
  }

  async function save() {
    try {
      // Baca ulang supaya setting dari section lain (mis. sesi TA) tidak tertimpa.
      const latest = await loadSettings();
      const next = normalizeSettings({ ...latest, ...form, backupDir });
      await saveSettings(next);
      fill(next); // tampilkan nilai setelah dijepit ke batas
      setStatus({ ok: true, text: "Tersimpan." });
      // Folder backup baru langsung dicoba (kalau hari ini belum di-backup).
      if (next.backupDir) setBackup((await runDailyBackup()) ?? undefined);
    } catch (e) {
      setStatus({ ok: false, text: String(e) });
    }
  }

  async function pickBackupDir() {
    const dir = await open({ directory: true, title: "Pilih folder backup database" });
    if (typeof dir === "string") setBackupDir(dir);
  }

  return (
    <Section title="Umum">
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div className="grid grid-cols-3 gap-3">
          {NUMBER_FIELDS.map(({ field, label }) => (
            <label key={field} className="space-y-1 text-sm">
              <span className="block text-xs text-muted-foreground">{label}</span>
              <Input
                type="number"
                min={SETTING_LIMITS[field].min}
                max={SETTING_LIMITS[field].max}
                value={form[field]}
                onChange={(e) => setForm((f) => ({ ...f, [field]: e.target.value }))}
                className="h-8"
              />
            </label>
          ))}
        </div>
        <div className="space-y-1 text-sm">
          <span className="block text-xs text-muted-foreground">Folder backup database (harian, mis. folder OneDrive)</span>
          <div className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate rounded-md border px-2 py-1.5 text-sm">
              {backupDir ?? <span className="text-muted-foreground">belum dipilih</span>}
            </span>
            <Button type="button" size="sm" variant="outline" onClick={() => void pickBackupDir()}>Pilih folder</Button>
            {backupDir && (
              <Button type="button" size="sm" variant="ghost" onClick={() => setBackupDir(null)}>Kosongkan</Button>
            )}
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          {backup?.lastAt
            ? `Backup terakhir: ${formatRelative(backup.lastAt, nowIso())}. Disimpan ${BACKUP_KEEP} file terbaru.`
            : "Belum ada backup."}
          {backup?.error && <span className="block text-destructive">Backup gagal: {backup.error}</span>}
        </p>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={autostart ?? false}
            disabled={autostart === null}
            onChange={(e) => void toggleAutostart(e.target.checked)}
          />
          Jalankan Dayboard saat Windows login
        </label>
        <div className="flex items-center gap-3">
          <Button type="submit" size="sm">Simpan</Button>
          <StatusText status={status} />
        </div>
      </form>
    </Section>
  );
}
