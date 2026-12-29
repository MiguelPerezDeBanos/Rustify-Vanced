use crate::models::UpdateInfo;
use serde::Deserialize;
use sha2::{Digest, Sha256};
use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::Path;
use std::time::Duration;

#[derive(Debug, Deserialize)]
struct GithubRelease {
    tag_name: Option<String>,
    name: Option<String>,
    body: Option<String>,
    html_url: Option<String>,
    assets: Option<Vec<GithubAsset>>,
}

#[derive(Debug, Deserialize)]
struct GithubAsset {
    name: String,
    browser_download_url: String,
    size: Option<u64>,
}

fn http_agent(read_timeout_secs: u64) -> ureq::Agent {
    ureq::AgentBuilder::new()
        .timeout_connect(Duration::from_secs(12))
        .timeout_read(Duration::from_secs(read_timeout_secs))
        .user_agent("RustifyVanced-Updater/3.4")
        .build()
}

pub fn parse_semver(raw: &str) -> (u64, u64, u64) {
    let cleaned = raw.trim().trim_start_matches('v').trim_start_matches('V');
    let base = cleaned.split('-').next().unwrap_or(cleaned);
    let mut parts = base.split('.').map(|p| p.parse::<u64>().unwrap_or(0));
    (
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
    )
}

pub fn is_newer_version(current: &str, candidate: &str) -> bool {
    parse_semver(candidate) > parse_semver(current)
}

fn abi_matches(asset_name: &str, device_abi: &str) -> bool {
    let name = asset_name.to_ascii_lowercase();
    let abi = device_abi.trim().to_ascii_lowercase();
    if abi.is_empty() {
        return false;
    }
    if name.contains(&abi) {
        return true;
    }
    match abi.as_str() {
        "arm64-v8a" | "aarch64" => name.contains("arm64") || name.contains("aarch64"),
        "armeabi-v7a" | "armeabi" => {
            name.contains("armeabi") || name.contains("armv7") || name.contains("arm32")
        }
        "x86_64" => name.contains("x86_64") || name.contains("x64") || name.contains("amd64"),
        "x86" => name.contains("x86") && !name.contains("x86_64"),
        _ => false,
    }
}

fn choose_best_apk_index<T, F>(items: &[T], device_abi: &str, name_of: F) -> Option<usize>
where
    F: Fn(&T) -> &str,
{
    items
        .iter()
        .position(|item| abi_matches(name_of(item), device_abi))
        .or_else(|| {
            items
                .iter()
                .position(|item| name_of(item).to_ascii_lowercase().contains("universal"))
        })
        .or_else(|| if items.is_empty() { None } else { Some(0) })
}

fn is_safe_asset_filename(name: &str) -> bool {
    !name.is_empty()
        && !name.contains('/')
        && !name.contains('\\')
        && !name.contains("..")
        && !name.contains('?')
        && !name.contains('#')
}

fn extract_tag_from_release_url(url: &str) -> Option<String> {
    let marker = "/releases/tag/";
    let idx = url.find(marker)?;
    let rest = &url[idx + marker.len()..];
    let raw_tag = rest
        .split(['?', '#', '/'])
        .next()
        .unwrap_or("")
        .trim();
    if raw_tag.is_empty() || raw_tag.contains("..") {
        return None;
    }
    let decoded = urlencoding::decode(raw_tag)
        .map(|s| s.into_owned())
        .unwrap_or_else(|_| raw_tag.to_string());
    if decoded.is_empty() || decoded.contains('/') || decoded.contains("..") {
        return None;
    }
    Some(decoded)
}

