# Dayboard — Project Plan (v0.2)

> **Dayboard** (day + dashboard): papan kendali harian untuk belajar dan kerja. Repo: `dayboard`.
> Status: **PLANNING FINAL — siap masuk Phase 0.** Belum ada kode.
> Sumber kebenaran untuk keputusan teknis: **section 0 (Decision Log)**. Kalau ada bagian lain yang bertentangan, Decision Log yang menang.

---

## Changelog

**v0.2 (2026-11-08)**
- Review kritis v0.1 (section 0.2), verifikasi klaim teknis (section 0.3), dan review repo `lms-reminder` (section 0.4).
- Open Questions v0.1 sudah diputuskan semua. Lihat Decision Log.
- **Supabase dihapus.** Bot dan cloud DB pindah ke Cloudflare Workers + D1.
- **Sync dua arah (outbox + LWW) diganti** snapshot push + inbox commands.
- Agenda Google Calendar (list hari ini/7 hari) dipindah dari Phase 3 ke Phase 1.
- Moodle: probe Web Service dulu, iCal jadi fallback.
- Tambahan: struktur repo, data model final, migrations plan, breakdown Phase 0 dan Phase 1 per sesi dengan acceptance criteria.

**v0.1**: draft awal.

---

## 0. Decision Log

### 0.1 Keputusan final

