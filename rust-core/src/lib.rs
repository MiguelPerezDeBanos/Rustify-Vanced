pub mod css_compat;
pub mod marketplace;
pub mod models;
pub mod sp_compat;
pub mod spicetify;
pub mod storage;
pub mod updater;

use jni::objects::{JClass, JString};
use jni::sys::{jint, jstring};
use jni::JNIEnv;
use models::ApiResponse;

fn read_jstring(env: &mut JNIEnv, input: JString) -> Result<String, String> {
    env.get_string(&input)
        .map(|s| s.into())
        .map_err(|e| format!("JNI get_string error: {e}"))
}

fn to_jstring(env: &mut JNIEnv, value: String) -> jstring {
    match env.new_string(value) {
        Ok(s) => s.into_raw(),
        Err(_) => std::ptr::null_mut(),
    }
}

#[no_mangle]
pub extern "system" fn Java_com_rustify_app_bridge_RustCore_nativeInit(
    mut env: JNIEnv,
    _class: JClass,
    data_dir: JString,
) -> jstring {
    let out = match read_jstring(&mut env, data_dir).and_then(|p| storage::init_data_dir(&p)) {
        Ok(()) => ApiResponse::ok("Rustify Vanced core v3.3 listo"),
        Err(e) => ApiResponse::err(e),
    };
    to_jstring(&mut env, out)
}

#[no_mangle]
pub extern "system" fn Java_com_rustify_app_bridge_RustCore_nativeGetSpicetifyThemes(
    mut env: JNIEnv,
    _class: JClass,
) -> jstring {
    let cfg = storage::load_spicetify_desktop_config();
    let themes = spicetify::all_themes(&cfg);
    to_jstring(&mut env, ApiResponse::ok(themes))
}

#[no_mangle]
pub extern "system" fn Java_com_rustify_app_bridge_RustCore_nativeGetSpicetifyConfig(
    mut env: JNIEnv,
    _class: JClass,
) -> jstring {
    let cfg = storage::load_spicetify_desktop_config();
    to_jstring(&mut env, ApiResponse::ok(cfg))
}

#[no_mangle]
pub extern "system" fn Java_com_rustify_app_bridge_RustCore_nativeSaveSpicetifyConfig(
    mut env: JNIEnv,
    _class: JClass,
    config_json: JString,
) -> jstring {
    let out = match read_jstring(&mut env, config_json)
        .and_then(|raw| {
            serde_json::from_str::<spicetify::SpicetifyDesktopConfig>(&raw)
                .map_err(|e| e.to_string())
        })
        .and_then(|cfg| storage::save_spicetify_desktop_config(&cfg).map(|()| cfg))
    {
        Ok(cfg) => ApiResponse::ok(cfg),
        Err(e) => ApiResponse::err(e),
    };
    to_jstring(&mut env, out)
}

#[no_mangle]
pub extern "system" fn Java_com_rustify_app_bridge_RustCore_nativeInstallSpicetifyExtension(
    mut env: JNIEnv,
    _class: JClass,
    name: JString,
    url: JString,
) -> jstring {
    let out = match (read_jstring(&mut env, name), read_jstring(&mut env, url)) {
        (Ok(n), Ok(u)) => match spicetify::install_extension_from_url(&n, &u) {
            Ok(ext) => {
                let mut cfg = storage::load_spicetify_desktop_config();
                cfg.extensions
                    .retain(|e| e.builtin || e.source_url != ext.source_url);
                cfg.extensions.push(ext);
                match storage::save_spicetify_desktop_config(&cfg) {
                    Ok(()) => ApiResponse::ok(cfg),
                    Err(e) => ApiResponse::err(e),
                }
            }
            Err(e) => ApiResponse::err(e),
        },
        (Err(e), _) | (_, Err(e)) => ApiResponse::err(e),
    };
    to_jstring(&mut env, out)
}

#[no_mangle]
pub extern "system" fn Java_com_rustify_app_bridge_RustCore_nativeInstallSpicetifyTheme(
    mut env: JNIEnv,
    _class: JClass,
    name: JString,
    color_ini_url: JString,
    user_css_url: JString,
) -> jstring {
    let out = match (
        read_jstring(&mut env, name),
        read_jstring(&mut env, color_ini_url),
        read_jstring(&mut env, user_css_url),
    ) {
        (Ok(n), Ok(ini), Ok(css)) => match spicetify::install_theme_from_urls(&n, &ini, &css) {
            Ok(theme) => {
                let mut cfg = storage::load_spicetify_desktop_config();
                // Replace any previously installed custom theme with the same name to avoid duplicates.
                let lower = theme.name.to_ascii_lowercase();
                cfg.custom_themes
                    .retain(|t| t.name.to_ascii_lowercase() != lower);
                cfg.theme_id = theme.id.clone();
                cfg.custom_themes.push(theme);
                match storage::save_spicetify_desktop_config(&cfg) {
                    Ok(()) => ApiResponse::ok(cfg),
                    Err(e) => ApiResponse::err(e),
                }
            }
            Err(e) => ApiResponse::err(e),
        },
        (Err(e), _, _) | (_, Err(e), _) | (_, _, Err(e)) => ApiResponse::err(e),
    };
    to_jstring(&mut env, out)
}