fn parse_sha256sums_apks(text: &str) -> Vec<(String, String)> {
    let mut out = Vec::new();
    for line in text.lines() {
        let mut parts = line.split_whitespace();
        let Some(hash) = parts.next() else {
            continue;
        };
        let Some(file) = parts.next() else {
            continue;
        };
        if hash.len() != 64 || !hash.chars().all(|c| c.is_ascii_hexdigit()) {
            continue;
        }
        let clean_name = file.trim_start_matches('*').trim();
        if is_safe_asset_filename(clean_name) && clean_name.to_ascii_lowercase().ends_with(".apk") {
            out.push((hash.to_ascii_lowercase(), clean_name.to_string()));
        }
    }
    out
}

fn extract_assets_from_expanded_html(html: &str, tag: &str) -> Vec<String> {
    let needle = format!("/releases/download/{tag}/");
    let mut out = Vec::new();
    let mut cursor = html;
    while let Some(pos) = cursor.find(&needle) {
        let after = &cursor[pos + needle.len()..];
        let end = after
            .find(['"', '\'', '<', '>', ' ', '\n', '\r', '?', '#'])
            .unwrap_or(after.len());
        let raw_name = &after[..end];
        let decoded = urlencoding::decode(raw_name)
            .map(|s| s.into_owned())
            .unwrap_or_else(|_| raw_name.to_string());
        if is_safe_asset_filename(&decoded) && !out.iter().any(|existing| existing == &decoded) {
            out.push(decoded);
        }
        cursor = &after[end..];
    }
    out
}

fn extract_sha256_for_asset(text: &str, asset_name: &str) -> String {
    let lower_asset = asset_name.to_ascii_lowercase();
    for line in text.lines() {
        let trimmed = line.trim();
        let lower_line = trimmed.to_ascii_lowercase();
        if !lower_asset.is_empty() && lower_line.contains(&lower_asset) {
            if let Some(tok) = trimmed
                .split(|c: char| c.is_whitespace() || c == ':' || c == '`')
                .find(|w| w.len() == 64 && w.chars().all(|c| c.is_ascii_hexdigit()))
            {
                return tok.to_ascii_lowercase();
            }
        }
    }
    // Single-line sha256 file format ("<64hex>  filename")
    if let Some(first) = text.split_whitespace().next() {
        if first.len() == 64 && first.chars().all(|c| c.is_ascii_hexdigit()) {
            return first.to_ascii_lowercase();
        }
    }
    String::new()
}

