mod fetch;
mod secrets;
mod timer;

use tauri_plugin_sql::{Migration, MigrationKind};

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
            timer::alarm_set,
            timer::alarm_cancel,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
