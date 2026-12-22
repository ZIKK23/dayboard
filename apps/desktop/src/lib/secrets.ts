// Wrapper command Rust untuk secret (D7, D13). JS hanya bisa simpan, hapus, dan cek status;
// nilai secret tidak pernah dikembalikan ke sini.
import { invoke } from "@tauri-apps/api/core";

// Harus sama dengan ALLOWED_KEYS di src-tauri/src/secrets.rs.
export type SecretKey = "lms_ical_url" | "gcal_ical_url" | "moodle_ws_token" | "worker_url" | "device_token";

export const SECRETS: { key: SecretKey; label: string; hint: string; optional?: boolean }[] = [
  { key: "lms_ical_url", label: "LMS iCal URL", hint: "Moodle → Calendar → Export calendar → Get calendar URL" },
  { key: "gcal_ical_url", label: "Google iCal secret address", hint: "Google Calendar → Settings → your calendar → Secret address in iCal format" },
  { key: "moodle_ws_token", label: "Moodle WS token", hint: "Paste the token, or the whole moodlemobile://token=… URL (decoded automatically)", optional: true },
  { key: "worker_url", label: "Bot Worker URL", hint: "https://<name>.workers.dev (Phase 2, syncs to Telegram)", optional: true },
  { key: "device_token", label: "Bot device token", hint: "Same as the DEVICE_TOKEN secret on the Worker", optional: true },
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