| # | Keputusan | Alasan |
|---|---|---|
| D1 | **Tauri v2**, dengan spike gate di Phase 0 (P0.3–P0.4). Kalau spike nggak beres dalam ±2 sesi, pindah ke **Electron** dan catat di sini. | Ringan dan plugin resmi mencukupi (opener, notification, sql, dialog, autostart). Kode Rust dibatasi ke 4 file kecil (`lib.rs`, `timer.rs`, `secrets.rs`, `fetch.rs`). Electron jadi jaring pengaman, bukan default. **Gate lolos 2026-11-08 (P0.3 + P0.4 dalam 1 sesi), jadi Tauri final.** |
| D2 | **Moodle: Web Service (WS) jadi sumber utama deadline, iCal jadi fallback.** *(Dikonfirmasi P0.1, 2026-11-08.)* Token diambil lewat alur SSO app mobile (`admin/tool/mobile/launch.php`). | P0.1 membuktikan WS aktif, dan token bisa didapat untuk akun Office365 tanpa password. WS memberi URL activity (cmid), nama matkul lengkap, dan status submission. iCal **kehilangan** tugas di luar ±60 hari ke depan dan tidak punya URL. Detail: `docs/spikes/moodle-ws.md`. |
| D3 | **Google Calendar lewat secret iCal (read-only).** Agenda hari ini/7 hari masuk **Phase 1**, timeline mingguan + slot kosong di Phase 3, OAuth (write) di Phase 4. | Today view tanpa jadwal nggak memenuhi tujuan "satu layar". Write ke kalender belum dibutuhkan. |
| D4 | **Bot: Cloudflare Workers + D1 + 1 Cron Trigger (tiap 15 menit).** | User nggak mau Supabase. D1 itu SQLite, jadi dialeknya sama dengan DB lokal. Gratis dan cuma 1 platform. Free plan cuma dapat CPU 10ms per invocation, jadi **bot nggak parsing iCal**: desktop yang push agenda yang sudah di-expand. |
| D5 | **Monorepo baru `dayboard`** (pnpm workspace): `apps/desktop`, `apps/bot`, `packages/shared`. `lms-reminder` **tidak di-merge**. | `lms-reminder` itu Python, history-nya penuh commit otomatis, dan masih jalan. Logikanya di-port ke TS. Repo lama dipensiunkan setelah bot baru setara fiturnya (section 6.4). |
| D6 | **Sync = snapshot push + inbox commands.** Desktop adalah satu-satunya penulis data asli. | Untuk 1 user, sync dua arah dengan LWW itu overkill dan paling rawan bug (lihat 0.2). Dengan satu penulis, nggak ada konflik yang perlu diresolve. Detail di section 7.2. |
| D7 | **Secret disimpan di Windows Credential Manager** (crate Rust `keyring`, command `secret_set`/`secret_status`/`secret_delete`; **nilai secret nggak pernah dikirim ke JS**, cuma dibaca di Rust). Fetch ke sumber eksternal (iCal LMS, iCal Google, Moodle WS) dilakukan di Rust. | Token Moodle WS = akses penuh ke akun LMS, jadi nggak boleh di file plaintext. Fetch dari Rust juga menghindari CORS di WebView dan secret nggak perlu lewat JS. |
| D8 | **Sesi break tidak dicatat** di `focus_sessions` (break cuma state timer). Subtask, `est_sessions`, status `doing`, dan deteksi baru/berubah di desktop **tetap ada**. | Stats cuma butuh data fokus. Kolom subtask/est_sessions sudah ada di schema sejak awal, tapi UI-nya baru di Phase 3. |
| D9 | **Laptop sleep / app tertutup di tengah sesi:** heartbeat `last_tick_at` tiap 15 detik. Gap > 2 menit memunculkan dialog *"Sesi terputus N menit"* dengan pilihan [Hitung] / [Potong di HH:MM] / [Lanjutkan sisa]. Kalau diabaikan, default-nya **Potong**. Alarm akhir sesi + notifikasi dijalankan di Rust. | Data tetap jujur, tapi user yang memutuskan. Timer JS di WebView2 bisa di-throttle saat window di-minimize, dan dukungan `backgroundThrottling` di Windows belum jelas. |
| D10 | **UI: Vite + React + TS (strict) + Tailwind + shadcn/ui**, tanpa router library (navigasi berbasis state). **Test: Vitest** untuk logika murni. SQL polos dengan helper typed, tanpa ORM. | Familiar untuk user dan minim dependency. |
| D11 | **Label sesi fokus opsional.** Satu sesi boleh terhubung ke task, deadline, project, atau label bebas, atau tanpa apa pun. | v0.1 kontradiktif ("wajib terhubung" vs "boleh tanpa label"). |
| D12 | **Waktu disimpan sebagai TEXT ISO-8601 UTC**, ditampilkan dalam Asia/Jakarta. | Satu aturan, nggak ada bug timezone di query. |
| D13 | **(P0.4) Command Rust: `secret_set`/`secret_status`/`secret_delete` + `fetch_ical(source)` + `moodle_ws(function, params)`.** Nggak ada `secret_get` untuk JS. Key secret di-whitelist di `secrets.rs`. Menggantikan rencana `secret_get` + `fetch_source` tunggal. | Kalau JS bisa membaca secret, tujuan D7 hilang. WS butuh POST dengan parameter per fungsi, beda dengan iCal yang cukup GET, jadi dua command lebih jelas daripada satu command generik. |
| D14 | **(P1.1) Operasi yang harus atomik ditulis sebagai satu statement SQL**, bukan `BEGIN`/`COMMIT` dari JS. Contoh: `INSERT INTO tasks (..., num, ...) SELECT ..., COALESCE(MAX(num), 0) + 1, ... FROM tasks`. Kalau nanti butuh transaksi multi-statement, buat command Rust khusus. | `tauri-plugin-sql` memakai pool koneksi sqlx. `BEGIN` dari JS bisa jalan di koneksi berbeda dengan statement berikutnya, jadi transaksinya nggak dijamin. |
| D15 | **(P1.3) Scope `opener:allow-open-path` = `$HOME/**`**, bukan cuma folder TA. Path di luar folder user (mis. drive `D:`) belum bisa dibuka dari pinned paths. Google Drive for Desktop nggak terpasang, jadi folder bimbingan dipin sebagai URL web. | Pinned paths dipilih bebas oleh user, jadi scope statis per folder nggak praktis. `$HOME` sudah mencakup OneDrive (folder TA). Ini kompromi antara permission minimal dan kegunaan. |
| D16 | **(P1.6) Aturan sync deadline LMS.** (1) Satu fetch memakai satu sumber: WS kalau token ada, iCal kalau token tidak ada atau WS gagal. (2) Baris iCal yang judul + due-nya sama dengan event WS **diadopsi** (source_uid diganti ke `ws:<id>`), jadi status selesai/dilihat ikut terbawa. Sync iCal tidak menyisipkan event yang sudah ada dari WS. (3) Event WS yang hilang dicek status submission hanya kalau due-nya masih dalam jendela 14 hari ke belakang; yang lebih lama dibiarkan. (4) `courses.name` dari WS hanya mengisi kalau masih kosong, jadi nama buatan user tidak ditimpa. | Mencegah deadline dobel saat sumber berganti, tanpa kehilangan status yang sudah diisi user. Jendela 14 hari sama dengan `timesortfrom` action events. |
| D17 | **(P1.8) Cache `calendar_events` diganti per generasi, bukan transaksi.** Semua occurrence baru di-insert dengan `fetched_at` yang sama, lalu baris dengan `fetched_at` lain dihapus. Pembaca hanya membaca `fetched_at = MAX(fetched_at)`. Kalau fetch gagal di tengah, sisa generasi baru dibuang. Waktu floating (tanpa TZID) di feed Google dianggap WIB. | Plan menyebut "satu transaksi", tapi `BEGIN`/`COMMIT` dari JS tidak aman (D14). Dengan generasi, tampilan tidak pernah setengah ter-update dan cache lama tetap utuh saat offline. |
| D18 | **(P1.9/P1.10) Status task & sesi TA.** Mulai fokus dengan `taskId` otomatis mengubah task jadi `doing` (kecuali sudah `done`), ditulis bersama insert sesi. Status tidak dikembalikan otomatis saat sesi selesai. File TA utama dan project TA disimpan di setting `app` (`taPinnedId`, `taProjectId`), dipilih di Settings → Sesi TA dari pinned path bertipe file. | Satu sumber kebenaran untuk "sedang dikerjakan" tanpa state tambahan. Pinned path sudah punya label/urutan, jadi tidak perlu tabel baru. |
| D19 | **(P1.11) Backup harian.** JS menjalankan `VACUUM INTO <folder>\dayboard-YYYY-MM-DD.db` (tanggal WIB) sekali per hari (dicek saat start dan tiap 30 menit). Pemangkasan ke 7 file terbaru dilakukan command Rust `backup_prune` di `lib.rs`, yang hanya menghapus file dengan nama persis berpola backup. Status terakhir disimpan di setting `backup`. Autostart memakai `tauri-plugin-autostart` (registry Run milik user), di-toggle dari Settings. | Tanpa plugin `fs` (permission lebih sempit). `VACUUM INTO` aman dijalankan saat app terbuka. |
| D20 | **(P1.12) UI refresh "Langit Cerah".** Tema terang saja (dark mode dihapus): gradien langit per periode WIB (pagi/siang/sore/malam), kartu kaca (`.glass`, backdrop-blur) + satu kartu navy, aksen kuning matahari, font Outfit di-bundle lokal (`@fontsource-variable/outfit`, supaya offline). Navigasi pindah dari sidebar ke pill di atas (ikon saja di bawah 1024px), `minWidth` window 720. Today jadi dashboard bento: sapaan + angka besar, bar deadline tersegmentasi, grafik fokus 7 hari, cincin timer + kontrol, checklist hari ini, kalender minggu. Setting baru di JSON `app`: `displayName` dan `dailyGoalMinutes` (default 180). Grafik fokus mingguan menarik sebagian Stats (5.7) ke Phase 1. Grafik dibuat sendiri (div/SVG), tanpa library chart. | Permintaan user: UI lebih fun, cerah (anti ngantuk), banyak ikon, responsif, efek glass; Today jadi tempat memantau semua progres. Tanpa perubahan skema DB/Rust. |
| D21 | **(P1.13) Karakter "Kala", penjaga hari.** Nama "Kala" (Jawa kuno/Sanskerta: *waktu*) dipilih 2026-11-10, menggantikan nama kerja "Nexi" yang terasa generik. Robot bertudung + jubah, visor satu mata, emblem matahari terbit, gadget jam pasir hologram. Palet "Fajar": tudung krem `#F1E7D8`, armor navy `#0F1E36`, visor kuning `#FBBF24`, lapisan jubah oranye `#EA580C` (bukan ungu-cyan). Mood dari state app, dengan prioritas: fokus/jeda → sesi selesai (10 detik) → istirahat → sync gagal → deadline ≤ 24 jam → target harian → tidur (22.00–04.00 WIB / idle > 30 menit) → idle. Gelembung penyemangat deterministik. "Dunia kecil": bintang = task selesai hari ini, awan gelap = deadline ≤ 7 hari. Gambar pose berupa SVG vektor yang digambar manual (2026-11-10, menggantikan rencana awal generate via AI) di `src/assets/kala/`; file PNG/WebP bernama sama tetap otomatis menggantikannya kalau nanti ditambahkan. Tampil di hero Today, halaman Timer, dan avatar nav. Logika murni di `features/kala/mood.ts`, tanpa dependency baru. | Permintaan user: app lebih hidup dengan karakter yang wajah/kegiatannya ikut fokus, istirahat, dan idle. Konsep dan cara pembuatan aset dipilih user. Tanpa perubahan skema DB/Rust. |
| D22 | **(P2) Kontrak & sync bot.** Kontrak snapshot/inbox + validator ada di `packages/shared/src/types.ts` dan dipakai dua sisi; waktu wajib ISO UTC berakhiran `Z`, teks dipotong 500 karakter (`clipText`), satu item rusak → seluruh snapshot ditolak (400). Desktop memanggil Worker hanya lewat command Rust `worker_request` (3 endpoint di-whitelist, wajib https). **URL Worker disimpan di Credential Manager** (`worker_url`) walau bukan rahasia, supaya tujuan `device_token` tidak bisa diatur dari JS. Command `add` memakai id command sebagai id task, jadi penerapan ulang tidak menggandakan task walau tanpa transaksi (D14). Sync jalan setelah tiap fetch LMS/kalender dan minimal tiap 15 menit; perubahan task di desktop ikut terkirim paling lambat 15 menit (belum ada push per perubahan). Worker memangkas command inbox > 30 hari (sudah di-ack maupun yang tak pernah bisa diterapkan). |
| D23 | **(P2) Webhook Telegram.** `POST /telegram` diverifikasi header `X-Telegram-Bot-Api-Secret-Token` (perbandingan waktu konstan) dan hanya melayani `TG_CHAT_ID`; chat lain dibalas 200 kosong tanpa log isi. Balasan dikirim sebagai **isi respons webhook** (`method: sendMessage`), jadi command interaktif tidak butuh `TG_TOKEN` dan tidak ada fetch keluar (cron tetap pakai Bot API). Error di handler tetap dijawab 200 supaya Telegram tidak mengulang update. `/add` tidak menambah baris ke snapshot `tasks` (nomor `#num` baru ada setelah desktop menerapkan); sebagai gantinya `/today` menampilkan judul `/add` yang belum di-ack sebagai "Inbox (belum sinkron)". Format pesan ada di `packages/shared/src/format.ts`; judul per baris dipotong 80 karakter (matkul/project/lokasi 40, per code point supaya emoji utuh) dan tiap daftar dibatasi, sehingga kasus terburuk tetap < 4096 karakter Telegram. Id command `/add` = `tg-<update_id>-<date>` dengan `ON CONFLICT DO NOTHING`, jadi update yang dikirim ulang Telegram tidak membuat task dobel. Error setelah chat terverifikasi dibalas "⚠️ Gagal diproses" (tetap 200). Invocation log Workers dimatikan karena bisa menyimpan header secret webhook. |
| D24 | **Teks UI dalam bahasa Inggris, desktop dan bot (2026-11-10).** Semua teks yang tampil di app desktop (label, tombol, empty state, aria-label/title, pesan error/status, notifikasi alarm timer, pesan error command Rust) dan semua pesan bot Telegram (`packages/shared/src/format.ts`, `apps/bot/src/telegram.ts`) pakai bahasa Inggris; gelembung Kala pakai bahasa Inggris casual/slang. Format tanggal desktop (`lib/time.ts`) dan bot pakai locale `en-GB` dengan zona tetap Asia/Jakarta ("Monday, 9 Nov 2026 07:00" / "Thu, 12 Nov 2026 23:59 WIB", jam 24). `SkyPeriod` jadi `morning`/`afternoon`/`evening`/`night`; periode malam disapa "Good evening" ("Good night" berarti pamit). `urgencyLabel` di `packages/shared` mengembalikan label Inggris ("Overdue", "Today", "Tomorrow", "In N days", "This week"). Data eksternal (judul tugas LMS, nama matkul, event Google Calendar, judul task user) tidak diterjemahkan. Teks pesan bot yang disebut di D23 ("Inbox (belum sinkron)", "⚠️ Gagal diproses") ikut jadi Inggris. Komentar kode tetap bahasa Indonesia. |
| D25 | **(P2) Cron bot.** Logika keputusan murni di `packages/shared/src/reminders.ts` (threshold 7d/3d/1d/6h/1h: kirim threshold terkecil yang terlewati sekali, tandai yang lebih besar; kunci `reminder_sent` memuat `due_at` sehingga deadline berubah = reset). Morning brief dikirim sekali per tanggal WIB di jendela **06:30–10:00** (kalau cron 06:30 gagal, putaran berikutnya menyusul; lewat 10:00 dilewati). Peringatan basi kalau snapshot > 3 hari atau belum pernah ada, maksimal 1x/24 jam. Baris `reminder_sent`/meta ditulis **hanya setelah Telegram menjawab ok**, jadi pesan gagal dicoba lagi 15 menit kemudian. **Run pertama** (meta `reminders_seeded` belum ada): threshold yang sudah terlewati ditandai tanpa dikirim + satu pesan "Bot active", supaya chat tidak dibanjiri saat bot lama masih jalan paralel. Catatan reminder untuk deadline yang lewat > 24 jam dihapus. Bagian reminder/brief/basi masing-masing terisolasi (error D1 di satu bagian tidak menghentikan yang lain), `due_at` dinormalisasi di kunci reminder, fetch Telegram timeout 10 detik, dan waktu cron = `controller.scheduledTime`. SQL cron dites terhadap SQLite sungguhan (`node:sqlite` + migration asli) lewat adapter D1 khusus test. Review Opus 2026-11-10 diterapkan. |
| D26 | **(P2) Tugas baru / deadline berubah dideteksi di cron, bukan saat `PUT /snapshot`.** Meta `notified_deadlines` (JSON uid → due ternormalisasi) mencatat apa yang sudah dikabarkan; cron membandingkan snapshot dengan peta itu dan memperbarui entri hanya setelah Telegram menjawab ok, jadi pesan gagal dicoba lagi (di `PUT /snapshot` pesan gagal akan hilang karena snapshot lama sudah diganti). Konsekuensi: kabar bisa telat ≤ 15 menit (bot lama: tiap jam). Run pertama mengisi peta tanpa mengirim. Deadline yang hilang dari snapshot (selesai/dikumpulkan) tetap di peta sampai due + 7 hari, jadi kalau batal ditandai selesai, atau diperpanjang setelah lewat, tidak dianggap tugas baru. Peta disimpan setelah tiap pesan terkirim; meta rusak → seed ulang diam-diam. Snapshot tanpa deadline **tidak** dipakai untuk seeding (berlaku juga untuk `reminders_seeded`), supaya push pertama yang berisi tidak membanjiri chat. Review Opus 2026-11-10 diterapkan. Deadline berubah juga me-reset reminder (kunci `reminder_sent` memuat due). |
| D27 | **Logo app "Over the board" (2026-11-11).** Kala mengintip dari balik papan checklist di langit pagi, palet Fajar. Sumber vektor: `apps/desktop/public/logo.svg` (juga favicon). Ikon di `apps/desktop/src-tauri/icons/` di-generate dari file itu dengan `pnpm -F desktop exec tauri icon public/logo.svg -o <folder sementara>`, lalu hanya file yang sudah ada yang ditimpa (tanpa folder android/ios). Setelah ikon diganti, jalankan `cargo clean --release -p dayboard` di `src-tauri` sebelum `tauri build`: Cargo tidak menjalankan ulang build script saat `icon.ico` berubah, jadi exe release tetap berisi ikon lama (terjadi 2026-11-11). Kalau taskbar/Start masih menampilkan ikon lama setelah install, itu cache ikon Explorer: hapus `%LOCALAPPDATA%\Microsoft\Windows\Explorer\iconcache_*.db` lalu restart `explorer.exe`. | Dipilih user dari 6 konsep. Menggantikan ikon bawaan Tauri. |
| D28 | **(P1.14) Efek cuaca dari Open-Meteo (2026-11-11).** Cuaca "sekarang" (`current=weather_code,is_day,temperature_2m,apparent_temperature`) diambil lewat command Rust `weather_fetch(endpoint, params)` dengan 2 endpoint di-whitelist (`forecast`, `geocode`); API publik tanpa key, jadi tidak ada secret baru. Lokasi dipilih lewat pencarian kota di Settings → Weather (default Bandung), disimpan di setting `app` (`weatherEnabled`, `weatherPlace`). Cache terakhir di setting `weather`; fetch saat start, tiap 30 menit, dan saat bangun dari sleep; data > 2 jam dianggap basi (efek hilang). Kode WMO → kondisi `clear`/`hot`/`cloudy`/`fog`/`drizzle`/`rain`/`storm`; `hot` = siang, cerah, suhu terasa ≥ 32 °C. Efek CSS murni di `SkyBackground` (semua halaman): tint, tetes hujan, kilat, matahari + sinar, kabut, dan saat hujan "kaca basah" (titik air + tetes mengalir di latar, bintik kecil di pinggir kartu `.glass`/`.glass-strong` lewat kelas `wx-wet` di `<html>`); mati saat reduced motion (tinggal tint). Chip suhu di hero Today; Kala menambah baris cuaca hanya di mood idle/break. Gagal fetch tidak dicatat di `fetch_log` dan tidak membuat Kala "error". Preview efek di Settings (tidak disimpan). | Permintaan user: dashboard ikut cuaca asli. Open-Meteo gratis tanpa akun. Tanpa perubahan skema DB dan tanpa dependency baru. |
| D29 | **Phase 3 bagian desktop dimulai saat uji paralel Phase 2 (2026-11-11).** Phase 2 tinggal menunggu 7 hari uji paralel dengan `lms-reminder`, jadi user memilih mulai Phase 3 yang **hanya desktop** (timeline, subtask + estimasi sesi, stats). Bot/Worker tidak diubah sampai uji paralel selesai, supaya hitungan 7 hari tidak mulai ulang. Detail: halaman baru **Calendar** (Day/Week; grid jam 07–21 dipakai bersama kartu minggu Today; slot kosong = celah antar event timed ≥ 1 sesi fokus, mulai dari sekarang; navigasi hanya bermakna di rentang cache kemarin s/d +14 hari) dan **Stats** (7 hari/30 hari/12 minggu; total, rata-rata per hari, streak sekarang/terbaik, task selesai, rincian per project dan per matkul). Subtask satu level (`parent_id`), tidak ikut `listTasks` sehingga Today, Kala, dan snapshot bot tidak berubah (kontrak D22 tetap). `est_sessions` dibandingkan dengan sesi aktual task + subtask-nya. Sesi < 1 menit (tes/batal cepat) tidak dihitung sebagai sesi di Stats, streak, dan progres task. | Tanpa dependency baru, tanpa perubahan Rust, tanpa migration (kolom sudah ada di `0001_init.sql`). |

### 0.2 Review kritis v0.1 (yang diubah dan kenapa)

