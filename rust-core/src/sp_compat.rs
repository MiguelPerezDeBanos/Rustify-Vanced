//! Legitimate desktop Spicetify `sp://` Cosmos data-route translator.
//!
//! Translates standard library, playlist, catalog metadata, and player-state `sp://` URIs
//! into official Spotify HTTPS Web API endpoints so community extensions written for desktop
//! Spicetify (playlist shufflers, duplicate finders, bookmarks, queue/stats tools) work on web.
//!
//! Ad, entitlement, authentication, and DRM/storage-resolve routes (`sp://ads/...`,
//! `sp://product-state/...`, `sp://login/...`, `sp://storage-resolve/...`) are explicitly
//! rejected and never emulated.

use serde::Serialize;

const B62: &[u8; 62] = b"0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct SpRoute {
    pub kind: &'static str,
    pub https_url: String,
    pub id: String,
}

/// Converts a 32-character hexadecimal Spotify GID into a 22-character base62 ID.
pub fn hex_gid_to_base62(hex: &str) -> Option<String> {
    let clean = hex.trim();
    if clean.len() != 32 || !clean.chars().all(|c| c.is_ascii_hexdigit()) {
        return None;
    }
    let mut n = u128::from_str_radix(clean, 16).ok()?;
    let mut chars = Vec::with_capacity(22);
    while n > 0 {
        chars.push(B62[(n % 62) as usize] as char);
        n /= 62;
    }
    while chars.len() < 22 {
        chars.push('0');
    }
    chars.reverse();
    Some(chars.into_iter().collect())
}

fn is_base62_id(s: &str) -> bool {
    !s.is_empty() && s.len() <= 32 && s.chars().all(|c| c.is_ascii_alphanumeric())
}

fn extract_uri_id(segment: &str, expected_type: &str) -> Option<String> {
    let parts: Vec<&str> = segment.split(':').collect();
    // Handles `spotify:playlist:<id>` and legacy `spotify:user:<user>:playlist:<id>`
    if parts.len() == 3 && parts[0] == "spotify" && parts[1] == expected_type && is_base62_id(parts[2]) {
        return Some(parts[2].to_string());
    }
    if expected_type == "playlist"
        && parts.len() == 5
        && parts[0] == "spotify"
        && parts[1] == "user"
        && parts[3] == "playlist"
        && is_base62_id(parts[4])
    {
        return Some(parts[4].to_string());
    }
    if is_base62_id(segment) {
        return Some(segment.to_string());
    }
    None
}

