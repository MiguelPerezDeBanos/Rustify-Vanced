use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};

static DATA_DIR: OnceLock<Mutex<PathBuf>> = OnceLock::new();
static IO_LOCK: OnceLock<Mutex<()>> = OnceLock::new();

fn lock_io() -> std::sync::MutexGuard<'static, ()> {
    IO_LOCK
        .get_or_init(|| Mutex::new(()))
        .lock()
        .unwrap_or_else(|e| e.into_inner())
}

pub fn init_data_dir(path: &str) -> Result<(), String> {
    let dir = PathBuf::from(path);
    fs::create_dir_all(&dir).map_err(|e| format!("failed to create data dir: {e}"))?;
    let cell = DATA_DIR.get_or_init(|| Mutex::new(dir.clone()));
    let mut guard = cell.lock().unwrap_or_else(|e| e.into_inner());
    *guard = dir;
    Ok(())
}

pub fn get_data_dir() -> PathBuf {
    DATA_DIR
        .get_or_init(|| Mutex::new(std::env::temp_dir().join("rustify_vanced")))
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .clone()
}

fn atomic_write(path: &Path, content: &str) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("create_dir_all: {e}"))?;
    }
    let tmp = path.with_extension("tmp");
    fs::write(&tmp, content).map_err(|e| format!("write tmp: {e}"))?;
    fs::rename(&tmp, path).map_err(|e| format!("rename tmp: {e}"))?;
    Ok(())
}

pub fn load_spicetify_desktop_config() -> crate::spicetify::SpicetifyDesktopConfig {
    let _g = lock_io();
    let path = get_data_dir().join("spicetify_desktop.json");
    let mut cfg: crate::spicetify::SpicetifyDesktopConfig = match fs::read_to_string(&path) {
        Ok(raw) => serde_json::from_str(&raw).unwrap_or_default(),
        Err(_) => crate::spicetify::SpicetifyDesktopConfig::default(),
    };
    // Migrate old placeholder repo from earlier builds automatically
    if cfg.github_repo.trim().is_empty() || cfg.github_repo.trim() == "rustify-music/rustify" {
        cfg.github_repo = crate::spicetify::DEFAULT_GITHUB_REPO.into();
    }
    crate::spicetify::sync_builtin_extensions(&mut cfg);
    cfg
}

pub fn save_spicetify_desktop_config(
    cfg: &crate::spicetify::SpicetifyDesktopConfig,
) -> Result<(), String> {
    let _g = lock_io();
    let path = get_data_dir().join("spicetify_desktop.json");
    let raw = serde_json::to_string_pretty(cfg).map_err(|e| e.to_string())?;
    atomic_write(&path, &raw)
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct DiskCacheEntry {
    pub saved_epoch_secs: u64,
    pub payload: serde_json::Value,
}

pub fn load_disk_cache_entry(key: &str, max_age_secs: u64) -> Option<serde_json::Value> {
    let _g = lock_io();
    let path = get_data_dir().join("marketplace_cache.json");
    let raw = fs::read_to_string(&path).ok()?;
    let map: HashMap<String, DiskCacheEntry> = serde_json::from_str(&raw).ok()?;
    let entry = map.get(key)?;
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    if now.saturating_sub(entry.saved_epoch_secs) <= max_age_secs {
        Some(entry.payload.clone())
    } else {
        None
    }
}

pub fn save_disk_cache_entry(key: &str, payload: serde_json::Value) {
    let _g = lock_io();
    let path = get_data_dir().join("marketplace_cache.json");
    let mut map: HashMap<String, DiskCacheEntry> = fs::read_to_string(&path)
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default();
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    // Keep cache compact (max 40 queries)
    if map.len() > 40 {
        map.retain(|_, v| now.saturating_sub(v.saved_epoch_secs) <= 24 * 3600);
    }
    map.insert(
        key.to_string(),
        DiskCacheEntry {
            saved_epoch_secs: now,
            payload,
        },
    );
    if let Ok(raw) = serde_json::to_string(&map) {
        let _ = atomic_write(&path, &raw);
    }
}
