//! Desktop Spicetify themes target class names that only exist in the patched Windows client.
//! This rewrites the well-known ones to the stable `data-testid` hooks of the same UI on the web.

const MAP: &[(&str, &str)] = &[
    ("Root__top-container", "div:has(> [data-testid=\"global-nav-bar\"])"),
    ("Root__main-view", "#main-view"),
    ("Root__nav-bar", "#Desktop_LeftSidebar_Id"),
    ("Root__now-playing-bar", "[data-testid=\"now-playing-bar\"]"),
    ("Root__right-sidebar", "#main-view + div"),
    ("Root__globalNav", "[data-testid=\"global-nav-bar\"]"),
    ("main-topBar-container", "[data-testid=\"topbar-content\"]"),
    ("main-nowPlayingBar-container", "[data-testid=\"now-playing-bar\"]"),
    ("main-nowPlayingBar-nowPlayingBar", "[data-testid=\"now-playing-bar\"] > div:first-child"),
    ("main-nowPlayingWidget-nowPlaying", "[data-testid=\"now-playing-widget\"]"),
    ("main-nowPlayingWidget-coverArt", "[data-testid=\"cover-art-button\"]"),
    ("main-trackInfo-name", "[data-testid=\"context-item-link\"]"),
    ("main-trackInfo-artists", "[data-testid=\"context-item-info-artist\"]"),
    ("main-playPauseButton-button", "[data-testid=\"control-button-playpause\"]"),
    ("main-skipBackButton-button", "[data-testid=\"control-button-skip-back\"]"),
    ("main-skipForwardButton-button", "[data-testid=\"control-button-skip-forward\"]"),
    ("main-repeatButton-button", "[data-testid=\"control-button-repeat\"]"),
    ("main-playButton-PlayButton", "[data-testid=\"play-button\"]"),
    ("player-controls", "[data-testid=\"player-controls\"]"),
    ("playback-bar", "[data-testid=\"playback-progressbar\"]"),
    ("playback-progressbar", "[data-testid=\"playback-progressbar\"]"),
    ("progress-bar", "[data-testid=\"progress-bar\"]"),
    ("x-progressBar-progressBarBg", "[data-testid=\"progress-bar-background\"]"),
    ("main-trackList-trackListRow", "[data-testid=\"tracklist-row\"]"),
    ("main-trackList-trackList", "[data-testid=\"track-list\"]"),
    ("main-trackList-rowTitle", "[data-testid=\"internal-track-link\"]"),
    ("main-trackList-selected", "[data-testid=\"tracklist-row\"][aria-selected=\"true\"]"),
    ("main-entityHeader-title", "[data-testid=\"entityTitle\"]"),
    ("main-entityHeader-headerText", "div:has(> [data-testid=\"entityTitle\"])"),
    ("main-actionBar-ActionBarRow", "[data-testid=\"action-bar-row\"]"),
    ("main-actionBar-ActionBar", "[data-testid=\"action-bar\"]"),
    ("main-card-card", "[data-encore-id=\"card\"]"),
    ("main-cardImage-image", "[data-testid=\"card-image\"]"),
    ("main-image-image", "[data-testid=\"cover-art-image\"]"),
    ("main-home-home", "[data-testid=\"home-page\"]"),
    ("main-contextMenu-menu", "[data-testid=\"context-menu\"]"),
    ("main-contextMenu-menuItemButton", "[role=\"menuitem\"]"),
    ("main-userWidget-box", "[data-testid=\"user-widget-link\"]"),
    ("lyrics-lyricsContent-lyric", "[data-testid=\"lyrics-line\"]"),
];

fn is_ident(b: u8) -> bool {
    b.is_ascii_alphanumeric() || b == b'_' || b == b'-'
}

