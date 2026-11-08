// SPIKE P0.3/P0.4: panel uji sementara. Diganti form Settings sungguhan di P1.3.
import { useState, type FormEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import { openPath } from "@tauri-apps/plugin-opener";
import { isPermissionGranted, requestPermission, sendNotification } from "@tauri-apps/plugin-notification";
import { Button } from "@/components/ui/button";
import { logFetch, select } from "@/lib/db";

// Path diisi dari .env.local (gitignored), contoh lihat .env.example
const TA_DIR = import.meta.env.VITE_SPIKE_TA_DIR ?? "";
const TA_DOCX = import.meta.env.VITE_SPIKE_TA_DOCX ?? "";

// Harus sama dengan ALLOWED_KEYS di src-tauri/src/secrets.rs
const SECRET_KEYS = ["lms_ical_url", "gcal_ical_url", "moodle_ws_token"] as const;
type SecretKey = (typeof SECRET_KEYS)[number];

export function SpikePanel() {
  const [log, setLog] = useState<string[]>([]);
  const [secretKey, setSecretKey] = useState<SecretKey>(SECRET_KEYS[0]);
  const [secretValue, setSecretValue] = useState("");
  const add = (m: string) => setLog((l) => [`${new Date().toLocaleTimeString("id-ID")} ${m}`, ...l]);

  async function run(label: string, fn: () => Promise<void>) {
    try {
      await fn();
      add(`OK  ${label}`);
    } catch (e) {
      add(`GAGAL ${label}: ${String(e)}`);
    }
  }

  async function notify() {
    let granted = await isPermissionGranted();
    if (!granted) granted = (await requestPermission()) === "granted";
    if (!granted) throw new Error("izin notifikasi ditolak");
    sendNotification({ title: "Dayboard", body: "Tes notifikasi" });
  }

  async function dbCheck() {
    const tables = await select<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT IN ('sqlite_sequence', '_sqlx_migrations') ORDER BY name",
    );
    const [fk] = await select<{ foreign_keys: number }>("PRAGMA foreign_keys");
    add(`dayboard.db: ${tables.length} tabel, foreign_keys=${fk.foreign_keys}`);
  }

  async function secretStatus() {
    for (const key of SECRET_KEYS) {
      const ok = await invoke<boolean>("secret_status", { key });
      add(`${key}: ${ok ? "tersimpan" : "belum"}`);
    }
  }

  // Nilai secret tidak pernah ditulis ke log; input dikosongkan setelah simpan
  function saveSecret(e: FormEvent) {
    e.preventDefault();
    const key = secretKey;
    void run(`simpan secret ${key}`, async () => {
      await invoke("secret_set", { key, value: secretValue });
      setSecretValue("");
    });
  }

  // Hasil fetch dicatat di fetch_log supaya label "update terakhir" di sidebar terisi.
  // Pesan error dari Rust sudah tanpa URL.
  async function fetchIcal(source: "lms_ical" | "gcal_ical") {
    try {
      const body = await invoke<string>("fetch_ical", { source });
      await logFetch(source, true);
      add(`${source}: ${body.length} byte, ${body.split("BEGIN:VEVENT").length - 1} VEVENT`);
    } catch (e) {
      await logFetch(source, false, String(e));
      throw e;
    }
  }

  async function alarm1m() {
    const atMs = Date.now() + 60_000;
    await invoke("alarm_set", { atMs, title: "Dayboard", body: "Alarm 1 menit selesai" });
    add(`alarm dipasang untuk ${new Date(atMs).toLocaleTimeString("id-ID")}, minimize window sekarang`);
  }

  return (
    <section className="space-y-4 rounded-lg border p-4">
      <h2 className="font-medium">Panel uji (sementara, sampai P1.3)</h2>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" disabled={!TA_DOCX} onClick={() => run("buka .docx TA", () => openPath(TA_DOCX))}>
          Buka file TA
        </Button>
        <Button variant="outline" size="sm" disabled={!TA_DIR} onClick={() => run("buka folder TA", () => openPath(TA_DIR))}>
          Buka folder TA
        </Button>
        <Button variant="outline" size="sm" onClick={() => run("kirim notifikasi", notify)}>Tes notifikasi</Button>
        <Button variant="outline" size="sm" onClick={() => run("cek dayboard.db", dbCheck)}>Cek DB</Button>
        <Button variant="outline" size="sm" onClick={() => run("status secret", secretStatus)}>Status secret</Button>
        <Button variant="outline" size="sm" onClick={() => run("fetch iCal LMS", () => fetchIcal("lms_ical"))}>Fetch LMS iCal</Button>
        <Button variant="outline" size="sm" onClick={() => run("fetch iCal Google", () => fetchIcal("gcal_ical"))}>Fetch Google iCal</Button>
        <Button variant="outline" size="sm" onClick={() => run("alarm 1 menit", alarm1m)}>Alarm 1 menit</Button>
        <Button variant="outline" size="sm" onClick={() => run("batal alarm", () => invoke("alarm_cancel"))}>Batal alarm</Button>
      </div>

      <form className="flex flex-wrap items-center gap-2" onSubmit={saveSecret}>
        <select
          className="h-8 rounded-md border bg-background px-2 text-sm"
          value={secretKey}
          onChange={(e) => setSecretKey(e.target.value as SecretKey)}
        >
          {SECRET_KEYS.map((k) => (
            <option key={k} value={k}>{k}</option>
          ))}
        </select>
        <input
          className="h-8 min-w-64 flex-1 rounded-md border bg-background px-2 text-sm"
          type="password"
          autoComplete="off"
          placeholder="paste nilai secret di sini"
          value={secretValue}
          onChange={(e) => setSecretValue(e.target.value)}
        />
        <Button type="submit" size="sm" disabled={!secretValue.trim()}>Simpan secret</Button>
      </form>

      {(!TA_DIR || !TA_DOCX) && (
        <p className="text-xs text-muted-foreground">Isi VITE_SPIKE_TA_DIR dan VITE_SPIKE_TA_DOCX di .env.local</p>
      )}
      <pre className="max-h-64 overflow-auto rounded-md bg-muted p-3 text-xs">{log.join("\n") || "log kosong"}</pre>
    </section>
  );
}
