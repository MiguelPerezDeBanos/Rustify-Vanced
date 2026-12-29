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
        .user_agent("RustifyVanced-Updater/3.3")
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
    let resp = req
        .call()
        .map_err(|e| format!("Error consultando GitHub Releases: {e}"))?;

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

    let abi_lower = device_abi.to_ascii_lowercase();
    let chosen = apk_assets
        .iter()
        .find(|a| !abi_lower.is_empty() && a.name.to_ascii_lowercase().contains(&abi_lower))
        .or_else(|| {
            apk_assets
                .iter()
                .find(|a| a.name.to_ascii_lowercase().contains("universal"))
        })
        .or_else(|| apk_assets.first())
        .copied();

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
}