/// Rewrites known class selectors outside comments, strings and `url(...)`.
pub fn translate(css: &str) -> String {
    let b = css.as_bytes();
    let mut out = String::with_capacity(css.len() + css.len() / 8);
    let (mut i, mut from) = (0usize, 0usize);
    while i < b.len() {
        match b[i] {
            b'/' if b.get(i + 1) == Some(&b'*') => {
                i = css[i + 2..].find("*/").map_or(b.len(), |e| i + e + 4);
            }
            q @ (b'"' | b'\'') => {
                i += 1;
                while i < b.len() && b[i] != q {
                    i += if b[i] == b'\\' { 2 } else { 1 };
                }
                i += 1;
            }
            b'u' if b[i..].starts_with(b"url(") => {
                let quoted = matches!(b.get(i + 4), Some(b'"' | b'\''));
                i += 4;
                while !quoted && i < b.len() && b[i] != b')' {
                    i += 1;
                }
            }
            b'.' if b.get(i + 1).is_some_and(|c| c.is_ascii_alphabetic()) => {
                let start = i + 1;
                let mut end = start;
                while end < b.len() && is_ident(b[end]) {
                    end += 1;
                }
                if let Some((_, sel)) = MAP.iter().find(|(name, _)| *name == &css[start..end]) {
                    out.push_str(&css[from..i]);
                    out.push_str(":is(");
                    out.push_str(sel);
                    out.push(')');
                    from = end;
                }
                i = end;
            }
            _ => i += 1,
        }
    }
    out.push_str(&css[from..]);
    out
}

fn import_end(tail: &str) -> Option<usize> {
    let mut quote: Option<char> = None;
    let mut parens = 0i32;
    for (i, c) in tail.char_indices() {
        if let Some(q) = quote {
            if c == q {
                quote = None;
            }
            continue;
        }
        match c {
            '"' | '\'' => quote = Some(c),
            '(' => parens += 1,
            ')' => parens -= 1,
            ';' if parens <= 0 => return Some(i + 1),
            _ => {}
        }
    }
    None
}

/// `@import` is only valid before any other rule, so theme imports are moved to the top.
/// Returns `(imports, remaining rules)`.
pub fn hoist_imports(css: &str) -> (String, String) {
    let mut imports = String::new();
    let mut rest = String::with_capacity(css.len());
    let mut left = css;
    while let Some(at) = left.find("@import") {
        rest.push_str(&left[..at]);
        let tail = &left[at..];
        // An unterminated import would swallow every later rule: drop just the keyword.
        let end = import_end(tail).unwrap_or("@import".len());
        if tail[..end].ends_with(';') {
            imports.push_str(&tail[..end]);
            imports.push('\n');
        }
        left = &tail[end..];
    }
    rest.push_str(left);
    (imports, rest)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn maps_known_classes_only() {
        let out = translate(
            ".main-trackList-trackListRow:hover, .foo { transition: .5s } /* .Root__main-view */ a{content:\".Root__main-view\"}",
        );
        assert!(out.starts_with(":is([data-testid=\"tracklist-row\"]):hover, .foo"));
        assert!(out.contains("/* .Root__main-view */"));
        assert!(out.contains("content:\".Root__main-view\""));
        assert!(out.contains("transition: .5s"));
    }

    #[test]
    fn needs_whole_names_and_survives_broken_css() {
        assert_eq!(translate(".progress-bar__slider{}"), ".progress-bar__slider{}");
        for s in ["/* open", "a{content:\"x", "url(", ".", "é.Root__main-view", "'\\", "'\\é", "/*/"] {
            translate(s);
        }
    }

    #[test]
    fn hoists_imports_with_semicolons_inside_urls() {
        let (i, r) = hoist_imports("a{}\n@import url('https://f.co/css2?family=A;b');\nb{}");
        assert!(i.contains("family=A;b');"));
        assert!(!r.contains("@import") && r.contains("a{}") && r.contains("b{}"));
        assert!(hoist_imports("@import \"x\nb{}").0.is_empty());
    }
}