/// Zero-rate-limit fallback when `api.github.com` returns HTTP 403/429 (unauthenticated IP quota)
/// or temporary 5xx errors. Resolves the latest release tag via GitHub's standard web redirect
/// (`/releases/latest` -> `/releases/tag/{tag}`), then discovers APK assets + SHA-256 via
/// `SHA256SUMS.txt` or `/releases/expanded_assets/{tag}` without consuming API quota.
fn check_github_update_web_fallback(
    repo: &str,
    current_version: &str,
    device_abi: &str,
) -> Result<UpdateInfo, String> {
    let latest_url = format!("https://github.com/{repo}/releases/latest");
    let agent = http_agent(25);
    let resp = agent
        .head(&latest_url)
        .call()
        .or_else(|_| agent.get(&latest_url).call())
        .map_err(|e| format!("Error consultando página de GitHub Releases: {e}"))?;

    let final_url = resp.get_url().to_string();
    let latest_tag = extract_tag_from_release_url(&final_url)
        .ok_or_else(|| format!("No se encontraron releases publicadas en {repo}"))?;
    let latest_clean = latest_tag
        .trim()
        .trim_start_matches('v')
        .trim_start_matches('V')
        .to_string();

    let mut asset_name = String::new();
    let mut sha256 = String::new();

    // Fast path: fetch SHA256SUMS.txt directly from the release CDN (tiny file + verified hash).
    let sums_url = format!("https://github.com/{repo}/releases/download/{latest_tag}/SHA256SUMS.txt");
    if let Ok(r) = http_agent(15).get(&sums_url).call() {
        if let Ok(body) = r.into_string() {
            let entries = parse_sha256sums_apks(&body);
            if let Some(idx) = choose_best_apk_index(&entries, device_abi, |(_, name)| name) {
                sha256 = entries[idx].0.clone();
                asset_name = entries[idx].1.clone();
            }
        }
    }

    // Secondary path for forks/releases that do not upload SHA256SUMS.txt.
    if asset_name.is_empty() {
        let assets_url = format!("https://github.com/{repo}/releases/expanded_assets/{latest_tag}");
        if let Ok(r) = http_agent(20).get(&assets_url).call() {
            if let Ok(html) = r.into_string() {
                let all_assets = extract_assets_from_expanded_html(&html, &latest_tag);
                let apk_names: Vec<String> = all_assets
                    .iter()
                    .filter(|n| n.to_ascii_lowercase().ends_with(".apk"))
                    .cloned()
                    .collect();
                if let Some(idx) = choose_best_apk_index(&apk_names, device_abi, |n| n.as_str()) {
                    asset_name = apk_names[idx].clone();
                }
                if !asset_name.is_empty() {
                    if let Some(sum_file) = all_assets.iter().find(|n| {
                        let lower = n.to_ascii_lowercase();
                        lower.ends_with(".sha256") || lower.contains("sha256")
                    }) {
                        let sum_dl = format!(
                            "https://github.com/{repo}/releases/download/{latest_tag}/{sum_file}"
                        );
                        if let Ok(sr) = http_agent(15).get(&sum_dl).call() {
                            if let Ok(body) = sr.into_string() {
                                sha256 = extract_sha256_for_asset(&body, &asset_name);
                            }
                        }
                    }
                }
            }
        }
    }

    let download_url = if asset_name.is_empty() {
        String::new()
    } else {
        format!("https://github.com/{repo}/releases/download/{latest_tag}/{asset_name}")
    };

    let update_available =
        is_newer_version(current_version, &latest_clean) && !download_url.is_empty();

    Ok(UpdateInfo {
        update_available,
        current_version: current_version.to_string(),
        latest_version: latest_clean,
        release_name: latest_tag.clone(),
        release_notes: String::new(),
        download_url,
        asset_name,
        asset_size: 0,
        html_url: format!("https://github.com/{repo}/releases/tag/{latest_tag}"),
        sha256,
    })
}

