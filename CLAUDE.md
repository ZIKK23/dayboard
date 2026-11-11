# CLAUDE.md — Dayboard

App desktop personal (single user, Windows) sebagai "study command center": focus timer 45/15, deadline LMS Moodle, agenda Google Calendar, quick access file/folder TA, dan bot Telegram sebagai remote di HP.

**Sumber kebenaran: [PROJECT_PLAN.md](PROJECT_PLAN.md).** Decision Log (section 0) mengalahkan bagian lain. Sebelum mengerjakan task, baca task-nya di section 11 beserta acceptance criteria-nya.

## Aturan kerja
- Kerjakan **hanya task di phase aktif** (section 11). Jangan menambah fitur, dependency, atau abstraksi di luar plan. Kalau ada ide di luar scope, catat sebagai usulan dan jangan langsung dikerjakan.
- Prioritas: app yang kepake harian dan cepat jadi MVP, bukan arsitektur sempurna.
- Keputusan teknis baru atau perubahan keputusan → update Decision Log di PROJECT_PLAN.md pada perubahan yang sama.
- User familiar TypeScript/React/Next.js, **baru belajar Rust/Tauri**. Setiap perubahan Rust dijelaskan singkat: apa yang berubah dan kenapa.
- Task dianggap selesai hanya kalau semua AC terpenuhi dan `pnpm test` + `pnpm typecheck` lulus. Kalau ada yang belum terverifikasi, bilang terus terang.

## Stack
- **Monorepo:** pnpm workspace → `apps/desktop`, `apps/bot`, `packages/shared`.
- **Desktop:** Tauri v2, Vite, React, TypeScript (strict), Tailwind, shadcn/ui.
  - Plugin: `sql` (SQLite), `opener`, `notification`, `dialog`, `autostart`.
  - Crate: `keyring` (Windows Credential Manager), `reqwest`, `tokio`.
  - iCal: `ical.js`.
  - Tanpa router library (navigasi berbasis state) dan tanpa ORM.
- **Bot (Phase 2):** Cloudflare Workers (TypeScript) + D1 + Wrangler, dengan 1 Cron Trigger `*/15 * * * *`.
- **Test:** Vitest.

## Perintah
```bash
pnpm i                                   # install semua workspace
pnpm -F desktop tauri dev                # jalankan desktop (dev)
pnpm -F desktop tauri build              # build installer (wajib untuk tes notifikasi/autostart)
pnpm test                                # Vitest semua workspace
pnpm typecheck                           # tsc --noEmit semua workspace
pnpm lint
pnpm -F bot dev                          # wrangler dev (pakai .dev.vars)
pnpm -F bot exec wrangler d1 migrations create dayboard <nama>
pnpm -F bot exec wrangler d1 migrations apply dayboard --local   # dev
pnpm -F bot exec wrangler d1 migrations apply dayboard --remote  # prod
pnpm -F bot exec wrangler deploy
```
Kalau script di atas belum ada di `package.json`, buat dengan nama yang sama supaya dokumen ini tetap benar.

## Struktur
Lihat PROJECT_PLAN.md section 10. Ringkasnya:
- `apps/desktop/src/features/<fitur>/`: UI + logika per fitur (today, timer, deadlines, agenda, tasks, workspace, settings).
- `apps/desktop/src/lib/`: `db.ts`, `time.ts`, `secrets.ts`, `sources/`.
- `apps/desktop/src-tauri/src/`: **hanya** `lib.rs`, `timer.rs`, `secrets.rs`, `fetch.rs`. Kalau butuh file Rust baru, diskusikan dulu.
- `packages/shared/src/`: logika murni yang dipakai desktop dan bot (tipe snapshot/command, urgensi deadline, threshold reminder, format pesan).