1. **Sync dua arah overkill.** Outbox + last-write-wins + soft delete di semua tabel adalah bagian paling rawan bug di v0.1. Contoh kasus: `/done` task X dari HP saat laptop offline, lalu judul X diedit di laptop. Saat laptop push, baris dari laptop menang karena `updated_at`-nya lebih baru, sehingga status done hilang diam-diam. LWW juga bergantung pada jam laptop yang akurat. → D6.
2. **Inkonsistensi phasing.** Today view (Phase 1) menampilkan jadwal, tapi integrasi Calendar baru ada di Phase 3. → D3.
3. **Kontradiksi label sesi.** "Wajib terhubung" vs "boleh tanpa label". → D11.
4. **CORS tidak dibahas.** Fetch iCal Moodle/Google dari WebView akan diblok browser karena server-nya nggak mengirim header CORS. Fetch harus di sisi Rust. → D7.
5. **Notifikasi Windows.** Di dev mode notifikasi tampil sebagai "PowerShell". Identitas app baru muncul setelah di-install. Acceptance test notifikasi harus pakai build yang terinstall.
6. **Throttling timer.** Plan v0.1 sudah benar soal timestamp, tapi belum membahas bahwa notifikasi akhir sesi bisa telat kalau dipicu dari JS di window yang di-minimize. → D9.
7. **Isi iCal Moodle berbeda dari asumsi.** `CATEGORIES` berisi kode kelas (mis. `BZK4AAC4-BS1SI-47-REG-02`), bukan nama matkul, jadi butuh tabel alias `courses`. `SUMMARY` selalu diakhiri `" is due"` (di-strip). Deadline biasanya `16:59Z` = 23:59 WIB. Nggak ada URL.
8. **Yang belum ada di v0.1:**
   - Backup SQLite (data fokus berbulan-bulan cuma ada di satu file).
   - Log fetch + indikator "update terakhir" di UI.
   - Rencana transisi dan pensiun `lms-reminder`.
   - Keamanan token Moodle WS.
   - Rentang waktu export iCal Moodle (parameter `preset_time` di URL, *perlu dicek*).
   - Aturan timezone. → D12.
9. **Supabase (RLS + auth user di desktop) dihapus.** Untuk 1 user, desktop cukup memanggil Worker dengan device token.
10. **Fitur yang dipertahankan walau berat:** subtask dan `est_sessions` tetap di schema, tapi UI-nya di Phase 3 supaya MVP tetap kecil.

### 0.3 Verifikasi klaim teknis

Status: **Terverifikasi** (sumber resmi atau data asli), **Perlu dicek** (belum pasti, ada task Phase 0 untuk memastikannya).

| Klaim | Status | Catatan |
|---|---|---|
| Tauri opener `openPath(path)` membuka file dengan app default (Word desktop untuk `.docx`) | Terverifikasi | Butuh permission `opener:allow-open-path` + scope path di `capabilities`. Default permission set **tidak** mencakup `openPath`. Parameter `with` di Windows = nama program. Apakah `winword` jalan: **perlu dicek** (P0.3). |
| Tauri notification di Windows | Terverifikasi | Hanya tampil sebagai app untuk build yang terinstall. Di dev tampil nama dan ikon PowerShell. Notifikasi terjadwal dari plugin di desktop: **perlu dicek**, jadi alarm dibuat sendiri di Rust (D9). |
| tauri-plugin-sql + migrations | Terverifikasi | Migration didefinisikan di Rust (`Migration { version, description, sql, kind }`) lewat `add_migrations`, lalu dijalankan saat `Database.load()` atau preload. Butuh Rust ≥ 1.77.2 (repo GitHub menyebut ≥ 1.80; pakai stable terbaru). |
| tauri-plugin-autostart di Windows | Terverifikasi | Dites di P1.11: enable/disable menulis/menghapus entri HKCU Run untuk dayboard.exe. |
| Secure storage | Terverifikasi | Stronghold masih ada di v2, tapi butuh password/derivasi key, jadi ribet untuk kasus ini. Dipilih crate `keyring` → Windows Credential Manager (D7). |
| `backgroundThrottling` di Windows/WebView2 | Perlu dicek | Docs Tauri bertentangan. Changelog 2.3.0 menyebut WebKit saja. Nggak diandalkan (D9). |
| Field export iCal Moodle | **Terverifikasi dari data asli** (`calendar.ics` di `lms-reminder`, Moodle 4.5 `2024100712.01`) | Field: `UID` (`<eventid>@lms.telkomuniversity.ac.id`), `SUMMARY`, `DESCRIPTION`, `CLASS`, `LAST-MODIFIED`, `DTSTAMP`, `DTSTART` = `DTEND`, `CATEGORIES`. **Tidak ada URL dan cmid.** Angka di UID adalah id event kalender, bukan cmid. `DTSTAMP` berubah tiap request. |
| Moodle WS `core_calendar_get_action_events_by_timesort` | **Terverifikasi (P0.1)** | WS + mobile service aktif, 454 fungsi diizinkan. Token didapat via `launch.php`. Response berisi `url` (`/mod/assign/view.php?id=<cmid>`) dan `course.fullname`. Tugas yang sudah dikumpulkan tidak ikut. `instance` berisi cmid, jadi untuk `mod_assign_get_submission_status` petakan dulu ke assignid via `mod_assign_get_assignments`. Masa berlaku token: **perlu dicek**. |
| Rentang export iCal Moodle | **Terverifikasi (P0.1)** | Tugas due 8 Jan 2027 ada di WS tapi tidak ada di iCal, jadi export cuma mencakup ±60 hari ke depan. |
| Secret iCal Google Calendar | **Terverifikasi (P0.2)** | Fetch langsung dari laptop OK (±100 KB, 115 event, 15 RRULE, 8 EXDATE, 1 RECURRENCE-ID, TZ Asia/Jakarta). Event baru muncul di feed ±19 detik setelah dibuat. Agenda ke depan sepenuhnya dari expand RRULE. Detail: `docs/spikes/ical.md`. |
| OAuth app status "Testing": refresh token expired 7 hari | Terverifikasi | Solusinya ubah consent screen ke "In production" (unverified, ada warning screen, maks 100 user), lalu buat credential/consent ulang. Scope calendar termasuk sensitive, efeknya di app unverified: **perlu dicek** saat Phase 4. |
| Cloudflare Workers free plan | Terverifikasi | CPU 10ms per invocation (termasuk cron), 5 Cron Trigger per akun, 100k request/hari. IP Workers tetap IP cloud, jadi fetch LMS tetap harus dari laptop. |
| Supabase Edge Functions + pg_cron | Terverifikasi (tidak dipakai) | Bisa, tapi project free di-pause setelah ±7 hari tidak aktif dan maksimal 2 project aktif. Dibatalkan oleh D4. |

### 0.4 Review repo `lms-reminder`

Lokasi: `D:\Portofolio Project\Reminder LMS` (remote `ZIKK23/lms-reminder`, private). Isinya:
- `fetch_calendar.py`: jalan di laptop via Task Scheduler. Download iCal, lalu commit + push `calendar.ics` dan `heartbeat.json`.
- `reminder.py`: dijalankan GitHub Actions tiap jam. Baca `calendar.ics`, kirim ke Telegram, dan simpan `state.json` lewat commit.

**Dipakai ulang (logikanya di-port ke TypeScript, `packages/shared`):**
- Threshold reminder `7 hari / 3 hari / 1 hari / 6 jam / 1 jam`. Yang dikirim cuma threshold **terkecil** yang sudah terlewati, sekali saja. Semua threshold yang lebih besar ikut ditandai terkirim. Kalau due berubah, catatan terkirim di-reset.
- Deteksi **tugas baru** dan **deadline berubah**, dengan suppress pada first run (cukup kirim "Bot aktif. N deadline dipantau").
- Deadline yang sudah lewat berhenti dipantau.
- `check_stale`: kalau data belum diperbarui > 3 hari, kirim peringatan maksimal 1x per 24 jam.
- Perbandingan feed yang mengabaikan baris `DTSTAMP`.
- `to_utc`: event bertipe DATE dianggap WIB, datetime tanpa timezone dianggap UTC.
- Parsing `CATEGORIES` (bisa list atau tunggal).
- Header `User-Agent: Mozilla/5.0` saat fetch.
- Log error **tanpa** mencetak URL (cuma tipe error + status code).
- Format pesan: escape HTML, `parse_mode: "HTML"`, `disable_web_page_preview: true`.

**Dibuang:** git sebagai database (`state.json`/`heartbeat.json` di-commit tiap jam), Task Scheduler, dan GitHub Actions cron.

**Pelajaran dari data asli:** `fetch.log` menunjukkan beberapa `URLError` saat laptop offline. Risiko data basi di cloud itu nyata, bukan teoretis, jadi indikator "update terakhir" dan peringatan basi wajib ada.

**Rencana pensiun:** `lms-reminder` tetap jalan paralel sampai checklist kesetaraan (section 6.4) terpenuhi selama 7 hari berturut-turut. Setelah itu nonaktifkan task Task Scheduler dan workflow, lalu archive repo. Repo tetap private karena `calendar.ics` berisi deskripsi tugas.

---

## 1. Latar Belakang

Gua mahasiswa Sistem Informasi semester akhir yang lagi ngerjain TA. Kerjaan gua tersebar di banyak tempat:

- **Belajar/kerja** pakai metode 45 menit fokus / 15 menit istirahat, sekarang diatur manual pakai timer biasa.
- **Deadline tugas** ada di LMS kampus (Moodle, Telkom University).
- **Jadwal** (kuliah, bimbingan, dll) ada di Google Calendar.
- **File TA dan jurnal** ada di folder OneDrive (ter-sync ke laptop).
- **Dokumentasi bimbingan** (buat bukti bimbingan) ada di folder Google Drive.
- Sudah ada **bot Telegram** (`lms-reminder`, repo private) yang ngirim reminder deadline LMS.

**Masalah:** buat mulai kerja, gua harus buka banyak app dan nyari folder manual. Nggak ada satu tempat yang ngasih tau "sekarang harus ngerjain apa" sekaligus langsung bisa mulai sesi fokus.

## 2. Tujuan

**Dayboard**, satu app desktop ("command center") yang:

1. Nunjukin dalam satu layar: jadwal hari ini, deadline terdekat, dan task prioritas.
2. Punya focus timer 45/15 yang bisa ditautkan ke task/deadline dan nge-log tiap sesi.
3. Ngasih akses satu klik ke folder/file TA (dibuka di **Microsoft Word desktop**, bukan Word web) dan folder dokumentasi bimbingan.
4. Tetap bisa dipakai saat offline (local-first).
5. Terhubung ke bot Telegram sebagai "remote" di HP: reminder, morning brief, dan quick capture task.

## 3. Non-Goals (sengaja TIDAK dibuat)

- Bukan app multi-user. Single user (gua sendiri).
- Bukan app mobile. Akses dari HP cukup lewat bot Telegram.
- Tidak mengedit file TA di dalam app. App cuma membuka file di Word desktop.
- Tidak mengirim/submit tugas ke LMS dari app. App cuma kasih link ke LMS.
- Tidak menggantikan Google Calendar. Integrasinya read-only.
- Tidak ada sync dua arah. Desktop adalah pemilik data (D6).

## 4. Pengguna & Lingkungan

- **User:** 1 orang.
- **OS:** Windows 11 (laptop pribadi).
- **Sudah terpasang:** OneDrive desktop (sync), Microsoft Word desktop. Google Drive for Desktop: dicek di P0.3.
- **LMS:** Moodle 4.5 di `lms.telkomuniversity.ac.id`, login via Office365. Dilindungi Cloudflare, sehingga request dari IP cloud kena 403.
- **Skill dev:** TypeScript, React/Next.js. Belum pernah pakai Rust/Tauri.

---

## 5. Fitur per Modul

