//! Alarm akhir sesi fokus/istirahat (D9).
//!
//! Kenapa di Rust: timer JS di WebView2 bisa di-throttle saat window di-minimize.
//! Loop di sini membandingkan JAM SISTEM (bukan menghitung mundur), jadi tetap benar
//! setelah laptop sleep: kalau target sudah lewat saat bangun, notifikasi langsung dikirim.

use std::sync::Mutex;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use tauri::{AppHandle, Manager, Runtime};
use tauri_plugin_notification::NotificationExt;

/// Generasi alarm aktif. Setiap set/cancel menaikkan angka ini,
/// sehingga loop alarm lama tahu dirinya sudah tidak berlaku.
#[derive(Default)]
pub struct AlarmState {
    generation: AtomicU64,
    // Disimpan untuk debugging/inspeksi; tidak dipakai loop.
    target_ms: Mutex<Option<u64>>,
}

fn now_ms() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}

/// Pasang alarm pada `at_ms` (epoch milidetik). Alarm sebelumnya dibatalkan.
#[tauri::command]
pub fn alarm_set<R: Runtime>(app: AppHandle<R>, at_ms: u64, title: String, body: String) {
    let state = app.state::<AlarmState>();
    let gen_id = state.generation.fetch_add(1, Ordering::SeqCst) + 1;
    *state.target_ms.lock().unwrap() = Some(at_ms);

    tauri::async_runtime::spawn(async move {
        loop {
            let state = app.state::<AlarmState>();
            if state.generation.load(Ordering::SeqCst) != gen_id {
                return; // sudah dibatalkan atau diganti alarm baru
            }
            if now_ms() >= at_ms {
                let _ = app.notification().builder().title(&title).body(&body).show();
                *state.target_ms.lock().unwrap() = None;
                return;
            }
            tokio::time::sleep(Duration::from_secs(1)).await;
        }
    });
}

#[tauri::command]
pub fn alarm_cancel<R: Runtime>(app: AppHandle<R>) {
    let state = app.state::<AlarmState>();
    state.generation.fetch_add(1, Ordering::SeqCst);
    *state.target_ms.lock().unwrap() = None;
}
