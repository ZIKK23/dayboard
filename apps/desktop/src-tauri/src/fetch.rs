//! Fetch ke sumber eksternal (iCal LMS, iCal Google, Moodle WS, Worker bot) dari sisi Rust.
//!
//! Kenapa di Rust: (1) WebView memblokir request lintas origin (CORS),
//! (2) secret tidak perlu lewat JS, (3) request keluar dari IP laptop sehingga lolos Cloudflare LMS.
//! Pesan error TIDAK BOLEH memuat URL/token: hanya jenis error + status code.

use std::collections::HashMap;
use std::time::Duration;

use crate::secrets;

const USER_AGENT: &str = "Mozilla/5.0";
const MOODLE_WS: &str = "https://lms.telkomuniversity.ac.id/webservice/rest/server.php";

fn client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .user_agent(USER_AGENT)
        .timeout(Duration::from_secs(30))
        .build()
        .map_err(|_| "failed to create HTTP client".to_string())
}

/// Ringkas error reqwest tanpa URL.
fn describe(e: &reqwest::Error) -> String {
    let kind = if e.is_timeout() {
        "timeout"
    } else if e.is_connect() {
        "connection failed"
    } else if e.is_decode() || e.is_body() {
        "unreadable body"
    } else {
        "request failed"
    };
    match e.status() {
        Some(s) => format!("{kind} (HTTP {})", s.as_u16()),
        None => kind.to_string(),
    }
}

/// GET teks dari URL. Dipisah supaya bisa dites tanpa keyring.
pub async fn get_text(url: &str) -> Result<String, String> {
    let resp = client()?.get(url).send().await.map_err(|e| describe(&e))?;
    let status = resp.status();
    if !status.is_success() {
        return Err(format!("HTTP {}", status.as_u16()));
    }
    resp.text().await.map_err(|e| describe(&e))
}

/// Ambil feed iCal. `source`: "lms_ical" | "gcal_ical".
#[tauri::command]
pub async fn fetch_ical(source: String) -> Result<String, String> {
    let key = match source.as_str() {
        "lms_ical" => "lms_ical_url",
        "gcal_ical" => "gcal_ical_url",
        _ => return Err(format!("unknown source: {source}")),
    };
    let url = secrets::read(key)?.ok_or_else(|| format!("secret {key} not set"))?;
    let body = get_text(&url).await?;
    if !body.contains("BEGIN:VCALENDAR") {
        return Err("response is not a calendar".into());
    }
    Ok(body)
}

/// Panggil satu fungsi Moodle WS. Mengembalikan JSON mentah sebagai string.
/// Error `invalidtoken` diteruskan apa adanya (pesan Moodle tidak memuat token).
#[tauri::command]
pub async fn moodle_ws(function: String, params: HashMap<String, String>) -> Result<String, String> {
    let token = secrets::read("moodle_ws_token")?.ok_or("secret moodle_ws_token belum diisi")?;
    let mut form: Vec<(String, String)> = vec![
        ("wstoken".into(), token),
        ("wsfunction".into(), function),
        ("moodlewsrestformat".into(), "json".into()),
    ];
    form.extend(params);
    let resp = client()?
        .post(MOODLE_WS)
        .form(&form)
        .send()
        .await
        .map_err(|e| describe(&e))?;
    let status = resp.status();
    if !status.is_success() {
        return Err(format!("HTTP {}", status.as_u16()));
    }
    let body = resp.text().await.map_err(|e| describe(&e))?;
    if let Ok(v) = serde_json::from_str::<serde_json::Value>(&body) {
        if v.get("exception").is_some() {
            let code = v.get("errorcode").and_then(|c| c.as_str()).unwrap_or("unknown");
            return Err(format!("moodle: {code}"));
        }
    }
    Ok(body)
}

/// Cuaca Open-Meteo (D27). Publik tanpa API key, jadi tidak ada secret. Hanya 2 endpoint
/// yang di-whitelist supaya JS tidak bisa memakai command ini untuk fetch URL bebas.
#[tauri::command]
pub async fn weather_fetch(endpoint: String, params: HashMap<String, String>) -> Result<String, String> {
    let url = match endpoint.as_str() {
        "forecast" => "https://api.open-meteo.com/v1/forecast",
        "geocode" => "https://geocoding-api.open-meteo.com/v1/search",
        _ => return Err("weather endpoint not allowed".into()),
    };
    let resp = client()?.get(url).query(&params).send().await.map_err(|e| describe(&e))?;
    let status = resp.status();
    if !status.is_success() {
        return Err(format!("HTTP {}", status.as_u16()));
    }
    resp.text().await.map_err(|e| describe(&e))
}