### 5.1 Today (Home)
- Agenda hari ini dari Google Calendar (D3).
- Deadline LMS ≤ 7 hari dengan badge urgensi (overdue / hari ini / H-1 / H-3 / minggu ini).
- Task prioritas hari ini.
- Tombol **"Mulai fokus"** di setiap task/deadline.
- Quick links dari pinned paths: Folder TA, File TA utama, Folder Jurnal, Folder Bimbingan.
- Tombol **"Mulai sesi TA"**: membuka file TA utama dan langsung memulai timer dengan label TA.
- Ringkasan total jam fokus hari ini, grafik fokus 7 hari, dan cincin progres terhadap target harian (D20).
- Checklist hari ini (deadline hari ini/besok + task prioritas) dan kalender minggu (D20).
- Karakter Kala di hero (mood mengikuti timer/deadline/sync, gelembung penyemangat, dunia kecil), juga di halaman Timer dan avatar nav (D21).
- Indikator "update terakhir" untuk data LMS dan kalender.

### 5.2 Focus Timer (45/15)
- Default 45 menit fokus, 15 menit istirahat. Bisa diatur di Settings.
- Sesi bisa ditautkan ke task, deadline, project, atau label bebas. Semuanya opsional (D11).
- State: `idle → focusing ⇄ paused → break → idle`.
- Notifikasi native saat fokus atau istirahat selesai. Alarm-nya dijalankan di Rust (D9).
- **Waktu dihitung dari timestamp** (`started_at`, `paused_at`, `paused_ms`). `setInterval` cuma untuk me-render UI, bukan sumber waktu.
- Yang dicatat cuma sesi fokus. Break nggak disimpan (D8).
- Edge cases:
  - **Sleep/hibernate atau app ditutup:** heartbeat `last_tick_at` tiap 15 detik. Saat app hidup lagi dan gap > 2 menit, muncul dialog [Hitung] / [Potong di `last_tick_at`] / [Lanjutkan sisa], dengan default Potong (D9).
  - **Dihentikan lebih awal:** tetap tercatat dengan durasi aktual, `end_reason = stopped`.
- Opsional (Phase 4): mini mode / always-on-top.

### 5.3 Deadline LMS
- Sumber: Moodle WS kalau P0.1 berhasil. Kalau nggak, export iCal (URL berisi `authtoken`, **secret**).
- List diurutkan dari yang terdekat, dikelompokkan per mata kuliah. Nama matkul diambil dari tabel alias `courses` (kode `CATEGORIES` → nama yang bisa diedit), atau dari WS kalau tersedia.
- Judul: suffix `" is due"` di-strip.
- **"Buka di LMS":** pakai URL activity dari WS kalau ada. Kalau nggak, buka calendar day view Moodle (`/calendar/view.php?view=day&time=<unix due>`) yang menampilkan event hari itu beserta link ke activity.
- Tandai selesai secara manual. Kalau WS mengizinkan, status submission terdeteksi otomatis.
- Badge **baru** (`first_seen_at` dan belum dilihat) dan **berubah** (`previous_due_at` terisi).
- Fetch dijalankan dari laptop (Cloudflare): saat startup, saat resume dari sleep, tiap 60 menit, dan lewat tombol refresh.

### 5.4 Calendar
- Sumber: secret iCal Google Calendar (read-only).
- **Phase 1:** agenda list hari ini dan 7 hari ke depan. RRULE, EXDATE, dan RECURRENCE-ID di-expand di desktop pakai `ical.js`, zona Asia/Jakarta.
- **Phase 3:** timeline hari/minggu gabungan event + deadline LMS, plus slot kosong untuk sesi fokus. Halaman **Calendar** (Day/Week); slot kosong yang sedang berlangsung punya tombol Start focus (D29).
- **Phase 4:** OAuth (write) untuk auto-block slot fokus. Consent screen di-set "In production" supaya refresh token nggak expired tiap 7 hari.

### 5.5 Tasks & Projects
- Project (misalnya "TA", "Capstone", "PPL") berisi task.
- Field task: judul, project, prioritas (1–3), due date (opsional), status `inbox | todo | doing | done`, nomor pendek `#num` (untuk `/done` di Telegram).
- Subtask (`parent_id`, satu level) dan estimasi sesi (`est_sessions`): UI Phase 3 (D29). Badge sesi aktual/estimasi (sesi task + subtask) dan progres subtask; subtask tidak ikut snapshot bot.
- Deadline LMS bisa di-"promote" jadi task.
- Task dari Telegram (`/add`) masuk ke Inbox.

### 5.6 Workspace TA & Bimbingan (Quick Access)
- Daftar "pinned paths" yang bisa dikonfigurasi (file, folder, atau URL):
  - Folder TA (OneDrive lokal).
  - File TA utama (`.docx`), dibuka di Word desktop lewat asosiasi default OS (`openPath`).
  - Folder jurnal/referensi.
  - Folder dokumentasi bimbingan: path lokal kalau Google Drive for Desktop terpasang, atau URL web kalau nggak.
- Opsional (Phase 3): daftar file yang terakhir diubah di folder TA.

### 5.7 Stats (Phase 3)
- Halaman **Stats** dengan rentang 7 hari / 30 hari / 12 minggu (D29).
- Jam fokus per hari, per minggu, per project/matkul.
- Streak hari dengan minimal 1 sesi fokus.
- Jumlah task selesai.

### 5.8 Settings
- Durasi fokus/istirahat, target fokus harian, dan nama panggilan untuk sapaan (D20).
- Secret (URL iCal LMS, secret iCal Google, token Moodle WS, device token Worker), disimpan di Credential Manager (D7).
- Pinned paths.
- Alias nama mata kuliah.
- Interval fetch.
- URL Worker untuk sync (Phase 2).
- Autostart saat login Windows (opsional).
- Cuaca: toggle efek, kota (pencarian Open-Meteo), preview efek (D28).

---

## 6. Telegram Bot (Remote di HP)

Bot baru di Cloudflare Workers (D4) menggantikan `lms-reminder`.

### 6.1 Push (otomatis, dari cron tiap 15 menit)
- **Morning brief** (06.30 WIB): agenda hari ini, deadline terdekat, task prioritas, dan "update terakhir".
- **Reminder deadline LMS** dengan logika `lms-reminder` (threshold 7h/3h/1h/6j/1j).
- **Tugas baru / deadline berubah**: dideteksi saat desktop push snapshot.
- **Peringatan data basi**: snapshot belum diperbarui > 3 hari, maksimal 1x per 24 jam.
- Phase 3: reminder event kalender (30 menit sebelumnya), recap malam/mingguan.
- Phase 4: reminder upload bukti bimbingan setelah event "bimbingan".

### 6.2 Command (interaktif, webhook)
- Phase 2: `/today`, `/deadline`, `/add <judul>`.
- Phase 3: `/jadwal`, `/done <#num>`.

### 6.3 Prinsip
- **Jangan cerewet.** Mulai dari morning brief, reminder deadline, dan `/add`.
- Bot hanya merespons `TG_CHAT_ID` milik gua.
- Request webhook diverifikasi lewat header `X-Telegram-Bot-Api-Secret-Token`.
- Setiap pesan yang berisi data dari snapshot menyertakan "update terakhir: …".

### 6.4 Checklist kesetaraan dengan `lms-reminder` (syarat pensiun)
- [ ] Reminder 7 hari / 3 hari / 1 hari / 6 jam / 1 jam, masing-masing terkirim sekali.
- [ ] Notifikasi tugas baru.
- [ ] Notifikasi deadline berubah, dan catatan reminder di-reset.
- [x] Tidak spam saat first run. (2026-11-10: seeding reminder + tugas baru di produksi tanpa banjir)
- [ ] Peringatan data basi (> 3 hari, maksimal 1x per 24 jam).
- [ ] Format pesan setara (judul, matkul, waktu WIB).
- [ ] Jalan 7 hari paralel tanpa selisih dengan bot lama.

---

## 7. Arsitektur

```
┌──────────────────────────── Laptop (Windows) ──────────────────────────────┐
│  Dayboard Desktop (Tauri v2)                                               │
│   ├─ UI: React + TS (Vite, Tailwind, shadcn/ui)                            │
│   ├─ SQLite lokal (tauri-plugin-sql) ← SATU-SATUNYA sumber kebenaran       │
│   ├─ Rust:                                                                 │
│   │   ├─ fetch.rs   fetch iCal LMS / Moodle WS / iCal Google (IP laptop,   │
│   │   │             lolos Cloudflare, tanpa CORS)                          │
│   │   ├─ secrets.rs Windows Credential Manager (keyring)                   │
│   │   └─ timer.rs   alarm akhir sesi + notifikasi native                   │
│   ├─ opener: buka .docx di Word desktop, folder di Explorer                │
│   └─ Sync client (Phase 2):                                                │
│        1. GET /inbox → terapkan ke SQLite → POST /inbox/ack                │
│        2. PUT /snapshot (data ringkas, replace utuh)                       │
└────────────────────────────────────┬───────────────────────────────────────┘
                                     │ HTTPS + Bearer DEVICE_TOKEN
                                     ▼
                ┌──────────────────────────────────────────┐
                │ Cloudflare Worker "dayboard-bot"         │
                │  ├─ PUT  /snapshot   (desktop)           │
                │  ├─ GET  /inbox      (desktop)           │
                │  ├─ POST /inbox/ack  (desktop)           │
                │  ├─ POST /telegram   (webhook Telegram)  │
                │  ├─ cron */15: brief, reminder, basi     │
                │  └─ D1 (SQLite): snapshot, inbox, state  │
                └──────────────────┬───────────────────────┘
                                   ▼
                            Telegram (HP)
```

### 7.1 Stack

| Area | Pilihan | Catatan |
|---|---|---|
| Desktop shell | Tauri v2 | Gate di Phase 0. Fallback Electron (D1). |
| Frontend | Vite + React + TS strict + Tailwind + shadcn/ui | Tanpa router library (D10). |
| DB lokal | SQLite via `tauri-plugin-sql` | Migrations di Rust (section 9). |
| Plugin Tauri | opener, notification, sql, dialog, autostart | Permission minimal di `capabilities/default.json`. |
| Crate Rust | `keyring`, `reqwest`, `tokio` | Dibatasi ke 4 file. |
| Parsing iCal | `ical.js` (di desktop) | RRULE, EXDATE, RECURRENCE-ID, VTIMEZONE. |
| Cuaca | Open-Meteo (forecast + geocoding) | Tanpa API key, lewat command Rust `weather_fetch` (D28). |
| Bot | Cloudflare Workers (TS) + D1 + Wrangler | 1 Cron Trigger `*/15 * * * *`. |
| Test | Vitest | Logika murni di `packages/shared` dan `apps/desktop/src/lib`. |
| Package manager | pnpm workspace | |

### 7.2 Strategi Sync: snapshot + inbox (D6)

**Aturan utama: hanya desktop yang mengubah data asli.** Cloud cuma menyimpan dua hal.

1. **Snapshot (salinan baca untuk bot).** Desktop mengirim `PUT /snapshot` setiap ada perubahan relevan (dengan debounce) dan minimal tiap 15 menit saat online. Isinya:
   - `deadlines`: deadline yang belum lewat dan belum selesai (uid, judul, matkul, due).
   - `tasks`: task yang belum selesai (`num`, judul, project, prioritas, due).
   - `agenda`: event 7 hari ke depan yang sudah di-expand.
   - `focus_today`: total menit fokus hari ini.

   Datanya kecil (puluhan sampai ratusan baris), jadi dikirim utuh dan Worker **mengganti** salinannya. Kalau satu push gagal, push berikutnya otomatis membetulkan. Nggak ada outbox dan nggak ada `updated_at` per baris. Saat menerima snapshot `deadlines`, Worker membandingkan dengan versi sebelumnya untuk mendeteksi tugas baru dan deadline berubah.

