# Spike P0.3 / P0.4 — Tauri

Tanggal: 2026-11-08. Status: **selesai**. Semua cek lolos di app terinstall.

## Toolchain
- VS Build Tools 2022 (workload C++) + rustup 1.29.3, cargo 1.99.1 (stable, MSVC).
- Node: pakai `C:\Program Files\nodejs` (v24). **Kendala:** Laragon menaruh Node v18.8 di User PATH; pnpm 10 menolak Node < 18.12. Di shell yang me-reload PATH, urutan harus Machine dulu baru User.
- pnpm 10 memblokir build script esbuild → `onlyBuiltDependencies: [esbuild]` di `pnpm-workspace.yaml`.
- `pnpm create tauri-app` gagal (ERR_PNPM_NO_IMPORTER_MANIFEST_FOUND) → pakai `npx create-tauri-app@latest`.

## Waktu compile
| Langkah | Durasi |
|---|---|
| `cargo test` pertama (debug, semua dependency termasuk sql/keyring/reqwest) | ±6 menit |
| `pnpm -F desktop tauri build` (release + LTO + NSIS) | ±8,5 menit |
| Hasil | `Dayboard_0.1.0_x64-setup.exe` 2,73 MiB |

Build berikutnya jauh lebih cepat karena dependency sudah ter-cache di `target/`.

## P0.3 — opener & notifikasi
- `openPath` .docx / folder TA, dengan scope `opener:allow-open-path` cuma ke `$HOME/OneDrive - Telkom University/TUGAS AKHIR/**`.
- Notifikasi pakai `tauri-plugin-notification`.
- Belum dicek: Google Drive for Desktop dan link folder bimbingan.

## P0.4 — hasil otomatis (sudah terverifikasi)
| Item | Hasil |
|---|---|
| keyring round-trip (`cargo test`, service terpisah `com.dayboard.app.test`) | OK |
| Whitelist key secret (key asing ditolak) | OK |
| `moodle_ws` path dari Rust (reqwest, UA `Mozilla/5.0`) → `core_webservice_get_site_info` | OK, lolos Cloudflare, Moodle 4.5.12+ |
| `fetch_ical` path dari Rust → Google iCal | OK (±100 KB) |
| Fetch iCal LMS (`fetch_ical("lms_ical")`, URL dari Credential Manager, app terinstall) | OK, lolos Cloudflare, 8 VEVENT |
| `pnpm typecheck`, `pnpm test` | OK |

Test jaringan ditandai `#[ignore]` dan baca secret dari file di luar repo:
```
DAYBOARD_SPIKE_GCAL_ICAL_FILE=... DAYBOARD_SPIKE_MOODLE_TOKEN_FILE=... cargo test -- --ignored
```

## Desain (D13)
- `secrets.rs`: `secret_set` / `secret_status` / `secret_delete`. **Tidak ada command yang mengembalikan nilai secret ke JS.**
- `fetch.rs`: `fetch_ical(source)` (GET) dan `moodle_ws(function, params)` (POST). Error cuma jenis + HTTP status, atau `moodle: <errorcode>`.
- `timer.rs`: `alarm_set(at_ms, title, body)` / `alarm_cancel`. Loop tokio cek jam sistem tiap 1 detik, pakai counter "generation" supaya alarm lama berhenti kalau dibatalkan/diganti. Karena yang dibandingkan jam sistem, kalau laptop bangun dari sleep setelah target lewat, notifikasi langsung keluar.
- SQLite spike pakai DB terpisah `spike.db` (migration inline di `lib.rs`), supaya `dayboard.db` bersih untuk `0001_init.sql` di P1.1. Dihapus di P1.1.

## Checklist manual (butuh user, di app terinstall)
Install `apps/desktop/src-tauri/target/release/bundle/nsis/Dayboard_0.1.0_x64-setup.exe`, lalu:
Hasil 2026-11-08: 5 cek pertama lolos (dikonfirmasi user).

- [x] "Buka file TA (Word)" → Word desktop terbuka.
- [x] "Buka folder TA" → Explorer terbuka.
- [x] "Tes notifikasi" → toast dengan nama **Dayboard** (bukan PowerShell).
- [x] "Tes SQLite" 2x, tutup app, buka lagi, "Tes SQLite" → jumlah baris terus naik (data bertahan).
- [x] "Alarm 1 menit" → langsung minimize → notifikasi muncul ±5 detik dari jam target yang tercatat di log.
- [x] Simpan secret lewat form "Simpan secret" di layar spike, cek entri `com.dayboard.app` muncul di Credential Manager, lalu hapus file `%LOCALAPPDATA%\dayboard-spike\`.
- [x] Setelah secret iCal LMS tersimpan: "Fetch LMS iCal" mengembalikan `BEGIN:VCALENDAR`.

Catatan: `.env.local` di-bake saat build (Vite), jadi path TA ikut ke bundle. Ini aman karena path, bukan secret. Hanya untuk spike.

## Token WS diambil ulang dari dalam app (riset, belum dites)
Kemungkinan bisa. Caranya: buka `WebviewWindow` ke `admin/tool/mobile/launch.php?...&urlscheme=moodlemobile`, user login Office365 di window itu, lalu `on_navigation` mencegat URL berskema `moodlemobile://` (return `false`) dan men-decode token di Rust → `keyring`. **Perlu dicek di P1.3:** apakah WebView2 memicu `on_navigation` untuk redirect 303 ke skema custom. Masa berlaku token tetap **perlu dicek** (tunggu sampai muncul `invalidtoken`).

## Gate D1
Tidak ada blocker. Toolchain, compile, plugin, keyring, dan fetch Rust jalan dalam 1 sesi. **Tauri dipertahankan.** Opener, notifikasi, SQLite, dan alarm sudah lolos di app terinstall. Fetch iCal LMS dari keyring juga lolos. **Gate D1 ditutup: Tauri final.**