/// Request ke Worker bot (sync Phase 2). Hanya 3 endpoint yang diizinkan; URL Worker dan
/// `device_token` dibaca dari Credential Manager, jadi JS cuma memilih endpoint + body.
/// Mengembalikan body respons (JSON) sebagai string.
#[tauri::command]
pub async fn worker_request(method: String, path: String, body: Option<String>) -> Result<String, String> {
    let m = match (method.as_str(), path.as_str()) {
        ("GET", "/inbox") => reqwest::Method::GET,
        ("POST", "/inbox/ack") => reqwest::Method::POST,
        ("PUT", "/snapshot") => reqwest::Method::PUT,
        _ => return Err("Worker endpoint not allowed".into()),
    };
    let base = secrets::read("worker_url")?.ok_or("Worker URL not set")?;
    let token = secrets::read("device_token")?.ok_or("device token not set")?;
    let base = base.trim().trim_end_matches('/');
    if !base.starts_with("https://") {
        return Err("Worker URL must be https".into());
    }
    let mut req = client()?.request(m, format!("{base}{path}")).bearer_auth(token.trim());
    if let Some(b) = body {
        req = req.header(reqwest::header::CONTENT_TYPE, "application/json").body(b);
    }
    let resp = req.send().await.map_err(|e| describe(&e))?;
    let status = resp.status();
    if !status.is_success() {
        return Err(format!("HTTP {}", status.as_u16()));
    }
    resp.text().await.map_err(|e| describe(&e))
}

#[cfg(test)]
mod tests {
    // Test jaringan: dijalankan manual dengan
    //   cargo test -- --ignored
    // URL dibaca dari file di luar repo (lihat docs/spikes/tauri.md), tidak pernah dicetak.
    fn read_file_var(var: &str) -> Option<String> {
        let path = std::env::var(var).ok()?;
        Some(std::fs::read_to_string(path).ok()?.trim().to_string())
    }

    #[tokio::test]
    #[ignore]
    async fn lms_ical_lolos_cloudflare() {
        let url = read_file_var("DAYBOARD_SPIKE_LMS_ICAL_FILE").expect("set DAYBOARD_SPIKE_LMS_ICAL_FILE");
        let body = super::get_text(&url).await.expect("fetch LMS gagal");
        assert!(body.contains("BEGIN:VCALENDAR"));
        println!("LMS iCal OK: {} byte, {} VEVENT", body.len(), body.matches("BEGIN:VEVENT").count());
    }

    #[tokio::test]
    #[ignore]
    async fn gcal_ical_bisa_diambil() {
        let url = read_file_var("DAYBOARD_SPIKE_GCAL_ICAL_FILE").expect("set DAYBOARD_SPIKE_GCAL_ICAL_FILE");
        let body = super::get_text(&url).await.expect("fetch Google gagal");
        assert!(body.contains("BEGIN:VCALENDAR"));
        println!("Google iCal OK: {} byte", body.len());
    }

    #[tokio::test]
    #[ignore]
    async fn moodle_ws_lolos_cloudflare() {
        let token = read_file_var("DAYBOARD_SPIKE_MOODLE_TOKEN_FILE").expect("set DAYBOARD_SPIKE_MOODLE_TOKEN_FILE");
        let form = [("wstoken", token.as_str()), ("wsfunction", "core_webservice_get_site_info"), ("moodlewsrestformat", "json")];
        let body = super::client().unwrap().post(super::MOODLE_WS).form(&form).send().await
            .expect("request WS gagal").text().await.unwrap();
        let v: serde_json::Value = serde_json::from_str(&body).expect("bukan JSON");
        assert!(v.get("exception").is_none(), "moodle error: {:?}", v.get("errorcode"));
        println!("Moodle WS OK: release {}", v["release"]);
    }
}
