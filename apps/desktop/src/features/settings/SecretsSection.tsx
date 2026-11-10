import { KeyRound } from "lucide-react";
import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { logFetch, type FetchSource } from "@/lib/db";
import { SECRETS, secretDelete, secretSet, secretStatus, type SecretKey } from "@/lib/secrets";
import { Section, StatusText } from "./Section";

type Status = { ok: boolean; text: string } | null;

// Tes Worker: GET /inbox tanpa efek samping (butuh URL + token dua-duanya). Sengaja TIDAK dicatat
// di fetch_log: "Bot" di "Update terakhir" hanya boleh naik saat snapshot benar-benar terkirim.
const workerTest = {
  source: null,
  run: async () => {
    await invoke<string>("worker_request", { method: "GET", path: "/inbox", body: null });
    return "Worker terhubung";
  },
};

// Tes koneksi lewat command Rust. Hasilnya dicatat di fetch_log (pesan error tanpa URL).
const TESTS: Record<SecretKey, { source: FetchSource | null; run: () => Promise<string> }> = {
  lms_ical_url: {
    source: "lms_ical",
    run: async () => {
      const body = await invoke<string>("fetch_ical", { source: "lms_ical" });
      return `${body.split("BEGIN:VEVENT").length - 1} event`;
    },
  },
  gcal_ical_url: {
    source: "gcal_ical",
    run: async () => {
      const body = await invoke<string>("fetch_ical", { source: "gcal_ical" });
      return `${body.split("BEGIN:VEVENT").length - 1} event`;
    },
  },
  moodle_ws_token: {
    source: "lms_ws",
    run: async () => {
      await invoke<string>("moodle_ws", { function: "core_webservice_get_site_info", params: {} });
      return "token valid";
    },
  },
  worker_url: workerTest,
  device_token: workerTest,
};

function SecretRow({ secretKey, label, hint, optional }: { secretKey: SecretKey; label: string; hint: string; optional?: boolean }) {
  const [saved, setSaved] = useState<boolean | null>(null);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  const refresh = () =>
    secretStatus(secretKey)
      .then(setSaved)
      .catch((e) => setStatus({ ok: false, text: String(e) }));

  useEffect(() => {
    void refresh();
  }, []);

  async function act(fn: () => Promise<string>) {
    setBusy(true);
    setStatus(null);
    try {
      setStatus({ ok: true, text: await fn() });
    } catch (e) {
      setStatus({ ok: false, text: String(e) });
    } finally {
      setBusy(false);
      void refresh();
    }
  }

  const save = () =>
    act(async () => {
      await secretSet(secretKey, value);
      setValue(""); // nilai tidak disimpan di state lebih lama dari perlu
      return "Tersimpan di Credential Manager.";
    });

  const test = () =>
    act(async () => {
      const t = TESTS[secretKey];
      try {
        const result = await t.run();
        if (t.source) await logFetch(t.source, true);
        return `Koneksi OK: ${result}.`;
      } catch (e) {
        if (t.source) await logFetch(t.source, false, String(e));
        throw e;
      }
    });

  const remove = () =>
    act(async () => {
      await secretDelete(secretKey);
      return "Dihapus.";
    });

  return (
    <div className="space-y-1.5 rounded-2xl bg-white/50 p-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <span className="text-sm font-medium">{label}</span>
          {optional && <span className="ml-1 text-xs text-muted-foreground">(opsional)</span>}
        </div>
        <span className={saved ? "rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800" : "rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600"}>
          {saved === null ? "…" : saved ? "tersimpan" : "belum"}
        </span>
      </div>
      <p className="text-xs text-muted-foreground">{hint}</p>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <Input
          type="password"
          autoComplete="off"
          spellCheck={false}
          placeholder={saved ? "Paste nilai baru untuk mengganti" : "Paste di sini"}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <Button type="submit" disabled={busy || !value.trim()}>Simpan</Button>
        <Button type="button" variant="outline" disabled={busy || !saved} onClick={() => void test()}>Tes</Button>
        <Button type="button" variant="ghost" disabled={busy || !saved} onClick={() => void remove()}>Hapus</Button>
      </form>
      <StatusText status={status} />
    </div>
  );
}

export function SecretsSection() {
  return (
    <Section
      icon={KeyRound}
      tone="amber"
      index={0}
      title="Sumber data"
      description="Disimpan di Windows Credential Manager, bukan di database. Nilainya tidak bisa ditampilkan lagi, hanya diganti atau dihapus."
    >
      <div className="space-y-2">
        {SECRETS.map((s) => (
          <SecretRow key={s.key} secretKey={s.key} label={s.label} hint={s.hint} optional={s.optional} />
        ))}
      </div>
    </Section>
  );
}
