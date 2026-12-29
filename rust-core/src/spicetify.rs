use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

pub const DEFAULT_GITHUB_REPO: &str = "MiguelPerezDeBanos/Rustify-Vanced";

/// One `[section]` of a theme's color.ini, with every colour key it declares.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct SpicetifyScheme {
    pub name: String,
    pub colors: BTreeMap<String, String>,
}

/// A community CSS snippet installed from the Marketplace.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct InstalledSnippet {
    pub title: String,
    pub code: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct SpicetifyTheme {
    pub id: String,
    pub name: String,
    pub author: String,
    pub tagline: String,
    pub main_hex: String,
    pub sidebar_hex: String,
    pub card_hex: String,
    pub accent_hex: String,
    pub text_hex: String,
    pub subtext_hex: String,
    pub extra_css: String,
    pub schemes: Vec<SpicetifyScheme>,
    pub scheme: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SpicetifyExtension {
    pub id: String,
    pub name: String,
    pub description: String,
    pub author: String,
    pub source_url: String,
    pub code: String,
    pub enabled: bool,
    pub builtin: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct SpicetifySnippets {
    pub mobile_adapter: bool,
    pub hide_right_sidebar: bool,
    pub hide_upsell_banners: bool,
    pub rounded_covers: bool,
    pub neon_progress_bar: bool,
    pub compact_track_rows: bool,
    pub smooth_cover_glow: bool,
    pub floating_mini_player: bool,
    pub ambient_player_bg: bool,
    pub animated_cover_zoom: bool,
    pub clean_mobile_tracklists: bool,
    pub glassmorphism: bool,
    pub compact_bottom_nav: bool,
    pub hide_podcast_shelves: bool,
    pub performance_mode: bool,
}

impl Default for SpicetifySnippets {
    fn default() -> Self {
        Self {
            mobile_adapter: true,
            hide_right_sidebar: true,
            hide_upsell_banners: true,
            rounded_covers: true,
            neon_progress_bar: true,
            compact_track_rows: false,
            smooth_cover_glow: true,
            floating_mini_player: true,
            ambient_player_bg: true,
            animated_cover_zoom: true,
            clean_mobile_tracklists: true,
            glassmorphism: false,
            compact_bottom_nav: false,
            hide_podcast_shelves: false,
            performance_mode: true,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct SpicetifyDesktopConfig {
    pub theme_id: String,
    pub custom_accent_hex: String,
    pub custom_main_hex: String,
    pub custom_card_hex: String,
    pub custom_sidebar_hex: String,
    pub font_family: String,
    pub border_radius: u8,
    pub ui_scale: f32,
    pub desktop_mode: bool,
    pub background_audio: bool,
    pub playback_speed: f32,
    pub preserves_pitch: bool,
    pub keep_screen_on_lyrics: bool,
    pub safe_mode: bool,
    pub eq_enabled: bool,
    pub eq_preset: String,
    pub bass_boost: u16,
    pub snippets: SpicetifySnippets,
    pub custom_themes: Vec<SpicetifyTheme>,
    pub extensions: Vec<SpicetifyExtension>,
    pub custom_css: String,
    pub custom_js: String,
    pub installed_snippets: Vec<InstalledSnippet>,
    pub github_repo: String,
    pub github_token: String,
    pub auto_check_updates: bool,
}

impl Default for SpicetifyDesktopConfig {
    fn default() -> Self {
        Self {
            theme_id: "catppuccin_mocha".into(),
            custom_accent_hex: String::new(),
            custom_main_hex: String::new(),
            custom_card_hex: String::new(),
            custom_sidebar_hex: String::new(),
            font_family: "system".into(),
            border_radius: 12,
            ui_scale: 1.0,
            desktop_mode: true,
            background_audio: true,
            playback_speed: 1.0,
            preserves_pitch: true,
            keep_screen_on_lyrics: true,
            safe_mode: false,
            eq_enabled: false,
            eq_preset: "Flat".into(),
            bass_boost: 0,
            snippets: SpicetifySnippets::default(),
            custom_themes: Vec::new(),
            extensions: builtin_extensions(),
            custom_css: String::new(),
            custom_js: String::new(),
            installed_snippets: Vec::new(),
            github_repo: DEFAULT_GITHUB_REPO.into(),
            github_token: String::new(),
            auto_check_updates: true,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct SpicetifyBundlePayload {
    pub theme_id: String,
    pub speed: f32,
    pub preserves_pitch: bool,
    pub keep_screen_on_lyrics: bool,
    pub main_hex: String,
    pub sidebar_hex: String,
    pub card_hex: String,
    pub accent_hex: String,
    pub css: String,
    pub enabled_ext_ids: Vec<String>,
    pub snippets: SpicetifySnippets,
    pub extensions: Vec<SpicetifyExtension>,
    pub custom_js: String,
}

pub fn builtin_themes() -> Vec<SpicetifyTheme> {
    vec![
        SpicetifyTheme {
            id: "spotify_classic".into(),
            name: "Verde clásico".into(),
            author: "Spicetify".into(),
            tagline: "Oscuro original + verde Spotify".into(),
            main_hex: "#121212".into(),
            sidebar_hex: "#000000".into(),
            card_hex: "#181818".into(),
            accent_hex: "#1DB954".into(),
            text_hex: "#FFFFFF".into(),
            subtext_hex: "#B3B3B3".into(),
            extra_css: String::new(),
            ..Default::default()
        },
        SpicetifyTheme {
            id: "catppuccin_mocha".into(),
            name: "Catppuccin Mocha".into(),
            author: "catppuccin/spicetify".into(),
            tagline: "Pastel oscuro icónico de Marketplace".into(),
            main_hex: "#1E1E2E".into(),
            sidebar_hex: "#11111B".into(),
            card_hex: "#26263A".into(),
            accent_hex: "#CBA6F7".into(),
            text_hex: "#CDD6F4".into(),
            subtext_hex: "#A6ADC8".into(),
            extra_css: String::new(),
            ..Default::default()
        },
        SpicetifyTheme {
            id: "bloom_fluent".into(),
            name: "Bloom Glass".into(),
            author: "nimsandu/spicetify-bloom".into(),
            tagline: "Estilo Fluent / cristal translúcido".into(),
            main_hex: "#141722".into(),
            sidebar_hex: "#0D0F17".into(),
            card_hex: "#1F2436".into(),
            accent_hex: "#60CDFF".into(),
            text_hex: "#F4F6FA".into(),
            subtext_hex: "#9EA8C2".into(),
            extra_css: "#sb-nav, [data-testid=\"now-playing-bar\"] { backdrop-filter: blur(20px) saturate(1.4) !important; background: rgba(13,15,23,0.84) !important; }".into(),
            ..Default::default()
        },
        SpicetifyTheme {
            id: "comfy".into(),
            name: "Comfy Dark".into(),
            author: "Comfy-Themes/Spicetify".into(),
            tagline: "Azul marino suave con acento índigo".into(),
            main_hex: "#151924".into(),
            sidebar_hex: "#10131C".into(),
            card_hex: "#1E2434".into(),
            accent_hex: "#7C9CFF".into(),
            text_hex: "#ECEFF8".into(),
            subtext_hex: "#95A0BA".into(),
            extra_css: String::new(),
            ..Default::default()
        },
        SpicetifyTheme {
            id: "dribbblish".into(),
            name: "Dribbblish".into(),
            author: "spicetify-themes".into(),
            tagline: "Tarjetas suaves y acento coral cálido".into(),
            main_hex: "#17171D".into(),
            sidebar_hex: "#101015".into(),
            card_hex: "#22222B".into(),
            accent_hex: "#F28B82".into(),
            text_hex: "#F1F3F4".into(),
            subtext_hex: "#9AA0A6".into(),
            extra_css: String::new(),
            ..Default::default()
        },
        SpicetifyTheme {
            id: "sleek_coral".into(),
            name: "Sleek Crimson".into(),
            author: "spicetify-themes".into(),
            tagline: "Negro grafito y rojo cereza vibrante".into(),
            main_hex: "#141216".into(),
            sidebar_hex: "#0C0A0E".into(),
            card_hex: "#211B24".into(),
            accent_hex: "#FF4D6D".into(),
            text_hex: "#FFF5F7".into(),
            subtext_hex: "#B9A7B0".into(),
            extra_css: String::new(),
            ..Default::default()
        },
        SpicetifyTheme {
            id: "starry_night".into(),
            name: "StarryNight".into(),
            author: "spicetify-themes".into(),
            tagline: "Azul profundo galáctico y dorado".into(),
            main_hex: "#0E1324".into(),
            sidebar_hex: "#080B16".into(),
            card_hex: "#17203A".into(),
            accent_hex: "#FACC15".into(),
            text_hex: "#F8FAFC".into(),
            subtext_hex: "#94A3B8".into(),
            extra_css: String::new(),
            ..Default::default()
        },
        SpicetifyTheme {
            id: "amoled_pitch".into(),
            name: "AMOLED Pitch".into(),
            author: "Spicetify Mobile".into(),
            tagline: "Negro puro 0% brillo + verde neón".into(),
            main_hex: "#000000".into(),
            sidebar_hex: "#000000".into(),
            card_hex: "#0E0E0E".into(),
            accent_hex: "#00E676".into(),
            text_hex: "#FFFFFF".into(),
            subtext_hex: "#9E9E9E".into(),
            extra_css: String::new(),
            ..Default::default()
        },
        SpicetifyTheme {
            id: "dracula".into(),
            name: "Dracula".into(),
            author: "dracula/spicetify".into(),
            tagline: "Púrpura vampírico clásico".into(),
            main_hex: "#282A36".into(),
            sidebar_hex: "#1E1F29".into(),
            card_hex: "#343746".into(),
            accent_hex: "#BD93F9".into(),
            text_hex: "#F8F8F2".into(),
            subtext_hex: "#9FA8DA".into(),
            extra_css: String::new(),
            ..Default::default()
        },
        SpicetifyTheme {
            id: "nord".into(),
            name: "Nord Frost".into(),
            author: "spicetify-themes".into(),
            tagline: "Ártico limpio y minimalista".into(),
            main_hex: "#2E3440".into(),
            sidebar_hex: "#242933".into(),
            card_hex: "#3B4252".into(),
            accent_hex: "#88C0D0".into(),
            text_hex: "#ECEFF4".into(),
            subtext_hex: "#D8DEE9".into(),
            extra_css: String::new(),
            ..Default::default()
        },
        SpicetifyTheme {
            id: "rose_pine".into(),
            name: "Rosé Pine".into(),
            author: "rose-pine/spicetify".into(),
            tagline: "Elegancia nocturna en rosa y pino".into(),
            main_hex: "#191724".into(),
            sidebar_hex: "#12101B".into(),
            card_hex: "#26233A".into(),
            accent_hex: "#EBBCBA".into(),
            text_hex: "#E0DEF4".into(),
            subtext_hex: "#908CAA".into(),
            extra_css: String::new(),
            ..Default::default()
        },
        SpicetifyTheme {
            id: "tokyo_night".into(),
            name: "Tokyo Night".into(),
            author: "spicetify-themes".into(),
            tagline: "Neón nocturno azul eléctrico".into(),
            main_hex: "#1A1B26".into(),
            sidebar_hex: "#13141C".into(),
            card_hex: "#24283B".into(),
            accent_hex: "#7AA2F7".into(),
            text_hex: "#C0CAF5".into(),
            subtext_hex: "#787C99".into(),
            extra_css: String::new(),
            ..Default::default()
        },
        SpicetifyTheme {
            id: "everforest".into(),
            name: "Everforest".into(),
            author: "spicetify-themes".into(),
            tagline: "Verde bosque orgánico y relajante".into(),
            main_hex: "#272E33".into(),
            sidebar_hex: "#1E2326".into(),
            card_hex: "#323C41".into(),
            accent_hex: "#A7C080".into(),
            text_hex: "#D3C6AA".into(),
            subtext_hex: "#9DA9A0".into(),
            extra_css: String::new(),
            ..Default::default()
        },
        SpicetifyTheme {
            id: "gruvbox".into(),
            name: "Gruvbox Warm".into(),
            author: "spicetify-themes".into(),
            tagline: "Retro cálido ámbar y carbón".into(),
            main_hex: "#1D2021".into(),
            sidebar_hex: "#141617".into(),
            card_hex: "#282828".into(),
            accent_hex: "#FABD2F".into(),
            text_hex: "#FBF1C7".into(),
            subtext_hex: "#BDAE93".into(),
            extra_css: String::new(),
            ..Default::default()
        },
        SpicetifyTheme {
            id: "cyberpunk_neon".into(),
            name: "Neón cian".into(),
            author: "Spicetify Community".into(),
            tagline: "Cian eléctrico y magenta neón".into(),
            main_hex: "#0B0D17".into(),
            sidebar_hex: "#06070D".into(),
            card_hex: "#15192B".into(),
            accent_hex: "#00F5D4".into(),
            text_hex: "#F1FAFF".into(),
            subtext_hex: "#93A3C2".into(),
            extra_css: "#sb-nav { border-top: 1px solid rgba(0,245,212,0.28) !important; }".into(),
            ..Default::default()
        },
        SpicetifyTheme {
            id: "text_terminal".into(),
            name: "Text Terminal".into(),
            author: "spicetify-themes".into(),
            tagline: "Minimalista monoespaciado tipo CLI".into(),
            main_hex: "#0A0A0A".into(),
            sidebar_hex: "#050505".into(),
            card_hex: "#141414".into(),
            accent_hex: "#22C55E".into(),
            text_hex: "#E5E7EB".into(),
            subtext_hex: "#9CA3AF".into(),
            extra_css: "body, button, input { font-family: ui-monospace, 'Cascadia Mono', monospace !important; }".into(),
            ..Default::default()
        },
    ]
}

pub fn builtin_extensions() -> Vec<SpicetifyExtension> {
    vec![
        SpicetifyExtension {
            id: "ext_song_toast".into(),
            name: "Aviso al cambiar de canción".into(),
            description: "Muestra un momento el título y el artista".into(),
            author: "Spicetify Built-in".into(),
            source_url: String::new(),
            enabled: true,
            builtin: true,
            code: r#"
(function() {
  if (window.__sp_toast_ext) return;
  window.__sp_toast_ext = true;
  if (window.Spicetify && Spicetify.Player) {
    Spicetify.Player.addEventListener('songchange', function(meta) {
      if (!Spicetify.isExtensionEnabled('ext_song_toast')) return;
      if (meta && meta.title) {
        Spicetify.showNotification('♪ ' + meta.title + (meta.artist ? ' — ' + meta.artist : ''), false, 2400);
      }
    });
  }
})();
"#.into(),
        },
        SpicetifyExtension {
            id: "ext_playback_speed".into(),
            name: "Velocidad y tono".into(),
            description: "De 0,5x a 2x, con o sin cambio de tono".into(),
            author: "Spicetify Built-in".into(),
            source_url: String::new(),
            enabled: true,
            builtin: true,
            code: r#"
(function() {
  if (window.__sp_speed_ext) return;
  window.__sp_speed_ext = true;
  function apply() {
    var on = Spicetify.isExtensionEnabled('ext_playback_speed');
    Spicetify._applyRate(on ? (Spicetify.Config.playback_speed || 1.0) : 1.0, !on || Spicetify.Config.preserves_pitch !== false);
  }
  Spicetify._onBundle(apply);
  apply();
})();
"#.into(),
        },
        SpicetifyExtension {
            id: "ext_sleep_timer_api".into(),
            name: "Temporizador".into(),
            description: "Para la música tras unos minutos o al acabar la canción".into(),
            author: "Spicetify Built-in".into(),
            source_url: String::new(),
            enabled: true,
            builtin: true,
            code: r#"
(function() {
  if (window.__sp_sleep_ext) return;
  window.__sp_sleep_ext = true;
  var endAt = 0;
  var endOfTrack = false;
  var trackAtSet = '';
  function notifyUi() {
    var rem = endAt ? Math.max(0, endAt - Date.now()) : 0;
    window.postMessage({ sb: 'sb1', sleepState: { endAt: endAt, remainingMs: rem, endOfTrack: endOfTrack } }, '*');
  }
  if (window.Spicetify) {
    Spicetify.SleepTimer = {
      start: function(mins) {
        endOfTrack = false;
        if (!mins || mins <= 0) {
          endAt = 0;
          Spicetify.showNotification('Temporizador cancelado');
        } else {
          endAt = Date.now() + mins * 60000;
          Spicetify.showNotification('Temporizador: ' + mins + ' min');
        }
        notifyUi();
      },
      stopAtTrackEnd: function() {
        endAt = 0;
        endOfTrack = true;
        var st = Spicetify.Player && Spicetify.Player.data;
        trackAtSet = (st && st.item && st.item.uri) || '';
        Spicetify.showNotification('Se pausará al terminar esta canción');
        notifyUi();
      },
      clear: function() {
        endAt = 0;
        endOfTrack = false;
        Spicetify.showNotification('Temporizador desactivado');
        notifyUi();
      },
      getState: function() {
        return { endAt: endAt, remainingMs: endAt ? Math.max(0, endAt - Date.now()) : 0, endOfTrack: endOfTrack };
      }
    };
    Spicetify.Player.addEventListener('songchange', function(meta) {
      if (endOfTrack && meta && meta.item && meta.item.uri && trackAtSet && meta.item.uri !== trackAtSet) {
        endOfTrack = false;
        Spicetify.Player.pause();
        Spicetify.showNotification('Pausado al terminar la canción');
        notifyUi();
      }
    });
    setInterval(function() {
      if (endAt && Date.now() >= endAt) {
        endAt = 0;
        Spicetify.Player.pause();
        Spicetify.showNotification('Temporizador finalizado');
        notifyUi();
      } else if (endAt || endOfTrack) {
        notifyUi();
      }
    }, 1000);
  }
})();
"#.into(),
        },
        SpicetifyExtension {
            id: "ext_ab_loop".into(),
            name: "Bucle A-B".into(),
            description: "Repite solo el tramo que marques".into(),
            author: "Spicetify Built-in".into(),
            source_url: String::new(),
            enabled: true,
            builtin: true,
            code: r#"
(function() {
  if (window.__sp_ab_ext) return;
  window.__sp_ab_ext = true;
  var a = null, b = null, trackId = '';
  function publish() {
    window.postMessage({ sb: 'sb1', abState: { a: a, b: b } }, '*');
  }
  if (window.Spicetify) {
    Spicetify.ABLoop = {
      cycle: function() {
        var pos = Spicetify.Player.getProgress();
        if (a === null) {
          a = pos; b = null;
          Spicetify.showNotification('Bucle A fijado en ' + Spicetify.Player.formatTime(a));
        } else if (b === null) {
          if (pos > a + 1000) {
            b = pos;
            Spicetify.showNotification('Bucle A-B activo: ' + Spicetify.Player.formatTime(a) + ' → ' + Spicetify.Player.formatTime(b));
          } else {
            a = null; b = null;
            Spicetify.showNotification('Bucle A-B cancelado');
          }
        } else {
          a = null; b = null;
          Spicetify.showNotification('Bucle A-B desactivado');
        }
        publish();
      },
      clear: function() { a = null; b = null; publish(); }
    };
    Spicetify.Player.addEventListener('songchange', function(meta) {
      if (meta && meta.id !== trackId) {
        trackId = meta.id;
        if (a !== null || b !== null) { a = null; b = null; publish(); }
      }
    });
    setInterval(function() {
      if (!Spicetify.isExtensionEnabled('ext_ab_loop')) {
        if (a !== null || b !== null) { a = null; b = null; publish(); }
        return;
      }
      if (a !== null && b !== null && Spicetify.Player.isPlaying()) {
        var pos = Spicetify.Player.getProgress();
        if (pos >= b) Spicetify.Player.seek(a);
      }
    }, 250);
  }
})();
"#.into(),
        },
        SpicetifyExtension {
            id: "ext_gestures_pro".into(),
            name: "Gestos en la carátula".into(),
            description: "Desliza para cambiar de canción, toca dos veces para saltar 10 segundos".into(),
            author: "Spicetify Built-in".into(),
            source_url: String::new(),
            enabled: true,
            builtin: true,
            code: r#"
(function() {
  if (window.__sp_gestures_ext) return;
  window.__sp_gestures_ext = true;
  if (window.Spicetify) Spicetify.GesturesPro = { active: true };
})();
"#.into(),
        },
        SpicetifyExtension {
            id: "ext_chameleon_accent".into(),
            name: "Acento según la carátula".into(),
            description: "El color de acento cambia con cada canción".into(),
            author: "Spicetify Built-in".into(),
            source_url: String::new(),
            enabled: false,
            builtin: true,
            code: r#"
(function() {
  if (window.__sp_chameleon_ext) return;
  window.__sp_chameleon_ext = true;
  var lastSrc = '';
  function clearOverride() {
    var root = document.documentElement;
    ['--spice-accent','--spice-button','--spice-button-active','--essential-bright-accent','--essential-positive','--text-bright-accent','--spice-rgb-accent'].forEach(function(k) {
      root.style.removeProperty(k);
    });
    lastSrc = '';
  }
  function sampleCover(url) {
    if (!url || url === lastSrc) return;
    lastSrc = url;
    var img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = function() {
      try {
        if (!Spicetify.isExtensionEnabled('ext_chameleon_accent')) return;
        var c = document.createElement('canvas');
        c.width = 24; c.height = 24;
        var ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0, 24, 24);
        var data = ctx.getImageData(0, 0, 24, 24).data;
        var bestR = 29, bestG = 185, bestB = 84, bestScore = -1;
        for (var i = 0; i < data.length; i += 4) {
          var r = data[i], g = data[i + 1], b = data[i + 2];
          var max = Math.max(r, g, b), min = Math.min(r, g, b);
          var sat = max === 0 ? 0 : (max - min) / max;
          var lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
          if (lum < 0.22 || lum > 0.92) continue;
          var score = sat * 2.2 + (0.6 - Math.abs(lum - 0.58));
          if (score > bestScore) { bestScore = score; bestR = r; bestG = g; bestB = b; }
        }
        var hex = '#' + [bestR, bestG, bestB].map(function(v) { return v.toString(16).padStart(2, '0'); }).join('');
        var rgb = bestR + ', ' + bestG + ', ' + bestB;
        var root = document.documentElement;
        root.style.setProperty('--spice-accent', hex);
        root.style.setProperty('--spice-button', hex);
        root.style.setProperty('--spice-button-active', hex);
        root.style.setProperty('--essential-bright-accent', hex);
        root.style.setProperty('--essential-positive', hex);
        root.style.setProperty('--text-bright-accent', hex);
        root.style.setProperty('--spice-rgb-accent', rgb);
      } catch (_) {}
    };
    img.src = url;
  }
  function apply() {
    if (!Spicetify.isExtensionEnabled('ext_chameleon_accent')) {
      if (lastSrc) clearOverride();
      return;
    }
    sampleCover(Spicetify._coverUrl('small'));
  }
  Spicetify._onBundle(apply);
  Spicetify.Player.addEventListener('songchange', apply);
  apply();
})();
"#.into(),
        },
        SpicetifyExtension {
            id: "ext_vinyl_cover".into(),
            name: "Carátula de vinilo".into(),
            description: "La carátula gira como un disco mientras suena".into(),
            author: "Spicetify Built-in".into(),
            source_url: String::new(),
            enabled: false,
            builtin: true,
            code: r#"
(function() {
  if (window.__sp_vinyl_ext) return;
  window.__sp_vinyl_ext = true;
  function apply() {
    if (document.body) document.body.classList.toggle('sb-vinyl', Spicetify.isExtensionEnabled('ext_vinyl_cover'));
  }
  Spicetify._onBundle(apply);
  apply();
})();
"#.into(),
        },
        SpicetifyExtension {
            id: "ext_session_stats".into(),
            name: "Estadísticas de la sesión".into(),
            description: "Canciones y minutos escuchados desde que abriste la app".into(),
            author: "Spicetify Built-in".into(),
            source_url: String::new(),
            enabled: true,
            builtin: true,
            code: r#"
(function() {
  if (window.__sp_stats_ext) return;
  window.__sp_stats_ext = true;
  var stats = { tracks: 0, seconds: 0, lastId: '' };
  if (window.Spicetify) {
    Spicetify.SessionStats = stats;
    Spicetify.Player.addEventListener('songchange', function(meta) {
      if (!Spicetify.isExtensionEnabled('ext_session_stats')) return;
      if (meta && meta.id && meta.id !== stats.lastId) {
        stats.lastId = meta.id;
        stats.tracks += 1;
      }
    });
    setInterval(function() {
      if (Spicetify.isExtensionEnabled('ext_session_stats') && Spicetify.Player.isPlaying()) {
        stats.seconds += 1;
      }
    }, 1000);
  }
})();
"#.into(),
        },
    ]
}

/// Ensures upgraded installs inherit newly added built-in extensions and fresh scripts
/// while preserving user toggles and custom GitHub extensions.
pub fn sync_builtin_extensions(cfg: &mut SpicetifyDesktopConfig) {
    let latest = builtin_extensions();
    for b in latest {
        if let Some(existing) = cfg.extensions.iter_mut().find(|e| e.id == b.id) {
            existing.name = b.name;
            existing.description = b.description;
            existing.author = b.author;
            existing.code = b.code;
            existing.builtin = true;
        } else {
            cfg.extensions.push(b);
        }
    }
}

pub(crate) fn http_agent() -> ureq::Agent {
    ureq::AgentBuilder::new()
        .timeout_connect(Duration::from_secs(10))
        .timeout_read(Duration::from_secs(20))
        .user_agent("RustifyVanced-Mobile/3.3")
        .build()
}

fn normalize_hex(raw: &str) -> Option<String> {
    let clean = raw.trim().trim_start_matches('#');
    if clean.len() == 6 && clean.chars().all(|c| c.is_ascii_hexdigit()) {
        Some(format!("#{}", clean.to_ascii_uppercase()))
    } else if clean.len() == 3 && clean.chars().all(|c| c.is_ascii_hexdigit()) {
        let mut expanded = String::with_capacity(7);
        expanded.push('#');
        for ch in clean.chars() {
            let up = ch.to_ascii_uppercase();
            expanded.push(up);
            expanded.push(up);
        }
        Some(expanded)
    } else {
        None
    }
}

fn hex_rgb(hex: &str) -> Option<[f64; 3]> {
    let h = hex.trim().trim_start_matches('#');
    if h.len() < 6 || !h.is_ascii() {
        return None;
    }
    let channel = |i: usize| u8::from_str_radix(&h[i..i + 2], 16).ok().map(f64::from);
    Some([channel(0)?, channel(2)?, channel(4)?])
}

fn mix_rgb(a: [f64; 3], b: [f64; 3], t: f64) -> [f64; 3] {
    [0, 1, 2].map(|i| a[i] + (b[i] - a[i]) * t)
}

fn contrast_ratio(a: [f64; 3], b: [f64; 3]) -> f64 {
    let luminance = |c: [f64; 3]| {
        let l = c.map(|v| {
            let v = v / 255.0;
            if v <= 0.03928 { v / 12.92 } else { ((v + 0.055) / 1.055).powf(2.4) }
        });
        0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]
    };
    let (x, y) = (luminance(a), luminance(b));
    (x.max(y) + 0.05) / (x.min(y) + 0.05)
}

/// Desktop themes often dim secondary text below what is legible on a phone. Moves it towards the main text colour
/// until it reaches 4.5:1 on every surface, including the raised one the mobile layout derives from them.
fn readable_subtext(subtext: &str, text: &str, surfaces: &[&str]) -> String {
    let (Some(from), Some(to)) = (hex_rgb(subtext), hex_rgb(text)) else {
        return subtext.to_string();
    };
    let raised: Vec<[f64; 3]> = surfaces.iter().filter_map(|s| hex_rgb(s)).map(|s| mix_rgb(s, to, 0.09)).collect();
    for step in 0..=20 {
        let c = mix_rgb(from, to, f64::from(step) / 20.0);
        if raised.iter().all(|s| contrast_ratio(c, *s) >= 4.5) {
            if step == 0 {
                return subtext.to_string();
            }
            return format!("#{:02X}{:02X}{:02X}", c[0].round() as u8, c[1].round() as u8, c[2].round() as u8);
        }
    }
    text.to_string()
}

pub fn hex_to_rgb_csv(hex: &str) -> String {
    let norm = normalize_hex(hex).unwrap_or_else(|| "#1DB954".to_string());
    let h = norm.trim_start_matches('#');
    let r = u8::from_str_radix(&h[0..2], 16).unwrap_or(29);
    let g = u8::from_str_radix(&h[2..4], 16).unwrap_or(185);
    let b = u8::from_str_radix(&h[4..6], 16).unwrap_or(84);
    format!("{r}, {g}, {b}")
}

/// Reads every scheme of a color.ini. Schemes are kept apart: one file may hold a dozen palettes.
pub fn parse_schemes(ini: &str) -> Vec<SpicetifyScheme> {
    let mut schemes: Vec<SpicetifyScheme> = Vec::new();
    for line in ini.trim_start_matches('\u{feff}').lines() {
        let line = line.trim();
        if line.is_empty() || line.starts_with(';') || line.starts_with('#') {
            continue;
        }
        if let Some(name) = line.strip_prefix('[').and_then(|l| l.split(']').next()) {
            schemes.push(SpicetifyScheme { name: name.trim().to_string(), ..Default::default() });
            continue;
        }
        let Some((k, v)) = line.split_once('=') else { continue };
        let key = k.trim().to_ascii_lowercase();
        let valid_key = !key.is_empty() && key.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_');
        let Some(hex) = normalize_hex(v.split(';').next().unwrap_or(v)) else { continue };
        if !valid_key {
            continue;
        }
        if schemes.is_empty() {
            schemes.push(SpicetifyScheme { name: "Base".into(), ..Default::default() });
        }
        if let Some(last) = schemes.last_mut() {
            last.colors.insert(key, hex);
        }
    }
    schemes.retain(|s| !s.colors.is_empty());
    schemes
}

/// Applies the selected scheme (or the first one) over the theme's base colours.
fn apply_scheme(theme: &mut SpicetifyTheme) {
    let Some(scheme) = theme
        .schemes
        .iter()
        .find(|s| s.name == theme.scheme)
        .or_else(|| theme.schemes.first())
        .cloned()
    else {
        return;
    };
    let set = |slot: &mut String, keys: &[&str]| {
        if let Some(hex) = keys.iter().find_map(|k| scheme.colors.get(*k)) {
            *slot = hex.clone();
        }
    };
    set(&mut theme.main_hex, &["main"]);
    set(&mut theme.sidebar_hex, &["sidebar", "player"]);
    set(&mut theme.card_hex, &["card", "main-elevated"]);
    set(&mut theme.accent_hex, &["accent", "button", "button-active"]);
    set(&mut theme.text_hex, &["text"]);
    set(&mut theme.subtext_hex, &["subtext"]);
    theme.scheme = scheme.name.clone();
}

pub fn parse_color_ini(name: &str, ini: &str, extra_css: String) -> Result<SpicetifyTheme, String> {
    let schemes = parse_schemes(ini);
    if schemes.is_empty() && extra_css.trim().is_empty() {
        return Err("No se encontraron colores válidos en color.ini ni reglas CSS".to_string());
    }

    let ts = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);

    let mut theme = SpicetifyTheme {
        id: format!("custom_theme_{ts}"),
        name: if name.trim().is_empty() {
            "Tema Spicetify Importado".into()
        } else {
            name.trim().to_string()
        },
        author: "Importado".into(),
        tagline: if schemes.len() > 1 {
            format!("{} esquemas de color", schemes.len())
        } else {
            "Tema importado (color.ini / user.css)".into()
        },
        main_hex: "#121212".into(),
        sidebar_hex: "#000000".into(),
        card_hex: "#181818".into(),
        accent_hex: "#1DB954".into(),
        text_hex: "#FFFFFF".into(),
        subtext_hex: "#B3B3B3".into(),
        extra_css,
        schemes,
        scheme: String::new(),
    };
    apply_scheme(&mut theme);
    Ok(theme)
}

pub fn normalize_github_raw_url(url: &str) -> String {
    let trimmed = url.trim();
    if trimmed.contains("github.com/") && trimmed.contains("/blob/") {
        trimmed
            .replace("https://github.com/", "https://raw.githubusercontent.com/")
            .replace("/blob/", "/")
    } else {
        trimmed.to_string()
    }
}

pub fn install_extension_from_url(name: &str, url: &str) -> Result<SpicetifyExtension, String> {
    let raw_url = normalize_github_raw_url(url);
    if !raw_url.starts_with("https://") {
        return Err("La URL del plugin debe empezar por https://".to_string());
    }
    let code = http_agent()
        .get(&raw_url)
        .call()
        .map_err(|e| format!("Error descargando plugin: {e}"))?
        .into_string()
        .map_err(|e| format!("Error leyendo plugin JS: {e}"))?;

    if code.trim().is_empty() {
        return Err("El archivo JS descargado está vacío".to_string());
    }

    let inferred_name = if name.trim().is_empty() {
        raw_url
            .rsplit('/')
            .next()
            .unwrap_or("plugin.js")
            .trim_end_matches(".js")
            .to_string()
    } else {
        name.trim().to_string()
    };

    let ts = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);

    Ok(SpicetifyExtension {
        id: format!("ext_{ts}"),
        name: inferred_name,
        description: format!("Instalado desde {raw_url}"),
        author: "Marketplace / GitHub".into(),
        source_url: raw_url,
        code,
        enabled: true,
        builtin: false,
    })
}

pub fn install_theme_from_urls(
    name: &str,
    color_ini_url: &str,
    user_css_url: &str,
) -> Result<SpicetifyTheme, String> {
    let mut ini_content = String::new();
    let mut css_content = String::new();

    if !color_ini_url.trim().is_empty() {
        let url = normalize_github_raw_url(color_ini_url);
        ini_content = http_agent()
            .get(&url)
            .call()
            .map_err(|e| format!("Error descargando color.ini: {e}"))?
            .into_string()
            .map_err(|e| format!("Error leyendo color.ini: {e}"))?;
    }

    if !user_css_url.trim().is_empty() {
        let url = normalize_github_raw_url(user_css_url);
        css_content = http_agent()
            .get(&url)
            .call()
            .map_err(|e| format!("Error descargando user.css: {e}"))?
            .into_string()
            .map_err(|e| format!("Error leyendo user.css: {e}"))?;
    }

    parse_color_ini(name, &ini_content, css_content)
}

pub fn all_themes(cfg: &SpicetifyDesktopConfig) -> Vec<SpicetifyTheme> {
    let mut list = builtin_themes();
    list.extend(cfg.custom_themes.iter().cloned().map(|mut t| {
        apply_scheme(&mut t);
        t
    }));
    list
}

fn resolve_colors(cfg: &SpicetifyDesktopConfig) -> (SpicetifyTheme, String, String, String, String) {
    let themes = all_themes(cfg);
    let theme = themes
        .iter()
        .find(|t| t.id == cfg.theme_id)
        .cloned()
        .unwrap_or_else(|| themes[0].clone());

    let main = normalize_hex(&cfg.custom_main_hex).unwrap_or_else(|| theme.main_hex.clone());
    let sidebar = normalize_hex(&cfg.custom_sidebar_hex).unwrap_or_else(|| theme.sidebar_hex.clone());
    let card = normalize_hex(&cfg.custom_card_hex).unwrap_or_else(|| theme.card_hex.clone());
    let accent = normalize_hex(&cfg.custom_accent_hex).unwrap_or_else(|| theme.accent_hex.clone());
    (theme, main, sidebar, card, accent)
}

/// Deep Spicetify theme stylesheet (complete --spice-* & --spice-rgb-* tokens, Encore 2026 overrides,
/// typography, radius, snippets, and custom user.css) layered cleanly over GeckoView's mobile UI.
pub fn build_spicetify_css(cfg: &SpicetifyDesktopConfig) -> String {
    let (theme, main, sidebar, card, accent) = resolve_colors(cfg);

    let rgb_main = hex_to_rgb_csv(&main);
    let rgb_sidebar = hex_to_rgb_csv(&sidebar);
    let rgb_card = hex_to_rgb_csv(&card);
    let rgb_accent = hex_to_rgb_csv(&accent);
    let rgb_text = hex_to_rgb_csv(&theme.text_hex);
    let subtext = readable_subtext(&theme.subtext_hex, &theme.text_hex, &[&main, &card]);
    let rgb_subtext = hex_to_rgb_csv(&subtext);
    let radius = cfg.border_radius.min(28);
    let ui_scale = cfg.ui_scale.clamp(0.85, 1.15);

    // Extra keys a theme's color.ini declares beyond the standard ones (theme CSS relies on them).
    let extra_vars: String = theme
        .schemes
        .iter()
        .find(|s| s.name == theme.scheme)
        .map(|s| {
            s.colors
                .iter()
                .filter(|(k, _)| {
                    !matches!(k.as_str(), "main" | "sidebar" | "card" | "accent" | "button" | "text" | "subtext")
                })
                .map(|(k, v)| format!("  --spice-{k}: {v};\n  --spice-rgb-{k}: {};\n", hex_to_rgb_csv(v)))
                .collect()
        })
        .unwrap_or_default();

    let mut css = format!(
        r#"
:root, .encore-dark-theme, .encore-base-set {{
  --spice-base: {main};
  --spice-main: {main};
  --spice-main-elevated: {card};
  --spice-sidebar: {sidebar};
  --spice-player: {sidebar};
  --spice-card: {card};
  --spice-shadow: #000000;
  --spice-selected-row: {text};
  --spice-button: {accent};
  --spice-button-active: {accent};
  --spice-button-disabled: {subtext};
  --spice-tab-active: {card};
  --spice-notification: {card};
  --spice-notification-error: #EF4444;
  --spice-misc: {subtext};
  --spice-accent: {accent};
  --spice-text: {text};
  --spice-subtext: {subtext};
  --spice-rgb-main: {rgb_main};
  --spice-rgb-main-elevated: {rgb_card};
  --spice-rgb-sidebar: {rgb_sidebar};
  --spice-rgb-player: {rgb_sidebar};
  --spice-rgb-card: {rgb_card};
  --spice-rgb-shadow: 0, 0, 0;
  --spice-rgb-selected-row: {rgb_text};
  --spice-rgb-button: {rgb_accent};
  --spice-rgb-button-active: {rgb_accent};
  --spice-rgb-accent: {rgb_accent};
  --spice-rgb-text: {rgb_text};
  --spice-rgb-subtext: {rgb_subtext};
  --spice-radius: {radius}px;
{extra_vars}  --background-base: {main} !important;
  --background-highlight: {card} !important;
  --background-press: {sidebar} !important;
  --background-elevated-base: {card} !important;
  --background-elevated-highlight: rgba({rgb_card}, 0.92) !important;
  --background-elevated-press: {sidebar} !important;
  --background-tinted-base: rgba({rgb_text}, 0.08) !important;
  --background-tinted-highlight: rgba({rgb_text}, 0.14) !important;
  --background-tinted-press: rgba({rgb_text}, 0.05) !important;
  --essential-base: {text} !important;
  --essential-subdued: {subtext} !important;
  --essential-bright-accent: {accent} !important;
  --essential-positive: {accent} !important;
  --decorative-base: {text} !important;
  --decorative-subdued: rgba({rgb_text}, 0.18) !important;
  --text-base: {text} !important;
  --text-subdued: {subtext} !important;
  --text-bright-accent: {accent} !important;
}}

html {{
  font-size: {scale_pct}% !important;
}}

html, body, #main-view, #Desktop_LeftSidebar_Id, body.sb-panel #main-view + div,
[data-testid="home-page"], [data-testid="search-page"], [data-testid="playlist-page"],
[data-testid="album-page"], [data-testid="artist-page"] {{
  background-color: var(--spice-main) !important;
  color: var(--spice-text) !important;
}}

#sb-nav {{
  background-color: var(--spice-main) !important;
}}

[data-testid="now-playing-bar"] {{
  background-color: var(--spice-sidebar) !important;
  border-top: 1px solid rgba(var(--spice-rgb-text), 0.08) !important;
}}

[data-testid="search-input"], form[role="search"] input {{
  background-color: var(--spice-card) !important;
  color: var(--spice-text) !important;
  border-radius: 8px !important;
}}

[role="menu"]:not(.sb-sheet > *):not(#context-menu *), [data-testid="context-menu"]:not(#context-menu), [role="dialog"]:not(#onetrust-consent-sdk *):not(dialog[open]) {{
  background-color: var(--spice-card) !important;
  color: var(--spice-text) !important;
  border: 1px solid rgba(var(--spice-rgb-text), 0.1) !important;
  border-radius: calc(var(--spice-radius) + 4px) !important;
}}
#context-menu [role="menu"], dialog[open] {{
  background-color: var(--spice-card) !important;
  color: var(--spice-text) !important;
  border: 0 !important;
  border-radius: 18px 18px 0 0 !important;
}}

[data-testid="herocard-click-handler"], [data-testid="card-click-handler"], .main-card-card {{
  border-radius: var(--spice-radius) !important;
}}

[data-testid="tracklist-row"][aria-selected="true"] {{
  background-color: rgba(var(--spice-rgb-accent), 0.14) !important;
  border-radius: 8px !important;
}}

#sb-np button.on, #sb-lmm button[aria-checked="true"] {{
  color: var(--spice-accent) !important;
}}