2. **Inbox commands (perintah dari bot).** Bot nggak mengedit data asli. `/add Revisi bab 3` disimpan sebagai `{id, type: "add", payload: {title}, created_at}`. Bot juga langsung menambahkan item itu ke salinan snapshot-nya supaya `/today` langsung konsisten, lalu membalas "Masuk inbox, tersinkron saat laptop online."

   Urutan sync desktop selalu: **pull inbox → terapkan → ack → push snapshot.** Idempotensi dijaga tabel lokal `inbox_applied`, jadi command yang ke-pull dua kali nggak bikin data dobel.

**Trade-off yang diterima:**
- Task dari `/add` baru muncul di desktop setelah laptop online.
- Bot hanya bisa melakukan perintah sederhana (`add`, `done`).
- Data di cloud bisa basi kalau laptop lama mati. Ini ditangani dengan "update terakhir" dan peringatan basi.

**Tidak pernah ke cloud:** path lokal, semua secret/URL iCal/token, deskripsi tugas LMS, catatan task, dan riwayat sesi fokus detail.

---

## 8. Data Model Final

Aturan umum: id = `crypto.randomUUID()` (TEXT), waktu = TEXT ISO-8601 UTC (D12), boolean = INTEGER 0/1, foreign key aktif (`PRAGMA foreign_keys = ON`).

### 8.1 SQLite lokal: `apps/desktop/src-tauri/migrations/0001_init.sql`

```sql
CREATE TABLE projects (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  color       TEXT,
  archived    INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE TABLE courses (                       -- alias kode CATEGORIES / course WS
  code              TEXT PRIMARY KEY,         -- mis. BZK4AAC4-BS1SI-47-REG-02
  name              TEXT,                     -- nama tampilan (editable)
  moodle_course_id  INTEGER,                  -- dari WS kalau ada
  color             TEXT
);

CREATE TABLE lms_deadlines (
  id               TEXT PRIMARY KEY,
  source_uid       TEXT NOT NULL UNIQUE,      -- UID iCal atau "ws:<event id>"
  course_code      TEXT REFERENCES courses(code),
  title            TEXT NOT NULL,             -- tanpa suffix " is due"
  description      TEXT,
  due_at           TEXT NOT NULL,
  previous_due_at  TEXT,                      -- terisi kalau due berubah → badge "berubah"
  url              TEXT,                      -- URL activity (WS); NULL → day view
  last_modified    TEXT,
  first_seen_at    TEXT NOT NULL,
  last_seen_at     TEXT NOT NULL,
  removed_at       TEXT,                      -- hilang dari feed
  seen_at          TEXT,                      -- sudah dilihat user → hilangkan badge "baru"
  done_at          TEXT,                      -- ditandai selesai manual
  submitted        INTEGER                    -- dari WS kalau tersedia
);
CREATE INDEX idx_lms_deadlines_due ON lms_deadlines(due_at);

CREATE TABLE tasks (
  id               TEXT PRIMARY KEY,
  num              INTEGER NOT NULL UNIQUE,   -- nomor pendek #12 untuk Telegram
  project_id       TEXT REFERENCES projects(id) ON DELETE SET NULL,
  parent_id        TEXT REFERENCES tasks(id) ON DELETE CASCADE,
  title            TEXT NOT NULL,
  notes            TEXT,
  priority         INTEGER NOT NULL DEFAULT 2 CHECK (priority BETWEEN 1 AND 3),
  status           TEXT NOT NULL DEFAULT 'todo'
                   CHECK (status IN ('inbox','todo','doing','done')),
  due_at           TEXT,
  est_sessions     INTEGER,
  source           TEXT NOT NULL DEFAULT 'manual'
                   CHECK (source IN ('manual','lms','telegram')),
  lms_deadline_id  TEXT REFERENCES lms_deadlines(id) ON DELETE SET NULL,
  completed_at     TEXT,
  created_at       TEXT NOT NULL,
  updated_at       TEXT NOT NULL
);
CREATE INDEX idx_tasks_status ON tasks(status);

CREATE TABLE calendar_events (               -- cache hasil expand, diganti tiap fetch
  id             TEXT PRIMARY KEY,
  uid            TEXT NOT NULL,
  recurrence_id  TEXT,
  title          TEXT NOT NULL,
  start_at       TEXT NOT NULL,
  end_at         TEXT NOT NULL,
  all_day        INTEGER NOT NULL DEFAULT 0,
  location       TEXT,
  fetched_at     TEXT NOT NULL
);
CREATE INDEX idx_calendar_events_start ON calendar_events(start_at);

CREATE TABLE focus_sessions (                -- hanya sesi fokus (D8)
  id               TEXT PRIMARY KEY,
  task_id          TEXT REFERENCES tasks(id) ON DELETE SET NULL,
  project_id       TEXT REFERENCES projects(id) ON DELETE SET NULL,
  lms_deadline_id  TEXT REFERENCES lms_deadlines(id) ON DELETE SET NULL,
  label            TEXT,
  planned_minutes  INTEGER NOT NULL,
  started_at       TEXT NOT NULL,
  paused_at        TEXT,                      -- terisi saat sedang pause
  paused_ms        INTEGER NOT NULL DEFAULT 0,
  last_tick_at     TEXT NOT NULL,             -- heartbeat 15 detik (D9)
  ended_at         TEXT,                      -- NULL = sesi aktif
  end_reason       TEXT CHECK (end_reason IN
                   ('completed','stopped','interrupted_cut','interrupted_counted'))
);
CREATE INDEX idx_focus_sessions_started ON focus_sessions(started_at);

CREATE TABLE pinned_paths (
  id          TEXT PRIMARY KEY,
  label       TEXT NOT NULL,
  kind        TEXT NOT NULL CHECK (kind IN ('file','folder','url')),
  value       TEXT NOT NULL,
  sort_order  INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE settings (                      -- NON-secret saja
  key    TEXT PRIMARY KEY,
  value  TEXT NOT NULL                        -- JSON
);

CREATE TABLE fetch_log (                     -- untuk "update terakhir", dipangkas ke 500 baris
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  source   TEXT NOT NULL CHECK (source IN ('lms_ical','lms_ws','gcal_ical','sync')),
  ok       INTEGER NOT NULL,
  at       TEXT NOT NULL,
  message  TEXT                               -- tipe error + status code, TANPA URL
);

CREATE TABLE inbox_applied (                 -- idempotensi command dari bot (Phase 2)
  command_id  TEXT PRIMARY KEY,
  applied_at  TEXT NOT NULL
);
```

Catatan:
- `tasks.num` diisi dengan `COALESCE(MAX(num), 0) + 1` di dalam statement `INSERT … SELECT` yang sama (D14).
- Durasi fokus aktual sebuah sesi = `ended_at − started_at − paused_ms`. Untuk `interrupted_cut`, `ended_at = last_tick_at`.
- Secret **tidak pernah** ada di tabel mana pun.

### 8.2 Cloudflare D1: `apps/bot/migrations/0001_init.sql`

```sql
CREATE TABLE snapshot (
  kind       TEXT PRIMARY KEY CHECK (kind IN ('deadlines','tasks','agenda','focus_today')),
  json       TEXT NOT NULL,
  pushed_at  TEXT NOT NULL
);

CREATE TABLE reminder_sent (
  deadline_uid  TEXT NOT NULL,
  due_at        TEXT NOT NULL,                -- reset otomatis kalau due berubah
  threshold     TEXT NOT NULL,                -- '7d','3d','1d','6h','1h'
  sent_at       TEXT NOT NULL,
  PRIMARY KEY (deadline_uid, due_at, threshold)
);

CREATE TABLE inbox_commands (
  id          TEXT PRIMARY KEY,
  type        TEXT NOT NULL CHECK (type IN ('add','done')),
  payload     TEXT NOT NULL,                  -- JSON
  created_at  TEXT NOT NULL,
  acked_at    TEXT
);

CREATE TABLE meta (                          -- last_push_at, stale_warned_at, brief_sent_date, reminders_seeded, notified_deadlines (D25, D26)
  key    TEXT PRIMARY KEY,
  value  TEXT NOT NULL
);
```

Karena `due_at` ikut jadi bagian primary key `reminder_sent`, perubahan deadline otomatis "me-reset" reminder tanpa perlu menghapus baris lama. Itu sama dengan perilaku `lms-reminder`.

## 9. Migrations Plan

- **Forward-only.** File bernomor `NNNN_deskripsi.sql` (`0001_init.sql`, `0002_add_x.sql`, …). File yang sudah pernah ter-apply **tidak boleh diedit**. Perubahan selalu lewat file baru.
- **Lokal (desktop):** setiap file di-`include_str!` di `src-tauri/src/lib.rs` sebagai `Migration { version, description, sql, kind: MigrationKind::Up }`, lalu didaftarkan via `tauri_plugin_sql::Builder::new().add_migrations("sqlite:dayboard.db", migrations)`. Migration jalan otomatis saat `Database.load("sqlite:dayboard.db")`. DB ada di folder AppData app.
- **Cloud (D1):** `wrangler d1 migrations create dayboard <nama>` lalu `wrangler d1 migrations apply dayboard --local` (dev) dan `--remote` (prod).
- **Perubahan skema** selalu meng-update section 8 di dokumen ini pada commit yang sama.
- **Backup lokal:** sekali sehari saat app start, jalankan `VACUUM INTO '<folder backup>/dayboard-YYYY-MM-DD.db'` ke folder di OneDrive. Simpan 7 file terakhir. Folder backup dikonfigurasi di Settings.

## 10. Struktur Repo

```
dayboard/
├─ apps/
│  ├─ desktop/
│  │  ├─ src/
│  │  │  ├─ features/
│  │  │  │  ├─ today/  timer/  calendar/  deadlines/  agenda/  tasks/  stats/  workspace/  settings/
│  │  │  ├─ lib/
│  │  │  │  ├─ db.ts         # koneksi + helper query typed
│  │  │  │  ├─ time.ts       # UTC ↔ Asia/Jakarta, format
│  │  │  │  ├─ secrets.ts    # wrapper invoke('secret_set'/'secret_status'/'secret_delete')
│  │  │  │  └─ sources/      # lmsIcal.ts, moodleWs.ts, gcalIcal.ts (parser + upsert), weather.ts + weatherFetch.ts
│  │  │  ├─ App.tsx
│  │  │  └─ main.tsx
│  │  ├─ src-tauri/
│  │  │  ├─ src/
│  │  │  │  ├─ lib.rs        # register plugin, migrations, command
│  │  │  │  ├─ timer.rs      # alarm akhir sesi + notifikasi
│  │  │  │  ├─ secrets.rs    # keyring → Credential Manager
│  │  │  │  └─ fetch.rs      # fetch_ical + moodle_ws + worker_request + weather_fetch (reqwest + User-Agent)
│  │  │  ├─ migrations/      # 0001_init.sql, ...
│  │  │  ├─ capabilities/default.json
│  │  │  ├─ Cargo.toml
│  │  │  └─ tauri.conf.json
│  │  ├─ tests/fixtures/     # .ics sintetis / teredaksi
│  │  └─ package.json
│  └─ bot/                   # Phase 2
│     ├─ src/
│     │  ├─ index.ts         # router fetch + scheduled
│     │  ├─ telegram.ts      # sendMessage, parsing command
│     │  ├─ cron.ts          # brief, reminder, peringatan basi
│     │  ├─ snapshot.ts      # PUT /snapshot + diff tugas baru/berubah
│     │  └─ inbox.ts         # GET /inbox, POST /inbox/ack
│     ├─ migrations/         # 0001_init.sql, ...
│     ├─ wrangler.jsonc
│     ├─ .dev.vars           # gitignored
│     └─ package.json
├─ packages/
│  └─ shared/
│     └─ src/
│        ├─ types.ts         # tipe snapshot & command (kontrak desktop ⇄ bot)
│        ├─ deadlines.ts     # urgensi, strip " is due", diff baru/berubah
│        ├─ reminders.ts     # threshold 7d/3d/1d/6h/1h (port lms-reminder)
│        └─ format.ts        # format pesan Telegram (HTML escape, WIB)
├─ docs/
│  ├─ spikes/                # hasil Phase 0 (tanpa secret)
│  └─ dogfood.md             # catatan pemakaian minggu pertama
├─ CLAUDE.md
├─ PROJECT_PLAN.md
├─ README.md
├─ package.json              # script root: test, typecheck, lint
├─ pnpm-workspace.yaml
└─ .gitignore                # .env*, .dev.vars, *.db, target/, node_modules/, dist/
```