## Konvensi kode
- Identifier, teks UI desktop, dan pesan bot Telegram dalam bahasa Inggris (D24). Komentar kode dalam bahasa Indonesia.
- **Logika murni dipisah dari I/O.** Parser, state machine timer, perhitungan urgensi/reminder, dan diff deadline menerima input (termasuk `now`) sebagai parameter dan **wajib** punya test Vitest.
- **Waktu:** disimpan sebagai TEXT ISO-8601 UTC, ditampilkan dalam Asia/Jakarta lewat `lib/time.ts`. Jangan format tanggal langsung di komponen.
- **Timer:** sisa waktu selalu dihitung dari timestamp. `setInterval` cuma untuk re-render UI, bukan sumber waktu. Alarm akhir sesi dijalankan di Rust (`timer.rs`).
- **Id:** `crypto.randomUUID()`. Nomor pendek task (`tasks.num`) = `COALESCE(MAX(num),0)+1` di dalam satu statement `INSERT … SELECT`. Jangan `BEGIN`/`COMMIT` dari JS karena plugin pakai pool koneksi (D14).
- **SQL:** SQL polos dengan parameter binding (`$1`, `$2`, …) dan helper typed di `lib/db.ts`. Jangan pernah menyusun SQL dengan konkatenasi string.
- Fetch ke luar (iCal LMS, Moodle WS, iCal Google, cuaca Open-Meteo) **hanya** lewat command Rust `fetch_ical` / `moodle_ws` / `weather_fetch`, bukan `fetch()` dari WebView (kena CORS, dan secret nggak boleh lewat JS).
- Komponen React: function component + hooks. State lokal dulu, dan baru tambah state library kalau benar-benar perlu.
- Jaga dependency seminimal mungkin. Sebelum menambah package, cek apakah platform atau library yang sudah ada bisa.

## Database & migrations
- Forward-only, file `NNNN_deskripsi.sql`. **Jangan pernah mengedit file migration yang sudah ter-apply.** Perubahan selalu lewat file baru.
- Lokal: `apps/desktop/src-tauri/migrations/`, di-`include_str!` dan didaftarkan di `lib.rs` (`add_migrations("sqlite:dayboard.db", …)`).
- D1: `apps/bot/migrations/` via `wrangler d1 migrations`.
- Setiap perubahan skema juga meng-update PROJECT_PLAN.md section 8 pada perubahan yang sama.
- Desktop adalah **satu-satunya penulis data asli**. Bot cuma menyimpan snapshot dan `inbox_commands`, jadi jangan bikin sync dua arah (D6).

## Secrets (WAJIB)
- Credential: URL iCal Moodle (`authtoken`), secret iCal Google, token Moodle WS (akses penuh akun LMS), `DEVICE_TOKEN`, `TG_TOKEN`, `TG_CHAT_ID`, `TG_WEBHOOK_SECRET`.
- **Jangan pernah** commit, log, print, atau menyimpan credential di SQLite, localStorage, file config, fixture test, `docs/`, atau pesan commit.
- Desktop: simpan via command `secret_set`, cek via `secret_status` (Windows Credential Manager). Nilai secret cuma dibaca di Rust, jangan pernah bikin command yang mengembalikan nilainya ke JS. UI cuma menampilkan status "tersimpan" / "belum".
- Bot: `wrangler secret put <NAMA>`. Dev lokal pakai `apps/bot/.dev.vars` (gitignored).
- Log dan pesan error cuma berisi tipe error + status code. **Jangan sertakan URL atau body response.**
- Fixture test pakai data sintetis atau yang sudah diredaksi. Jangan copy `calendar.ics` asli dari `lms-reminder`.
- Tauri capabilities: permission minimal. `opener` di-scope ke path yang dibutuhkan.
- Sebelum commit: cek `git diff --staged` untuk memastikan nggak ada secret yang ikut.

## Git
- Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`, `refactor:`, `test:`), subject ≤ 50 karakter.
- **Tanpa atribusi Claude/Anthropic.** Jangan tambahkan `Co-Authored-By: Claude …` atau "Generated with Claude Code" di commit maupun PR. Cek `git log` sebelum push.
- Commit dan push **hanya kalau diminta**.

## Verifikasi
- Notifikasi dan autostart **harus dites di build yang terinstall** (`pnpm -F desktop tauri build` + install). Di dev mode, notifikasi tampil sebagai PowerShell.
- Fitur timer dites dengan durasi pendek (1 menit) + window di-minimize + skenario sleep/kill app sesuai AC.
- Fetch LMS cuma bisa dari laptop (Cloudflare memblokir IP cloud, termasuk Workers dan GitHub Actions).

## Konteks lain
- LMS: Moodle 4.5 Telkom University, login lewat Office365. iCal **tidak punya URL/cmid**. `CATEGORIES` berisi kode kelas (butuh alias di tabel `courses`), dan `SUMMARY` diakhiri `" is due"`.
- Repo lama `lms-reminder` (`D:\Portofolio Project\Reminder LMS`) masih jalan sampai Phase 2 setara. Logikanya di-port ke `packages/shared` (lihat PROJECT_PLAN.md section 0.4). Jangan ubah repo itu dari sini.
