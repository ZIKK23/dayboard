//! Penyimpanan secret di Windows Credential Manager (crate `keyring`).
//!
//! Aturan (D7): JS hanya boleh MENYIMPAN, MENGHAPUS, dan CEK STATUS secret.
//! Nilai secret hanya dibaca di sisi Rust (lihat `fetch.rs`), tidak pernah dikirim ke JS.

const SERVICE: &str = "com.dayboard.app";

/// Daftar key yang diizinkan. Menolak key lain supaya JS tidak bisa
/// memakai command ini untuk menyimpan sembarang data.
/// `worker_url` disimpan di sini juga (bukan karena rahasia): supaya tujuan `device_token` hanya
/// ditentukan dari sisi Rust, JS tidak bisa mengarahkan token ke host lain.
pub const ALLOWED_KEYS: &[&str] = &["lms_ical_url", "gcal_ical_url", "moodle_ws_token", "device_token", "worker_url"];

fn entry(key: &str) -> Result<keyring::Entry, String> {
    if !ALLOWED_KEYS.contains(&key) {
        return Err(format!("key secret tidak dikenal: {key}"));
    }
    keyring::Entry::new(SERVICE, key).map_err(|e| format!("keyring: {e}"))
}

/// Baca secret. HANYA untuk dipakai di Rust, bukan command.
pub fn read(key: &str) -> Result<Option<String>, String> {
    match entry(key)?.get_password() {
        Ok(v) => Ok(Some(v)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(format!("keyring: {e}")),
    }
}

#[tauri::command]
pub fn secret_set(key: String, value: String) -> Result<(), String> {
    let value = value.trim();
    if value.is_empty() {
        return Err("nilai secret kosong".into());
    }
    entry(&key)?.set_password(value).map_err(|e| format!("keyring: {e}"))
}

/// true kalau secret sudah tersimpan. Nilainya tidak dikembalikan.
#[tauri::command]
pub fn secret_status(key: String) -> Result<bool, String> {
    Ok(read(&key)?.is_some())
}

#[tauri::command]
pub fn secret_delete(key: String) -> Result<(), String> {
    match entry(&key)?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(format!("keyring: {e}")),
    }
}

#[cfg(test)]
mod tests {
    // Round-trip memakai service terpisah supaya tidak menyentuh secret asli.
    #[test]
    fn roundtrip_credential_manager() {
        let e = keyring::Entry::new("com.dayboard.app.test", "roundtrip").unwrap();
        e.set_password("nilai-uji").unwrap();
        assert_eq!(e.get_password().unwrap(), "nilai-uji");
        e.delete_credential().unwrap();
        assert!(matches!(e.get_password(), Err(keyring::Error::NoEntry)));
    }

    #[test]
    fn menolak_key_tidak_dikenal() {
        assert!(super::entry("sembarang").is_err());
    }
}