---

## 11. Roadmap / Phasing

Aturan: setiap task = kira-kira 1 sesi kerja. Task dianggap selesai kalau **semua acceptance criteria (AC)** terpenuhi dan `pnpm test` + `pnpm typecheck` lulus. Jangan mulai phase berikutnya sebelum phase sekarang selesai.

### Phase 0: Validasi

Hasil tiap task dicatat di `docs/spikes/<task>.md`. **Jangan tulis secret, token, atau URL ber-token di sana.**

- [ ] **P0.0 Setup repo**
  - `git init` folder `dayboard`, skeleton pnpm workspace (`apps/`, `packages/shared`), `.gitignore`, `CLAUDE.md`, `README.md` singkat, repo GitHub private `dayboard`.
  - *AC:* `pnpm i` sukses di root. `.gitignore` mencakup `.env*`, `.dev.vars`, `*.db`, `target/`, `node_modules/`, `dist/`. `git log` bersih tanpa atribusi Claude/Anthropic.

- [x] **P0.1 Probe Moodle Web Service**: selesai 2026-11-08. WS lolos dan jadi sumber utama (D2). Lihat `docs/spikes/moodle-ws.md`.
  - Coba dapat token `moodle_mobile_app` secara berurutan:
    1. Preferences → Security keys (`/user/managetoken.php`).
    2. Alur SSO app mobile (`/admin/tool/mobile/launch.php?service=moodle_mobile_app&passport=<acak>&urlscheme=moodlemobile`), lalu decode base64 dari redirect `moodlemobile://token=…`.
    3. `/login/token.php` (kemungkinan gagal untuk akun Office365).
  - Dengan curl dari laptop, tes `core_webservice_get_site_info`, `core_calendar_get_action_events_by_timesort`, `core_enrol_get_users_courses`, dan `mod_assign_get_submission_status`.
  - *AC:* `docs/spikes/moodle-ws.md` berisi jalur token mana yang berhasil, ya/tidak per fungsi, daftar field response yang relevan (sudah diredaksi), masa berlaku token kalau diketahui, dan **keputusan sumber deadline untuk Phase 1** (WS atau iCal). Decision Log D2 di-update.

- [x] **P0.2 Validasi feed iCal Google & Moodle**: selesai 2026-11-08. Lihat `docs/spikes/ical.md`. Fixture sintetis dipindah ke P0.3 (setelah `apps/desktop` ada).
  - Ambil secret iCal Google Calendar, fetch dengan curl dari laptop. Catat jumlah event, ukuran file, dan apakah ada `RRULE`/`EXDATE`/`RECURRENCE-ID`/`VTIMEZONE`.
  - Ubah satu event, lalu ukur berapa lama perubahannya muncul di feed.
  - Cek parameter `preset_what`/`preset_time` di URL iCal Moodle (rentang waktu export).
  - *AC:* `docs/spikes/ical.md` berisi temuan di atas. Fixture `.ics` sintetis (tanpa data pribadi) untuk kasus mingguan, all-day, dan occurrence yang dipindah sudah disiapkan untuk P1.8.

- [x] **P0.3 Spike Tauri A: toolchain, opener, notifikasi**: selesai 2026-11-08. Word, Explorer, dan notifikasi "Dayboard" lolos di app terinstall. Lihat `docs/spikes/tauri.md`. Cek Google Drive for Desktop dan link folder bimbingan pindah ke P1.3 (pinned paths).
  - Install rustup (stable) + Visual Studio Build Tools (workload "Desktop development with C++"). WebView2 sudah ada di Windows 11.
  - Scaffold `apps/desktop` (create-tauri-app, template React + TS, pnpm).
  - Satu tombol `openPath(<file TA .docx>)` dan satu tombol `openPath(<folder TA>)`.
  - Satu tombol kirim notifikasi.
  - `pnpm tauri build`, install hasilnya.
  - Cek path lokal OneDrive folder TA dan apakah Google Drive for Desktop terpasang (catat path folder bimbingan atau URL web-nya).
  - *AC:* `.docx` terbuka di **Word desktop**, folder terbuka di Explorer, dan notifikasi tampil dengan nama "Dayboard" dari app yang terinstall. Permission `opener` di `capabilities/default.json` di-scope ke folder yang perlu saja. Waktu compile pertama dan kendala dicatat di `docs/spikes/tauri.md`.

- [x] **P0.4 Spike Tauri B: SQLite, keyring, fetch Rust, alarm**: selesai 2026-11-08. SQLite bertahan setelah restart, secret tersimpan di Credential Manager, fetch iCal LMS dari Rust lolos Cloudflare, dan alarm tepat waktu saat minimize. Gate D1 lolos. Lihat `docs/spikes/tauri.md`.
  - `tauri-plugin-sql` + migration uji (create, insert, select).
  - Crate `keyring`: command `secret_set`/`secret_status`/`secret_delete` (D13), round-trip, dan entri terlihat di Credential Manager.
  - Command `fetch_ical` + `moodle_ws` (D13; reqwest, `User-Agent: Mozilla/5.0`, timeout 30 detik) yang mengambil iCal LMS dari laptop memakai URL dari keyring.
  - Prototipe alarm di Rust (loop cek jam tiap 1 detik), dites dengan window di-minimize selama 2 menit.
  - *AC:* data bertahan setelah restart app. Secret nggak muncul di log atau file mana pun. Fetch LMS mengembalikan `BEGIN:VCALENDAR` (lolos Cloudflare). Notifikasi alarm muncul ±5 detik dari target saat window di-minimize.
  - **Gate D1:** kalau P0.3 + P0.4 nggak beres dalam ±2 sesi, putuskan pindah ke Electron dan update Decision Log.

### Phase 1: MVP Desktop (offline-capable)

- [x] **P1.1 Schema & DB layer**: selesai 2026-11-08. Helper CRUD per tabel ditambahkan di task fiturnya. `lib/db.ts` berisi koneksi, `select`/`execute`, tipe baris semua tabel, `settings`, dan `fetch_log`.
  - `0001_init.sql` sesuai section 8.1, registrasi migration di `lib.rs`.
  - `lib/db.ts`: koneksi singleton, `PRAGMA foreign_keys = ON`, dan helper query typed per tabel (SQL polos).
  - `lib/time.ts`: `nowIso()`, konversi ke Asia/Jakarta, dan format tanggal Indonesia.
  - *AC:* install bersih membuat `dayboard.db` di AppData dengan semua tabel. Restart nggak menjalankan ulang migration. Ada test Vitest untuk `time.ts`.

- [x] **P1.2 App shell**: selesai 2026-11-08 (Tailwind v4 + shadcn/ui radix, tema terang/gelap ikut Windows, panel spike pindah sementara ke Settings). Layout 1280×800 dan 1024×700 dicek lewat screenshot, navigasi dicek user.
  - Tailwind + shadcn/ui. Layout dengan sidebar: Today, Timer, Deadlines, Tasks, Settings. Navigasi berbasis state, tanpa router.
  - Komponen status kecil "update terakhir" (dibaca dari `fetch_log`).
  - *AC:* semua halaman bisa dibuka, tanpa error di console, dan tampilan rapi di ukuran window 1280×800 dan 1024×700.

- [x] **P1.3 Settings & secrets**: selesai 2026-11-08. Panel spike dihapus. SQLite dipindai: tidak ada URL/token. Persistensi setelah restart dan membuka pinned path dicek user di app terinstall.
  - Form secret: URL iCal LMS, secret iCal Google, token Moodle WS (opsional). Disimpan via `secret_set`, dan UI cuma menampilkan status "tersimpan" / "belum".
  - Form non-secret: durasi fokus/break, interval fetch, folder backup.
  - CRUD pinned paths (file/folder lewat `tauri-plugin-dialog`, URL lewat input teks), urutan bisa diubah.
  - Editor alias matkul (`courses`).
  - *AC:* semua setting bertahan setelah restart. Secret ada di Credential Manager dan **tidak ada** di SQLite, localStorage, atau log. Pinned path bisa dibuka dari Settings.

- [x] **P1.4 Timer core (logika murni + test)**: selesai 2026-11-08. 25 test di `machine.test.ts`. Interupsi disimpan sebagai field `interruption` di state `focusing` (bukan state kelima); selama terisi, hanya `resolveInterruption` yang diproses. `tick` juga menyelesaikan sesi kalau target sudah lewat, dan `stop` setelah target dicatat `completed`.
  - `features/timer/machine.ts`: state `idle | focusing | paused | break`, aksi `start(label?)`, `pause`, `resume`, `stop`, `tick(now)`, `finish`, `resolveInterruption(choice)`.
  - Sisa waktu selalu dihitung dari timestamp, dan fungsi menerima `now` sebagai parameter supaya mudah dites.
  - Deteksi interupsi: `now − last_tick_at > 2 menit`.
  - *AC:* test Vitest untuk start→finish, pause/resume (`paused_ms` benar), stop lebih awal (durasi aktual), interupsi dengan tiga pilihan (cut/counted/lanjutkan sisa), transisi fokus→break→idle, dan break tidak menghasilkan record.

- [x] **P1.5 Timer runtime & UI**: selesai 2026-11-08. `timer.rs` sekarang juga emit event `alarm-fired` ke UI. State timer ada di `TimerProvider` (level App, tetap jalan saat pindah halaman), logika DB/alarm murni di `runtime.ts` + test. Label baru teks bebas; tautan ke task/deadline lewat `start({ taskId, lmsDeadlineId })` dipakai di P1.7/P1.9. Batas minimum durasi fokus diturunkan ke 1 menit supaya AC bisa dites. Dites di build terinstall: notifikasi fokus/istirahat tepat waktu (±2 detik) saat minimize dan saat window di depan; kill < 2 menit ter-recover; gap > 2 menit (disimulasikan dengan kill + mundurkan timestamp) memunculkan dialog dan ketiga pilihan menghasilkan `end_reason` benar; break tidak tercatat. Bug ditemukan dan diperbaiki: notifikasi fokus hilang kalau tick JS lebih cepat dari loop alarm Rust (alarm lama yang sudah jatuh tempo sekarang dibunyikan dulu sebelum diganti). **Sleep fisik laptop belum dites langsung.**
  - `timer.rs`: command `alarm_set(at, title, body)` / `alarm_cancel()`. Loop membandingkan jam sistem tiap 1 detik dan mengirim notifikasi saat target tercapai.
  - Persistensi sesi ke `focus_sessions` + heartbeat `last_tick_at` tiap 15 detik.
  - Saat app start/resume: cek sesi aktif, dan munculkan dialog interupsi kalau gap > 2 menit (default Potong).
  - UI: hitung mundur besar, pilih label (task/deadline/project/bebas, opsional), tombol pause/stop, dan otomatis lanjut ke break.
  - *AC (dites di build terinstall):* dengan durasi 1 menit dan window di-minimize, notifikasi muncul ±5 detik dari target. Laptop sleep di tengah sesi lalu bangun, dialog muncul dan tiap pilihan menghasilkan `end_reason` yang benar. App di-kill di tengah sesi lalu dibuka lagi, sesi ter-recover. Break tidak tercatat di DB.

