// SPIKE P0.3/P0.4 — layar uji sementara, diganti app shell di P1.2.
import { useState, type FormEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import { openPath } from "@tauri-apps/plugin-opener";
import Database from "@tauri-apps/plugin-sql";
import {
  isPermissionGranted,
  requestPermission,
  sendNotification,
} from "@tauri-apps/plugin-notification";
import "./App.css";

// Path diisi dari .env.local (gitignored), contoh lihat .env.example
const TA_DIR = import.meta.env.VITE_SPIKE_TA_DIR ?? "";
const TA_DOCX = import.meta.env.VITE_SPIKE_TA_DOCX ?? "";

// Harus sama dengan ALLOWED_KEYS di src-tauri/src/secrets.rs
const SECRET_KEYS = ["lms_ical_url", "gcal_ical_url", "moodle_ws_token"] as const;

function App() {
  const [log, setLog] = useState<string[]>([]);
  const [secretKey, setSecretKey] = useState<(typeof SECRET_KEYS)[number]>(SECRET_KEYS[0]);
  const [secretValue, setSecretValue] = useState("");
  const add = (m: string) =>
    setLog((l) => [`${new Date().toLocaleTimeString("id-ID")} ${m}`, ...l]);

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
    sendNotification({ title: "Dayboard", body: "Tes notifikasi dari spike P0.3" });
  }

  // P0.4: migration jalan saat load, lalu insert + select
  async function sqlTest() {
    const db = await Database.load("sqlite:spike.db");
    await db.execute("INSERT INTO ping (id, note, created_at) VALUES ($1, $2, $3)", [
      crypto.randomUUID(),
      "spike",
      new Date().toISOString(),
    ]);
    const rows = await db.select<{ n: number }[]>("SELECT COUNT(*) AS n FROM ping");
    add(`ping rows = ${rows[0].n}`);
  }

  async function secretStatus() {
    for (const key of ["lms_ical_url", "gcal_ical_url", "moodle_ws_token"]) {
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

  async function fetchIcal(source: "lms_ical" | "gcal_ical") {
    const body = await invoke<string>("fetch_ical", { source });
    add(`${source}: ${body.length} byte, ${body.split("BEGIN:VEVENT").length - 1} VEVENT`);
  }

  async function alarm1m() {
    const atMs = Date.now() + 60_000;
    await invoke("alarm_set", { atMs, title: "Dayboard", body: "Alarm spike 1 menit selesai" });
    add(`alarm dipasang untuk ${new Date(atMs).toLocaleTimeString("id-ID")} — minimize window sekarang`);
  }

  return (
    <main className="container">
      <h1>Dayboard — spike P0.3/P0.4</h1>
      <div className="row">
        <button disabled={!TA_DOCX} onClick={() => run("buka .docx TA", () => openPath(TA_DOCX))}>
          Buka file TA (Word)
        </button>
        <button disabled={!TA_DIR} onClick={() => run("buka folder TA", () => openPath(TA_DIR))}>
          Buka folder TA
        </button>
        <button onClick={() => run("kirim notifikasi", notify)}>Tes notifikasi</button>
      </div>
      <h2>P0.4</h2>
      <div className="row">
        <button onClick={() => run("SQLite insert/select", sqlTest)}>Tes SQLite</button>
        <button onClick={() => run("status secret", secretStatus)}>Status secret</button>
        <button onClick={() => run("fetch iCal LMS (Rust)", () => fetchIcal("lms_ical"))}>Fetch LMS iCal</button>
        <button onClick={() => run("fetch iCal Google (Rust)", () => fetchIcal("gcal_ical"))}>Fetch Google iCal</button>
        <button onClick={() => run("alarm 1 menit", alarm1m)}>Alarm 1 menit</button>
        <button onClick={() => run("batal alarm", () => invoke("alarm_cancel"))}>Batal alarm</button>
      </div>
      <h2>Simpan secret</h2>
      <form className="row" onSubmit={saveSecret}>
        <select value={secretKey} onChange={(e) => setSecretKey(e.target.value as (typeof SECRET_KEYS)[number])}>
          {SECRET_KEYS.map((k) => (
            <option key={k} value={k}>{k}</option>
          ))}
        </select>
        <input
          type="password"
          autoComplete="off"
          placeholder="paste nilai di sini"
          value={secretValue}
          onChange={(e) => setSecretValue(e.target.value)}
        />
        <button type="submit" disabled={!secretValue.trim()}>Simpan</button>
      </form>
      {(!TA_DIR || !TA_DOCX) && <p>Isi VITE_SPIKE_TA_DIR dan VITE_SPIKE_TA_DOCX di .env.local</p>}
      <pre className="log">{log.join("\n")}</pre>
    </main>
  );
}

export default App;
