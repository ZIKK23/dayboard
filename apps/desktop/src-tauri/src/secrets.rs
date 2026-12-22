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
        return Err(format!("unknown secret key: {key}"));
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
        return Err("secret value is empty".into());
    }
    let value = if key == "moodle_ws_token" { normalize_moodle_token(value) } else { value.to_string() };
    entry(&key)?.set_password(&value).map_err(|e| format!("keyring: {e}"))
}

/// Terima token Moodle dalam bentuk apa pun yang gampang di-copy dari DevTools:
/// token polos, `token=<base64>`, `moodlemobile://token=<base64>` (boleh URL-encoded).
/// Base64 itu berisi `<hash situs>:::<token WS>:::<private token>`; kita ambil bagian kedua.
/// Kalau bukan format itu, input dikembalikan apa adanya (token polos).
fn normalize_moodle_token(input: &str) -> String {
    let s = percent_decode(input.trim());
    let after = s.rsplit_once("token=").map(|(_, r)| r).unwrap_or(&s);
    let b64: String = after
        .chars()
        .take_while(|c| c.is_ascii_alphanumeric() || matches!(c, '+' | '/' | '=' | '-' | '_'))
        .collect();
    if let Some(decoded) = base64_decode(&b64).and_then(|b| String::from_utf8(b).ok()) {
        let mut parts = decoded.split(":::");
        if let (Some(_), Some(token)) = (parts.next(), parts.next()) {
            if !token.is_empty() && token.chars().all(|c| c.is_ascii_alphanumeric()) {
                return token.to_string();
            }
        }
    }
    input.trim().to_string()
}

/// Decode `%XX` sederhana (cukup untuk `%3D`, `%2B`, `%2F` di URL redirect).
fn percent_decode(s: &str) -> String {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' && i + 2 < b.len() {
            if let Some(v) = std::str::from_utf8(&b[i + 1..i + 3]).ok().and_then(|h| u8::from_str_radix(h, 16).ok()) {
                out.push(v);
                i += 3;
                continue;
            }
        }
        out.push(b[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

/// Decoder base64 kecil (standar + URL-safe, padding opsional) supaya tidak perlu crate baru.
fn base64_decode(s: &str) -> Option<Vec<u8>> {
    let mut out = Vec::new();
    let (mut buf, mut bits) = (0u32, 0u32);
    for c in s.trim_end_matches('=').bytes() {
        let v = match c {
            b'A'..=b'Z' => c - b'A',
            b'a'..=b'z' => c - b'a' + 26,
            b'0'..=b'9' => c - b'0' + 52,
            b'+' | b'-' => 62,
            b'/' | b'_' => 63,
            _ => return None,
        } as u32;
        buf = (buf << 6) | v;
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            out.push((buf >> bits) as u8);
            buf &= (1 << bits) - 1;
        }
    }
    Some(out)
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

    // Data sintetis: hash & token palsu.
    const TOKEN: &str = "0123456789abcdef0123456789abcdef";

    fn encode(raw: &str) -> String {
        // Encoder base64 mini khusus test.
        const T: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        let b = raw.as_bytes();
        let mut out = String::new();
        for ch in b.chunks(3) {
            let n = (ch[0] as u32) << 16 | (*ch.get(1).unwrap_or(&0) as u32) << 8 | *ch.get(2).unwrap_or(&0) as u32;
            for i in 0..4 {
                if i <= ch.len() { out.push(T[(n >> (18 - 6 * i) & 63) as usize] as char) } else { out.push('=') }
            }
        }
        out
    }

    #[test]
    fn normalisasi_token_moodle() {
        use super::normalize_moodle_token as n;
        let blob = encode(&format!("fakehash123:::{TOKEN}:::privatetokenxyz"));
        assert!(blob.ends_with('='), "fixture harus punya padding");
        assert_eq!(n(TOKEN), TOKEN);
        assert_eq!(n(&format!("  {TOKEN}\n")), TOKEN);
        assert_eq!(n(&blob), TOKEN);
        assert_eq!(n(&format!("token={blob}")), TOKEN);
        assert_eq!(n(&format!("moodlemobile://token={blob}")), TOKEN);
        assert_eq!(n(&format!("moodlemobile://token={}", blob.replace('=', "%3D").replace('+', "%2B").replace('/', "%2F"))), TOKEN);
        // Tanpa private token (2 bagian) tetap bisa.
        assert_eq!(n(&encode(&format!("h:::{TOKEN}"))), TOKEN);
        // Sampah dikembalikan apa adanya, biar Test yang melaporkan invalid.
        assert_eq!(n("bukan-token!"), "bukan-token!");
    }

    #[test]
    fn menolak_key_tidak_dikenal() {
        assert!(super::entry("sembarang").is_err());
    }
}
