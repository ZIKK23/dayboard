// Wrapper command Rust untuk secret (D7, D13). JS hanya bisa simpan, hapus, dan cek status;
// nilai secret tidak pernah dikembalikan ke sini.
import { invoke } from "@tauri-apps/api/core";

// Harus sama dengan ALLOWED_KEYS di src-tauri/src/secrets.rs.
export type SecretKey = "lms_ical_url" | "gcal_ical_url" | "moodle_ws_token" | "worker_url" | "device_token";

export const SECRETS: { key: SecretKey; label: string; hint: string; optional?: boolean }[] = [
  { key: "lms_ical_url", label: "URL iCal LMS", hint: "Moodle → Calendar → Export calendar → Get calendar URL" },
  { key: "gcal_ical_url", label: "Alamat rahasia iCal Google", hint: "Google Calendar → Settings → kalender → Secret address in iCal format" },
  { key: "moodle_ws_token", label: "Token Moodle WS", hint: "Lihat docs/spikes/moodle-ws.md", optional: true },
  { key: "worker_url", label: "URL Worker bot", hint: "https://<nama>.workers.dev (Phase 2, sync ke Telegram)", optional: true },
  { key: "device_token", label: "Device token bot", hint: "Sama dengan secret DEVICE_TOKEN di Worker", optional: true },
];

export function secretStatus(key: SecretKey): Promise<boolean> {
  return invoke<boolean>("secret_status", { key });
}

export function secretSet(key: SecretKey, value: string): Promise<void> {
  return invoke("secret_set", { key, value });
}

export function secretDelete(key: SecretKey): Promise<void> {
  return invoke("secret_delete", { key });
}
