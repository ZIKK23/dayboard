# Uji paralel `lms-reminder` vs bot Dayboard

Syarat pensiun `lms-reminder` (PROJECT_PLAN.md section 6.4): dua bot jalan bersamaan **7 hari berturut-turut** tanpa selisih.
Isi satu baris per hari. Jangan tempel isi pesan/deskripsi tugas di sini; cukup judul singkat atau jumlah.

Mulai: **2026-11-10** (deploy `68e54e5`). Hari ke-7: **2026-11-16**.

## Cara cek harian (± 2 menit)
1. Buka chat bot lama dan bot Dayboard di Telegram.
2. Cocokkan pesan hari itu:
   - **Reminder** (`⏳ … less than 7 days / 3 days / 1 day / 6 hours / 1 hour`): tiap reminder bot lama harus ada padanannya di Dayboard, sekali saja. Dayboard bisa lebih cepat ≤ 15 menit (cron tiap 15 menit, bot lama tiap jam).
   - **Tugas baru** (`🆕 New assignment`) dan **deadline berubah** (`✏️ Deadline changed`).
   - **Data basi** (`⚠️`): hanya kalau laptop mati > 3 hari.
3. Dayboard bergantung pada laptop yang sync. Kalau laptop mati, bot lama juga (fetch-nya dari laptop), jadi selisih karena laptop mati bukan bug.
4. Catat selisih di tabel. Selisih = pesan yang ada di satu bot tapi tidak di bot lain, atau terkirim dobel di Dayboard.

| Hari | Tanggal | Reminder cocok? | Tugas baru / berubah cocok? | Selisih / catatan |
|---|---|---|---|---|
| 1 | 10 Nov | | | Bot active terkirim 17:30 WIB |
| 2 | | | | |
| 3 | | | | |
| 4 | | | | |
| 5 | | | | |
| 6 | | | | |
| 7 | | | | |

Kalau ada selisih: catat di sini, perbaiki, lalu hitungan 7 hari **mulai ulang**.

## Setelah 7 hari tanpa selisih (dikerjakan user, bukan dari repo ini)
1. Windows Task Scheduler: disable task yang menjalankan `fetch_calendar.py`.
2. GitHub `ZIKK23/lms-reminder` → Actions → workflow `reminder.yml` → **Disable workflow**.
3. Settings repo → **Archive this repository**. Jangan dihapus dan biarkan private (`calendar.ics` di history berisi deskripsi tugas). Kalau ada masalah, bisa di-unarchive dan workflow dinyalakan lagi.
4. Opsional: bot Telegram lama dibiarkan atau di-`/deletebot` lewat BotFather setelah yakin.
5. Centang checklist 6.4 dan item terakhir Phase 2 di PROJECT_PLAN.md.
