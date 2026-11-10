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
  { field: "focusMinutes", label: "Durasi fokus (menit)" },
  { field: "breakMinutes", label: "Durasi istirahat (menit)" },
  { field: "fetchIntervalMinutes", label: "Interval fetch LMS & kalender (menit)" },
  { field: "dailyGoalMinutes", label: "Target fokus harian (menit)" },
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
      setStatus({ ok: false, text: `Autostart gagal: ${String(e)}` });
    }
  }

  async function save() {
    try {
      // Baca ulang supaya setting dari section lain (mis. sesi TA) tidak tertimpa.
      const latest = await loadSettings();
      const next = normalizeSettings({ ...latest, ...form, backupDir, displayName });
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
    <Section title="Umum" icon={SlidersHorizontal} tone="sky" index={1}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <label className="block space-y-1 text-sm">
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Smile className="size-3.5" /> Nama panggilan (untuk sapaan di Today)
          </span>
          <Input maxLength={40} placeholder="mis. Hilmi" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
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
            <HardDriveDownload className="size-3.5" /> Folder backup database (harian, mis. folder OneDrive)
          </span>
          <div className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate rounded-xl border border-white/80 bg-white/60 px-3 py-2 text-sm">
              {backupDir ?? <span className="text-muted-foreground">belum dipilih</span>}
            </span>
            <Button type="button" variant="outline" onClick={() => void pickBackupDir()}>Pilih folder</Button>
            {backupDir && (
              <Button type="button" variant="ghost" onClick={() => setBackupDir(null)}>Kosongkan</Button>
            )}
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          {backup?.lastAt
            ? `Backup terakhir: ${formatRelative(backup.lastAt, nowIso())}. Disimpan ${BACKUP_KEEP} file terbaru.`
            : "Belum ada backup."}
          {backup?.error && <span className="block text-destructive">Backup gagal: {backup.error}</span>}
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
          Jalankan Dayboard saat Windows login
        </label>
        <div className="flex items-center gap-3">
          <Button type="submit">Simpan</Button>
          <StatusText status={status} />
        </div>
      </form>
    </Section>
  );
}