/// Translates a legitimate non-ad `sp://` Cosmos URI into its official HTTPS Web API target.
/// Returns `None` for any disallowed (ads, product-state, login, storage) or unknown route.
pub fn translate_sp_uri(raw: &str) -> Option<SpRoute> {
    let rest = raw.trim().strip_prefix("sp://")?;
    let path_only = rest.split('?').next().unwrap_or(rest).trim_end_matches('/');
    let segs: Vec<&str> = path_only.split('/').filter(|s| !s.is_empty()).collect();
    if segs.is_empty() {
        return None;
    }

    // Hard blocklist for ad/entitlement/auth/DRM routes.
    match segs[0].to_ascii_lowercase().as_str() {
        "ads" | "product-state" | "login" | "storage-resolve" | "audio-license" => return None,
        _ => {}
    }

    match segs.as_slice() {
        // sp://player/v2/main
        ["player", "v2", "main"] | ["player", "v1", "main"] => Some(SpRoute {
            kind: "player_state",
            https_url: String::new(),
            id: String::new(),
        }),

        // sp://core-playlist/v1/rootlist
        ["core-playlist", "v1", "rootlist", ..] => Some(SpRoute {
            kind: "rootlist",
            https_url: "https://api.spotify.com/v1/me/playlists?limit=50".to_string(),
            id: String::new(),
        }),

        // sp://core-playlist/v1/playlist/spotify:playlist:<id>[/rows]
        ["core-playlist", "v1", "playlist", uri, ..] => {
            let id = extract_uri_id(uri, "playlist")?;
            Some(SpRoute {
                kind: "playlist",
                https_url: format!("https://api.spotify.com/v1/playlists/{id}"),
                id,
            })
        }

        // sp://core-collection/unstable/@/list/tracks/all (or v1/tracks)
        ["core-collection", ..] if path_only.contains("/tracks") => Some(SpRoute {
            kind: "collection_tracks",
            https_url: "https://api.spotify.com/v1/me/tracks?limit=50".to_string(),
            id: String::new(),
        }),
        ["core-collection", ..] if path_only.contains("/albums") => Some(SpRoute {
            kind: "collection_albums",
            https_url: "https://api.spotify.com/v1/me/albums?limit=50".to_string(),
            id: String::new(),
        }),

        // sp://core-album/v1/album/spotify:album:<id>
        ["core-album", _, "album", uri, ..] => {
            let id = extract_uri_id(uri, "album")?;
            Some(SpRoute {
                kind: "album",
                https_url: format!("https://api.spotify.com/v1/albums/{id}"),
                id,
            })
        }

        // sp://core-artist/v1/artist/spotify:artist:<id>
        ["core-artist", _, "artist", uri, ..] => {
            let id = extract_uri_id(uri, "artist")?;
            Some(SpRoute {
                kind: "artist",
                https_url: format!("https://api.spotify.com/v1/artists/{id}"),
                id,
            })
        }

        // sp://core-track/v1/track/spotify:track:<id>
        ["core-track", _, "track", uri, ..] => {
            let id = extract_uri_id(uri, "track")?;
            Some(SpRoute {
                kind: "track",
                https_url: format!("https://api.spotify.com/v1/tracks/{id}"),
                id,
            })
        }

        // sp://core-show/v1/show/spotify:show:<id>
        ["core-show", _, "show", uri, ..] => {
            let id = extract_uri_id(uri, "show")?;
            Some(SpRoute {
                kind: "show",
                https_url: format!("https://api.spotify.com/v1/shows/{id}"),
                id,
            })
        }

        // sp://core-episode/v1/episode/spotify:episode:<id>
        ["core-episode", _, "episode", uri, ..] => {
            let id = extract_uri_id(uri, "episode")?;
            Some(SpRoute {
                kind: "episode",
                https_url: format!("https://api.spotify.com/v1/episodes/{id}"),
                id,
            })
        }

        // sp://metadata/v1/<entity>/<hex32_or_base62>
        ["metadata", _, entity, raw_id] => {
            let id = if raw_id.len() == 32 && raw_id.chars().all(|c| c.is_ascii_hexdigit()) {
                hex_gid_to_base62(raw_id)?
            } else if is_base62_id(raw_id) {
                (*raw_id).to_string()
            } else {
                return None;
            };
            let (kind, plural) = match *entity {
                "track" => ("track", "tracks"),
                "album" => ("album", "albums"),
                "artist" => ("artist", "artists"),
                "show" => ("show", "shows"),
                "episode" => ("episode", "episodes"),
                _ => return None,
            };
            Some(SpRoute {
                kind,
                https_url: format!("https://api.spotify.com/v1/{plural}/{id}"),
                id,
            })
        }

        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn translates_legitimate_playlist_and_library_routes() {
        let pl = translate_sp_uri("sp://core-playlist/v1/playlist/spotify:playlist:37i9dQZF1DXcBWIGoYBM5M/rows?policy=list").unwrap();
        assert_eq!(pl.kind, "playlist");
        assert_eq!(pl.https_url, "https://api.spotify.com/v1/playlists/37i9dQZF1DXcBWIGoYBM5M");

        let legacy = translate_sp_uri("sp://core-playlist/v1/playlist/spotify:user:spotify:playlist:37i9dQZF1DXcBWIGoYBM5M").unwrap();
        assert_eq!(legacy.id, "37i9dQZF1DXcBWIGoYBM5M");

        let root = translate_sp_uri("sp://core-playlist/v1/rootlist").unwrap();
        assert_eq!(root.kind, "rootlist");
        assert!(root.https_url.starts_with("https://api.spotify.com/v1/me/playlists"));

        let col = translate_sp_uri("sp://core-collection/unstable/@/list/tracks/all").unwrap();
        assert_eq!(col.kind, "collection_tracks");
        assert!(col.https_url.starts_with("https://api.spotify.com/v1/me/tracks"));

        let player = translate_sp_uri("sp://player/v2/main").unwrap();
        assert_eq!(player.kind, "player_state");
    }

    #[test]
    fn translates_hex_gid_metadata_routes() {
        // 32-hex GID -> 22-char base62 ID
        let b62 = hex_gid_to_base62("0000000000000000000000000000003e").unwrap();
        assert_eq!(b62, "0000000000000000000010");
        let meta = translate_sp_uri("sp://metadata/v1/track/0000000000000000000000000000003e").unwrap();
        assert_eq!(meta.kind, "track");
        assert_eq!(meta.https_url, "https://api.spotify.com/v1/tracks/0000000000000000000010");
    }

    #[test]
    fn strictly_rejects_ad_and_entitlement_routes() {
        assert!(translate_sp_uri("sp://ads/v1/testing/slot").is_none());
        assert!(translate_sp_uri("sp://ads/v2/config").is_none());
        assert!(translate_sp_uri("sp://product-state/v1/values").is_none());
        assert!(translate_sp_uri("sp://storage-resolve/v2/files/audio/interactive/abc").is_none());
        assert!(translate_sp_uri("sp://login/v1/token").is_none());
    }
}
