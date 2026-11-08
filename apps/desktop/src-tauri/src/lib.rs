mod fetch;
mod secrets;
mod timer;

use tauri_plugin_sql::{Migration, MigrationKind};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // SPIKE P0.4: DB terpisah (spike.db) supaya dayboard.db tetap bersih untuk
    // migration 0001_init.sql di P1.1. Blok ini dihapus di P1.1.
    let spike_migrations = vec![Migration {
        version: 1,
        description: "spike_create_ping",
        sql: "CREATE TABLE ping (id TEXT PRIMARY KEY, note TEXT NOT NULL, created_at TEXT NOT NULL);",
        kind: MigrationKind::Up,
    }];

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations("sqlite:spike.db", spike_migrations)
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
            timer::alarm_set,
            timer::alarm_cancel,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