pub fn check_github_update(
    repo: &str,
    current_version: &str,
    device_abi: &str,
    github_token: &str,
) -> Result<UpdateInfo, String> {
    let repo = repo.trim().trim_matches('/');
    if !repo.contains('/') {
        return Err("Formato de repositorio inválido (usa usuario/repositorio)".to_string());
    }
    let url = format!("https://api.github.com/repos/{repo}/releases/latest");
    let mut req = http_agent(25)
        .get(&url)
        .set("Accept", "application/vnd.github+json");
    if !github_token.trim().is_empty() {
        req = req.set("Authorization", &format!("Bearer {}", github_token.trim()));
    }
    let resp = match req.call() {
        Ok(r) => r,
        Err(ureq::Error::Status(status, _))
            if status == 403 || status == 429 || (500..=599).contains(&status) =>
        {
            return check_github_update_web_fallback(repo, current_version, device_abi).map_err(
                |fallback_err| {
                    format!(
                        "GitHub limitó la consulta API (HTTP {status}) y el modo directo falló: {fallback_err}"
                    )
                },
            );
        }
        Err(ureq::Error::Status(401, _)) => {
            return Err(
                "Token de GitHub inválido o caducado (HTTP 401). Bórralo o introduce uno nuevo."
                    .to_string(),
            );
        }
        Err(ureq::Error::Status(404, _)) => {
            return Err(format!(
                "No se encontró ninguna release publicada en {repo} (HTTP 404)."
            ));
        }
        Err(e) => return Err(format!("Error consultando GitHub Releases: {e}")),
    };

    let release: GithubRelease = resp
        .into_json()
        .map_err(|e| format!("Error leyendo respuesta de GitHub: {e}"))?;

    let latest_tag = release
        .tag_name
        .unwrap_or_else(|| current_version.to_string());
    let latest_clean = latest_tag
        .trim()
        .trim_start_matches('v')
        .trim_start_matches('V')
        .to_string();

    let assets = release.assets.unwrap_or_default();
    let apk_assets: Vec<&GithubAsset> = assets
        .iter()
        .filter(|a| a.name.to_ascii_lowercase().ends_with(".apk"))
        .collect();

    let chosen = choose_best_apk_index(&apk_assets, device_abi, |a| a.name.as_str())
        .map(|idx| apk_assets[idx]);

    let (download_url, asset_name, asset_size) = match chosen {
        Some(a) => (
            a.browser_download_url.clone(),
            a.name.clone(),
            a.size.unwrap_or(0),
        ),
        None => (String::new(), String::new(), 0),
    };

    let release_notes = release.body.unwrap_or_default();
    let mut sha256 = extract_sha256_for_asset(&release_notes, &asset_name);

    // Also look for a companion SHA256SUMS / .sha256 asset in the release
    if sha256.is_empty() && !asset_name.is_empty() {
        if let Some(sum_asset) = assets.iter().find(|a| {
            let n = a.name.to_ascii_lowercase();
            n.ends_with(".sha256") || n.contains("sha256")
        }) {
            if let Ok(r) = http_agent(15).get(&sum_asset.browser_download_url).call() {
                if let Ok(body) = r.into_string() {
                    sha256 = extract_sha256_for_asset(&body, &asset_name);
                }
            }
        }
    }

    let update_available =
        is_newer_version(current_version, &latest_clean) && !download_url.is_empty();

    Ok(UpdateInfo {
        update_available,
        current_version: current_version.to_string(),
        latest_version: latest_clean,
        release_name: release.name.unwrap_or_else(|| latest_tag.clone()),
        release_notes,
        download_url,
        asset_name,
        asset_size,
        html_url: release.html_url.unwrap_or_default(),
        sha256,
    })
}

