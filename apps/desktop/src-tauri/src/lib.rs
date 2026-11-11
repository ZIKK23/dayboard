mod fetch;
mod secrets;
mod timer;

use tauri_plugin_sql::{Migration, MigrationKind};

/// Nama file backup harian: `dayboard-YYYY-MM-DD.db` (dibuat dari JS lewat `VACUUM INTO`).
fn is_backup_name(name: &str) -> bool {
    let b = name.as_bytes();
    name.len() == "dayboard-YYYY-MM-DD.db".len()
        && name.starts_with("dayboard-")
        && name.ends_with(".db")
        && b[9..19]
            .iter()
            .enumerate()
            .all(|(i, c)| if i == 4 || i == 7 { *c == b'-' } else { c.is_ascii_digit() })
}

/// Hapus backup lama di `dir`, sisakan `keep` file terbaru. Hanya menyentuh file yang namanya
/// persis berpola backup, jadi file lain di folder itu aman. Mengembalikan jumlah file yang dihapus.
#[tauri::command]
fn backup_prune(dir: String, keep: usize) -> Result<usize, String> {
    let entries = std::fs::read_dir(&dir).map_err(|e| format!("failed to read backup folder: {}", e.kind()))?;
    let mut names: Vec<String> = entries
        .filter_map(|e| e.ok())
        .filter(|e| e.file_type().map(|t| t.is_file()).unwrap_or(false))
        .filter_map(|e| e.file_name().into_string().ok())
        .filter(|n| is_backup_name(n))
        .collect();
    // Tanggal di nama file → urutan nama = urutan waktu. Terbaru di depan.
    names.sort_unstable_by(|a, b| b.cmp(a));
    let mut removed = 0;
    for name in names.iter().skip(keep) {
        std::fs::remove_file(std::path::Path::new(&dir).join(name))
            .map_err(|e| format!("failed to delete old backup: {}", e.kind()))?;
        removed += 1;
    }
    Ok(removed)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Migration forward-only (PROJECT_PLAN.md section 9). File SQL ditanam ke binary
    // saat compile lewat include_str!, lalu dijalankan plugin saat Database.load().
    // Plugin mencatat versi yang sudah jalan, jadi restart tidak menjalankan ulang.
    let migrations = vec![Migration {
        version: 1,
        description: "init",
        sql: include_str!("../migrations/0001_init.sql"),
        kind: MigrationKind::Up,
    }];

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_dialog::init())
        // Autostart: daftarkan app di registry Run milik user (diaktifkan dari Settings).
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations("sqlite:dayboard.db", migrations)
                .build(),
        )
        // State bersama untuk alarm (lihat timer.rs)
        .manage(timer::AlarmState::default())
        .invoke_handler(tauri::generate_handler![
            secrets::secret_set,
            secrets::secret_status,
            secrets::secret_delete,
            fetch::fetch_ical,
            fetch::moodle_ws,
            fetch::worker_request,
            fetch::weather_fetch,
            timer::alarm_set,
            timer::alarm_cancel,
            backup_prune,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    use super::is_backup_name;

    #[test]
    fn backup_name_pattern() {
        assert!(is_backup_name("dayboard-2026-11-09.db"));
        assert!(!is_backup_name("dayboard.db"));
        assert!(!is_backup_name("dayboard-2026-11-9.db"));
        assert!(!is_backup_name("dayboard-2026x11-09.db"));
        assert!(!is_backup_name("skripsi-2026-11-09.db"));
    }
}
