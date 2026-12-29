//! Live Spicetify Marketplace: same GitHub topics, manifest.json format, community snippets and
//! blacklist the desktop Marketplace app uses, plus persistent disk cache & optional GitHub PAT.

use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashSet;
use std::sync::Mutex;
use std::time::{Duration, Instant};

const RESOURCES: &str = "https://raw.githubusercontent.com/spicetify/marketplace/main/resources";
const PER_PAGE: usize = 20;
const MEM_CACHE_TTL: Duration = Duration::from_secs(20 * 60);
const DISK_SEARCH_TTL_SECS: u64 = 6 * 3600;
const DISK_STATIC_TTL_SECS: u64 = 24 * 3600;

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
pub struct MarketplaceItem {
    pub kind: String,
    pub name: String,
    pub description: String,
    pub author: String,
    pub repo: String,
    pub stars: u64,
    pub preview_url: String,
    pub main_url: String,
    pub css_url: String,
    pub schemes_url: String,
    pub code: String,
}

type CacheEntry = (String, Instant, Vec<MarketplaceItem>);
static CACHE: Mutex<Vec<CacheEntry>> = Mutex::new(Vec::new());
static BLACKLIST: Mutex<Option<HashSet<String>>> = Mutex::new(None);

fn text(v: &Value, key: &str) -> String {
    v.get(key)
        .and_then(Value::as_str)
        .unwrap_or("")
        .trim()
        .to_string()
}

/// Resolves a manifest path (relative or absolute) to an https raw URL.
fn resolve_path(base: &str, path: &str) -> String {
    let p = path.trim();
    if p.is_empty() {
        return String::new();
    }
    if p.starts_with("https://") {
        return crate::spicetify::normalize_github_raw_url(p);
    }
    if p.contains("://") {
        return String::new();
    }
    let clean = p.trim_start_matches("./").trim_start_matches('/');
    let encoded: Vec<String> = clean
        .split('/')
        .map(|s| urlencoding::encode(s).into_owned())
        .collect();
    format!("{base}/{}", encoded.join("/"))
}

fn parse_manifest(
    kind: &str,
    manifest: &Value,
    repo: &str,
    branch: &str,
    stars: u64,
) -> Vec<MarketplaceItem> {
    let entries: Vec<&Value> = match manifest {
        Value::Array(a) => a.iter().collect(),
        Value::Object(_) => vec![manifest],
        _ => Vec::new(),
    };
    entries
        .into_iter()
        .filter_map(|m| {
            let name = text(m, "name");
            if name.is_empty() {
                return None;
            }
            let own_branch = text(m, "branch");
            let br = if own_branch.is_empty() {
                branch
            } else {
                own_branch.as_str()
            };
            let base = format!("https://raw.githubusercontent.com/{repo}/{br}");
            let author = m
                .get("authors")
                .and_then(Value::as_array)
                .map(|a| {
                    a.iter()
                        .map(|x| text(x, "name"))
                        .filter(|n| !n.is_empty())
                        .collect::<Vec<_>>()
                        .join(", ")
                })
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| repo.split('/').next().unwrap_or("").to_string());
            let item = MarketplaceItem {
                kind: kind.to_string(),
                name,
                description: text(m, "description"),
                author,
                repo: repo.to_string(),
                stars,
                preview_url: resolve_path(&base, &text(m, "preview")),
                main_url: resolve_path(&base, &text(m, "main")),
                css_url: resolve_path(&base, &text(m, "usercss")),
                schemes_url: resolve_path(&base, &text(m, "schemes")),
                code: String::new(),
            };
            let has_theme_files = !item.css_url.is_empty() || !item.schemes_url.is_empty();
            let installable = match kind {
                "extensions" => !item.main_url.is_empty(),
                _ => item.main_url.is_empty() && has_theme_files,
            };
            installable.then_some(item)
        })
        .collect()
}