#sb-np {{
  background: linear-gradient(var(--sb-tint, var(--spice-card)), var(--spice-main) 82%) !important;
}}

[data-testid="control-button-playpause"] {{
  background-color: var(--spice-accent) !important;
  color: #000000 !important;
  border-radius: 9999px !important;
}}
[data-testid="control-button-playpause"] > span {{
  background-color: transparent !important;
  color: #000000 !important;
}}
[data-testid="control-button-playpause"] svg {{
  fill: #000000 !important;
  color: #000000 !important;
}}

[data-testid="play-button"], .encore-bright-accent-set {{
  background-color: var(--spice-accent) !important;
  color: #000000 !important;
}}
"#,
        main = main,
        sidebar = sidebar,
        card = card,
        accent = accent,
        text = theme.text_hex,
        subtext = subtext,
        rgb_main = rgb_main,
        rgb_sidebar = rgb_sidebar,
        rgb_card = rgb_card,
        rgb_accent = rgb_accent,
        rgb_text = rgb_text,
        rgb_subtext = rgb_subtext,
        radius = radius,
        extra_vars = extra_vars,
        scale_pct = (ui_scale * 100.0).round() as u32,
    );

    match cfg.font_family.as_str() {
        "rounded" => {
            css.push_str("\nbody, button, input, h1, h2, h3, p, span { font-family: 'Google Sans', 'Nunito', ui-rounded, system-ui, sans-serif !important; }\n");
        }
        "mono" => {
            css.push_str("\nbody, button, input, h1, h2, h3, p, span { font-family: ui-monospace, 'Cascadia Mono', 'Roboto Mono', monospace !important; }\n");
        }
        "serif" => {
            css.push_str("\nbody, button, input, h1, h2, h3, p, span { font-family: Georgia, 'Times New Roman', ui-serif, serif !important; }\n");
        }
        _ => {}
    }

    if !theme.extra_css.trim().is_empty() {
        css.push('\n');
        css.push_str(&crate::css_compat::translate(&theme.extra_css));
        css.push('\n');
    }

    if cfg.snippets.rounded_covers {
        css.push_str(
            r#"
img.main-image-image, [data-testid="cover-art-image"], [data-testid^="now-playing-widget"] img, #sb-np .sb-cover img {
  border-radius: var(--spice-radius, 12px) !important;
}
"#,
        );
    }

    if cfg.snippets.neon_progress_bar {
        css.push_str(
            r#"
[data-testid="progress-bar"] [data-testid="progress-bar-background"] > div, #sb-mini-prog > i {
  background: linear-gradient(90deg, var(--spice-accent), #ffffff) !important;
  box-shadow: 0 0 10px rgba(var(--spice-rgb-accent), 0.7) !important;
}
#sb-np input[type=range] {
  accent-color: var(--spice-accent) !important;
}
"#,
        );
    }

    if cfg.snippets.compact_track_rows {
        css.push_str(
            r#"
[data-testid="tracklist-row"] {
  min-height: 46px !important;
  height: 46px !important;
}
"#,
        );
    }

    if cfg.snippets.smooth_cover_glow {
        css.push_str(
            r#"
[data-testid="cover-art-image"], #sb-np .sb-cover img {
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.56), 0 0 24px rgba(var(--spice-rgb-accent), 0.16) !important;
}
"#,
        );
    }

    if cfg.snippets.glassmorphism {
        css.push_str(
            r#"
#sb-nav, [data-testid="now-playing-bar"], [data-testid="global-nav-bar"] {
  background-color: rgba(var(--spice-rgb-main), 0.8) !important;
  backdrop-filter: blur(22px) saturate(1.45) !important;
  -webkit-backdrop-filter: blur(22px) saturate(1.45) !important;
}
[role="menu"], [data-testid="context-menu"], [role="dialog"]:not(#onetrust-consent-sdk *) {
  background-color: rgba(var(--spice-rgb-card), 0.82) !important;
  backdrop-filter: blur(20px) !important;
}
"#,
        );
    }

    if cfg.snippets.hide_podcast_shelves {
        css.push_str(
            r#"
section:has(a[href*="/episode/"]), section:has(a[href*="/show/"]), section:has(a[href*="/audiobook/"]) {
  display: none !important;
}
"#,
        );
    }

    for snippet in &cfg.installed_snippets {
        css.push('\n');
        css.push_str(&crate::css_compat::translate(&snippet.code));
        css.push('\n');
    }

    if !cfg.custom_css.trim().is_empty() {
        css.push_str("\n/* User custom user.css */\n");
        css.push_str(&crate::css_compat::translate(&cfg.custom_css));
        css.push('\n');
    }

    let (imports, rules) = crate::css_compat::hoist_imports(&css);
    imports + &rules
}