#[no_mangle]
pub extern "system" fn Java_com_rustify_app_bridge_RustCore_nativeMarketplaceBrowse(
    mut env: JNIEnv,
    _class: JClass,
    kind: JString,
    query: JString,
    page: jint,
) -> jstring {
    let out = match (read_jstring(&mut env, kind), read_jstring(&mut env, query)) {
        (Ok(k), Ok(q)) => match marketplace::browse(&k, &q, page.max(1) as u32) {
            Ok(items) => ApiResponse::ok(items),
            Err(e) => ApiResponse::err(e),
        },
        (Err(e), _) | (_, Err(e)) => ApiResponse::err(e),
    };
    to_jstring(&mut env, out)
}

#[no_mangle]
pub extern "system" fn Java_com_rustify_app_bridge_RustCore_nativeTranslateSpUri(
    mut env: JNIEnv,
    _class: JClass,
    sp_uri: JString,
) -> jstring {
    let out = match read_jstring(&mut env, sp_uri) {
        Ok(u) => match sp_compat::translate_sp_uri(&u) {
            Some(route) => ApiResponse::ok(route),
            None => ApiResponse::err("Ruta sp:// no compatible en cliente web"),
        },
        Err(e) => ApiResponse::err(e),
    };
    to_jstring(&mut env, out)
}

#[no_mangle]
pub extern "system" fn Java_com_rustify_app_bridge_RustCore_nativeBuildSpicetifyJs(
    mut env: JNIEnv,
    _class: JClass,
) -> jstring {
    let cfg = storage::load_spicetify_desktop_config();
    let bundle = spicetify::build_bundle(&cfg);
    to_jstring(&mut env, ApiResponse::ok(bundle))
}

#[no_mangle]
pub extern "system" fn Java_com_rustify_app_bridge_RustCore_nativeCheckUpdate(
    mut env: JNIEnv,
    _class: JClass,
    repo_override: JString,
    current_version: JString,
    device_abi: JString,
    token_override: JString,
) -> jstring {
    let sp_cfg = storage::load_spicetify_desktop_config();
    let out = match (
        read_jstring(&mut env, repo_override),
        read_jstring(&mut env, current_version),
        read_jstring(&mut env, device_abi),
        read_jstring(&mut env, token_override),
    ) {
        (Ok(repo_arg), Ok(ver), Ok(abi), Ok(tok_arg)) => {
            let repo = if !repo_arg.trim().is_empty() {
                repo_arg
            } else if !sp_cfg.github_repo.trim().is_empty() {
                sp_cfg.github_repo
            } else {
                spicetify::DEFAULT_GITHUB_REPO.to_string()
            };
            let token = if !tok_arg.trim().is_empty() {
                tok_arg
            } else {
                sp_cfg.github_token
            };
            match updater::check_github_update(&repo, &ver, &abi, &token) {
                Ok(info) => ApiResponse::ok(info),
                Err(e) => ApiResponse::err(e),
            }
        }
        (Err(e), _, _, _) | (_, Err(e), _, _) | (_, _, Err(e), _) | (_, _, _, Err(e)) => {
            ApiResponse::err(e)
        }
    };
    to_jstring(&mut env, out)
}

#[no_mangle]
pub extern "system" fn Java_com_rustify_app_bridge_RustCore_nativeDownloadApk(
    mut env: JNIEnv,
    _class: JClass,
    download_url: JString,
    dest_path: JString,
    expected_sha256: JString,
) -> jstring {
    let out = match (
        read_jstring(&mut env, download_url),
        read_jstring(&mut env, dest_path),
        read_jstring(&mut env, expected_sha256),
    ) {
        (Ok(url), Ok(dest), Ok(sha)) => match updater::download_apk(&url, &dest, &sha) {
            Ok(saved) => ApiResponse::ok(saved),
            Err(e) => ApiResponse::err(e),
        },
        (Err(e), _, _) | (_, Err(e), _) | (_, _, Err(e)) => ApiResponse::err(e),
    };
    to_jstring(&mut env, out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn config_and_disk_cache_roundtrip() {
        let dir = std::env::temp_dir().join("rustify_vanced_unit_v33");
        let _ = std::fs::remove_dir_all(&dir);
        storage::init_data_dir(dir.to_str().unwrap()).unwrap();

        let mut cfg = storage::load_spicetify_desktop_config();
        assert_eq!(cfg.github_repo, spicetify::DEFAULT_GITHUB_REPO);
        cfg.safe_mode = true;
        cfg.eq_enabled = true;
        cfg.eq_preset = "Bass Boost".into();
        storage::save_spicetify_desktop_config(&cfg).unwrap();

        let reloaded = storage::load_spicetify_desktop_config();
        assert!(reloaded.safe_mode);
        assert!(reloaded.eq_enabled);
        assert_eq!(reloaded.eq_preset, "Bass Boost");

        storage::save_disk_cache_entry("k1", serde_json::json!([{"name": "Comfy"}]));
        let hit = storage::load_disk_cache_entry("k1", 3600).unwrap();
        assert_eq!(hit[0]["name"], "Comfy");

        let _ = std::fs::remove_dir_all(&dir);
    }
}