fn get_json(url: &str, github_token: &str) -> Result<Value, String> {
    let mut req = crate::spicetify::http_agent().get(url);
    if url.starts_with("https://api.github.com/") {
        req = req.set("Accept", "application/vnd.github+json");
        let tok = github_token.trim();
        if !tok.is_empty() {
            req = req.set("Authorization", &format!("Bearer {tok}"));
        }
    }
    match req.call() {
        Ok(r) => r
            .into_json::<Value>()
            .map_err(|e| format!("Respuesta no válida: {e}")),
        Err(ureq::Error::Status(403 | 429, _)) => Err(
            "GitHub ha limitado las búsquedas temporalmente. Espera un minuto o añade un token de GitHub en Ajustes → Actualizaciones."
                .into(),
        ),
        Err(e) => Err(format!("Error de red: {e}")),
    }
}

/// The community blacklist is a safety filter, so failing to load it is an error, not an empty list.
fn blacklist() -> Result<HashSet<String>, String> {
    if let Some(b) = BLACKLIST.lock().ok().and_then(|g| g.clone()) {
        return Ok(b);
    }
    let v = match crate::storage::load_disk_cache_entry("mp_blacklist", DISK_STATIC_TTL_SECS) {
        Some(cached) => cached,
        None => {
            let fresh = get_json(&format!("{RESOURCES}/blacklist.json"), "")?;
            crate::storage::save_disk_cache_entry("mp_blacklist", fresh.clone());
            fresh
        }
    };
    let repos = v
        .get("repos")
        .and_then(Value::as_array)
        .ok_or("La lista de seguridad del Marketplace no es válida")?;
    let set: HashSet<String> = repos
        .iter()
        .filter_map(Value::as_str)
        .filter_map(|s| s.trim().strip_prefix("https://github.com/"))
        .map(|s| s.trim_end_matches('/').to_ascii_lowercase())
        .collect();
    if let Ok(mut g) = BLACKLIST.lock() {
        *g = Some(set.clone());
    }
    Ok(set)
}

fn search_repos(
    kind: &str,
    query: &str,
    page: u32,
    github_token: &str,
) -> Result<Vec<MarketplaceItem>, String> {
    let blocked = blacklist()?;
    let q = format!("topic:spicetify-{kind} {}", query.trim());
    let url = format!(
        "https://api.github.com/search/repositories?q={}&sort=stars&order=desc&per_page={PER_PAGE}&page={page}",
        urlencoding::encode(q.trim())
    );
    let found = get_json(&url, github_token)?;
    let repos: Vec<(String, String, u64)> = found
        .get("items")
        .and_then(Value::as_array)
        .map(|items| {
            items
                .iter()
                .filter(|r| !r.get("archived").and_then(Value::as_bool).unwrap_or(false))
                .map(|r| {
                    (
                        text(r, "full_name"),
                        text(r, "default_branch"),
                        r.get("stargazers_count")
                            .and_then(Value::as_u64)
                            .unwrap_or(0),
                    )
                })
                .filter(|(name, _, _)| {
                    !name.is_empty() && !blocked.contains(&name.to_ascii_lowercase())
                })
                .collect()
        })
        .unwrap_or_default();

    let results: Vec<Vec<MarketplaceItem>> = std::thread::scope(|scope| {
        let handles: Vec<_> = repos
            .iter()
            .map(|(repo, branch, stars)| {
                scope.spawn(move || {
                    let url =
                        format!("https://raw.githubusercontent.com/{repo}/{branch}/manifest.json");
                    get_json(&url, "")
                        .map(|m| parse_manifest(kind, &m, repo, branch, *stars))
                        .unwrap_or_default()
                })
            })
            .collect();
        handles
            .into_iter()
            .map(|h| h.join().unwrap_or_default())
            .collect()
    });
    Ok(results.into_iter().flatten().collect())
}

fn load_snippets() -> Result<Vec<MarketplaceItem>, String> {
    let v = get_json(&format!("{RESOURCES}/snippets.json"), "")?;
    Ok(v.as_array()
        .map(|a| {
            a.iter()
                .map(|s| MarketplaceItem {
                    kind: "snippets".into(),
                    name: text(s, "title"),
                    description: text(s, "description"),
                    author: "Comunidad Spicetify".into(),
                    code: text(s, "code"),
                    ..Default::default()
                })
                .filter(|s| !s.name.is_empty() && !s.code.is_empty())
                .collect()
        })
        .unwrap_or_default())
}