- [x] **P1.6 Fetcher deadline LMS**: kode selesai 2026-11-08 (D16). Dites dengan data asli di app terinstall: fetch WS saat startup dan tombol Refresh, 7 deadline + URL + nama matkul, tanpa duplikat, `fetch_log` tanpa URL/token. Halaman Deadlines sementara berupa daftar sederhana (dipercantik di P1.7). Kondisi offline dicek user 2026-11-11 di build terinstall: data terakhir tetap tampil, sync gagal, normal lagi setelah online.
  - `fetch.rs`: `fetch_ical(source)` dan `moodle_ws(function, params)` membaca secret dari keyring dan mengembalikan body (D13). Error dikembalikan tanpa URL.
  - `lib/sources/lmsIcal.ts` (port `reminder.py`): parse dengan `ical.js`, strip `" is due"`, normalisasi waktu ke UTC, ambil `CATEGORIES` jadi `course_code`, auto-insert ke `courses` kalau belum ada.
  - Upsert ke `lms_deadlines`: event baru mengisi `first_seen_at`, due berubah mengisi `previous_due_at`, event yang hilang dari feed mengisi `removed_at`.
  - **Sumber utama (D2):** `lib/sources/moodleWs.ts`.
    - `core_calendar_get_action_events_by_timesort` (`timesortfrom` = sekarang − 14 hari) → `source_uid = "ws:<event id>"`, `url`, `course_code` = shortname, nama matkul dari `course.fullname` ke tabel `courses`.
    - Deadline yang sebelumnya terlihat lalu hilang sebelum due → cek `mod_assign_get_submission_status` (peta cmid → assignid dari `mod_assign_get_assignments`, di-cache per course). Kalau `submitted`, isi `submitted = 1`. Kalau nggak, isi `removed_at`.
    - Error `invalidtoken` → tampilkan banner "Token LMS kedaluwarsa" + panduan ambil token ulang, dan pakai iCal sebagai fallback sementara.
  - iCal tetap ditulis sebagai fallback (parser di atas). Event iCal dicocokkan dengan WS lewat judul + due supaya nggak dobel.
  - Jadwal fetch: saat startup, saat resume dari sleep, tiap 60 menit, dan tombol refresh. Setiap percobaan dicatat di `fetch_log`.
  - *AC:* data asli tampil. Test Vitest dengan fixture `.ics` untuk event baru, due berubah, event hilang, dan strip judul. Saat offline, data terakhir tetap tampil dengan "update terakhir" dan error di `fetch_log` tanpa URL.

- [x] **P1.7 Deadlines view**: selesai 2026-11-09. Urgensi di `packages/shared/src/deadlines.ts` (+ test batas hari WIB). Badge baru hilang setelah halaman ditinggalkan; due berubah mengosongkan `seen_at` supaya badge "berubah" muncul lagi; fetch pertama tidak menandai semua sebagai baru. Filter default menyembunyikan yang selesai/dikumpulkan/lewat (toggle "Tampilkan selesai & lewat", tempat tombol batal selesai). Semua tombol dites di data asli: buka di LMS (halaman tugas terbuka di Chrome), tandai/batal selesai, mulai fokus (sesi tertaut `lms_deadline_id`), jadikan task (`#num`, tidak dobel), dan badge berubah (disimulasikan).
  - List dikelompokkan per matkul (nama alias), urut berdasarkan due.
  - Badge urgensi (overdue / hari ini / H-1 / H-3 / minggu ini) di `packages/shared/deadlines.ts`, plus badge baru/berubah.
  - Tombol: **Buka di LMS** (`url` dari WS, atau `/calendar/view.php?view=day&time=<unix due>`), **Tandai selesai** (bisa di-undo), **Mulai fokus** (timer dengan label deadline), dan **Jadikan task**.
  - Filter: sembunyikan yang sudah selesai atau lewat.
  - *AC:* semua tombol jalan di data asli. Ada test Vitest untuk perhitungan badge urgensi (batas hari dalam WIB).

- [x] **P1.8 Agenda Google Calendar**: selesai 2026-11-09. Expand di `lib/sources/gcalIcal.ts` lulus test fixture P0.2 (RRULE+TZID, EXDATE, RECURRENCE-ID, all-day, CANCELLED). Fetch jalan bareng LMS lewat `SyncProvider` (jadwal sama). Agenda tampil di halaman Today (hari ini + besok, toggle 7 hari). Dicek di build terinstall: 7 event minggu 9–15 Nov cocok dengan Google Calendar (judul, jam, lokasi).
  - `lib/sources/gcalIcal.ts`: fetch via `fetch_ical('gcal_ical')`, expand pakai `ical.js` (RRULE, EXDATE, RECURRENCE-ID) untuk rentang hari ini −1 s/d +14 hari dalam Asia/Jakarta, lalu ganti isi `calendar_events` per generasi `fetched_at` (D17).
  - Komponen agenda: hari ini dan besok, event all-day di atas.
  - *AC:* test Vitest dengan fixture P0.2 (kuliah mingguan, event all-day, occurrence yang dipindah, occurrence yang dihapus). Data asli cocok dengan tampilan Google Calendar untuk 7 hari ke depan.

- [x] **P1.9 Tasks minimal**: selesai 2026-11-09. Dites di build terinstall: CRUD project/task bertahan setelah restart, edit (project, prioritas, due WIB, catatan), "Mulai fokus" dari task mengubah status jadi `doing` (D18), promote deadline kedua kali membuka task yang sudah ada (disorot) tanpa duplikat.
  - CRUD project (nama, warna, arsip) dan task (judul, project, prioritas, status inbox/todo/doing/done, due, notes). Nomor `#num` otomatis.
  - "Jadikan task" dari deadline: `source = 'lms'`, `lms_deadline_id` terisi, judul dan due disalin.
  - Status `doing` di-set otomatis saat timer jalan dengan label task tersebut.
  - *AC:* CRUD bertahan setelah restart. Promote deadline membuat task tertaut tanpa duplikat (kalau di-promote dua kali, buka task yang sudah ada). Subtask/est_sessions belum tampil di UI.

- [x] **P1.10 Today view**: selesai 2026-11-09. Quick links, total fokus hari ini, deadline ≤ 7 hari, task prioritas, dan agenda dalam satu layar, dengan tombol Mulai fokus di deadline dan task. File TA utama dipilih di Settings → Sesi TA (D18). Dites: "Mulai sesi TA" membuka .docx TA di Word desktop dan memulai timer berlabel TA.
  - Agenda hari ini, deadline ≤ 7 hari, task prioritas (doing + prioritas 1 + due ≤ hari ini), quick links dari pinned paths, dan total fokus hari ini.
  - Tombol **Mulai fokus** di setiap item.
  - Tombol **Mulai sesi TA**: buka pinned file "TA utama" lalu mulai timer dengan label/project TA.
  - *AC:* dari satu layar, user bisa melihat deadline terdekat, membuka file TA di Word desktop dengan satu klik, dan memulai sesi fokus yang tertaut. Semua jalan tanpa internet kecuali fetch.

- [ ] **P1.11 Build, backup, dogfood**: kode selesai 2026-11-09 (D19). Dites di build terinstall: backup harian `VACUUM INTO` valid (integrity ok), pemangkasan menyisakan 7 file dan tidak menyentuh file lain, toggle autostart menulis/menghapus entri registry Run. **Tinggal oleh user:** pin ke taskbar, pilih folder backup (OneDrive), aktifkan autostart kalau mau, dan dogfood 7 hari di `docs/dogfood.md`.
  - `pnpm tauri build`, install, dan pin ke taskbar.
  - Backup harian `VACUUM INTO` ke folder backup, simpan 7 file terakhir.
  - Opsional: `tauri-plugin-autostart`.
  - Dipakai harian selama 7 hari, dengan bug dan friksi dicatat di `docs/dogfood.md`.
  - *AC:* Definition of Done MVP (section 14) terpenuhi.

