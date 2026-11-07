# Spike P0.2: Feed iCal (Google Calendar & Moodle)

> Jangan tulis URL secret atau isi event pribadi di file ini.

Status: **selesai**, 2026-11-08. Fixture sintetis dibuat saat scaffold P0.3.

## Google Calendar (secret iCal, kalender utama)
Fetch langsung dari laptop dengan `User-Agent: Mozilla/5.0`.

| Item | Hasil |
|---|---|
| HTTP | 200, `text/calendar; charset=utf-8` |
| Ukuran / waktu | ±101 KB, ±3 detik |
| Jumlah VEVENT | 115 (seluruh riwayat, bukan cuma ke depan) |
| `RRULE` | 15 |
| `EXDATE` | 8 |
| `RECURRENCE-ID` | 1 (occurrence yang dipindah/diubah) |
| `VTIMEZONE` | 1 (`Asia/Jakarta`), `X-WR-TIMEZONE: Asia/Jakarta` |
| Format DTSTART | 93 UTC (`Z`), 15 `TZID=Asia/Jakarta`, 7 all-day (`VALUE=DATE`) |
| Event baru (non-recurring) setelah 2026-11-01 | 0. Agenda ke depan **hanya** muncul dari expand RRULE |
| Properti tambahan | Banyak `X-MICROSOFT-*` dan `X-APPLE-*` (event undangan Teams/Outlook dan iOS), `ATTENDEE`, `ORGANIZER`, `URL`, `X-GOOGLE-CONFERENCE`, `STATUS`, `TRANSP`, VALARM (`ACTION`/`TRIGGER`) |

Implikasi untuk P1.8:
- **Expand RRULE + EXDATE + RECURRENCE-ID wajib.** Tanpa itu agenda minggu depan kosong. Pakai `ical.js` (`ICAL.RecurExpansion` / `Event.iterator`) dan cocokkan override `RECURRENCE-ID`.
- Tiga format waktu (UTC, TZID, DATE) muncul bersamaan, jadi test fixture harus mencakup ketiganya.
- Event `STATUS:CANCELLED` dan `TRANSP:TRANSPARENT` perlu diputuskan: cancelled disembunyikan, transparent tetap ditampilkan.
- Feed berisi seluruh riwayat (±100 KB). Fetch tiap 60 menit masih ringan, dan parsing di desktop aman. Di Worker (CPU 10ms) tidak dilakukan (D4).
- Ada link meeting (`X-GOOGLE-CONFERENCE`, `X-MICROSOFT-SKYPETEAMSMEETINGURL`). Ide Phase 3: tombol "Join".

**Kesegaran feed: hampir real-time.** Event uji dibuat pukul 17:57:25Z (`CREATED`) dan sudah muncul di feed saat di-fetch pukul 17:57:44Z, sekitar 19 detik kemudian. Delay 6–24 jam yang sering dibahas di forum adalah delay Google **sebagai subscriber** kalender lain, bukan feed milik kita. Interval fetch 60 menit (plus tombol refresh) sudah cukup.

## Moodle (iCal)
- Parameter URL: `preset_what=all`, `preset_time=recentupcoming`.
- Terbukti di P0.1: export hanya mencakup ±60 hari ke depan (tugas due 8 Jan 2027 tidak muncul). Karena itu iCal cuma jadi fallback (D2).

## Fixture untuk P1.8
Dibuat saat scaffold `apps/desktop` (P0.3) di `apps/desktop/tests/fixtures/`, isinya sintetis (bukan data asli):
- Kuliah mingguan `RRULE:FREQ=WEEKLY` dengan `TZID=Asia/Jakarta` + 1 `EXDATE`.
- 1 occurrence dipindah (`RECURRENCE-ID`).
- Event all-day (`VALUE=DATE`).
- Event UTC biasa dan event `STATUS:CANCELLED`.