pub fn download_apk(url: &str, dest_path: &str, expected_sha256: &str) -> Result<String, String> {
    if !url.starts_with("https://") {
        return Err("Solo se permiten descargas HTTPS seguras".to_string());
    }
    let path = Path::new(dest_path);
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("No se pudo crear directorio: {e}"))?;
    }
    let tmp_path = path.with_extension("apk.part");

    let resp = http_agent(180)
        .get(url)
        .call()
        .map_err(|e| format!("Error descargando APK: {e}"))?;

    let mut reader = resp.into_reader();
    let mut file =
        File::create(&tmp_path).map_err(|e| format!("Error creando archivo APK: {e}"))?;
    let mut hasher = Sha256::new();
    let mut buf = [0u8; 32 * 1024];
    let mut total: u64 = 0;

    loop {
        let n = reader
            .read(&mut buf)
            .map_err(|e| format!("Error leyendo descarga APK: {e}"))?;
        if n == 0 {
            break;
        }
        file.write_all(&buf[..n])
            .map_err(|e| format!("Error escribiendo APK descargado: {e}"))?;
        hasher.update(&buf[..n]);
        total += n as u64;
    }

    if total < 100_000 {
        let _ = fs::remove_file(&tmp_path);
        return Err("El archivo descargado no parece ser un APK válido".to_string());
    }

    let expected = expected_sha256.trim().to_ascii_lowercase();
    if expected.len() == 64 && expected.chars().all(|c| c.is_ascii_hexdigit()) {
        let digest = hasher.finalize();
        let actual: String = digest.iter().map(|b| format!("{b:02x}")).collect();
        if actual != expected {
            let _ = fs::remove_file(&tmp_path);
            return Err("La verificación SHA-256 del APK falló; descarga descartada por seguridad."
                .to_string());
        }
    }

    fs::rename(&tmp_path, path).map_err(|e| format!("Error guardando APK final: {e}"))?;
    Ok(dest_path.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn semver_comparison_works() {
        assert!(is_newer_version("1.0.0", "1.0.1"));
        assert!(is_newer_version("3.2.0", "v3.3.0"));
        assert!(is_newer_version("1.9.9", "2.0.0"));
        assert!(!is_newer_version("3.3.0", "3.3.0"));
        assert!(!is_newer_version("3.3.1", "3.3.0"));
    }

    #[test]
    fn extracts_sha256_for_matching_asset() {
        let hash = "a".repeat(64);
        let sums = format!("{hash}  RustifyVanced-v3.3.0-arm64.apk\n");
        assert_eq!(
            extract_sha256_for_asset(&sums, "RustifyVanced-v3.3.0-arm64.apk"),
            hash
        );
    }

    #[test]
    fn extracts_tag_from_github_release_redirect_url() {
        assert_eq!(
            extract_tag_from_release_url(
                "https://github.com/MiguelPerezDeBanos/Rustify-Vanced/releases/tag/v3.4.1"
            ),
            Some("v3.4.1".to_string())
        );
        assert_eq!(
            extract_tag_from_release_url(
                "https://github.com/user/repo/releases/tag/v3.4.2?ref=latest#assets"
            ),
            Some("v3.4.2".to_string())
        );
        assert_eq!(
            extract_tag_from_release_url("https://github.com/user/repo/releases"),
            None
        );
        assert_eq!(
            extract_tag_from_release_url("https://github.com/user/repo/releases/tag/.."),
            None
        );
    }

    #[test]
    fn parses_sha256sums_and_picks_abi_match() {
        let h_x86 = "1".repeat(64);
        let h_arm = "a".repeat(64);
        let text = format!(
            "{h_x86}  RustifyVanced-v3.4.2-x86_64.apk\n\
             {h_arm} *RustifyVanced-v3.4.2-arm64.apk\n\
             {h_arm}  RustifyVanced-v3.4.2.ipa\n\
             {h_arm}  ../evil.apk\n"
        );
        let parsed = parse_sha256sums_apks(&text);
        assert_eq!(parsed.len(), 2);
        let idx = choose_best_apk_index(&parsed, "arm64-v8a", |(_, name)| name).unwrap();
        assert_eq!(parsed[idx].1, "RustifyVanced-v3.4.2-arm64.apk");
        assert_eq!(parsed[idx].0, h_arm);
    }

    #[test]
    fn extracts_assets_from_expanded_assets_html() {
        let html = r#"
            <li><a href="/MiguelPerezDeBanos/Rustify-Vanced/releases/download/v3.4.1/RustifyVanced-v3.4.1-arm64.apk">apk</a></li>
            <li><a href="/MiguelPerezDeBanos/Rustify-Vanced/releases/download/v3.4.1/RustifyVanced-v3.4.1-arm64.apk">dup</a></li>
            <li><a href="/MiguelPerezDeBanos/Rustify-Vanced/releases/download/v3.4.1/SHA256SUMS.txt">sums</a></li>
            <li><a href="/MiguelPerezDeBanos/Rustify-Vanced/releases/download/v3.4.1/..%2Fbad.apk">bad</a></li>
        "#;
        let assets = extract_assets_from_expanded_html(html, "v3.4.1");
        assert_eq!(
            assets,
            vec![
                "RustifyVanced-v3.4.1-arm64.apk".to_string(),
                "SHA256SUMS.txt".to_string()
            ]
        );
    }

    #[test]
    #[ignore = "live network check against GitHub Releases"]
    fn live_web_fallback_resolves_release() {
        let info = check_github_update_web_fallback(
            "MiguelPerezDeBanos/Rustify-Vanced",
            "3.0.0",
            "arm64-v8a",
        )
        .expect("web fallback should resolve latest release without API quota");
        assert!(info.update_available);
        assert!(info.download_url.ends_with(".apk"));
        assert_eq!(info.sha256.len(), 64);
    }
}