- [x] **P1.12 UI refresh "Langit Cerah"** (D20, di luar rencana awal atas permintaan user): selesai 2026-11-09. Dites di build terinstall pada lebar ±1280, 960, dan 720 px CSS (layar 150%): grid turun kolom, nav jadi ikon di bawah 1024, tanpa scroll horizontal; kalender minggu cocok dengan agenda; mulai/stop timer dari kartu Today sinkron dengan halaman Timer. Centang checklist belum dites dengan data asli (hari ini kosong).
- [ ] **P1.13 Karakter Kala** (D21, di luar rencana awal atas permintaan user): logika mood + gelembung + dunia kecil sudah terpasang di Today, Timer, dan nav. 9 pose + kepala sudah digambar sebagai SVG vektor (2026-11-10) di `apps/desktop/src/assets/kala/`. Sisa:
  - verifikasi di build terinstall: idle, focus, paused, done → idle sudah lulus (2026-11-10). error lulus 2026-11-11 (Wi-Fi mati → sync gagal). break/goal/concern/sleep baru dicek lewat galeri + unit test, belum muncul di app (dicek user saat kejadian alami);
  - (opsional) ganti dengan gambar AI: taruh `.webp`/`.png` bernama sama, pakai template prompt di bawah.
  - Stiker Telegram = usulan Phase 2+.
  - Template prompt (sama di tiap generate, ganti `[POSE]`; pakai gambar pertama sebagai character reference):
    > Chibi 2D game mascot "Kala", flat cel-shading, clean thick outline, full body, centered, transparent background, 1:1. A small hooded guardian robot: angular cream hood (#F1E7D8) with soft tan shading (#D6C3A5), dark navy armored body and face (#0F1E36), a single glowing sun-yellow visor over the right eye only (#FBBF24), a rising-sun emblem on the chest, cape with burnt-orange inner lining (#EA580C) and clock-tick notched hem, holding a small holographic hourglass gadget glowing yellow. Pose: [POSE]. Friendly, encouraging mood. No text, no purple, no neon cyan, no background.
  - Isi `[POSE]`:
    - idle: floating calmly, relaxed arms, visor shows a small dot
    - focus: determined stance, hourglass raised and glowing, visor a narrow line
    - paused: looking toward viewer, hand on hip, waiting
    - break: sitting, hood down halfway, sipping from a holographic cup
    - done: victory jump, fist up, small sparkles
    - goal: proud stance, chest emblem shining bright like a sunrise
    - concern: alert guarded stance, hourglass held like a shield
    - sleep: curled up wrapped in cape, sleeping, small z's
    - error: dizzy, visor shows an X, tangled cape
    - head: head and hood only, visor glowing, icon
  - Tema terang + gradien langit per waktu, kartu kaca, font Outfit lokal, top pill nav, window fleksibel sampai 720px.
  - Today bento: sapaan, statistik besar, bar deadline, fokus 7 hari, cincin timer, checklist hari ini (centang langsung), kalender minggu (jadi daftar di layar sempit).
  - Restyle Timer, Deadlines, Tasks, Settings (nama panggilan + target fokus harian), dialog interupsi.
  - *AC:* `pnpm test` + `pnpm typecheck` lulus; di build terinstall tidak ada scroll horizontal di 1440×900, 1280×800, 960×720, 720×640; total fokus minggu sama dengan data sesi; centang checklist mengubah task/deadline; kontrol timer dari Today sinkron dengan halaman Timer.
- [x] **P1.14 Efek cuaca** (D28, di luar rencana awal atas permintaan user): kode selesai 2026-11-11 (`lib/sources/weather.ts` + test, `weatherFetch.ts`, `components/WeatherProvider.tsx`, `SkyBackground`, Settings → Weather, chip Today, baris Kala, kaca basah saat hujan). Dites di `tauri dev`: fetch asli Bandung tersimpan di cache (`weather_fetch` jalan), semua efek dicek lewat preview, tanpa scroll horizontal di 720 px, efek hujan dilihat user di app. Build terinstall 2026-11-11 (`4947686`): ganti kota (pencarian → Jakarta 31°, lalu kembali ke Bandung) dan toggle off (chip + efek hilang, nyala lagi langsung fetch) lulus. Offline dicek user 2026-11-11: efek + chip tetap dari cache, tanpa error cuaca.
  - *AC:* ganti kota di Settings → chip Today dan efek ikut dalam satu refresh; tiap kondisi (lewat Preview) tampil di semua halaman dengan teks kartu tetap terbaca; toggle off → tidak ada request cuaca dan latar kembali seperti biasa; offline/gagal → app normal, efek hilang setelah data > 2 jam, error tanpa URL; reduced motion → tanpa animasi; `pnpm test` + `pnpm typecheck` lulus.

### Phase 2: Bot & Sync
- [x] Worker `dayboard-bot` + D1 + migration `0001_init.sql` (section 8.2), secret via `wrangler secret put`.
  - 2026-11-10: scaffold `apps/bot` selesai (wrangler 4, `/health`, cron `*/15` kosong). Migration `0001_init.sql` ter-apply ke D1 lokal, dan `wrangler dev` + `GET /health` lulus. D1 remote `dayboard` (APAC) dibuat dan ter-migrate. Deploy lewat Cloudflare Workers Builds dari GitHub (root `apps/bot`, auto-deploy tiap push ke `main`). 4 secret (`DEVICE_TOKEN`, `TG_TOKEN`, `TG_CHAT_ID`, `TG_WEBHOOK_SECRET`) terpasang 2026-11-10, dan `GET /health` di workers.dev lulus.
- [x] Endpoint `PUT /snapshot`, `GET /inbox`, `POST /inbox/ack` dengan Bearer `DEVICE_TOKEN`, ditambah sync client di desktop (pull → apply → ack → push).
  - 2026-11-10: kode selesai dan lulus tes lokal (`wrangler dev` + D1 lokal: 401 tanpa/dengan token salah, 400 body rusak, snapshot ter-upsert, inbox → ack idempoten).
  - Kontrak + validator di `packages/shared/src/types.ts`.
  - Desktop: command Rust `worker_request`, dengan URL Worker juga disimpan di Credential Manager (`worker_url`) supaya tujuan token hanya ditentukan Rust. Sync jalan setelah fetch LMS/kalender dan tiap 15 menit.
  - Belum: deploy Worker (push ke `main`), isi URL + device token di Settings, lalu verifikasi end-to-end ke D1 remote.
  - 2026-11-10: kode selesai (D22). Endpoint lulus tes lokal (`wrangler dev` + D1 lokal): 401 tanpa/token salah, 400 body rusak, snapshot tersimpan, inbox → ack → hilang, ack ulang = 0. Desktop: `worker_request` (Rust), `botSync.ts`, `botSnapshot.ts` (+test), Settings "URL Worker bot" + "Device token bot". Review Fable diterapkan (ISO ketat, ukuran body dalam byte, prune command basi). Deploy 2026-11-10 (`89a36f5`). End-to-end ke Worker produksi lulus: snapshot D1 berisi 9 deadline, 0 task, 7 event agenda, dan menit fokus hari ini, sama dengan data lokal. Tombol **Tes** di Settings tidak lagi mencatat `sync` di `fetch_log`, jadi "Bot" di "Update terakhir" hanya naik saat snapshot benar-benar terkirim.
- [x] Webhook `POST /telegram` (secret token header, whitelist chat id) dengan command `/today`, `/deadline`, `/add`.
  - 2026-11-10: kode selesai (D23), lulus tes lokal (`wrangler dev`): secret salah 401, chat lain diabaikan, `/add` masuk `inbox_commands` dan tampil di `/today` sebagai "Inbox (belum sinkron)", `/deadline` benar, format WIB di workerd cocok. Deploy `6060c57`. `TG_WEBHOOK_SECRET` diganti baru dan webhook didaftarkan (`setWebhook`, `allowed_updates: ["message"]`). Tes dari HP lulus: `/today` cocok dengan data laptop; `/add tes` masuk D1 → diterapkan desktop sebagai task #1 (inbox, sumber telegram) → di-ack → muncul di snapshot `tasks`. Menu command didaftarkan lewat BotFather `/setcommands`.
- [x] Cron `*/15`: morning brief 06.30 WIB, reminder deadline (port `lms-reminder`), dan peringatan basi.
  - 2026-11-10: kode selesai (D25): `reminders.ts` (+test), `apps/bot/src/cron.ts` (+test di SQLite sungguhan), handler `scheduled`. Deploy `f68bdd5`; run pertama produksi 2026-11-10 17:30 WIB: `reminders_seeded` terisi, threshold yang sudah lewat ditandai tanpa dikirim, pesan "Bot active" terkirim. Reminder/brief berikutnya diverifikasi selama uji paralel (`docs/lms-reminder-parity.md`).
- [x] Deteksi tugas baru/deadline berubah (D26: di cron, bukan saat `PUT /snapshot`).
  - 2026-11-10: kode selesai: `deadlineChanges`/`seedNotified`/`pruneNotified` di `reminders.ts` (+test), bagian "changes" di `cron.ts` (+test SQLite). Deploy `68e54e5`; seed produksi diam-diam: `notified_deadlines` berisi 9 entri = 9 deadline di snapshot.
- [ ] Jalan paralel dengan `lms-reminder` sampai checklist 6.4 terpenuhi, lalu pensiunkan alur lama.
  - Mulai 2026-11-10 (semua fitur kesetaraan sudah live). Log harian + langkah pensiun: `docs/lms-reminder-parity.md`. Paling cepat selesai 2026-11-16.

### Phase 3: Calendar, Tasks, Stats
Bagian desktop dimulai 2026-11-11 saat uji paralel Phase 2 (D29). Bagian bot menunggu uji paralel selesai.
- [x] Timeline hari/minggu gabungan event + deadline, plus slot kosong.
  - 2026-11-11: `features/calendar/` (`timeline.ts` + test, `TimeGrid.tsx` dipakai juga kartu minggu Today, `CalendarPage.tsx`). Dicek di `tauri dev` dengan data kalender asli: event & deadline di jam WIB yang benar, slot kosong + tombol Start focus di slot yang sedang berlangsung (tombol tidak diklik supaya tidak membuat sesi di data asli).
- [ ] UI subtask + `est_sessions` (dibandingkan dengan sesi aktual).
  - 2026-11-11: kode selesai (`tasks.ts` + test: `sessionsByTask`, `groupSubtasks`, `taskProgress`, validasi estimasi; `Subtasks.tsx`; input "Est. sessions" di editor). **Belum dicek di app:** DB lokal tidak punya task, jadi alur buat task + subtask + sesi 1 menit dari subtask dicek user.
- [x] Stats & streak.
  - 2026-11-11: `features/stats/` (`stats.ts` + test, `queries.ts`, `StatsPage.tsx`). Dicek di `tauri dev` (7/30 hari): angka cocok dengan Today (0 menit minggu ini), sesi tes beberapa detik tidak membuat streak.
- [ ] Bot: `/jadwal`, `/done <#num>`, reminder event 30 menit sebelumnya, recap malam/mingguan.
- [ ] Opsional: daftar file TA yang terakhir diubah.

### Phase 4: Nice to have
- [ ] Google Calendar OAuth (write): auto-block slot fokus. Consent screen "In production".
- [ ] Reminder upload bukti bimbingan.
- [ ] Mini timer always-on-top.
- [ ] Upgrade ke Moodle WS kalau Phase 1 masih pakai iCal dan jalurnya ternyata terbuka.

---

## 12. Keamanan & Secrets

- **Credential** (nggak boleh masuk repo, log, SQLite, atau cloud):
  - URL iCal Moodle (`authtoken`).
  - Secret iCal Google.
  - Token Moodle WS. **Ini paling sensitif karena memberi akses penuh ke akun LMS.**
  - `DEVICE_TOKEN`.
  - Token bot Telegram.
  - `TG_WEBHOOK_SECRET`.
- **Desktop:** secret di Windows Credential Manager via `secret_set`/`secret_status` (D7, D13). JS cuma menyentuh secret saat user menginput di Settings. Fetch dilakukan di Rust.
- **Bot:** `wrangler secret put TG_TOKEN | TG_CHAT_ID | DEVICE_TOKEN | TG_WEBHOOK_SECRET`. Dev lokal pakai `.dev.vars` (gitignored).
- **Log:** cuma tipe error + status code, tanpa URL dan tanpa body response (aturan dari `lms-reminder`).
- **Fixture test:** data sintetis atau yang sudah diredaksi. Jangan copy `calendar.ics` asli mentah-mentah.
- **Tauri capabilities:** permission minimal. `opener` di-scope ke path yang perlu dan command custom didaftarkan eksplisit.
- **Sebelum commit:** cek `git diff --staged` untuk memastikan nggak ada secret yang ikut.

## 13. Risiko

| Risiko | Dampak | Mitigasi |
|---|---|---|
| Scope creep (lagi TA) | Project nggak selesai, TA ketunda | Patuhi phasing. MVP dulu, dipakai harian, baru lanjut. |
| Token WS nggak bisa didapat (akun Office365) atau WS dimatikan kampus | Nggak ada link langsung atau status submit | Fallback iCal + calendar day view (D2). |
| Token WS bocor | Akun LMS terekspos | Credential Manager, nggak pernah di-log atau ke cloud. Revoke lewat halaman Security keys. |
| Belum familiar Tauri/Rust | Lambat di awal | Spike + gate (D1). Rust dibatasi 4 file. Fallback Electron. |
| Notifikasi cuma jalan di app terinstall | Tes di dev menyesatkan | Acceptance test notifikasi selalu pakai build terinstall. |
| Timer telat / laptop sleep | Data sesi salah | Timestamp + heartbeat + dialog interupsi + alarm Rust (D9). |
| Laptop lama mati | Bot kirim data basi | "Update terakhir" di setiap pesan + peringatan basi (> 3 hari). |
| CPU Worker free 10ms | Cron/handler gagal | Bot nggak parsing iCal. Snapshot sudah dalam bentuk JSON siap pakai. |
| Feed Google lambat update | Agenda kurang akurat | Diukur di P0.2. Tampilkan "update terakhir". |
| File DB lokal rusak/hilang | Riwayat fokus hilang | Backup harian `VACUUM INTO` ke OneDrive. |
| Secret bocor ke repo | Akun LMS/kalender terekspos | `.gitignore`, Credential Manager, review `git diff --staged`. |

## 14. Definition of Done untuk MVP (akhir Phase 1)

- Gua bisa membuka app, melihat agenda hari ini dan deadline LMS terdekat, lalu klik satu tombol untuk membuka file TA di Word desktop.
- Gua bisa mulai sesi fokus 45/15 yang tertaut ke task atau deadline, dapat notifikasi saat selesai (walaupun window di-minimize), dan sesinya tercatat dengan benar walaupun laptop sempat sleep.
- Semua fitur di atas jalan tanpa internet, kecuali fetch LMS dan kalender. Data terakhir tetap tampil dengan "update terakhir".
- Dipakai harian selama 1 minggu tanpa balik ke timer manual.

## 15. Open Questions

Semua Open Questions v0.1 sudah diputuskan (lihat Decision Log):

| v0.1 | Keputusan |
|---|---|
| 1. Nama app | Dayboard |
| 2. Tauri vs Electron | D1 |
| 3. Moodle iCal vs WS | D2 |
| 4. Calendar iCal vs OAuth | D3 |
| 5. Hosting bot | D4 |
| 6. Struktur repo | D5 |
| 7. Data di cloud | D6 + section 7.2 |

Yang masih **perlu dicek** (semuanya punya task Phase 0):
- Masa berlaku token Moodle WS, dan apakah token bisa diambil ulang dari dalam app (window Tauri yang menangkap redirect `moodlemobile://`) (P0.4/P1.3).
- `openPath` .docx membuka Word desktop. Asosiasi `.docx` di laptop sudah ke `WINWORD.EXE`, jadi parameter `with` nggak dibutuhkan. Dikonfirmasi di P0.3.
- Google Drive for Desktop **tidak terpasang**, jadi folder bimbingan disimpan sebagai pinned path `url`.
- ~~Fetch LMS dari reqwest lolos Cloudflare, dan akurasi alarm Rust saat window di-minimize (P0.4).~~ Terverifikasi di P0.4.
- Autostart di Windows (P1.11, opsional).
