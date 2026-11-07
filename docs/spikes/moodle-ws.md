# Spike P0.1: Moodle Web Service

> Jangan tulis token, URL ber-token, atau isi response yang belum diredaksi di file ini.

Status: **selesai**, 2026-11-08. Keputusan: **WS jadi sumber utama deadline di Phase 1**, iCal jadi fallback.

## Konfigurasi publik situs
Sumber: `POST /lib/ajax/service-nologin.php?info=tool_mobile_get_public_config` (tanpa login, dari laptop).

| Field | Nilai | Arti |
|---|---|---|
| release (dari site_info) | 4.5.12+ (Build 20260616) | |
| `enablewebservices` | 1 | Web service aktif |
| `enablemobilewebservice` | 1 | Service `moodle_mobile_app` aktif |
| `typeoflogin` | 3 | App login lewat browser embedded (SSO) |
| `showloginform` | 0 | Form username/password disembunyikan |
| `identityproviders` | Connect with Office365 (`auth_oidc`) | Login SSO Microsoft |
| `launchurl` | `/admin/tool/mobile/launch.php` | Jalur token via SSO |
| `tool_mobile_qrcodetype` | 2 | QR login aktif (cadangan) |

## Jalur token
| Jalur | Hasil |
|---|---|
| Preferences → Security keys | Menu **tidak ada** untuk akun mahasiswa |
| `launch.php?service=moodle_mobile_app&passport=<acak>&urlscheme=moodlemobile` dengan sesi login | **Berhasil.** Response 303 dengan header `Location: moodlemobile://token=<base64>`. Hasil decode base64: `<signature>:::<token 32 hex>:::<private token>` |
| `login/token.php` | Tidak dicoba (akun OIDC + `showloginform=0`) |

Cara ambil token (manual, untuk spike): login LMS di browser, buka DevTools → Network → centang *Keep log*, buka URL launch.php, lalu salin header `Location` dari request `launch.php`. Token disimpan sementara di `%LOCALAPPDATA%\dayboard-spike\moodle-token.txt` (di luar repo). Di P0.4 dipindah ke Credential Manager dan file ini dihapus.

**Masa berlaku token: perlu dicek.** Tidak terlihat dari sisi user. App harus menangani error `invalidtoken` dengan meminta user mengambil token ulang.

## Uji fungsi
Semua dipanggil via `POST /webservice/rest/server.php` (`moodlewsrestformat=json`, header `User-Agent: Mozilla/5.0`) dari laptop. `core_webservice_get_site_info` melaporkan 454 fungsi diizinkan.

| Fungsi | Hasil | Catatan |
|---|---|---|
| `core_webservice_get_site_info` | OK | `userid`, `release`, daftar fungsi |
| `core_calendar_get_action_events_by_timesort` | OK | Field penting: `name`, `activityname`, `modulename`, `instance`, `timesort`, `overdue`, `url` (**`/mod/assign/view.php?id=<cmid>`**), `course{id, fullname, shortname}`, `action{name, url, actionable}` |
| `core_enrol_get_users_courses` | OK | `id`, `shortname` (= `CATEGORIES` di iCal), `fullname`, `progress`, `visible` |
| `mod_assign_get_assignments` | OK | Per course: `id` (assignid), `cmid`, `name`, `duedate`, `allowsubmissionsfromdate`, `cutoffdate` |
| `mod_assign_get_submission_status` | OK (pakai **assignid**) | `lastattempt.submission.status` (`submitted` / `new` / tidak ada) dan `lastattempt.gradingstatus` |

## Temuan penting
1. **URL activity tersedia**, jadi masalah cmid di iCal terselesaikan.
2. **Nama matkul lengkap tersedia** (`course.fullname`), jadi alias manual cuma opsional.
3. **Status submission bisa dibaca**, jadi "tandai selesai" bisa otomatis.
4. **iCal kehilangan data.** Assignment yang due 8 Jan 2027 muncul di WS tapi **tidak ada** di iCal. Export iCal hanya mencakup "baru-baru ini + ~60 hari ke depan" (`preset_time=recentupcoming`). Ini alasan kuat memakai WS.
5. **Action events tidak menampilkan tugas yang sudah dikumpulkan.** Contoh: "NIlai EPRT" (sudah submit, due 7 Nov) tidak ikut, padahal masih dalam rentang. Jadi action events ≈ daftar "belum dikerjakan".
6. **`instance` di action event berisi cmid di situs ini, bukan assignid.** Memanggil `mod_assign_get_submission_status` dengan nilai itu gagal (`invalidrecord`). Untuk status submission, petakan cmid → assignid lewat `mod_assign_get_assignments`.
7. `action.actionable = false` juga muncul untuk tugas yang belum submit. Kemungkinan karena submission belum dibuka (`allowsubmissionsfromdate`). Field ini **jangan dipakai** sebagai indikator selesai.
8. Banyak assignment **tanpa due date** (`duedate = 0`) yang tidak akan pernah muncul di iCal maupun kalender. Ini di luar scope MVP, dicatat sebagai ide.

## Keputusan sumber deadline Phase 1
- **Utama:** `core_calendar_get_action_events_by_timesort` (`timesortfrom` = sekarang − 14 hari) untuk daftar deadline yang belum selesai, URL, dan nama matkul.
- **Status selesai otomatis:** kalau deadline yang sebelumnya terlihat hilang dari action events sebelum due, cek `mod_assign_get_submission_status` (via peta cmid → assignid dari `mod_assign_get_assignments`, di-cache). Kalau `submitted`, isi `submitted = 1`. Kalau nggak, isi `removed_at`.
- **Fallback:** iCal, dipakai kalau token tidak ada atau invalid.
- **Ide untuk dicek di P0.4/P1.3:** ambil token ulang dari dalam app, dengan membuka `launch.php` di window Tauri lalu menangkap navigasi ke `moodlemobile://`. Kelayakannya *perlu dicek*.