fn list_snippets(query: &str, page: u32) -> Result<Vec<MarketplaceItem>, String> {
    let q = query.trim().to_lowercase();
    Ok(cached("snippets", DISK_STATIC_TTL_SECS, load_snippets)?
        .into_iter()
        .filter(|s| {
            q.is_empty()
                || s.name.to_lowercase().contains(&q)
                || s.description.to_lowercase().contains(&q)
        })
        .skip((page.max(1) as usize - 1) * PER_PAGE)
        .take(PER_PAGE)
        .collect())
}

fn cached<F>(key: &str, disk_ttl_secs: u64, load: F) -> Result<Vec<MarketplaceItem>, String>
where
    F: FnOnce() -> Result<Vec<MarketplaceItem>, String>,
{
    if let Ok(mut c) = CACHE.lock() {
        c.retain(|(_, at, _)| at.elapsed() < MEM_CACHE_TTL);
        if let Some((_, _, items)) = c.iter().find(|(k, _, _)| k == key) {
            return Ok(items.clone());
        }
    }
    if let Some(val) = crate::storage::load_disk_cache_entry(key, disk_ttl_secs) {
        if let Ok(items) = serde_json::from_value::<Vec<MarketplaceItem>>(val) {
            if let Ok(mut c) = CACHE.lock() {
                c.push((key.to_string(), Instant::now(), items.clone()));
            }
            return Ok(items);
        }
    }
    let items = load()?;
    if !items.is_empty() {
        if let Ok(v) = serde_json::to_value(&items) {
            crate::storage::save_disk_cache_entry(key, v);
        }
    }
    if let Ok(mut c) = CACHE.lock() {
        c.push((key.to_string(), Instant::now(), items.clone()));
    }
    Ok(items)
}

pub fn browse(kind: &str, query: &str, page: u32) -> Result<Vec<MarketplaceItem>, String> {
    let token = crate::storage::load_spicetify_desktop_config().github_token;
    match kind {
        "snippets" => list_snippets(query, page),
        "extensions" | "themes" => {
            let key = format!("{kind}|{}|{page}", query.trim().to_lowercase());
            cached(&key, DISK_SEARCH_TTL_SECS, || {
                search_repos(kind, query, page, &token)
            })
        }
        other => Err(format!("Categoría desconocida: {other}")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_array_manifest_and_resolves_paths() {
        let m: Value = serde_json::from_str(
            r#"[{"name":"Comfy","usercss":"Comfy/app.css","schemes":"./Comfy/color.ini","branch":"dev",
                 "preview":"images/my shot.png","authors":[{"name":"A"},{"name":"B"}]},
                {"name":"not a theme","main":"x.js"}]"#,
        )
        .unwrap();
        let items = parse_manifest("themes", &m, "o/r", "main", 7);
        assert_eq!(items.len(), 1);
        assert_eq!(
            items[0].css_url,
            "https://raw.githubusercontent.com/o/r/dev/Comfy/app.css"
        );
        assert_eq!(
            items[0].schemes_url,
            "https://raw.githubusercontent.com/o/r/dev/Comfy/color.ini"
        );
        assert!(items[0].preview_url.ends_with("images/my%20shot.png"));
        assert_eq!(items[0].author, "A, B");
    }

    #[test]
    fn extensions_need_an_https_main_file() {
        let bad: Value =
            serde_json::from_str(r#"{"name":"X","main":"http://host/x.js"}"#).unwrap();
        assert!(parse_manifest("extensions", &bad, "a/b", "main", 0).is_empty());
        let ok: Value = serde_json::from_str(r#"{"name":"X","main":"dist/x.js"}"#).unwrap();
        assert_eq!(
            parse_manifest("extensions", &ok, "a/b", "main", 0)[0].main_url,
            "https://raw.githubusercontent.com/a/b/main/dist/x.js"
        );
    }
}
