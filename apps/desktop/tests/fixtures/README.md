# Fixture test

Data **sintetis**. Jangan ganti dengan data asli (lihat aturan secrets di CLAUDE.md).

## `gcal-agenda.ics` (dipakai P1.8)

Ekspektasi untuk rentang 2026-11-01 s/d 2026-11-30, ditampilkan dalam WIB:

| Tanggal (WIB) | Event | Kasus |
|---|---|---|
| Sen 2 Nov 07:00–09:30 | Kuliah Mingguan | RRULE mingguan, `TZID` |
| Sel 10 Nov 13:00–15:30 | Kuliah Mingguan (pindah) | override `RECURRENCE-ID` (aslinya Sen 9 Nov) |
| Rab 11 Nov 10:00–11:00 | Bimbingan TA | waktu UTC (`Z`) |
| Kam 12 Nov (seharian) | Libur Kampus | all-day `VALUE=DATE` |
| Sen 23 Nov 07:00–09:30 | Kuliah Mingguan | RRULE |
| Sen 30 Nov 07:00–09:30 | Kuliah Mingguan | RRULE |

Yang **tidak boleh** muncul: Sen 9 Nov 07:00 (sudah dipindah), Sen 16 Nov (`EXDATE`), dan "Rapat Dibatalkan" (`STATUS:CANCELLED`).

## `lms-ical.ics` (dipakai P1.6)

Dua deadline. Judul setelah strip `" is due"`: "Unggah Laporan Progress" (27 Nov 23:59 WIB, `KODE-MK-A-REG-01`) dan "Tugas Kajian Pustaka" (4 Des 23:59 WIB, `KODE-MK-B-REG-02`).
