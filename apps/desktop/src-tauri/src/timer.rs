//! Alarm akhir sesi fokus/istirahat (D9).
//!
//! Kenapa di Rust: timer JS di WebView2 bisa di-throttle saat window di-minimize.
//! Loop di sini membandingkan JAM SISTEM (bukan menghitung mundur), jadi tetap benar
//! setelah laptop sleep: kalau target sudah lewat saat bangun, notifikasi langsung dikirim.

use std::sync::Mutex;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use tauri::{AppHandle, Emitter, Manager, Runtime};
use tauri_plugin_notification::NotificationExt;

/// Alarm yang sedang menunggu dibunyikan.
struct Pending {
    generation: u64,
    at_ms: u64,
    title: String,
    body: String,
}

/// Generasi alarm aktif. Setiap set/cancel menaikkan angka ini,
/// sehingga loop alarm lama tahu dirinya sudah tidak berlaku.
#[derive(Default)]
pub struct AlarmState {
    generation: AtomicU64,
    pending: Mutex<Option<Pending>>,
}

fn now_ms() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}

fn notify<R: Runtime>(app: &AppHandle<R>, p: &Pending) {
    let _ = app.notification().builder().title(&p.title).body(&p.body).show();
}

/// Sebelum alarm diganti/dibatalkan: kalau alarm lama SUDAH jatuh tempo tapi loop-nya
/// belum sempat membunyikan (UI bisa lebih cepat ~1 detik), bunyikan sekarang.
/// Kalau belum jatuh tempo, buang saja.
fn flush_due<R: Runtime>(app: &AppHandle<R>, state: &AlarmState) {
    let taken = state.pending.lock().unwrap().take();
    if let Some(p) = taken {
        if now_ms() >= p.at_ms {
            notify(app, &p);
        }
    }
}

/// Pasang alarm pada `at_ms` (epoch milidetik). Alarm sebelumnya dibatalkan.
#[tauri::command]
pub fn alarm_set<R: Runtime>(app: AppHandle<R>, at_ms: u64, title: String, body: String) {
    let state = app.state::<AlarmState>();
    flush_due(&app, &state);
    let gen_id = state.generation.fetch_add(1, Ordering::SeqCst) + 1;
    *state.pending.lock().unwrap() = Some(Pending { generation: gen_id, at_ms, title, body });

    tauri::async_runtime::spawn(async move {
        loop {
            let state = app.state::<AlarmState>();
            if state.generation.load(Ordering::SeqCst) != gen_id {
                return; // sudah dibatalkan atau diganti alarm baru
            }
            if now_ms() >= at_ms {
                // Ambil di bawah lock supaya tidak dobel dengan flush_due.
                let taken = {
                    let mut p = state.pending.lock().unwrap();
                    if p.as_ref().map(|x| x.generation) == Some(gen_id) { p.take() } else { None }
                };
                if let Some(p) = taken {
                    notify(&app, &p);
                    // Kabari UI supaya state timer langsung pindah (fokus → break → idle).
                    let _ = app.emit("alarm-fired", at_ms);
                }
                return;
            }
            tokio::time::sleep(Duration::from_secs(1)).await;
        }
    });
}

#[tauri::command]
pub fn alarm_cancel<R: Runtime>(app: AppHandle<R>) {
    let state = app.state::<AlarmState>();
    flush_due(&app, &state);
    state.generation.fetch_add(1, Ordering::SeqCst);
}