pub fn build_bundle(cfg: &SpicetifyDesktopConfig) -> SpicetifyBundlePayload {
    let (_theme, main, sidebar, card, accent) = resolve_colors(cfg);
    let enabled_extensions: Vec<SpicetifyExtension> = cfg
        .extensions
        .iter()
        .filter(|e| e.enabled && !e.code.trim().is_empty() && (!cfg.safe_mode || e.builtin))
        .cloned()
        .collect();
    let enabled_ext_ids: Vec<String> = enabled_extensions.iter().map(|e| e.id.clone()).collect();

    SpicetifyBundlePayload {
        theme_id: cfg.theme_id.clone(),
        speed: cfg.playback_speed.clamp(0.5, 2.0),
        preserves_pitch: cfg.preserves_pitch,
        keep_screen_on_lyrics: cfg.keep_screen_on_lyrics,
        main_hex: main,
        sidebar_hex: sidebar,
        card_hex: card,
        accent_hex: accent,
        css: build_spicetify_css(cfg),
        enabled_ext_ids,
        snippets: cfg.snippets.clone(),
        extensions: enabled_extensions,
        custom_js: if cfg.safe_mode { String::new() } else { cfg.custom_js.clone() },
    }
}

pub fn build_injection_js(cfg: &SpicetifyDesktopConfig) -> String {
    serde_json::to_string(&build_bundle(cfg)).unwrap_or_else(|_| "{}".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dim_secondary_text_is_lifted_to_a_readable_contrast() {
        let fixed = readable_subtext("#737373", "#FAFAFA", &["#0A0A0A", "#0A0A0A"]);
        assert_ne!(fixed, "#737373");
        let raised = mix_rgb(hex_rgb("#0A0A0A").unwrap(), hex_rgb("#FAFAFA").unwrap(), 0.09);
        assert!(contrast_ratio(hex_rgb(&fixed).unwrap(), raised) >= 4.45);
        assert_eq!(readable_subtext("#B3B3B3", "#FFFFFF", &["#121212", "#181818"]), "#B3B3B3");
        assert_eq!(readable_subtext("nope", "#FFFFFF", &["#121212"]), "nope");
    }

    #[test]
    fn parses_real_spicetify_color_ini() {
        let ini = r#"
[Mocha]
text = CDD6F4
subtext = A6ADC8
main = 1E1E2E
sidebar = 11111B
card = 313244
button = CBA6F7
"#;
        let theme = parse_color_ini("Test Mocha", ini, "body{}".into()).unwrap();
        assert_eq!(theme.main_hex, "#1E1E2E");
        assert_eq!(theme.accent_hex, "#CBA6F7");
        assert_eq!(theme.sidebar_hex, "#11111B");
    }

    #[test]
    fn keeps_color_schemes_apart_and_exposes_extra_keys() {
        let ini = "[Dark]\nmain = 111111\nbutton = AAAAAA\nhighlight = 222222\n[Light]\nmain = EEEEEE\nbutton = BBBBBB\n";
        let mut theme = parse_color_ini("Multi", ini, String::new()).unwrap();
        assert_eq!(theme.schemes.len(), 2);
        assert_eq!(theme.main_hex, "#111111");
        theme.scheme = "Light".into();
        let mut cfg = SpicetifyDesktopConfig { theme_id: theme.id.clone(), ..Default::default() };
        cfg.custom_themes.push(theme);
        assert!(build_spicetify_css(&cfg).contains("--spice-main: #EEEEEE;"));
        cfg.custom_themes[0].scheme = "Dark".into();
        let css = build_spicetify_css(&cfg);
        assert!(css.contains("--spice-main: #111111;") && css.contains("--spice-highlight: #222222;"));
    }

    #[test]
    fn theme_and_snippet_css_is_translated_with_imports_first() {
        let css_in = "@import url('https://x.y/f.css');\n.Root__main-view{top:0}";
        let mut theme = parse_color_ini("T", "", css_in.into()).unwrap();
        theme.id = "t".into();
        let cfg = SpicetifyDesktopConfig {
            theme_id: "t".into(),
            custom_themes: vec![theme],
            installed_snippets: vec![InstalledSnippet { title: "s".into(), code: ".main-home-home{left:1px}".into() }],
            ..Default::default()
        };
        let css = build_spicetify_css(&cfg);
        assert!(css.starts_with("@import url('https://x.y/f.css');"));
        assert!(css.contains(":is(#main-view){top:0}"));
        assert!(css.contains(":is([data-testid=\"home-page\"]){left:1px}"));
    }

    #[test]
    fn builds_gecko_spicetify_bundle_with_rgb_vars_and_extensions() {
        let cfg = SpicetifyDesktopConfig::default();
        let bundle = build_bundle(&cfg);
        assert!(bundle.css.contains("--spice-accent"));
        assert!(bundle.css.contains("--spice-rgb-accent"));
        assert!(bundle.css.contains("--spice-rgb-main"));
        assert!(bundle.extensions.len() >= 5);
        assert_eq!(bundle.enabled_ext_ids.len(), bundle.extensions.len());
    }

    #[test]
    fn sync_builtin_extensions_merges_new_plugins_without_losing_user_toggles() {
        let mut cfg = SpicetifyDesktopConfig::default();
        cfg.extensions.retain(|e| e.id == "ext_song_toast");
        cfg.extensions[0].enabled = false;
        sync_builtin_extensions(&mut cfg);
        assert!(cfg.extensions.len() >= 8);
        assert!(!cfg.extensions.iter().find(|e| e.id == "ext_song_toast").unwrap().enabled);
    }

    #[test]
    fn converts_github_blob_url_to_raw() {
        let raw = normalize_github_raw_url("https://github.com/user/repo/blob/main/ext.js");
        assert_eq!(raw, "https://raw.githubusercontent.com/user/repo/main/ext.js");
    }
}
