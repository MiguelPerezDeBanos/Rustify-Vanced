// Responsive mobile adaptation + Upgraded Player + Touch Gestures + Spicy Lyrics for Spotify Web in GeckoView.
// Mobile layout foundation adapted from Spotiboost (MIT License, Copyright (c) 2026 Ufoex),
// extended with Rustify Spicetify live theme injection, authoritative Play/Pause sync, touch gestures,
// Sleep Timer, A-B Looper, Speed picker, dynamic ambient backdrop, and Spicetify Marketplace bridge.
(function () {
  if (window.__sbBoost) return;
  window.__sbBoost = 1;

  // On login/auth subdomains (accounts.spotify.com, etc.), only ensure mobile viewport and leave the page untouched.
  if (location.hostname !== 'open.spotify.com') {
    var ensureVp = function () {
      var h = document.head || document.documentElement;
      if (!h) return;
      var m = document.querySelector('meta[name=viewport]');
      if (!m) { m = document.createElement('meta'); m.name = 'viewport'; h.appendChild(m); }
      m.content = 'width=device-width, initial-scale=1, viewport-fit=cover';
    };
    ensureVp();
    document.addEventListener('DOMContentLoaded', ensureVp);
    return;
  }

  // Expose cached Android device name synchronously before spicetify_page.js boots.
  var initialDeviceName = '';
  try { initialDeviceName = localStorage.getItem('rustifyDeviceName') || ''; } catch (_) {}
  if (initialDeviceName && document.documentElement) {
    document.documentElement.dataset.rustifyDevice = initialDeviceName;
  }

  // Inject spicetify_page.js into open.spotify.com's main world (exposes real window.Spicetify + Spicetify.Platform).
  function injectPageScript() {
    var host = document.head || document.documentElement;
    if (!host) { document.addEventListener('DOMContentLoaded', injectPageScript, { once: true }); return; }
    if (initialDeviceName && document.documentElement) {
      document.documentElement.dataset.rustifyDevice = initialDeviceName;
    }
    var url = browser.runtime.getURL('spicetify_page.js');
    if (!url) return;
    var pg = document.createElement('script');
    pg.src = url;
    host.appendChild(pg);
  }
  injectPageScript();

  var TXT = {
    es: {
      home: 'Inicio', search: 'Buscar', library: 'Biblioteca', spicetify: 'Spicetify',
      nowPlaying: 'En reproducci\u00f3n', playing: 'Reproduciendo', paused: 'En pausa', buffering: 'Cargando...',
      close: 'Cerrar', like: 'Me gusta',
      shuffle: 'Aleatorio', back: 'Atr\u00e1s', searchHint: '¿Qué quieres escuchar?', hello: ['Buenos d\u00edas', 'Buenas tardes', 'Buenas noches'], prev: 'Anterior', play: 'Reproducir', pause: 'Pausar', next: 'Siguiente', repeat: 'Repetir',
      devices: 'Dispositivos', lyrics: 'Letra', queue: 'Cola', noLyrics: 'Sin letra',
      follow: 'Seguir la canci\u00f3n', lyrStyle: 'Estilo de letra',
      lyrSpotify: 'Original de Spotify', lyrSpicy: 'Spicy (animada)',
      sleepTitle: 'Temporizador de apagado', sleepOff: 'Desactivado', sleepEnd: 'Al terminar la canci\u00f3n',
      speedTitle: 'Velocidad', timerBtn: 'Temporizador', abBtn: 'Bucle A-B', plugins: 'Acciones de plugins', more: 'M\u00e1s opciones', off: 'No', abB: 'marca el final', goAlbum: 'Ver \u00e1lbum', goArtist: 'Ver artista', recent: 'Vuelve a escuchar'
    },
    en: {
      home: 'Home', search: 'Search', library: 'Library', spicetify: 'Spicetify',
      nowPlaying: 'Now playing', playing: 'Playing', paused: 'Paused', buffering: 'Buffering...',
      close: 'Close', like: 'Like',
      shuffle: 'Shuffle', back: 'Back', searchHint: 'What do you want to listen to?', hello: ['Good morning', 'Good afternoon', 'Good evening'], prev: 'Previous', play: 'Play', pause: 'Pause', next: 'Next', repeat: 'Repeat',
      devices: 'Devices', lyrics: 'Lyrics', queue: 'Queue', noLyrics: 'No lyrics',
      follow: 'Follow the song', lyrStyle: 'Lyrics style',
      lyrSpotify: 'Spotify original', lyrSpicy: 'Spicy (animated)',
      sleepTitle: 'Sleep timer', sleepOff: 'Off', sleepEnd: 'End of track',
      speedTitle: 'Speed', timerBtn: 'Sleep timer', abBtn: 'A-B loop', plugins: 'Plugin actions', more: 'More options', off: 'Off', abB: 'set the end', goAlbum: 'Go to album', goArtist: 'Go to artist', recent: 'Jump back in'
    }
  };
  var L = /^es/i.test(navigator.language || '') ? TXT.es : TXT.en;
  function t(k) { return L[k]; }

  function fmtMs(ms) {
    var s = Math.max(0, Math.floor((ms || 0) / 1000));
    var m = Math.floor(s / 60);
    var r = s % 60;
    return m + ':' + (r < 10 ? '0' : '') + r;
  }

  var GRID = 'div:has(> [data-testid="global-nav-bar"])';
  var css = `
    /* Type 12/14/16/20/28, space 4/8/12/16/24, one 16px gutter. Artwork brings the colour; the accent only marks state. */
    :root { --sb-nav: 64px; --sb-safe-b: env(safe-area-inset-bottom, 0px); --sb-safe-t: env(safe-area-inset-top, 0px); --sb-ease: cubic-bezier(.2,.8,.2,1); --sb-text: var(--spice-text, #fff); --sb-dim: var(--spice-subtext, #b3b3b3); --sb-bg: var(--spice-main, #121212);
      --sb-raise: color-mix(in srgb, var(--spice-text, #fff) 9%, var(--spice-main, #121212)); }
    body.sb-compact-nav { --sb-nav: 52px; }
    input, textarea { caret-color: var(--spice-accent, #1db954); }
    ::selection { background: rgba(var(--spice-rgb-accent, 29,185,84), .4); }
    #sb-lib-btn, [data-testid="home-button"], [data-testid="friend-activity-button"] { display: none !important; }
    #sb-nav { position: fixed; left: 0; right: 0; bottom: 0; height: calc(var(--sb-nav) + var(--sb-safe-b)); z-index: 40; display: flex; padding: 2px 4px var(--sb-safe-b); box-sizing: border-box;
      background: var(--sb-bg); border-top: 1px solid rgba(var(--spice-rgb-text, 255,255,255), .06); user-select: none; -webkit-user-select: none; }
    #sb-nav::before { content: ""; position: absolute; left: 0; right: 0; bottom: 100%; height: calc(var(--sb-bar, 0px) + 22px); background: linear-gradient(transparent, var(--sb-bg) 46%); pointer-events: none; }
    #sb-nav button { flex: 1; min-width: 0; background: none; border: 0; color: var(--sb-dim); display: flex; flex-direction: column; font-family: inherit; font-size: 12px; line-height: 15px; font-weight: 500;
      align-items: center; justify-content: center; gap: 3px; padding: 0 2px; cursor: pointer; transition: color .18s ease; }
    #sb-nav i { display: flex; align-items: center; justify-content: center; width: 52px; height: 30px; border-radius: 15px; transition: background-color .18s ease, transform .18s var(--sb-ease); }
    #sb-nav button.on { color: var(--sb-text); font-weight: 700; }
    #sb-nav button.on i { background: rgba(var(--spice-rgb-accent, 29,185,84), .22); color: var(--spice-accent, #1db954); }
    #sb-nav button:active i { transform: scale(.9); }
    #sb-nav svg { width: 23px; height: 23px; }
    #sb-nav button span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
    body.sb-compact-nav #sb-nav button span { display: none; }
    body.sb-typing { --sb-nav: 0px; }
    body.sb-typing #sb-nav { display: none; }
    button, a, input, label, [role="button"], [role="gridcell"], [role="row"], [role="listitem"], [role="option"], [role^="menuitem"], [role="checkbox"], [role="switch"], [role="tab"], [data-encore-id="card"], [data-encore-id="listRow"] { -webkit-tap-highlight-color: transparent; touch-action: manipulation; }
    :is(button, a, input, [role="button"]):focus-visible { outline: 2px solid var(--spice-accent, #1db954) !important; outline-offset: 2px; }
    html, body, ${GRID} { min-width: 0 !important; max-width: 100vw !important; overflow-x: clip !important; }
    ${GRID} {
      grid-template-areas: "top-banner" "global-nav" "main-view" "now-playing-bar" !important;
      grid-template-columns: minmax(0, 1fr) !important;
      grid-template-rows: auto auto minmax(0, 1fr) auto !important;
      height: 100dvh !important; min-height: 0 !important; padding: 0 0 calc(var(--sb-nav) + var(--sb-safe-b)) 0 !important; gap: 0 !important; box-sizing: border-box !important;
    }
    #main-view + div, .LayoutResizer__resize-bar { display: none !important; }
    body.sb-panel #main-view + div {
      display: block !important; position: fixed !important; z-index: 38; left: 0; right: 0; top: 0; bottom: calc(var(--sb-nav) + var(--sb-safe-b));
      width: auto !important; background: var(--sb-bg); overflow: auto; scrollbar-width: none; padding: var(--sb-safe-t) 0 calc(var(--sb-bar, 0px) + 24px) 0 !important; box-sizing: border-box; animation: sb-in .2s ease;
    }
    body.sb-panel #main-view + div :is(div, aside):has(#Desktop_PanelContainer_Id),
    body.sb-panel #Desktop_PanelContainer_Id,
    body.sb-panel #Desktop_PanelContainer_Id > div,
    body.sb-panel #Desktop_PanelContainer_Id > div > div,
    body.sb-panel #Desktop_PanelContainer_Id > div > div > div,
    body.sb-panel #Desktop_PanelContainer_Id > div > div > div > div,
    body.sb-panel #Desktop_PanelContainer_Id > div > div > div > div > div {
      position: static !important; height: auto !important; min-height: 0 !important; max-height: none !important;
      width: 100% !important; min-width: 0 !important; max-width: 100% !important; overflow: visible !important;
      transform: none !important; box-sizing: border-box;
    }
    #Desktop_LeftSidebar_Id {
      display: none !important; position: fixed !important; z-index: 36; left: 0; top: 0; bottom: calc(var(--sb-nav) + var(--sb-safe-b));
      right: 0; width: 100% !important; min-width: 0 !important; max-width: 100% !important; background: var(--sb-bg); overflow: hidden auto;
      padding: var(--sb-safe-t) 0 calc(var(--sb-bar, 0px) + 20px) 0 !important; box-sizing: border-box; animation: sb-in .2s ease;
    }
    #Desktop_LeftSidebar_Id > nav, #Desktop_LeftSidebar_Id > div { width: 100% !important; min-width: 0 !important; max-width: 100% !important; box-sizing: border-box !important; }
    #Desktop_LeftSidebar_Id header { padding-inline: 16px !important; }
    #Desktop_LeftSidebar_Id [aria-label*="Contraer" i], #Desktop_LeftSidebar_Id [aria-label*="Collapse" i] { pointer-events: none; }
    body.sb-lib #Desktop_LeftSidebar_Id { display: block !important; }
    #Desktop_LeftSidebar_Id header h1, #Desktop_LeftSidebar_Id header h1 * { font-size: 22px !important; font-weight: 800 !important; letter-spacing: -.01em; color: var(--sb-text) !important; }
    body.sb-studio, body.sb-studio ${GRID} { background: var(--sb-bg) !important; }
    body.sb-studio #main-view, body.sb-studio #Desktop_LeftSidebar_Id { visibility: hidden !important; }
    @keyframes sb-in { from { opacity: 0; } }
    /* App header: greeting on Home, full-width field on Search, nothing on inner pages. */
    [data-testid="global-nav-bar"] { overflow: hidden; gap: 8px; height: 60px !important; padding: 0 16px !important; flex-wrap: nowrap !important; margin: 0 !important;
      box-sizing: border-box; background: var(--spice-main, #121212) !important; border: 0 !important; align-items: center; }
    [data-testid="global-nav-bar"] > div:last-child { display: flex !important; align-items: center !important; gap: 4px !important; flex: none !important; margin-inline-start: auto !important; }
    body.sb-r-sub [data-testid="global-nav-bar"] { display: none !important; }
    body.sb-r-home [data-testid="global-nav-bar"]::before { content: var(--sb-hello, ""); flex: 1; min-width: 0; font-size: 22px; font-weight: 800; letter-spacing: -.02em; color: var(--sb-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    body.sb-r-home [data-testid="global-nav-bar"] > div:has([data-testid="search-input"]), [data-testid="global-nav-bar"] > div:last-child :is(a, hr):not([data-testid]) { display: none !important; }
    body.sb-r-search [data-testid="global-nav-bar"] { height: 64px !important; padding: 8px 16px !important; }
    body.sb-r-search [data-testid="global-nav-bar"] > div:not(:has([data-testid="search-input"])) { display: none !important; }
    body.sb-r-search [data-testid="global-nav-bar"] > div:has([data-testid="search-input"]), body.sb-r-search [data-testid="global-nav-bar"] div:has(> form),
    body.sb-r-search [data-testid="global-nav-bar"] form, body.sb-r-search [data-testid="global-nav-bar"] form div:has(> [data-testid="search-input"]) {
      flex: 1 1 100% !important; width: 100% !important; max-width: none !important; min-width: 0 !important; margin: 0 !important; padding: 0 !important; inset-inline: auto !important; }
    body.sb-r-search [data-testid="search-input"] ~ div { display: none !important; }
    body.sb-r-search [data-testid="search-input"]::placeholder { color: var(--spice-subtext, #b3b3b3) !important; opacity: 1 !important; visibility: visible !important; }
    body.sb-r-search [data-testid="search-input"] { width: 100% !important; max-width: none !important; height: 46px !important; padding-inline: 44px 42px !important; border-radius: 8px !important; font-size: 15px !important; font-weight: 500 !important; opacity: 1 !important; background: var(--sb-raise) !important; border: 0 !important; box-shadow: none !important; color: var(--sb-text) !important; }
    [data-testid="global-nav-bar"] > div:last-child button:not([data-testid="login-button"]) { background: transparent !important; min-width: 40px; min-height: 40px; }
    #global-nav-bar > div { background: transparent !important; box-shadow: none !important; border: 0 !important; }
    #sb-back { display: none; position: fixed; left: 4px; top: calc(4px + var(--sb-safe-t)); z-index: 30; width: 48px; height: 48px; padding: 0; border: 0; border-radius: 50%; background: none; color: #fff; align-items: center; justify-content: center; }
    #sb-back::before { content: ""; position: absolute; inset: 6px; z-index: -1; border-radius: 50%; background: rgba(0,0,0,.48); transition: opacity .18s ease; }
    body.sb-scrolled #sb-back::before { opacity: 0; }
    #sb-back svg { width: 24px; height: 24px; }
    body.sb-r-sub:not(.sb-lib) #sb-back { display: flex; }
    #searchPage > div > div, #searchPage > div > div > div { margin-top: 0 !important; padding-top: 0 !important; }
    #searchPage > div { padding-top: 4px !important; }
    #main-view [data-testid="topbar"] { height: 56px !important; min-height: 56px !important; }
    #main-view [data-testid="topbar-content-wrapper"] { padding-left: 56px !important; padding-right: 16px !important; min-width: 0 !important; }
    #main-view [data-testid="topbar-content"] { position: static !important; inset: auto !important; height: auto !important; padding: 0 !important; border: 0 !important; background: none !important; backdrop-filter: none !important; min-width: 0 !important; overflow: hidden !important; transition: opacity .18s ease; }
    #main-view [data-testid="topbar-content"] [data-testid="play-button"] { display: none !important; }
    /* The bar only paints once the header is gone, whatever colour Spotify or a theme gives it, and never takes a tap meant for the page. */
    html body #main-view [data-testid="topbar"]:not(#sb-none) { background: none !important; backdrop-filter: none !important; box-shadow: none !important; border: 0 !important; pointer-events: none !important; }
    html body #main-view [data-testid="topbar"]:not(#sb-none) > div:not(.contentSpacing) { border-radius: 0 !important; pointer-events: none !important; background: var(--sb-page, var(--background-base, var(--sb-bg))) !important; }
    html body.sb-scrolled #main-view [data-testid="topbar-content"] :is(a, button) { pointer-events: auto; }
    html body:not(.sb-scrolled) #main-view [data-testid="topbar"]:not(#sb-none) > div:not(.contentSpacing) { opacity: 0 !important; }
    html body.sb-scrolled #main-view [data-testid="topbar"]:not(#sb-none) > div:not(.contentSpacing) { opacity: 1 !important; }
    body:not(.sb-scrolled) #main-view [data-testid="topbar-content"] { opacity: 0 !important; pointer-events: none !important; }
    html body:not(.sb-scrolled) #main-view [data-testid="topbar"]:not(#sb-none) * { pointer-events: none !important; }
    /* Themes paint page sections; the artwork behind the header has to stay visible. */
    #main-view:has([data-testid="background-image"]) main > section { background: transparent !important; }
    html body #main-view [data-testid="artist-page"] > div > div:not([data-testid]):has(> .contentSpacing) { background: var(--sb-bg) !important; }
    #main-view [data-testid="background-image"] { background-position: center 25% !important; }
    #main-view:has([data-testid="background-image"]) [data-testid="entity-header"] { background: linear-gradient(transparent 26%, rgba(0,0,0,.52) 70%, color-mix(in srgb, var(--sb-page, var(--sb-bg)) 38%, var(--sb-bg)) 100%) !important; }
    [data-testid="global-nav-bar"] a[href*="download"], [data-testid="global-nav-bar"] [data-testid="browse-button"], [data-testid="signup-button"], [data-testid="unauth-user-widget-link"] { display: none !important; }
    /* Eliminate Install App / Open in App / Web browser nag elements */
    a[href*="/download"], a[href*="spotify.com/download"],
    [data-testid="top-bar-download-button"], [data-testid="download-desktop-app"],
    [data-testid="app-dl-banner"], [data-testid="install-app-button"],
    [data-testid="open-in-app-button"], [data-testid="open-desktop-app-button"],
    [data-testid="browser-not-supported"], [data-testid="unsupported-browser"],
    [aria-label*="Instalar aplicaci" i], [aria-label*="Instalar la aplicaci" i],
    [aria-label*="Descargar aplicaci" i], [aria-label*="Descargar la aplicaci" i],
    [aria-label*="Abrir en la aplicaci" i], [aria-label*="Install App" i],
    [aria-label*="Download App" i], [aria-label*="Open in Desktop App" i],
    [aria-label*="Open in App" i], [aria-label*="Get the app" i],
    #context-menu li:has(a[href^="spotify:"]), #context-menu li:has(a[href*="/download"]),
    #Desktop_PanelContainer_Id :is(div, section, aside):has(> a[href*="/download"]) { display: none !important; }
    [data-testid="login-button"] { white-space: nowrap; }
    [data-testid="login-button"] > span { min-height: 36px !important; padding: 0 16px !important; font-size: 14px !important; background: var(--sb-text) !important; color: var(--sb-bg) !important; }
    [data-testid="global-nav-bar"] > div:first-of-type { display: none !important; }
    [data-testid="now-playing-bar"], [data-testid="signup-bar"] { min-height: 0 !important; max-width: 100% !important; overflow: hidden; box-sizing: border-box; position: relative; }
    /* Desktop themes frame each panel and list; on a phone those panels are the whole screen. */
    #main-view, #main-view + div, #Desktop_LeftSidebar_Id, #main-view [data-testid="track-list"], [data-testid="global-nav-bar"], [data-testid="now-playing-bar"], [data-testid="now-playing-bar"] > div { border: 0 !important; }
    #main-view [data-testid="track-list"] { border-radius: 0 !important; background: none !important; box-shadow: none !important; }
    #main-view { min-width: 0 !important; border-radius: 0 !important; background: var(--sb-bg) !important; }
    #main-view, #main-view * { --content-spacing: 16px !important; }
    #main-view [data-testid="home-page"] > div:not(#sb-recent) { padding-inline: 0 !important; gap: 4px !important; }
    #main-view [data-testid="home-page"] > div > section { padding-inline: 16px !important; box-sizing: border-box; width: 100% !important; max-width: 100% !important; }
    #main-view [data-testid="home-page"] > div > section + section { margin-top: 0 !important; }
    /* Home filter chips ("Todo / Música / Podcasts") */
    #main-view [data-testid="home-page"] [role="list"]:is(:has([role="checkbox"]), :has([data-encore-id="chip"])) { flex-wrap: nowrap !important; overflow-x: auto !important; scrollbar-width: none !important; padding-inline: 16px !important; gap: 8px !important; }
    #main-view [data-testid="rich-title-row-shelf-header"] h2, #main-view [data-testid="rich-title-row-shelf-header"] h2 *, #main-view [data-testid="grid-container"] h2 { font-size: 20px !important; line-height: 24px !important; font-weight: 800 !important; letter-spacing: -.015em; color: var(--sb-text) !important; }
    #main-view [data-testid="rich-title-row-shelf-header"] { min-height: 40px !important; }
    /* The first shelf leads the page; the rest stay at browsing size. */
    #main-view [data-testid="home-page"] > div > :nth-child(1 of section[data-testid="component-shelf"]) [role="grid"] { grid-auto-columns: clamp(196px, 57vw, 248px) !important; }
    #main-view [data-testid="home-page"] > div > :nth-child(1 of section[data-testid="component-shelf"]) [data-encore-id="cardTitle"] { font-size: 16px !important; line-height: 22px !important; }
    #main-view [data-testid="carousel-scroller"] [data-encore-id="card"] span[style*="line-clamp"] { --encore-line-clamp: 1 !important; -webkit-line-clamp: 1 !important; }
    /* Small controls keep their look and get a 44px touch area. */
    [data-encore-id="chip"], [data-testid="see-all-link"], #main-view [data-testid="action-bar-row"] button:not([data-testid="play-button"]) { position: relative; }
    [data-encore-id="chip"]::after, #main-view [data-testid="action-bar-row"] button:not([data-testid="play-button"])::after { content: ""; position: absolute; inset: 50% auto auto 50%; width: max(100%, 44px); height: max(100%, 44px); transform: translate(-50%, -50%); }
    #main-view button[aria-label*="episod" i] { position: relative; }
    #main-view button[aria-label*="episod" i]::after, #searchPage [data-testid="play-button"]::after { content: ""; position: absolute; top: 50%; left: 50%; width: 44px; height: 44px; transform: translate(-50%, -50%); }
    /* Spotify draws its "active" dot in the same ::after, so the touch area must stay clear and the dot is painted inside it. */
    html body #main-view [data-testid="action-bar-row"] button:not([data-testid="play-button"]):not(#sb-none)::after { width: max(100%, 44px) !important; height: max(100%, 44px) !important; inset: 50% auto auto 50% !important; transform: translate(-50%, -50%) !important; margin: 0 !important; border: 0 !important; border-radius: 0 !important; background: none !important; box-shadow: none !important; }
    html body #main-view [data-testid="action-bar-row"] button:is([aria-checked="true"], [aria-checked="mixed"], [aria-pressed="true"]):not([data-testid="play-button"]):not(#sb-none)::after { background: radial-gradient(circle at 50% calc(100% - 4px), var(--spice-accent, #1db954) 2px, transparent 2.6px) !important; }
    #main-view [data-testid="see-all-link"] span { font-size: 13px !important; font-weight: 600 !important; }
    #main-view [data-testid="component-shelf"] { min-height: 0 !important; --shelf-min-height: 0px !important; }
    /* Shelves: Spotify's own carousel wrapper bleeds -24px on the left, so 40px grid padding puts card #1 at exact x=16px. */
    #main-view [data-testid="carousel-scroller"] { scroll-padding-inline: 40px !important; scrollbar-width: none !important; }
    #main-view [data-testid="carousel-scroller"] [role="grid"] { grid-template-columns: none !important; grid-auto-flow: column !important; grid-auto-columns: clamp(144px, 40vw, 176px) !important; column-gap: 0 !important; padding-inline: 40px !important; height: auto !important; }
    /* Chip rows use the same carousel as the shelves, but every chip is as wide as its text. */
    #main-view [data-testid="carousel-scroller"]:has([data-encore-id="chip"]) { mask-image: none !important; -webkit-mask-image: none !important; animation: none !important; padding: 0 !important; margin: 0 !important; scroll-padding-inline: 16px !important; }
    #main-view [data-testid="carousel-scroller"]:has([data-encore-id="chip"]) [role="grid"], #main-view [data-testid="carousel-scroller"]:has([data-encore-id="chip"]) > div { display: flex !important; gap: 8px !important; width: max-content !important; min-width: 0 !important; padding: 0 16px !important; box-sizing: border-box; }
    #main-view [data-testid="carousel-scroller"]:has([data-encore-id="chip"]) > div > * { flex: none !important; width: auto !important; min-width: 0 !important; margin: 0 !important; padding: 0 !important; }
    #main-view [data-testid="carousel-scroller"]:has([data-encore-id="chip"]) [data-carousel-item] { width: auto !important; padding: 0 !important; }
    #main-view div:has(> * > [data-testid="carousel-scroller"] [data-encore-id="chip"]), #main-view div:has(> [data-testid="carousel-scroller"] [data-encore-id="chip"]) { padding-inline: 0 !important; margin-inline: 0 !important; }
    #main-view [data-encore-id="chip"], #main-view [data-encore-id="chip"] > span { width: auto !important; max-width: none !important; white-space: nowrap; }
    /* Home filters: one opaque strip as tall as its chips. Spotify tints it with the last cover, which left a coloured band. */
    html body #main-view [data-sb-chips]:not(#sb-none) { position: sticky !important; top: 0 !important; z-index: 3 !important; height: 52px !important; min-height: 52px !important; margin: 0 !important; padding: 0 !important; overflow: hidden !important; background: var(--sb-bg) !important; box-sizing: border-box; }
    html body #main-view [data-sb-chips]:not(#sb-none) > [data-sb-chipbg] { display: none !important; }
    html body #main-view [data-sb-chips]:not(#sb-none) > :not([data-sb-chipbg]) { position: static !important; height: 52px !important; min-height: 0 !important; margin: 0 !important; padding: 0 !important; display: flex !important; align-items: center !important; overflow: visible !important; }
    html body #main-view [data-sb-chips]:not(#sb-none) > :not([data-sb-chipbg]) > * { flex: 1 1 100% !important; min-width: 0 !important; max-width: 100% !important; }
    html body #main-view [data-sb-chips]:not(#sb-none) [data-testid="carousel-scroller"] { height: 52px !important; display: flex !important; align-items: center !important; overflow: auto hidden !important; }
    body.sb-r-home #main-view div[style*="--background-base"]:empty { background: var(--sb-bg) !important; }
    body.sb-r-home #main-view div[style*="--background-base"]:empty::after { display: none !important; }
    #main-view [data-testid="carousel-scroller"] [role="row"] { width: 100% !important; min-width: 0 !important; }
    #main-view [data-testid="carousel-scroller"] [data-carousel-item] { width: 100% !important; min-width: 0 !important; padding-inline-end: 12px !important; box-sizing: border-box !important; }
    #main-view [data-testid="carousel-scroller"] [data-encore-id="card"] { --box-padding: 0px !important; padding: 4px 0 !important; width: 100% !important; box-sizing: border-box; }
    #main-view [data-encore-id="card"] [data-encore-id="tagIcon"] { margin-inline-end: 6px; }
    #main-view [data-encore-id="card"] { transition: transform .16s var(--sb-ease); background: none !important; }
    #main-view [data-encore-id="card"]:active { transform: scale(.965); }
    #main-view [data-encore-id="card"] [data-encore-id="cardTitle"], #main-view [data-encore-id="card"] [id^="card-title"] { font-size: 14px !important; line-height: 19px !important; font-weight: 600 !important; }
    #main-view [data-encore-id="card"] [data-encore-id="cardSubtitle"], #main-view [data-encore-id="card"] [id^="card-subtitle"], #main-view [data-encore-id="card"] [id^="card-subtitle"] * { font-size: 12px !important; line-height: 16px !important; }
    /* Search: aligned filter chips, compact stacked Top Result + Songs, and exact 16px-aligned 2-col Browse categories. */
    #searchPage [data-testid="carousel-scroller"] { margin-inline: 0 !important; padding-inline: 16px !important; scroll-padding-inline: 16px !important; box-sizing: border-box !important; }
    #searchPage [role="list"]:is(:has([role="checkbox"]), :has(a[href*="/search/"])) { flex-wrap: nowrap !important; overflow-x: auto !important; scrollbar-width: none !important; gap: 8px !important; }
    #searchPage section:has([data-testid="herocard-click-handler"]),
    #searchPage [data-testid="grid-container"]:has([data-testid="herocard-click-handler"]) { display: flex !important; flex-direction: column !important; gap: 14px !important; grid-template-columns: minmax(0, 1fr) !important; }
    #searchPage section:has([data-testid="herocard-click-handler"]) > * { grid-column: 1 / -1 !important; width: 100% !important; min-width: 0 !important; max-width: 100% !important; }
    /* Top result: one compact row, picture on the left. */
    #searchPage [data-testid="herocard-click-handler"] { min-height: 0 !important; }
    #searchPage div:has(> div > [data-testid="herocard-click-handler"]) { height: auto !important; min-height: 0 !important; padding: 12px !important; border-radius: 10px !important; background: var(--sb-raise) !important; }
    #searchPage div:has(> [data-testid="herocard-click-handler"]) { flex-direction: row !important; align-items: center !important; gap: 14px !important; height: auto !important; min-height: 0 !important; }
    #searchPage div:has(> [data-testid="herocard-click-handler"]) > :has(> div > [data-testid="play-button"]) { position: static !important; margin-inline-start: auto !important; }
    #searchPage div:has(> [data-testid="herocard-click-handler"]) > :nth-child(2) { flex: 1 1 0 !important; min-width: 0 !important; height: auto !important; min-height: 0 !important; display: flex !important; flex-direction: column !important; justify-content: center !important; gap: 2px !important; }
    #searchPage div:has(> [data-testid="herocard-click-handler"]) > :nth-child(2) > a > div { font-size: 20px !important; line-height: 1.2 !important; }
    #searchPage section [data-encore-id="card"] { --box-padding: 0px !important; padding: 0 0 12px !important; }
    #searchPage div:has(> [data-testid="herocard-click-handler"]) > :nth-child(2) > a { height: auto !important; min-height: 0 !important; }
    #searchPage div:has(> [data-testid="herocard-click-handler"]) > :first-child { flex: none !important; box-sizing: border-box !important; width: 72px !important; height: 72px !important; min-width: 0 !important; min-height: 0 !important; margin: 0 !important; padding: 0 !important; }
    #searchPage div:has(> [data-testid="herocard-click-handler"]) img { width: 72px !important; height: 72px !important; }
    #searchPage [data-testid="browse-all-grid"], #searchPage section > [data-testid="grid-container"]:not(:has([data-testid="herocard-click-handler"])) { display: grid !important; grid-template-columns: repeat(2, minmax(0, 1fr)) !important; gap: 10px !important; margin-inline: 0 !important; padding: 0 !important; box-sizing: border-box !important; }
    #searchPage section > [data-testid="grid-container"] > [role="listitem"] { padding: 0 !important; min-width: 0 !important; }
    #searchPage section > [data-testid="grid-container"] a:not([href*="/artist/"]):not([href*="/album/"]):not([href*="/track/"]):not([href*="/playlist/"]) { background-image: linear-gradient(#0000003d, #0000003d) !important; }
    #searchPage section > [data-testid="grid-container"] a { transition: transform .16s var(--sb-ease); min-height: 92px; border-radius: 8px !important; }
    #searchPage section > [data-testid="grid-container"] a:active { transform: scale(.965); }
    #searchPage section > [data-testid="grid-container"] a span { font-size: 15px !important; line-height: 19px !important; font-weight: 700 !important; }
    /* Pages opened lately, two by two under the greeting. */
    #sb-recent { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; padding: 4px 16px 12px; }
    #sb-recent button { display: flex; align-items: center; gap: 8px; height: 56px; padding: 0 8px 0 0; border: 0; border-radius: 6px; overflow: hidden; background: var(--sb-raise); color: var(--sb-text); text-align: left;
      font-family: inherit; font-size: 13.5px; line-height: 17px; font-weight: 600; transition: transform .16s var(--sb-ease); }
    #sb-recent button:active { transform: scale(.965); }
    #sb-recent img { flex: none; width: 56px; height: 56px; object-fit: cover; }
    #sb-recent span { min-width: 0; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; overflow-wrap: anywhere; }
    #main-view div[data-overlayscrollbars-viewport], #main-view .os-viewport { overflow-x: hidden !important; overscroll-behavior-x: none; }
    #main-view .os-scrollbar, #main-view footer, #main-view hr, #main-view div:has(> [data-testid="carousel-next-button"]) { display: none !important; }
    #main-view div:has(> [data-testid="carousel-scroller"])::before, #main-view div:has(> [data-testid="carousel-scroller"])::after { display: none !important; }
    #main-view main > section, #searchPage { padding-bottom: calc(var(--sb-bar, 0px) + 32px) !important; }

    /* Album, playlist and artist pages laid out like the phone app */
    body.sb-clean-list [data-testid="entity-header"], body.sb-clean-list [data-testid="entity-header"] > div:has([data-testid="entityTitle"]) { height: auto !important; min-height: 0 !important; max-height: none !important; }
    body.sb-clean-list [data-testid="entity-header"] > div:has([data-testid="entityTitle"]) { display: flex !important; flex-direction: column !important; align-items: stretch !important; gap: 4px !important; padding: 0 16px 10px !important; box-sizing: border-box; }
    body.sb-clean-list [data-testid="entity-header"] > div:has([data-testid="entityTitle"]) > :empty { display: none !important; }
    body.sb-clean-list [data-testid="entity-header"] > div > :has([data-testid="entityTitle"]) { width: 100% !important; height: auto !important; min-width: 0 !important; justify-content: flex-end !important; }
    body.sb-clean-list [data-testid="entity-header"] > div > :has([data-testid="entityTitle"]) { min-height: 300px !important; }
    body.sb-clean-list [data-testid="entity-header"] > div > :not(:empty) + :has([data-testid="entityTitle"]) { min-height: 0 !important; }
    body.sb-clean-list [data-testid="entity-header"] > div:has([data-testid="entityTitle"]) > :not(:has([data-testid="entityTitle"])):not(:empty) {
      align-self: center !important; width: min(60vw, 248px) !important; height: min(60vw, 248px) !important; margin: calc(56px + var(--sb-safe-t)) 0 18px !important; flex: none !important; box-shadow: 0 12px 32px rgba(0,0,0,.45); }
    body.sb-clean-list [data-testid="entity-header"] > div:has([data-testid="entityTitle"]) > :not(:has([data-testid="entityTitle"])):not(:empty) :is(div, img) { width: 100% !important; height: 100% !important; }
    body.sb-clean-list [data-testid="entityTitle"] h1 { font-size: clamp(24px, 7vw, 30px) !important; line-height: 1.15 !important; font-weight: 800 !important; letter-spacing: -.02em; color: #fff !important; text-wrap: balance; overflow-wrap: break-word; }
    body.sb-clean-list [data-testid="entity-header"] div:has(> span > [data-testid="entityTitle"]) { display: flex !important; flex-direction: column !important; gap: 4px !important; }
    body.sb-clean-list [data-testid="entity-header"] span:has(+ span > [data-testid="entityTitle"]) { order: 1; color: #ffffffbd !important; font-size: 13px !important; }
    /* Text over the artwork colour stays white whatever the theme uses for secondary text. */
    #main-view [data-testid="entity-header"] :is(span, div)[data-encore-id="text"] { color: #ffffffc7 !important; }
    #main-view [data-testid="entity-header"] :is([data-testid="creator-link"], [data-testid="entityTitle"] *) { color: #fff !important; }
    body.sb-clean-list [data-testid="entity-header"] [data-testid="creator-link"] { font-weight: 700 !important; }
    #main-view :is([data-testid="album-page"], [data-testid="playlist-page"]) { isolation: isolate; }
    /* One wash of the artwork colour runs from the status bar to the first songs. */
    #main-view [data-testid="entity-header"] > div[style*="--background-base"]:first-child { background: linear-gradient(var(--sb-page, var(--background-base)), color-mix(in srgb, var(--sb-page, var(--background-base)) 38%, var(--sb-bg))) !important; }
    #main-view :is([data-testid="entity-header"] + div, [data-testid="entity-header"] + div > div)[style*="--background-base"]:empty { height: 140px !important; background: linear-gradient(color-mix(in srgb, var(--sb-page, var(--background-base)) 38%, var(--sb-bg)), var(--sb-bg)) !important; }
    #main-view [data-testid="topbar-content"] span { font-size: 16px !important; font-weight: 700 !important; color: #fff !important; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    body.sb-clean-list [data-testid="artist-page"] [data-testid="entityTitle"] h1 { font-size: clamp(32px, 10.5vw, 46px) !important; line-height: 1.05 !important; }
    body.sb-clean-list [data-testid="entity-header"] { padding-bottom: 0 !important; }
    body.sb-clean-list [data-testid="action-bar"] { height: auto !important; padding: 0 16px !important; }
    body.sb-clean-list [data-testid="action-bar-row"] { flex-wrap: nowrap !important; gap: 20px !important; padding: 6px 0 10px !important; align-items: center; min-height: 60px; }
    body.sb-clean-list [data-testid="action-bar-row-trailing"] { display: none !important; }
    body.sb-clean-list [data-testid="action-bar-row"] > div:has(> [data-testid="play-button"]) { order: 10; padding: 0 !important; margin: 0 !important; flex: none !important; }
    body.sb-clean-list [data-testid="action-bar-row"] [data-testid="play-button"] { width: 48px !important; height: 48px !important; min-width: 48px !important; border-radius: 9999px !important; }
    body.sb-clean-list [data-testid="action-bar-row"]:not(:has([data-testid="action-bar-row-actions"] > button:not([data-testid]))) > div:has(> [data-testid="play-button"]) { margin-left: auto !important; }
    /* Shuffle sits next to play; saving for offline does not exist outside the desktop client. */
    body.sb-clean-list [data-testid="action-bar-row"] button:is([aria-label*="descarg" i], [aria-label*="download" i]) { display: none !important; }
    body.sb-clean-list [data-testid="action-bar-row-actions"] > button:not([data-testid]) { order: 9; }
    body.sb-clean-list [data-testid="action-bar-row-actions"] > button:not([data-testid]):not(button:not([data-testid]):not([aria-label*="descarg" i]):not([aria-label*="download" i]) ~ button) { margin-left: auto !important; }

    /* Track rows: cover, title, menu. Clean ellipsis + balanced highlight padding. */
    body.sb-clean-list [role="grid"] > [role="presentation"]:has(> [role="presentation"] > [role="row"] > [role="columnheader"]) { display: none !important; }
    body.sb-clean-list [data-testid="tracklist-row"] { grid-template-columns: minmax(0, 1fr) auto !important; grid-gap: 8px !important; padding: 0 8px !important; margin-inline: -8px !important; border-radius: 8px !important; align-items: center !important; }
    body.sb-clean-list [data-testid="tracklist-row"] > [role="gridcell"] { min-width: 0 !important; }
    /* Lists without a number column (search results) carry the title in the first cell instead of the second. */
    body.sb-clean-list [data-testid="tracklist-row"]:not([data-sb-nonum]) > [role="gridcell"]:not([aria-colindex="2"]):not(:last-child) { display: none !important; }
    body.sb-clean-list [data-testid="tracklist-row"][data-sb-nonum] > [role="gridcell"]:not(:first-child):not(:last-child) { display: none !important; }
    body.sb-clean-list #searchPage [data-testid="tracklist-row"] { margin-inline: 0 !important; padding-inline: 0 !important; }
    body.sb-clean-list #searchPage [data-testid="tracklist-row"] > :first-child { padding-inline-start: 0 !important; }
    body.sb-clean-list #searchPage [data-testid="tracklist-row"] > :first-child > :first-child { margin-inline-start: 0 !important; }
    body.sb-clean-list [data-testid="tracklist-row"] > :last-child > :not([data-testid="more-button"]):not([aria-checked="true"]) { display: none !important; }
    body.sb-clean-list [data-testid="tracklist-row"] [data-testid="more-button"] { opacity: 1 !important; width: 44px !important; height: 48px !important; justify-content: center; margin-right: -8px !important; }
    #main-view div:has(> [data-testid="track-list"]) + button, #main-view div:has(> [data-testid="track-list"]) + button > div { padding-inline: 0 !important; }
    body.sb-clean-list [data-testid="tracklist-row"]:active { background: rgba(var(--spice-rgb-text, 255,255,255), .1) !important; box-shadow: -8px 0 0 rgba(var(--spice-rgb-text, 255,255,255), .1), 8px 0 0 rgba(var(--spice-rgb-text, 255,255,255), .1); }

    /* Video previews: Spotify's desktop window becomes a full-screen vertical feed. Swiping moves between clips. */
    [data-testid="watch-feed-view"] { position: fixed !important; inset: 0 !important; z-index: 80; width: 100% !important; height: 100dvh !important; max-width: none !important; aspect-ratio: auto !important; border: 0 !important; border-radius: 0 !important; container-type: normal !important; background-image: none !important; overflow: hidden; }
    body.sb-feed :is(#sb-nav, #sb-mini, #sb-back, [data-testid="now-playing-bar"]) { visibility: hidden !important; }
    div:has(> [data-testid="watch-feed-view"]) { backdrop-filter: none !important; }
    [data-testid="watch-feed-view"] > div { position: absolute !important; inset: 0 !important; display: block !important; padding: 0 !important; }
    [data-testid="watch-feed-view"] > div::after { content: ""; position: absolute; inset: 0; z-index: 1; pointer-events: none; background: linear-gradient(#0000008c, #0000 18%, #0000 48%, #000000d9); }
    [data-testid="watch-feed-view"] > div > :nth-child(2) { position: absolute !important; inset: 0 !important; width: 100% !important; height: 100% !important; padding: 0 !important; }
    [data-testid="watch-feed-view"] > div > :nth-child(2) > :nth-child(2) { display: none !important; }
    [data-testid="watch-feed-view"] > div > :nth-child(2) > :first-child { inset: 0 !important; width: 100% !important; height: 100% !important; padding: 0 !important; gap: 2px !important; overscroll-behavior: contain; touch-action: pan-y; }
    [data-testid="watch-feed-view"] > div > :nth-child(2) > :first-child > div { flex: none !important; width: 100% !important; height: calc(100% - 2px) !important; margin: 0 !important; padding: 0 !important; display: flex !important; }
    [data-testid="watch-feed-view"] > div > :nth-child(2) > :first-child > div > div { inset: 0 !important; margin: 0 !important; flex: 1 1 100% !important; width: 100% !important; height: 100% !important; aspect-ratio: auto !important; border-radius: 0 !important; }
    [data-testid="watch-feed-view"] > div > :nth-child(2) > :first-child > div > div > div { animation: none !important; width: 100% !important; aspect-ratio: auto !important; border-radius: 0 !important; }
    [data-testid="watch-feed-view"] > div > :nth-child(2) > :first-child > div > div > div::after { display: none !important; }
    [data-testid="watch-feed-view"] > div > :first-child > div:nth-child(3) :is(a, span) { white-space: nowrap; }
    [data-testid="watch-feed-view"] > div > :nth-child(2) > :first-child > div > div:has(video), [data-testid="watch-feed-view"] > div > :nth-child(2) > :first-child > div > div:has(video) div { width: 100% !important; height: 100% !important; margin: 0 !important; aspect-ratio: auto !important; border-radius: 0 !important; }
    [data-testid="watch-feed-view"] > div > :nth-child(2) > :first-child video { width: 100% !important; height: 100% !important; object-fit: cover !important; }
    /* What is playing, bottom left, clear of the buttons. */
    [data-testid="watch-feed-view"] > div > :first-child { position: absolute !important; inset: 0 !important; z-index: 2; width: auto !important; height: auto !important; display: flex !important; flex-direction: column !important; justify-content: flex-end !important; gap: 12px !important; box-sizing: border-box; pointer-events: none;
      padding: calc(20px + var(--sb-safe-t)) 80px calc(32px + var(--sb-safe-b)) 16px !important; }
    [data-testid="watch-feed-view"] > div > :first-child :is(a, button) { pointer-events: auto; }
    [data-testid="watch-feed-view"] > div > :first-child > div:first-child { margin-bottom: auto; padding-inline-end: 24px; }
    [data-testid="watch-feed-view"] > div > :first-child > div { min-width: 0; min-height: 0 !important; padding: 0 !important; gap: 8px !important; }
    [data-testid="watch-feed-view"] > div > :first-child > div > div { max-width: 100% !important; min-height: 0 !important; }
    [data-testid="watch-feed-view"] [data-testid="watch-feed-title"] { font-size: 16px !important; line-height: 22px !important; font-weight: 700 !important; display: -webkit-box; -webkit-line-clamp: 1; color: #fff !important; }
    [data-testid="watch-feed-view"] > div > :first-child > div:nth-child(2) a { color: #fff !important; }
    [data-testid="watch-feed-view"] > div > :first-child > div:nth-child(2) > :first-child :is(div, a) { min-height: 0 !important; font-size: 24px !important; line-height: 1.2 !important; font-weight: 800 !important; letter-spacing: -.02em; -webkit-line-clamp: 2 !important; }
    [data-testid="watch-feed-view"] > div > :first-child > div:nth-child(2) > :nth-child(2) { display: block !important; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    [data-testid="watch-feed-view"] > div > :first-child > div:nth-child(2) > :nth-child(2) * { display: inline !important; font-size: 15px !important; color: #ffffffd9 !important; }
    /* The cover repeats what the clip already shows; only the progress line stays, along the bottom edge. */
    [data-testid="watch-feed-view"] > div > :first-child > div:nth-child(2) > :nth-child(3) { position: static !important; height: 0 !important; margin: 0 !important; }
    [data-testid="watch-feed-view"] > div > :first-child > div:nth-child(2) > :nth-child(3) img { display: none !important; }
    [data-testid="watch-feed-view"] [data-testid="watch-feed-progress-bar"] { position: absolute !important; left: 16px; right: 16px; bottom: calc(14px + var(--sb-safe-b)); width: auto !important; height: 3px !important; }
    [data-testid="watch-feed-view"] > div > :first-child > div:nth-child(3) button { min-height: 40px !important; white-space: nowrap; }
    [data-testid="watch-feed-view"] > div > :first-child > div:nth-child(3) > div { flex-wrap: nowrap !important; min-width: 0; }
    [data-testid="watch-feed-view"] > div > :first-child > div:nth-child(3) > :nth-child(2) { height: 40px !important; overflow: auto hidden !important; scrollbar-width: none; pointer-events: auto; }
    /* Actions within reach of the thumb. */
    [data-testid="watch-feed-view"] > div > :nth-child(3) { position: absolute !important; inset: 0 !important; z-index: 3; width: auto !important; height: auto !important; padding: 0 !important; pointer-events: none; }
    [data-testid="watch-feed-view"] > div > :nth-child(3) > :first-child { position: absolute; top: calc(6px + var(--sb-safe-t)); right: 8px; gap: 0 !important; pointer-events: auto; }
    [data-testid="watch-feed-view"] > div > :nth-child(3) > :nth-child(2) { position: absolute; right: 8px; bottom: calc(32px + var(--sb-safe-b)); gap: 8px; padding: 0 !important; align-items: center; pointer-events: auto; }
    [data-testid="watch-feed-view"] > div > :nth-child(3) :is(button, [role="button"]) { min-width: 48px !important; min-height: 48px !important; padding: 0 !important; display: inline-flex !important; align-items: center; justify-content: center; color: #fff !important; }
    [data-testid="watch-feed-view"] > div > :nth-child(3) button svg { width: 26px !important; height: 26px !important; fill: currentColor; filter: drop-shadow(0 1px 3px #0009); }
    [data-testid="watch-feed-view"] > div > :nth-child(3) > :nth-child(3) { visibility: hidden !important; }

    /* Theme guard: desktop themes rebuild the window grid and float its panels. The phone frame wins over all of them. */
    html:not(#sb-none), html > body:not(#sb-none) { margin: 0 !important; padding: 0 !important; border: 0 !important; background-color: var(--sb-bg) !important; }
    /* Transparent-window themes have nothing behind them on Android: the scheme colour stands in for the desktop. */
    html:not(#sb-none):not(#sb-none) { background-color: var(--spice-base, #121212) !important; }
    html body #main:not(#sb-none), html body #main:not(#sb-none) > div:first-of-type { margin: 0 !important; padding: 0 !important; border: 0 !important; inset: 0 !important; transform: none !important; }
    html body #main-view:not(#sb-none) > * { border: 0 !important; margin: 0 !important; border-radius: 0 !important; }
    html body #main-view [data-testid="action-bar"]:not(#sb-none), html body #main-view [data-testid="action-bar-row"]:not(#sb-none) { position: static !important; width: 100% !important; max-width: none !important; margin: 0 !important; transform: none !important; float: none !important; box-sizing: border-box; }
    html body #main-view [data-testid="action-bar"]:not(#sb-none) { padding: 0 16px !important; }
    html body ${GRID}:not(#sb-none) {
      padding: 0 0 calc(var(--sb-nav) + var(--sb-safe-b)) 0 !important; border: 0 !important; inset: auto !important; transform: none !important; display: grid !important; grid-template-areas: "top-banner" "global-nav" "main-view" "now-playing-bar" !important; grid-template-columns: minmax(0, 1fr) !important;
      grid-template-rows: auto auto minmax(0, 1fr) auto !important; width: 100% !important; margin: 0 !important; gap: 0 !important; background-color: var(--sb-bg) !important; }
    html body #main-view:not(#sb-none) { display: flex !important; border: 0 !important; grid-area: main-view !important; position: relative !important; inset: auto !important; width: 100% !important; max-width: none !important; margin: 0 !important; padding: 0 !important; transform: none !important; }
    html body #main-view:not(#sb-none)::before, html body #main-view:not(#sb-none)::after { display: none !important; }
    html body [data-testid="global-nav-bar"]:not(#sb-none) { position: relative !important; inset: auto !important; width: 100% !important; transform: none !important; }
    html body [data-testid="global-nav-bar"]:not(#sb-none)::before { position: static !important; transform: none !important; margin: 0 !important; }
    html body #main-view :is([data-testid="album-page"], [data-testid="playlist-page"], [data-testid="artist-page"], [data-testid="track-page"], [data-testid="home-page"]) { padding-inline: 0 !important; padding-top: 0 !important; margin: 0 !important; }
    html body #main-view [data-testid="entity-header"] { margin: 0 !important; border-radius: 0 !important; width: 100% !important; }
    html body #main-view [data-testid="entity-header"] [data-testid="creator-link"] { font-size: 13px !important; line-height: inherit !important; }
    html body #main-view [data-testid="carousel-scroller"] [data-encore-id="card"]:not(#sb-none) { display: flex !important; }
    html body #main-view [data-encore-id="card"] div:has(> a > [id^="card-title"]) { align-items: flex-start !important; text-align: start !important; }
    html body #main-view [data-encore-id="card"] :is([data-encore-id="cardTitle"], [id^="card-title"]) { margin: 0 !important; padding: 0 !important; text-align: start !important; color: var(--sb-text) !important; }
    html body #main-view [data-encore-id="card"] :is([data-encore-id="cardSubtitle"], [id^="card-subtitle"]), html body #main-view [data-encore-id="card"] [id^="card-subtitle"] * { color: var(--spice-subtext, #b3b3b3) !important; }
    html body.sb-clean-list #main-view [data-testid="track-list"]:not(#sb-none) { display: block !important; margin: 0 !important; padding: 0 !important; width: 100% !important; }
    html body.sb-clean-list #main-view :is([data-testid="album-page"], [data-testid="playlist-page"]) div:has(> [data-testid="track-list"]) { margin-inline: 0 !important; padding-inline: 0 !important; }
    html body.sb-clean-list #main-view :is([data-testid="album-page"], [data-testid="playlist-page"]) > .contentSpacing { margin-inline: 0 !important; padding-inline: 16px !important; box-sizing: border-box; }
    html body.sb-clean-list #main-view div:has(> div > [data-testid="action-bar"]) { inset: auto !important; width: 100% !important; margin: 0 !important; }
    html body.sb-clean-list #main-view [data-testid="action-bar-row"] div:has(> [data-testid="play-button"]) { display: block !important; position: static !important; opacity: 1 !important; visibility: visible !important; transform: none !important; }
    html body.sb-clean-list #main-view [data-testid="action-bar-row"]:not(#sb-none) [data-testid="play-button"]:not(#sb-none) { display: inline-flex !important; position: relative !important; inset: auto !important; opacity: 1 !important; visibility: visible !important; transform: none !important; margin: 0 !important; width: 48px !important; height: 48px !important; min-width: 48px !important; max-width: none !important; max-height: none !important; }
    html body [data-tippy-root]:not(#sb-none) > #context-menu { margin: 0 !important; padding: 0 !important; }

    /* Genre, profile and concert headers fade into the page without a visible seam. */
    #main-view [data-testid="entity-header"] > div:empty:not([style]) { background-image: linear-gradient(#0000, #00000080) !important; }
    #main-view div[style*="background-color"]:empty:not([data-testid="entity-header"] *) { background-image: linear-gradient(#00000080, var(--sb-bg)) !important; }
    /* Card grids: two aligned columns on the page margin. */
    /* Spotify counts columns from the container width, so the container keeps its size and the cards carry the margin. */
    #main-view main > section:not(#searchPage) [data-testid="grid-container"] > [data-encore-id="card"], #main-view main > section:not(#searchPage) [data-testid="grid-container"] > div > [data-encore-id="card"] { --box-padding: 0px !important; padding: 0 2px 0 12px !important; width: 100% !important; box-sizing: border-box; }
    #main-view main > section:not(#searchPage) [data-testid="grid-container"] > [data-encore-id="card"]:nth-child(even), #main-view main > section:not(#searchPage) [data-testid="grid-container"] > div:nth-child(even) > [data-encore-id="card"] { padding: 0 12px 0 2px !important; }
    #main-view [data-testid="entity-header"] h1 { white-space: normal !important; overflow-wrap: break-word; }
    #main-view [data-testid="carousel-scroller"]:has([data-testid="concert-card"]) [role="grid"] { padding-inline: 0 !important; }
    #main-view a[data-testid="concert-card"] { padding: 0 !important; width: 100% !important; }
    #main-view [data-testid="settings-page"] { padding: calc(64px + var(--sb-safe-t)) 16px 32px !important; }
    /* A thumb cannot aim at an artist name inside a card: the whole card is the target. */
    #main-view [data-encore-id="card"] :is([data-encore-id="cardSubtitle"], [id^="card-subtitle"]) a { pointer-events: none; }

    /* Touch only: no keyboard hints, no highlight left behind after a tap, no text selection on things you hold. */
    [data-tippy-root]:has(kbd) { display: none !important; }
    #main-view [data-testid="tracklist-row"]:not(:active) { background-color: transparent !important; }
    #main-view :is([data-testid="tracklist-row"], [data-encore-id="card"], [data-encore-id="chip"]), #Desktop_LeftSidebar_Id [role="gridcell"], #context-menu, #Desktop_PanelContainer_Id li { user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
    [data-sb-t="1"] { opacity: 1 !important; visibility: visible !important; pointer-events: auto !important; }
    dialog[open] button:not([role="switch"]), [role="dialog"][aria-modal="true"]:not(#onetrust-consent-sdk *) button:not([role="switch"]) { min-height: 44px; }
    dialog[open] button:has(> svg:only-child), #Desktop_PanelContainer_Id button:has(> svg:only-child) { min-width: 44px !important; min-height: 44px !important; }
    [data-tippy-root]:not(:has(> #context-menu)):not(#context-menu *) { max-width: calc(100vw - 16px) !important; }
    /* Keyboard letters beside each option ("P", "L", "Q") mean nothing without a keyboard. */
    #context-menu [role^="menuitem"] :is(kbd, div[aria-hidden="true"]:has(> [data-encore-id="type"], > [data-encore-id="text"])) { display: none !important; }
    html body #context-menu [role^="menuitem"]:not(:active):not([aria-expanded="true"]):not(#sb-none) { background-color: transparent !important; }
    /* Spotify's notices: a readable strip above the player instead of a box cut off at the right edge. */
    html body .notistack-SnackbarContainer:not(#sb-none) { position: fixed !important; inset: auto 12px calc(var(--sb-nav) + var(--sb-safe-b) + var(--sb-bar, 0px) + 8px) 12px !important; width: auto !important; max-width: none !important; min-width: 0 !important; margin: 0 !important; transform: none !important; align-items: stretch !important; }
    html body:not(.sb-has-track) .notistack-SnackbarContainer:not(#sb-none) { bottom: calc(var(--sb-nav) + var(--sb-safe-b) + 84px) !important; }
    html body .notistack-SnackbarContainer:not(#sb-none) :is(.notistack-CollapseWrapper, .notistack-Snackbar, .notistack-Snackbar > div) { width: 100% !important; max-width: none !important; min-width: 0 !important; box-sizing: border-box; }
    html body .notistack-SnackbarContainer:not(#sb-none) [data-encore-id="box"], html body .notistack-SnackbarContainer:not(#sb-none) .notistack-Snackbar > div > div { width: 100% !important; max-width: none !important; box-sizing: border-box; border-radius: 10px !important; background: var(--sb-text) !important; color: var(--sb-bg) !important; }
    html body .notistack-SnackbarContainer:not(#sb-none) :is(span, p, a, button) { color: var(--sb-bg) !important; font-size: 14px !important; line-height: 19px !important; text-align: start !important; }

    /* Spotify's context menus become bottom sheets */
    [data-tippy-root]:has(> #context-menu) { position: fixed !important; inset: auto 0 0 0 !important; transform: none !important; width: 100% !important; max-width: none !important; z-index: 120 !important; border: 0 !important; border-radius: 0 !important; background: none !important; }
    [data-tippy-root]:has(> #context-menu)::before { content: ""; position: fixed; inset: 0; width: auto; height: auto; border-radius: 0; backdrop-filter: none; background: #000a; animation: sb-fade .18s ease; }
    #context-menu { position: relative; width: 100% !important; max-width: none !important; border: 0 !important; background: none !important; box-shadow: none !important; backdrop-filter: none !important; animation: sb-up .26s var(--sb-ease); }
    /* The profile menu keeps its list one level deeper than the others. */
    #context-menu > div:not([role]):not([data-tippy-root]) { width: 100% !important; max-width: none !important; max-height: none !important; margin: 0 !important; padding: 0 !important; border: 0 !important; background: none !important; }
    html body #context-menu > [role="menu"], html body #context-menu > div:not([data-tippy-root]) > [role="menu"] { width: 100% !important; max-width: none !important; max-height: 74dvh !important; overflow: hidden auto !important; box-sizing: border-box; margin: 0 !important; border: 0 !important;
      border-radius: 18px 18px 0 0 !important; padding: 22px 8px calc(16px + var(--sb-safe-b)) !important; background: var(--sb-raise) !important; box-shadow: none !important; backdrop-filter: none !important; }
    #context-menu > [role="menu"]::before, #context-menu > div:not([data-tippy-root]) > [role="menu"]::before { content: ""; position: absolute; top: 9px; left: calc(50% - 18px); width: 36px; height: 4px; border-radius: 4px; background: #ffffff4d; }
    #context-menu [role="menu"] :is(ul, section, [role="group"]) { width: 100% !important; max-width: none !important; height: auto !important; max-height: none !important; margin-inline: 0 !important; box-sizing: border-box; }
    #context-menu [role="menuitem"]:has(> * > div) { height: auto !important; max-height: none !important; white-space: normal !important; }
    #context-menu [role="menuitem"][aria-disabled="true"] { opacity: .72 !important; }
    #context-menu [role="menuitem"], #context-menu [role="menuitemcheckbox"] { min-height: 50px !important; padding-inline: 12px !important; border-radius: 8px; }
    #context-menu [role="menuitem"] span { font-size: 15.5px !important; line-height: 20px !important; }
    /* Submenus slide over the first sheet instead of opening sideways off the screen. */
    #context-menu [data-tippy-root] { position: fixed !important; inset: auto 0 0 0 !important; transform: none !important; width: 100% !important; max-width: none !important; animation: sb-up .24s var(--sb-ease); }
    #context-menu [role="menu"] [role="menu"] { width: 100% !important; max-width: none !important; min-height: min(300px, 50dvh); max-height: 74dvh !important; overflow: hidden auto !important; box-sizing: border-box; margin: 0 !important; border: 0 !important;
      border-radius: 18px 18px 0 0 !important; padding: 18px 8px calc(16px + var(--sb-safe-b)) !important; background: var(--sb-raise) !important; box-shadow: 0 -8px 30px #0008 !important; }
    #context-menu li:has(> a[href^="spotify:"]), #context-menu > [role="menu"] > li:last-child:has(path[d^="M8.319.006A8"]) { display: none !important; }
    @keyframes sb-up { from { transform: translateY(100%); } }
    @keyframes sb-fade { from { opacity: 0; } }

    /* Mini player. Spotify's own bar stays mounted but unseen, because its buttons still drive a few actions. */
    body.sb-has-track { --sb-bar: 68px; }
    body.sb-has-track div:has(> [data-testid="now-playing-bar"]), div:has(> [data-testid="now-playing-bar"]):not(:has([data-testid="signup-bar"])) {
      position: fixed !important; left: 0; bottom: 0; width: 100% !important; opacity: 0 !important; pointer-events: none !important; z-index: -1 !important; }
    #sb-mini { display: none; position: fixed; left: 8px; right: 8px; bottom: calc(var(--sb-nav) + var(--sb-safe-b) + 6px); height: 58px; z-index: 41; box-sizing: border-box; padding: 0 6px 0 9px; align-items: center; gap: 4px; overflow: hidden;
      border-radius: 10px; background: var(--sb-tint, #333); color: #fff; touch-action: none; user-select: none; -webkit-user-select: none;
      box-shadow: inset 0 1px 0 rgba(255,255,255,.10), 0 6px 20px rgba(0,0,0,.44); transition: background-color .4s ease; }
    body.sb-lyrics #sb-mini { z-index: 67; }
    body:not(.sb-float) #sb-mini { left: 0; right: 0; bottom: calc(var(--sb-nav) + var(--sb-safe-b)); border-radius: 0; }
    body.sb-has-track #sb-mini { display: flex; }
    body:fullscreen #sb-mini { z-index: 95; }
    #sb-mini .m-in { flex: 1; min-width: 0; display: flex; align-items: center; gap: 10px; height: 100%; transition: transform .22s ease, opacity .22s ease; }
    #sb-mini img { width: 42px; height: 42px; border-radius: 6px; object-fit: cover; background: #0004; flex: none; }
    #sb-mini .m-t { min-width: 0; flex: 1; }
    #sb-mini .m-t > * { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; line-height: 1.32; }
    #sb-mini b { font-size: 13.5px; font-weight: 700; } #sb-mini .m-t span { font-size: 12px; opacity: .82; }
    #sb-mini button { flex: none; width: 42px; height: 48px; padding: 0; border: 0; background: none; color: #fff; display: flex; align-items: center; justify-content: center; }
    #sb-mini button:active { transform: scale(.88); } #sb-mini button.on { color: var(--spice-accent, #1db954); }
    #sb-mini svg { width: 22px; height: 22px; } #sb-mini [data-m="play"] svg { width: 26px; height: 26px; }
    #sb-mini-prog { position: absolute; left: 10px; right: 10px; bottom: 0; height: 2.5px; border-radius: 2px; background: #ffffff38; pointer-events: none; overflow: hidden; }
    #sb-mini-prog > i { display: block; height: 100%; transform: scaleX(0); transform-origin: left; background: #fff; }

    /* Lyrics & Spicy Lyrics */
    body.sb-lyrics ${GRID} > div:has([data-testid="lyrics-line"]) {
      grid-area: auto !important; position: fixed !important; left: 0; right: 0; top: 0; bottom: auto !important; z-index: 65;
      width: auto !important; height: calc(100dvh - var(--sb-bar, 0px) - var(--sb-nav)) !important; min-height: 0 !important; max-height: none !important; margin-top: 0 !important; overflow: clip !important; background: var(--spice-main, #121212); box-sizing: border-box;
    }
    body.sb-lyrics ${GRID} > div:has([data-testid="lyrics-line"]) div:has([data-testid="lyrics-line"]) {
      position: static !important; width: 100% !important; min-width: 0 !important; max-width: 100% !important;
      height: auto !important; transform: none !important; overflow: visible !important; box-sizing: border-box;
      padding-top: 0 !important; margin-top: 0 !important;
    }
    body.sb-lyrics ${GRID} > div:has([data-testid="lyrics-line"]) > div:has([data-testid="lyrics-line"]) { height: 100% !important; overflow: auto !important; }
    body.sb-lyrics ${GRID} > div:has([data-testid="lyrics-line"]) div:has(> div > [data-testid="lyrics-line"]) { padding-top: calc(var(--sb-hd, 9vh) + 1vh) !important; }
    body.sb-lyrics ${GRID} > div:has([data-testid="lyrics-line"]) div:has(> [data-testid="lyrics-line"]) > :not([data-testid="lyrics-line"]) { padding: 0 20px; margin-top: 0 !important; box-sizing: border-box; }
    body.sb-lyrics [data-testid="lyrics-line"] { width: auto !important; padding: 0 20px; box-sizing: border-box; }
    body.sb-lyrics [data-testid="lyrics-line"]:hover, body.sb-lyrics [data-testid="lyrics-line"]:hover * { text-decoration: none !important; }
    body.sb-lyrics [data-testid="lyrics-line"]:hover:not(.sb-act), body.sb-lyrics [data-testid="lyrics-line"]:hover:not(.sb-act) * { color: var(--sb-lyr) !important; }
    body.sb-lyrics [data-testid="lyrics-line"], body.sb-lyrics [data-testid="lyrics-line"] * { text-wrap: wrap !important; }
    body.sb-lyrics [data-testid="now-playing-bar"], body.sb-lyrics [data-testid="global-nav-bar"], body.sb-lyrics .sb-hd { opacity: 1 !important; visibility: visible !important; pointer-events: auto !important; }
    .sb-hd { flex-wrap: wrap !important; row-gap: 4px; padding: calc(8px + var(--sb-safe-t)) 16px 8px 60px !important; backdrop-filter: blur(12px); background: #0000004d; }
    .sb-hd > :first-child { flex: 1 0 100% !important; width: auto !important; }
    .sb-hd button > span:not(:has(svg)) { display: none !important; }
    .sb-hd * { min-width: 0 !important; }
    .sb-hd button:has(> span:not(:has(svg))) { padding-left: 12px; padding-right: 12px; }
    body:fullscreen.sb-lyrics ${GRID} > div:has([data-testid="lyrics-line"]) { top: 0 !important; height: calc(100dvh - var(--sb-bar, 0px)) !important; margin-top: 0 !important; z-index: 90; }
    body:fullscreen #sb-nav { display: none; }
    body:fullscreen .sb-hd { margin-top: max(var(--sb-safe-t), 4vh); }
    body:fullscreen.sb-lyrics ${GRID} > div:has([data-testid="lyrics-line"]) div:has(> div > [data-testid="lyrics-line"]) { padding-top: calc(var(--sb-hd, 9vh) + max(var(--sb-safe-t), 4vh) + 1vh) !important; }
    #sb-sl { display: none; position: fixed; left: 0; right: 0; top: 0; bottom: calc(var(--sb-bar, 0px) + var(--sb-nav) + var(--sb-safe-b)); z-index: 64; overflow: auto;
      scrollbar-width: none; background: #121212; color: #fff; overscroll-behavior: contain; clip-path: inset(0); }
    #sb-sl::before { content: ""; position: fixed; inset: -30% -30%; background: var(--sb-cov, none) center / cover; filter: blur(48px) saturate(1.7) brightness(.5);
      animation: sb-slr 50s linear infinite; pointer-events: none; z-index: -1; }
    @keyframes sb-slr { to { transform: rotate(360deg); } }
    body.sb-sl #sb-sl { display: block; isolation: isolate; }
    body.sb-sl ${GRID} > div:has([data-testid="lyrics-line"]) { visibility: hidden; }
    body.sb-sl [data-testid="lyrics-line"] { visibility: hidden; }
    body:fullscreen.sb-sl #sb-sl { top: 0; bottom: 0; z-index: 89; }
    #sb-sl::after { content: ""; position: fixed; left: 0; right: 0; top: 0; height: 112px; background: linear-gradient(#000000b3 45%, transparent); pointer-events: none; }
    #sb-sl-in { position: relative; padding: calc(var(--sb-hd, 9vh) + 22vh) 0 55vh; }
    #sb-sl .l { padding: 9px 22px; font-size: clamp(26px, 7.6vw, 42px); font-weight: 800; line-height: 1.18; transform-origin: left center; cursor: pointer;
      transform: scale(.86); opacity: .5; filter: blur(calc(min(var(--d, 6), 5) * .8px)); transition: transform .45s, opacity .45s, filter .45s; -webkit-tap-highlight-color: transparent; }
    #sb-sl .l.a { transform: none; opacity: 1; filter: none; }
    #sb-sl .l.p { opacity: .4; }
    #sb-sl .w { display: inline-block; margin-right: .27em; --p: 0; color: transparent; -webkit-background-clip: text; background-clip: text;
      background-image: linear-gradient(90deg, #fff calc(var(--p) * 120% - 20%), #ffffff59 calc(var(--p) * 120%)); }
    #sb-sl .l.p .w { --p: 1 !important; } #sb-sl .l.n .w { --p: 0 !important; }
    #sb-fs { display: none; position: fixed; right: 12px; top: calc(10px + var(--sb-safe-t)); z-index: 91; width: 44px; height: 44px; border: 1px solid rgba(255,255,255,.12); border-radius: 50%;
      background: #0006; color: #fff; align-items: center; justify-content: center; backdrop-filter: blur(12px); }
    body:fullscreen #sb-fs { top: max(var(--sb-safe-t), 4vh); }
    #sb-fs svg { width: 22px; height: 22px; fill: currentColor; }
    body.sb-sl #sb-fs { display: flex; }
    body:fullscreen.sb-lyrics { --sb-nav: 0px; }
    body:fullscreen.sb-sl #sb-sl { bottom: var(--sb-bar, 0px); }
    #sb-lm { display: none; position: fixed; right: 14px; bottom: calc(var(--sb-bar, 0px) + var(--sb-nav) + var(--sb-safe-b) + 14px); z-index: 92; width: 46px; height: 46px; border: 1px solid rgba(255,255,255,.12); border-radius: 50%;
      background: #000a; color: #fff; align-items: center; justify-content: center; backdrop-filter: blur(12px); }
    body:fullscreen #sb-lm { bottom: calc(var(--sb-bar, 0px) + 14px); }
    #sb-sy { display: none; position: fixed; right: 14px; bottom: calc(var(--sb-bar, 0px) + var(--sb-nav) + var(--sb-safe-b) + 70px); z-index: 92; width: 46px; height: 46px; border: 1px solid rgba(255,255,255,.12); border-radius: 50%;
      background: #000a; color: #fff; align-items: center; justify-content: center; backdrop-filter: blur(12px); }
    #sb-sy.on { background: #fff; color: #000; border-color: transparent; }
    body:fullscreen #sb-sy { bottom: calc(var(--sb-bar, 0px) + 70px); }
    body.sb-lyrics #sb-sy { display: flex; }
    #sb-sy svg, #sb-lm svg { width: 22px; height: 22px; fill: currentColor; }
    body.sb-lyrics #sb-lm { display: flex; }
    .sb-sheet { visibility: hidden; position: fixed; inset: 0; z-index: 110; display: flex; align-items: flex-end; background: transparent; transition: background-color .22s ease, visibility 0s .26s; }
    .sb-sheet.open { visibility: visible; background: #000000a6; transition: background-color .22s ease, visibility 0s; }
    .sb-sheet > div { position: relative; width: 100%; max-height: 86dvh; overflow: hidden auto; scrollbar-width: none; box-sizing: border-box; background: var(--spice-card, #202020); border-radius: 18px 18px 0 0; padding: 24px 8px calc(18px + var(--sb-safe-b)); transform: translateY(100%); transition: transform .26s var(--sb-ease); }
    .sb-sheet.open > div { transform: none; }
    .sb-sheet > div::before { content: ""; position: absolute; top: 9px; left: calc(50% - 18px); width: 36px; height: 4px; border-radius: 4px; background: #ffffff4d; }
    .sb-sheet h4 { margin: 0 16px 8px; font-size: 20px; line-height: 28px; font-weight: 700; color: var(--sb-text); }
    .sb-sheet button { display: flex; width: 100%; min-height: 52px; align-items: center; justify-content: space-between; gap: 16px; background: none; border: 0; border-radius: 8px; color: var(--sb-text); padding: 0 16px; text-align: left; font-family: inherit; font-size: 16px; line-height: 20px; font-weight: 500; cursor: pointer; }
    .sb-sheet button:active { background: rgba(var(--spice-rgb-text, 255,255,255), .1); }
    .sb-sheet button > span { flex: 1; min-width: 0; } .sb-sheet button > em { font-style: normal; font-size: 14px; color: var(--sb-dim); font-variant-numeric: tabular-nums; }
    .sb-sheet button > svg { width: 24px; height: 24px; flex: none; color: var(--sb-dim); }
    .sb-sheet button[aria-checked=true], .sb-sheet button.on > :is(em, svg) { color: var(--spice-accent, #1db954); }
    .sb-sheet button[aria-checked=true] { font-weight: 700; }
    .sb-sheet button[aria-checked=true]::after { content: ""; width: 14px; height: 7px; border: solid currentColor; border-width: 0 0 2px 2px; transform: rotate(-45deg) translate(2px, -3px); }
    .sb-sheet .sb-what { display: flex; align-items: center; gap: 12px; padding: 0 16px 12px; }
    .sb-sheet .sb-what img { width: 48px; height: 48px; border-radius: 6px; object-fit: cover; } .sb-sheet .sb-what div { min-width: 0; }
    .sb-sheet .sb-what :is(b, span) { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .sb-sheet .sb-what b { font-size: 16px; font-weight: 700; } .sb-sheet .sb-what span { font-size: 14px; color: var(--sb-dim); }
    #sb-sl .l.i { letter-spacing: .3em; }
    #sb-sl.still .l { transform: none; opacity: .95; filter: none; cursor: default; font-size: clamp(22px, 6vw, 34px); }
    #sb-x { display: none; position: fixed; left: 12px; top: calc(10px + var(--sb-safe-t)); z-index: 91; width: 44px; height: 44px; border: 1px solid rgba(255,255,255,.12); border-radius: 50%; background: #0006; color: #fff; font-size: 26px; backdrop-filter: blur(12px); }
    body:fullscreen #sb-x { top: max(var(--sb-safe-t), 4vh); }
    body:is(.sb-own, .sb-sl) #sb-x { display: block; }
    #sb-nolyr { display: none; position: fixed; left: 0; right: 0; top: 0; bottom: calc(var(--sb-bar, 0px) + var(--sb-nav) + var(--sb-safe-b)); z-index: 66;
      align-items: center; justify-content: center; background: #121212 center / cover no-repeat; color: #fff; font-size: 22px; font-weight: 800; }
    #sb-nolyr::before { content: ""; position: absolute; inset: 0; background: linear-gradient(#121212cc, #121212f2); backdrop-filter: blur(24px); }
    #sb-nolyr span { position: relative; }
    body.sb-nolyr #sb-nolyr { display: flex; }
    body.sb-lyrics ${GRID} > div:has([data-testid="lyrics-line"]) div:has([data-testid="lyrics-line"]) + div:not(:has([data-testid="lyrics-line"])) { height: 4vh !important; min-height: 0 !important; }
    [role="dialog"]:not(#onetrust-consent-sdk *) { max-width: calc(100vw - 16px) !important; min-width: 0 !important; box-sizing: border-box; }
    [role="dialog"]:not(#onetrust-consent-sdk *):not(#Desktop_LeftSidebar_Id *):not(.sp-pop *) > :is(div, form) { width: 100% !important; min-width: 0 !important; max-width: 100% !important; box-sizing: border-box; }
    dialog[open] { inset: auto 0 0 0 !important; width: 100% !important; max-width: 100% !important; max-height: 86dvh !important; margin: 0 !important; padding-bottom: var(--sb-safe-b) !important; border: 0 !important; border-radius: 18px 18px 0 0 !important; box-sizing: border-box; animation: sb-up .26s var(--sb-ease); }
    dialog[open] > div { width: 100% !important; min-width: 0 !important; max-width: 100% !important; margin: 0 !important; box-sizing: border-box; }
    #onetrust-banner-sdk { width: 100% !important; max-width: 100% !important; left: 0 !important; right: 0 !important; max-height: 70dvh !important; overflow: auto !important; background: var(--spice-card, #282828) !important; border: 0 !important; border-radius: 18px 18px 0 0 !important; }
    #onetrust-banner-sdk :is(h2, h3, p, div, a, span) { color: var(--sb-text) !important; }
    #onetrust-banner-sdk button { border-radius: 999px !important; text-transform: none !important; letter-spacing: 0 !important; font-size: 14px !important; min-height: 48px !important; }
    html body #onetrust-consent-sdk #onetrust-banner-sdk button:is(#onetrust-accept-btn-handler, #onetrust-reject-all-handler) { background: var(--sb-text) !important; border-color: transparent !important; color: var(--sb-bg) !important; }
    #onetrust-banner-sdk .ot-link-btn, #onetrust-banner-sdk #onetrust-pc-btn-handler { color: var(--sb-text) !important; background: none !important; }
    body:not(.sb-has-track) #sb-nav::before { display: none; }
    [data-testid="signup-bar"] { align-items: center; gap: 12px; padding: 12px 16px !important; background: var(--sb-raise) !important; }
    [data-testid="signup-bar"] p { color: var(--sb-text) !important; }
    [data-testid="signup-bar"] > div:first-child { flex: 1 1 0 !important; min-width: 0 !important; width: auto !important; }
    [data-testid="signup-bar"] > div:first-child p { font-size: 12px !important; line-height: 1.3 !important; margin: 0; }
    [data-testid="signup-bar"] > div:first-child p:last-child { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
    [data-testid="signup-bar"] > div:first-child p:first-child { font-size: 12px !important; font-weight: 700; }
    [data-testid="signup-bar"] button > span { flex: none !important; padding: 8px 14px !important; font-size: 14px !important; white-space: nowrap; }
    [data-testid="now-playing-bar"]:has([data-testid="signup-bar"]) > :not([data-testid="signup-bar"]):not(:has([data-testid="signup-bar"])) { display: none !important; }
    [data-testid="global-nav-bar"] [id^="tippy-"], div[id^="tippy-"]:has([data-testid="hover-or-focus-tooltip"]) { display: none !important; }
    @keyframes sb-spin { to { transform: rotate(360deg); } }
    [data-testid="control-button-playpause"], #sb-np .sb-play { position: relative; }
    body.sb-buf [data-testid="control-button-playpause"] svg, body.sb-buf #sb-np .sb-play svg { opacity: 0; }
    body.sb-buf [data-testid="control-button-playpause"]::after, body.sb-buf #sb-np .sb-play::after {
      content: ""; position: absolute; inset: 24%; box-sizing: border-box; border-radius: 50%; pointer-events: none;
      border: 3px solid #0003; border-top-color: #000; animation: sb-spin .8s linear infinite; }
    body.sb-panel #main-view + div .os-scrollbar { display: none !important; }
    div:has(> [data-testid="now-playing-bar"]), [data-testid="now-playing-bar"] { margin: 0 !important; padding: 0 !important; min-width: 0 !important; width: 100% !important; box-sizing: border-box; }

    /* Expanded Full-Screen Mobile Now Playing Sheet */
    #sb-np { display: flex; visibility: hidden; transform: translateY(100%); position: fixed; inset: 0; z-index: 70; flex-direction: column; box-sizing: border-box;
      padding: calc(6px + var(--sb-safe-t)) 22px calc(14px + var(--sb-safe-b)); height: 100dvh; background: linear-gradient(var(--sb-tint, var(--spice-card, #303030)), var(--spice-main, #121212) 82%); color: #fff;
      font-family: inherit; user-select: none; -webkit-user-select: none; overflow: hidden; isolation: isolate; contain: strict; will-change: transform;
      transition: transform .3s cubic-bezier(.2,.8,.2,1), visibility 0s .3s; }
    body.sb-np-open #sb-np { visibility: visible; transform: none; transition: transform .3s cubic-bezier(.2,.8,.2,1), visibility 0s; }
    #sb-np.sb-drag { transition: none !important; }
    body:not(.sb-np-open) #sb-np *, body:not(.sb-np-open) #sb-np::before { animation: none !important; }
    body.sb-ambient #sb-np::before { content: ""; position: absolute; inset: -25%; z-index: -2;
      background: var(--sb-np-cov, none) center / cover no-repeat; filter: blur(60px) saturate(1.6) brightness(0.42); opacity: 0.92; pointer-events: none; transition: background-image .5s ease; }
    body.sb-ambient #sb-np::after { content: ""; position: absolute; inset: 0; z-index: -1;
      background: linear-gradient(180deg, rgba(0,0,0,0.22) 0%, rgba(0,0,0,0.58) 65%, rgba(0,0,0,0.88) 100%); pointer-events: none; }
    #sb-np button { background: none; border: 0; color: #fff; padding: 0; cursor: pointer; display: inline-flex; font-family: inherit;
      align-items: center; justify-content: center; transition: transform .15s ease, opacity .15s ease, color .18s ease; }
    #sb-np button:active { transform: scale(0.91); }
    #sb-np button.on { color: var(--spice-accent, #1db954); }
    #sb-np button:disabled { opacity: .3; }
    #sb-np svg { width: 24px; height: 24px; }
    #sb-np .sb-top { display: flex; align-items: center; height: 52px; margin: 0 -10px; gap: 4px; }
    #sb-np .sb-top button { flex: none; width: 48px; height: 48px; }
    #sb-np .sb-st-txt { flex: 1; min-width: 0; text-align: center; font-size: 13px; line-height: 18px; font-weight: 700; letter-spacing: .01em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; opacity: .92; }
    #sb-np .sb-cover { flex: 1 1 auto; min-height: 0; display: flex; align-items: center; justify-content: center; position: relative; touch-action: pan-y; padding: 6px 0; }
    #sb-np .sb-cover img { width: 100%; max-width: min(100%, 49dvh); max-height: 100%; aspect-ratio: 1; object-fit: cover; border-radius: min(var(--spice-radius, 8px), 12px); background: #0003;
      box-shadow: 0 14px 36px rgba(0,0,0,.48); transition: transform .38s cubic-bezier(.22,1,.36,1), border-radius .4s ease; }
    #sb-np.has-live .sb-cover img { max-width: min(100%, 43dvh); }
    body.sb-zoom.sb-paused #sb-np .sb-cover img { transform: scale(.92); }
    body.sb-vinyl #sb-np .sb-cover img { border-radius: 50% !important; animation: sb-spin 18s linear infinite; animation-play-state: paused; }
    body.sb-vinyl.sb-playing #sb-np .sb-cover img { animation-play-state: running; }
    #sb-np .sb-seek-hud { position: absolute; top: 50%; transform: translateY(-50%); padding: 10px 16px; border-radius: 999px;
      background: rgba(0,0,0,0.72); color: #fff; font-weight: 800; font-size: 15px; pointer-events: none; opacity: 0; transition: opacity .22s ease; }
    #sb-np .sb-seek-hud.left { left: 10px; }
    #sb-np .sb-seek-hud.right { right: 10px; }
    #sb-np .sb-seek-hud.show { opacity: 1; }
    /* The line being sung, right under the cover. Tapping it opens the whole lyric. */
    #sb-np .sb-live { flex: none; display: none; width: 100%; height: 54px; overflow: hidden; text-align: left; }
    #sb-np.has-live .sb-live { display: flex; justify-content: flex-start; align-items: center; }
    #sb-np .sb-live span { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; font-size: 19px; line-height: 24px; font-weight: 700; letter-spacing: -.01em; text-wrap: balance; }
    #sb-np .sb-live span.in { animation: sb-line .32s var(--sb-ease); }
    @keyframes sb-line { from { transform: translateY(14px); opacity: 0; filter: blur(3px); } }
    #sb-np .sb-meta { display: flex; align-items: center; gap: 10px; margin-top: 12px; }
    #sb-np .sb-meta > div { flex: 1; min-width: 0; } #sb-np .sb-meta button { width: 48px; height: 48px; margin-right: -10px; } #sb-np .sb-meta svg { width: 26px; height: 26px; }
    #sb-np .sb-title { font-size: 20px; line-height: 26px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; cursor: pointer; }
    #sb-np.no-live .sb-title { font-size: 24px; line-height: 30px; letter-spacing: -.02em; }
    #sb-np .sb-artist { font-size: 15px; line-height: 21px; color: #ffffffbd; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; cursor: pointer; }
    #sb-np input[type=range] { appearance: none; width: 100%; margin: 6px 0 0; height: 34px; background: transparent; touch-action: none; }
    #sb-np input[type=range]::-moz-range-track { height: 4px; border-radius: 4px; background: #ffffff38; }
    #sb-np input[type=range]::-moz-range-progress { height: 4px; border-radius: 4px; background: #fff; }
    #sb-np input[type=range]::-moz-range-thumb { width: 13px; height: 13px; border: 0; border-radius: 50%; background: #fff; transition: transform .12s ease; }
    #sb-np input[type=range]:active::-moz-range-thumb { transform: scale(1.45); }
    #sb-np input[type=range]::-webkit-slider-runnable-track { height: 4px; border-radius: 4px; background: #ffffff38; }
    #sb-np input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; width: 13px; height: 13px; margin-top: -4.5px; border: 0; border-radius: 50%; background: #fff; }
    #sb-np .sb-times { display: flex; justify-content: space-between; font-size: 12px; line-height: 16px; font-variant-numeric: tabular-nums; color: #ffffffbd; margin-top: -6px; }
    #sb-np .sb-ctl { display: flex; align-items: center; justify-content: space-between; margin: 8px -10px 0; }
    #sb-np .sb-ctl button { width: 52px; height: 52px; }
    #sb-np .sb-ctl button:is([data-a=prev], [data-a=next]) svg { width: 34px; height: 34px; }
    #sb-np .sb-ctl button.sb-play { width: 66px; height: 66px; border-radius: 50%; background: #fff; color: #000; box-shadow: 0 6px 18px rgba(0,0,0,.32); }
    #sb-np .sb-ctl button.sb-play svg { width: 32px; height: 32px; }
    #sb-np .sb-bot { display: flex; align-items: center; gap: 2px; margin: 10px -8px 0; }
    #sb-np .sb-bot button { width: 46px; height: 46px; flex: none; }
    #sb-np .sb-bot button[data-a=connect] { width: auto; min-width: 44px; max-width: 44vw; padding: 0 8px; gap: 6px; border-radius: 999px; }
    #sb-np .sb-bot button[data-a=connect] svg { flex: none; width: 21px; height: 21px; }
    #sb-np .sb-bot .sb-dev-name { font-size: 12px; font-weight: 600; color: var(--spice-accent, #1db954); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 30vw; }
    #sb-np .sb-bot .sb-dev-name:empty { display: none; }
    #sb-np .sb-bot .sb-now { flex: 1; width: auto; min-width: 0; font-size: 12.5px; font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; text-align: center; padding: 0 4px; }
    @media (orientation: landscape) and (max-height: 520px) {
      #sb-np { display: grid; grid-template: "c t" 48px "c l" auto "c m" 1fr "c s" auto "c d" auto "c k" auto / minmax(0, calc(42vh + 60px)) minmax(0, 1fr); column-gap: 26px; align-items: center; padding: 8px 26px 10px; }
      #sb-np .sb-top { grid-area: t; } #sb-np .sb-cover { grid-area: c; height: 100%; } #sb-np .sb-meta { grid-area: m; margin: 0; }
      #sb-np input[type=range] { grid-area: s; margin: 0; } #sb-np .sb-times { grid-area: d; } #sb-np .sb-ctl { grid-area: k; margin: 0; }
      #sb-np .sb-live { grid-area: l; height: 28px; } #sb-np .sb-live span { font-size: 16px; -webkit-line-clamp: 1; } #sb-np .sb-bot { display: none; }
      #sb-np .sb-ctl button.sb-play { width: 54px; height: 54px; }
    }
    /* Smooth mode: drop the effects that make mid-range GPUs repaint whole screens every frame. */
    body.sb-perf #sb-sl::before { animation: none; inset: -10%; filter: blur(22px) saturate(1.6) brightness(.5); }
    body.sb-perf #sb-sl .l { filter: none; }
    body.sb-perf.sb-ambient #sb-np::before, body.sb-perf.sb-ambient #sb-np::after { display: none; }
    body.sb-perf :is(.sb-sheet, .sb-hd, #sb-fs, #sb-lm, #sb-sy, #sb-x, #sb-nolyr::before) { backdrop-filter: none !important; }
    body.sb-perf [data-testid="home-page"] section { content-visibility: auto; contain-intrinsic-size: auto 280px; }
    body.sb-hidden *, body.sb-hidden *::before { animation-play-state: paused !important; }
    @media (prefers-reduced-motion: reduce) { #sb-np, .sb-sheet > div, #sb-mini-prog > i { transition-duration: .01s !important; } #sb-sl::before, #sb-np .sb-live span.in, #context-menu, dialog[open] { animation: none !important; } }
    #sb-lib-btn { flex: none; width: 40px; height: 40px; border: 0; border-radius: 50%; margin: 0 4px; background: #1f1f1f; color: #fff; font-size: 20px; line-height: 40px; text-align: center; }
  `;

  // `:has()` makes the browser re-check every ancestor each time a list recycles a row, which was most of the cost
  // of scrolling. Rules anchored to a stable element (`:has([data-testid="x"])`, `:has(> #y)`) are compiled to a
  // plain attribute, and the observer below sets it on the matching ancestors before the page paints.
  var HAS = [], hasAll = '';
  function compileHas(text) {
    var known = HAS.length;
    var out = text.replace(/:has\(((?:[^()]|\([^()]*\))*)\)/g, function (all, raw) {
      var arg = raw.trim(), bare = arg.replace(/\[[^\]]*\]/g, '[]'), m = /(?:^|\s)(\[data-testid="[\w-]+"\]|#[\w-]+|\[role="(?:columnheader|checkbox)"\]|\[data-encore-id="chip"\]|a\[href[*^]="(?:spotify:|\/download|\/search\/)"\]|path\[d\^="[^"]+"\])$/.exec(arg);
      if (!m || /[,+~:]/.test(bare)) return all;
      var depth = (bare.match(/>/g) || []).length;
      if (depth ? !/^>/.test(bare) || /[^>\s]\s+[^>\s]/.test(bare) : /\s/.test(bare)) return all;
      for (var i = 0; i < HAS.length && HAS[i].arg !== arg; i++);
      if (i === HAS.length) HAS.push({ arg: arg, anchor: m[1], depth: depth });
      return '[data-sb-has~="' + i + '"]' + (m[1][0] === '#' ? ':not(#sb-none)' : '');
    });
    if (HAS.length !== known) {
      hasAll = HAS.map(function (r) { return r.anchor; }).filter(function (a, i, l) { return l.indexOf(a) === i; }).join(',');
      if (document.body) markHas(document.body);
    }
    return out;
  }
  function hasKeys(el) { return (el.getAttribute('data-sb-has') || '').split(' ').filter(Boolean); }
  function addKey(el, k) {
    var l = hasKeys(el); if (l.indexOf(k) >= 0) return false;
    l.push(k); el.setAttribute('data-sb-has', l.join(' ')); return true;
  }
  function markHas(root) {
    if (!hasAll) return;
    var hits = [].slice.call(root.querySelectorAll(hasAll));
    if (root.matches(hasAll)) hits.push(root);
    hits.forEach(function (h) {
      HAS.forEach(function (r, i) {
        if (!h.matches(r.anchor)) return;
        var p = h.parentElement, k = String(i);
        if (r.depth) {
          for (var d = 1; d < r.depth && p; d++) p = p.parentElement;
          if (p && p.querySelector(':scope ' + r.arg)) addKey(p, k);
        } else while (p && p !== document.body && addKey(p, k)) p = p.parentElement;
      });
    });
  }
  function unmarkHas(gone) {
    HAS.forEach(function (r, i) {
      if (!gone[r.anchor]) return;
      [].forEach.call(document.querySelectorAll('[data-sb-has~="' + i + '"]'), function (el) {
        if (!el.querySelector(r.depth ? ':scope ' + r.arg : r.arg)) el.setAttribute('data-sb-has', hasKeys(el).filter(function (k) { return k !== String(i); }).join(' '));
      });
    });
  }
  // Search results have no number column: their title sits in the first cell instead of the second.
  function markRows(root) {
    var rows = root.matches('[data-testid="tracklist-row"]') ? [root] : root.querySelectorAll('[data-testid="tracklist-row"]');
    [].forEach.call(rows, function (row) {
      var c = row.firstElementChild, on = !!c && !!c.querySelector('a[href*="/track/"], a[href*="/episode/"]');
      if (on !== row.hasAttribute('data-sb-nonum')) row.toggleAttribute('data-sb-nonum', on);
    });
  }
  new MutationObserver(function (list) {
    var gone = null, i, j, n;
    for (i = 0; i < list.length; i++) {
      for (j = 0; j < list[i].addedNodes.length; j++) {
        n = list[i].addedNodes[j];
        if (n.nodeType !== 1 || !n.isConnected || !document.body || !document.body.contains(n)) continue;
        markHas(n);
        var row = n.closest('[data-testid="tracklist-row"]'); markRows(row || n);
      }
      for (j = 0; hasAll && j < list[i].removedNodes.length; j++) {
        n = list[i].removedNodes[j];
        if (n.nodeType !== 1) continue;
        var was = [].slice.call(n.querySelectorAll(hasAll)); if (n.matches(hasAll)) was.push(n);
        was.forEach(function (w) { gone = gone || {}; HAS.forEach(function (r) { if (!gone[r.anchor] && w.matches(r.anchor)) gone[r.anchor] = true; }); });
      }
    }
    if (gone) unmarkHas(gone);
  }).observe(document, { childList: true, subtree: true });

  function applyBaseCss() {
    var h = document.head || document.documentElement;
    if (!h) return false;
    var m = document.querySelector('meta[name=viewport]');
    if (!m) { m = document.createElement('meta'); m.name = 'viewport'; h.appendChild(m); }
    var vp = 'width=device-width, initial-scale=1, viewport-fit=cover';
    if (m.content !== vp) m.content = vp;
    if (!document.getElementById('__sb_css') && location.hostname === 'open.spotify.com') {
      var s = document.createElement('style');
      s.id = '__sb_css';
      s.textContent = compileHas(css);
      h.appendChild(s);
    }
    return true;
  }

  // The keyboard hides the dock. A class costs nothing; `body:has(input:focus)` re-styled the page on every change.
  function isTyping(el) { return !!el && ((el.tagName === 'INPUT' && !/^(range|checkbox|radio|button)$/.test(el.type)) || el.tagName === 'TEXTAREA'); }
  document.addEventListener('focusin', function (e) { if (document.body) document.body.classList.toggle('sb-typing', isTyping(e.target)); });
  document.addEventListener('focusout', function () { if (document.body) document.body.classList.remove('sb-typing'); });
  // Custom properties on <body> are inherited by the whole page, so only write the ones that changed.
  function setVar(k, v) {
    var st = document.body.style;
    if (!v) { if (st.getPropertyValue(k)) st.removeProperty(k); } else if (st.getPropertyValue(k) !== v) st.setProperty(k, v);
  }

  function applySnippetClasses() {
    if (!document.body || !latestBundle || !latestBundle.snippets) return;
    var sn = latestBundle.snippets, cl = document.body.classList;
    cl.toggle('sb-float', sn.floating_mini_player !== false);
    cl.toggle('sb-ambient', sn.ambient_player_bg !== false);
    cl.toggle('sb-zoom', sn.animated_cover_zoom !== false);
    cl.toggle('sb-clean-list', sn.clean_mobile_tracklists !== false);
    cl.toggle('sb-compact-nav', !!sn.compact_bottom_nav);
    cl.toggle('sb-perf', sn.performance_mode !== false);
  }

  function setDeviceName(name) {
    var clean = typeof name === 'string' ? name.trim() : '';
    if (!clean) return;
    SL.deviceName = clean;
    try { localStorage.setItem('rustifyDeviceName', clean); } catch (_) {}
    if (document.documentElement) document.documentElement.dataset.rustifyDevice = clean;
    window.postMessage({ sb: 'sb1', deviceName: clean }, '*');
    cleanBrowserUi();
    schedSync();
  }

  var latestBundle = null;
  var enabledExts = {};
  // Some themes redefine the palette from their CSS with a transparent window or text that is too faint for a phone.
  // Reads the colours that finally apply and corrects only the ones that would not be legible.
  function fixThemeColors() {
    var root = document.documentElement, names = ['--spice-main', '--spice-text', '--spice-subtext'];
    if (!document.body) return;
    names.concat('--spice-rgb-text', '--spice-rgb-subtext').forEach(function (n) { root.style.removeProperty(n); });
    var probe = document.createElement('i'); probe.style.display = 'none'; document.body.appendChild(probe);
    var read = function (n) {
      probe.style.color = '#010203'; probe.style.color = 'var(' + n + ', #010203)';
      var m = /^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/.exec(getComputedStyle(probe).color), raw = getComputedStyle(document.body).getPropertyValue(n).trim();
      return m && raw && raw !== 'none' && (m[4] === undefined || +m[4] > 0.5) ? [+m[1], +m[2], +m[3]] : null;
    };
    var lum = function (c) { var l = c.map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]; };
    var ratio = function (a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    var towards = function (c, to, bg) { for (var i = 0; i <= 20; i++) { var o = c.map(function (v, k) { return Math.round(v + (to[k] - v) * i / 20); }); if (ratio(o, bg) >= 4.6) return o; } return to; };
    var put = function (n, c) { root.style.setProperty(n, 'rgb(' + c.join(',') + ')', 'important'); };
    var main = read(names[0]), text = read(names[1]), sub = read(names[2]);
    probe.remove();
    if (!text) return;
    if (!main) { main = lum(text) < 0.2 ? [243, 243, 243] : [18, 18, 18]; put(names[0], main); }
    var end = lum(main) > 0.18 ? [0, 0, 0] : [255, 255, 255];
    if (ratio(text, main) < 4.5) { text = towards(text, end, main); put(names[1], text); root.style.setProperty('--spice-rgb-text', text.join(','), 'important'); }
    if (sub && ratio(sub, main) < 4.5) { sub = towards(sub, ratio(text, main) >= 4.6 ? text : end, main); put(names[2], sub); root.style.setProperty('--spice-rgb-subtext', sub.join(','), 'important'); }
  }

  function applySpicetifyBundle(bundle) {
    if (!bundle || location.hostname !== 'open.spotify.com') return;
    latestBundle = bundle;
    if (bundle.deviceName) setDeviceName(bundle.deviceName);
    enabledExts = {};
    (bundle.enabled_ext_ids || []).forEach(function (id) { enabledExts[id] = true; });
    var h = document.head || document.documentElement;
    if (h && typeof bundle.css === 'string') {
      var st = document.getElementById('spicetify-theme-css');
      if (!st) {
        st = document.createElement('style');
        st.id = 'spicetify-theme-css';
        h.appendChild(st);
      }
      if (st._css !== bundle.css) { st._css = bundle.css; st.textContent = compileHas(bundle.css); }
    }
    fixThemeColors();
    applySnippetClasses();
    if (typeof bundle.speed === 'number') SL.speed = bundle.speed;
    window.postMessage({ sb: 'sb1', spiceBundle: bundle }, '*');
  }

  var SPICY_ICON = '<svg viewBox="0 0 24 24"><path d="M18.9962 5.00357C18.5208 4.52802 17.9233 4.19298 17.2696 4.03541C16.6159 3.87784 15.9313 3.90387 15.2915 4.11061C14.6516 4.31735 14.0813 4.69678 13.6433 5.20705C13.2054 5.71733 12.9169 6.33862 12.8097 7.00242L16.9973 11.1897C17.6611 11.0825 18.2824 10.794 18.7927 10.3561C19.303 9.91824 19.6825 9.34793 19.8893 8.7081C20.096 8.06827 20.122 7.38377 19.9645 6.73009C19.8069 6.07641 19.4718 5.47894 18.9962 5.00357ZM15.2227 12.153L11.845 8.77431C10.4947 10.3119 9.14443 11.8495 7.79421 13.3871L4.34436 17.3139C4.06732 17.6308 3.92106 18.0412 3.93518 18.4618C3.94929 18.8825 4.12273 19.2821 4.42039 19.5798C4.71804 19.8774 5.11767 20.0508 5.53838 20.0649C5.9591 20.0791 6.36945 19.9328 6.68639 19.6558L10.6328 16.1894L15.224 12.1543L15.2227 12.153ZM10.8636 6.96374C10.9806 5.9186 11.3904 4.92775 12.0457 4.10518C12.701 3.28261 13.5752 2.66176 14.5678 2.31407C15.5604 1.96638 16.631 1.90598 17.6564 2.13981C18.6818 2.37365 19.6203 2.89222 20.364 3.63586C21.1077 4.3795 21.6263 5.31798 21.8602 6.34331C22.094 7.36865 22.0336 8.43917 21.6859 9.43169C21.3382 10.4242 20.7173 11.2984 19.8947 11.9537C19.0721 12.6089 18.0811 13.0187 17.0359 13.1357L11.9108 17.6402L7.96445 21.1079C7.27835 21.7096 6.38902 22.0279 5.47687 21.9981C4.56473 21.9683 3.69808 21.5926 3.05275 20.9473C2.40742 20.302 2.03174 19.4354 2.00192 18.5234C1.97211 17.6113 2.29039 16.722 2.8922 16.0359L6.34334 12.1092L10.8636 6.96374Z"/></svg>';
  function line(d) { return '<svg viewBox="0 0 24 24" style="fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round"><path d="' + d + '"/></svg>'; }
  function solid(d) { return '<svg viewBox="0 0 24 24" style="fill:currentColor"><path fill-rule="evenodd" d="' + d + '"/></svg>'; }
  var REPEAT = 'M17 3.5l3 3-3 3M20 6.5H8a4 4 0 0 0-4 4v1M7 20.5l-3-3 3-3M4 17.5h12a4 4 0 0 0 4-4v-1';
  var IC = {
    play: solid('M6.8 5.14v13.72a.5.5 0 0 0 .76.43l11.1-6.86a.5.5 0 0 0 0-.86L7.56 4.71A.5.5 0 0 0 6.8 5.14z'),
    pause: solid('M7 5h2.6a.8.8 0 0 1 .8.8v12.4a.8.8 0 0 1-.8.8H7a.8.8 0 0 1-.8-.8V5.8A.8.8 0 0 1 7 5zM14.4 5H17a.8.8 0 0 1 .8.8v12.4a.8.8 0 0 1-.8.8h-2.6a.8.8 0 0 1-.8-.8V5.8a.8.8 0 0 1 .8-.8z'),
    prev: solid('M6 5.5h2.2v5.6l9.1-5.5a.5.5 0 0 1 .7.45v11.9a.5.5 0 0 1-.7.45l-9.1-5.5v5.6H6z'),
    next: solid('M18 5.5h-2.2v5.6L6.7 5.6a.5.5 0 0 0-.7.45v11.9a.5.5 0 0 0 .7.45l9.1-5.5v5.6H18z'),
    shuf: line('M3 7h3.2c1.6 0 3 .8 3.9 2.1l3.8 5.8a4.6 4.6 0 0 0 3.9 2.1H21M3 17h3.2c1.6 0 3-.8 3.9-2.1M13.9 9.1A4.6 4.6 0 0 1 17.8 7H21M18.5 4.5L21 7l-2.5 2.5M18.5 14.5L21 17l-2.5 2.5'),
    rep: line(REPEAT),
    rep1: line(REPEAT + 'M11 10.4l1.4-.9v5'),
    down: line('M6 9.5l6 6 6-6'),
    back: line('M14.5 5.5L8 12l6.5 6.5'),
    more: solid('M5 10.3a1.7 1.7 0 1 0 0 3.4 1.7 1.7 0 0 0 0-3.4zM12 10.3a1.7 1.7 0 1 0 0 3.4 1.7 1.7 0 0 0 0-3.4zM19 10.3a1.7 1.7 0 1 0 0 3.4 1.7 1.7 0 0 0 0-3.4z'),
    queue: line('M4 6h16M4 11h16M4 16h8M16 14.2v5.6l4.6-2.8z'),
    lyr: line('M4 5h16v11.5h-7.5L8 20v-3.5H4zM8 9h8M8 12.5h5'),
    dev: line('M10 17H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1M6.5 20H10M14 9.5h6V20h-6zM17 17.2a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4M17 12h.01'),
    speed: line('M5.2 18.5a9 9 0 1 1 13.6 0M12 14l4-4.5'),
    timer: line('M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4.2l2.6 1.7M9.5 2.5h5'),
    loop: line('M4 12a4 4 0 0 1 4-4h9M14.5 5l3 3-3 3M20 12a4 4 0 0 1-4 4H7M9.5 13l-3 3 3 3'),
    plug: line('M9 3v5M15 3v5M6.5 8h11v3.5a5.5 5.5 0 0 1-11 0zM12 17v4'),
    disc: line('M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 14.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4z'),
    person: line('M12 11.5a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c.6-3.8 3.6-6 7.5-6s6.9 2.2 7.5 6'),
    add: line('M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 8v8M8 12h8'),
    added: solid('M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19zM10.7 16.4l-4.1-4.1 1.4-1.4 2.7 2.7 5.5-5.5 1.4 1.4z'),
    spice: line('M12 3.5a8.5 8.5 0 0 0 0 17c1.2 0 2-.8 2-1.9 0-1.3-1-1.6-1-2.7 0-1 .8-1.8 1.9-1.8h2.3c2 0 3.3-1.4 3.3-3.3 0-4-3.9-7.3-8.5-7.3zM7.5 12h.01M9.5 8h.01M14.5 7.7h.01'),
    home: line('M4 10.5L12 4l8 6.5V20h-5.5v-5.5h-5V20H4z'),
    find: line('M10.8 17.3a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.6 15.6L20 20'),
    lib: line('M5 4.5v15M10 4.5v15M14.5 5l4.5 14.5')
  };

  function q1(sel, root) { return (root || document).querySelector(sel); }
  // Looking up a dozen player nodes is the costliest part of every refresh: reuse them briefly.
  var origCache = null, origAt = 0;
  function origs(fresh) {
    var now = performance.now();
    if (!fresh && origCache && now - origAt < 900 && origCache.b.isConnected) return origCache;
    origAt = now;
    return (origCache = findOrigs());
  }
  function findOrigs() {
    var b = q1('[data-testid="now-playing-bar"]'); if (!b) return null;
    var gc = q1('[data-testid="general-controls"]', b), btns = [].slice.call(b.querySelectorAll('button'));
    return {
      b: b, play: q1('[data-testid="control-button-playpause"]', b), prev: q1('[data-testid="control-button-skip-back"]', b),
      next: q1('[data-testid="control-button-skip-forward"]', b), repeat: q1('[data-testid="control-button-repeat"]', b),
      shuffle: gc && gc.querySelector('button:not([data-testid])'),
      queue: q1('[data-testid="control-button-queue"]', b), lyrics: q1('[data-testid="lyrics-button"]', b),
      connect: btns.filter(function (x) { return /dispositivo|device|conectar|connect/i.test(x.getAttribute('aria-label') || ''); })[0],
      like: btns.filter(function (x) { return !x.dataset.testid && /^(true|false)$/.test(x.getAttribute('aria-checked') || '') &&
        /playlist|gusta|liked|saved|guardad|agregar|quitar|add to|remove from|biblioteca|library/i.test(x.getAttribute('aria-label') || ''); })[0],
      range: q1('[data-testid="playback-progressbar"] input[type=range]', b),
      pos: q1('[data-testid="playback-position"]', b), dur: q1('[data-testid="playback-duration"]', b),
      title: q1('[data-testid="context-item-link"]', b), artist: q1('[data-testid="context-item-info-artist"], [data-testid="now-playing-widget-v2-byline"]', b),
      img: q1('[data-testid^="now-playing-widget"] img', b)
    };
  }

  // Authoritative state synced from spicetify_page.js (Spotify React PlayerAPI)
  var SL = {
    sync: true, pref: 'spicy', map: {}, cur: '', id: '', pos: 0, at: 0, dur: 0,
    paused: true, isPaused: true, isBuffering: false, hasState: false,
    shuffle: false, repeat: 0, speed: 1.0, rate: 1.0, deviceName: initialDeviceName,
    meta: null, sleep: { endAt: 0, remainingMs: 0, endOfTrack: false }, ab: { a: null, b: null },
    act: -2, L: null, raf: 0
  };

  function isTrackPlaying(o) {
    if (SL.hasState) return !SL.isPaused;
    // Fixed Spanish/English regex: matches "Pausa", "Pausar", "Pause", "Detener"
    var lbl = (o && o.play && (o.play.getAttribute('aria-label') || o.play.getAttribute('title'))) || '';
    return /pausa|pause|detener|stop/i.test(lbl);
  }

  function livePosMs() {
    if (!SL.hasState) return 0;
    return SL.paused ? SL.pos : Math.min(SL.dur || Infinity, SL.pos + (performance.now() - SL.at) * SL.rate);
  }

  function buildQuickSheets() {
    if (!document.body) return;
    if (!q1('#sb-sleep-sheet')) {
      var sh = document.createElement('div');
      sh.id = 'sb-sleep-sheet'; sh.className = 'sb-sheet';
      var opts = [
        { k: '0', label: t('sleepOff') },
        { k: '5', label: '5 min' },
        { k: '15', label: '15 min' },
        { k: '30', label: '30 min' },
        { k: '45', label: '45 min' },
        { k: '60', label: '60 min' },
        { k: 'eot', label: t('sleepEnd') }
      ];
      sh.innerHTML = '<div role="menu"><h4>' + t('sleepTitle') + '</h4>' +
        opts.map(function (o) { return '<button data-sleep="' + o.k + '">' + o.label + '</button>'; }).join('') + '</div>';
      sh.addEventListener('click', function (e) {
        var b = e.target.closest && e.target.closest('button[data-sleep]');
        if (b) {
          var v = b.dataset.sleep;
          if (v === 'eot') window.postMessage({ sb: 'sb1', sleepTimer: { minutes: 0, endOfTrack: true } }, '*');
          else window.postMessage({ sb: 'sb1', sleepTimer: { minutes: +v, endOfTrack: false } }, '*');
        }
        sh.classList.remove('open');
      });
      document.body.appendChild(sh);
    }
    if (!q1('#sb-speed-sheet')) {
      var sp = document.createElement('div');
      sp.id = 'sb-speed-sheet'; sp.className = 'sb-sheet';
      var speeds = [
        [0.75, '0.75x'], [0.85, '0.85x'], [1.0, '1x'], [1.15, '1.15x'], [1.25, '1.25x'], [1.5, '1.5x'], [1.75, '1.75x']
      ];
      sp.innerHTML = '<div role="menu"><h4>' + t('speedTitle') + '</h4>' +
        speeds.map(function (s) { return '<button data-spd="' + s[0] + '">' + s[1] + '</button>'; }).join('') + '</div>';
      sp.addEventListener('click', function (e) {
        var b = e.target.closest && e.target.closest('button[data-spd]');
        if (b) {
          var v = parseFloat(b.dataset.spd);
          SL.speed = v;
          tellNative({ setSpeed: v });
          syncNp();
        }
        sp.classList.remove('open');
      });
      document.body.appendChild(sp);
    }
    if (!q1('#sb-more-sheet')) {
      var mo = document.createElement('div');
      mo.id = 'sb-more-sheet'; mo.className = 'sb-sheet';
      mo.innerHTML = '<div role="menu"><div class="sb-what"><img alt=""><div><b></b><span></span></div></div>' +
        [['album', 'goAlbum', IC.disc], ['artist', 'goArtist', IC.person], ['speed', 'speedTitle', IC.speed], ['sleep', 'timerBtn', IC.timer], ['ab', 'abBtn', IC.loop], ['plugins', 'plugins', IC.plug]]
          .map(function (i) { return '<button role="menuitem" data-a="' + i[0] + '">' + i[2] + '<span>' + t(i[1]) + '</span><em></em></button>'; }).join('') + '</div>';
      mo.addEventListener('click', function (e) {
        var b = e.target.closest && e.target.closest('button[data-a]');
        if (b && b.dataset.a === 'ab') { haptic(); cmd('abCycle'); return; }
        if (b || e.target === mo) mo.classList.remove('open');
        if (!b) return;
        haptic();
        var a = b.dataset.a, m = SL.meta || {};
        if (a === 'album' || a === 'artist') { closeNp(); window.postMessage({ sb: 'sb1', navigateUri: a === 'album' ? m.albumUri : m.artistUri }, '*'); }
        else if (a === 'plugins') cmd('plugins');
        else openSheet(a === 'speed' ? '#sb-speed-sheet' : '#sb-sleep-sheet');
      });
      document.body.appendChild(mo);
    }
    [].forEach.call(document.querySelectorAll('.sb-sheet'), dragSheet);
  }

  function openSheet(sel) {
    buildQuickSheets();
    var sh = q1(sel); if (!sh) return;
    var slp = SL.sleep || {};
    [].forEach.call(sh.querySelectorAll('button[data-spd]'), function (b) { b.setAttribute('aria-checked', String(Math.abs(parseFloat(b.dataset.spd) - SL.speed) < 0.02)); });
    [].forEach.call(sh.querySelectorAll('button[data-sleep]'), function (b) {
      b.setAttribute('aria-checked', String(b.dataset.sleep === 'eot' ? !!slp.endOfTrack : b.dataset.sleep === '0' && !slp.endOfTrack && !(slp.remainingMs > 0)));
    });
    syncMore();
    requestAnimationFrame(function () { sh.classList.add('open'); report(); });
  }

  // Sheets follow the finger down and let go past a quarter of their height.
  function dragSheet(sh) {
    if (sh._drag) return; sh._drag = true;
    var box = sh.firstElementChild, y0 = 0, dy = 0, on = false;
    box.addEventListener('touchstart', function (e) { on = box.scrollTop <= 0; y0 = e.touches[0].clientY; dy = 0; }, { passive: true });
    box.addEventListener('touchmove', function (e) {
      if (!on) return;
      dy = Math.max(0, e.touches[0].clientY - y0);
      box.style.transition = 'none'; box.style.transform = 'translateY(' + dy + 'px)';
    }, { passive: true });
    function end() { box.style.transition = ''; box.style.transform = ''; if (on && dy > box.offsetHeight / 4) sh.classList.remove('open'); on = false; }
    box.addEventListener('touchend', end, { passive: true }); box.addEventListener('touchcancel', end, { passive: true });
  }

  function speedText() { return String(Math.round((SL.speed || 1) * 100) / 100) + 'x'; }
  function sleepText() { var s = SL.sleep || {}; return s.endOfTrack ? t('sleepEnd') : s.remainingMs > 0 ? fmtMs(s.remainingMs) : ''; }
  function syncMore() {
    var sh = q1('#sb-more-sheet'); if (!sh) return;
    var m = SL.meta || {}, ab = SL.ab || {}, hasA = ab.a !== null && ab.a !== undefined, hasB = ab.b !== null && ab.b !== undefined, img = q1('.sb-what img', sh);
    setText(q1('.sb-what b', sh), m.title || ''); setText(q1('.sb-what span', sh), m.artist || '');
    if (m.cover && img.dataset.s !== m.cover) { img.dataset.s = m.cover; img.src = m.cover; }
    var set = function (k, text, on, show) { var b = q1('[data-a=' + k + ']', sh); setText(q1('em', b), text); b.classList.toggle('on', !!on); b.style.display = show ? '' : 'none'; };
    set('album', '', false, !!m.albumUri); set('artist', '', false, !!m.artistUri);
    set('speed', speedText(), Math.abs((SL.speed || 1) - 1) > 0.02, true);
    set('sleep', sleepText() || t('off'), sleepText(), true);
    set('ab', !hasA ? t('off') : !hasB ? fmtMs(ab.a) + ', ' + t('abB') : fmtMs(ab.a) + ' - ' + fmtMs(ab.b), hasA, !!enabledExts.ext_ab_loop);
    set('plugins', pluginActions ? String(pluginActions) : '', false, true);
  }

  function cmd(name) { window.postMessage({ sb: 'sb1', cmd: name }, '*'); }
  function tellNative(m) { if (native) { try { native.postMessage(m); } catch (_) {} } }
  function haptic() { tellNative({ haptic: true }); }
  function setText(el, v) { if (el && el.textContent !== v) el.textContent = v; }

  function flashHud(side, text) {
    var el = q1('#sb-np .sb-seek-hud.' + side);
    if (!el) return;
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.classList.remove('show'); }, 650);
  }

  function hasNpUi() { return !!q1('#sb-np'); }
  function buildNp() {
    if (hasNpUi() || !document.body) return;
    buildQuickSheets();
    var d = document.createElement('div'); d.id = 'sb-np';
    d.innerHTML =
      '<div class="sb-top">' +
        '<button data-a="close" aria-label="' + t('close') + '">' + IC.down + '</button>' +
        '<div class="sb-st-txt"></div>' +
        '<button data-a="more" aria-label="' + t('more') + '">' + IC.more + '</button>' +
      '</div>' +
      '<div class="sb-cover"><img alt=""><span class="sb-seek-hud left">-10s</span><span class="sb-seek-hud right">+10s</span></div>' +
      '<button class="sb-live" data-a="lyrics2" aria-label="' + t('lyrics') + '"><span></span></button>' +
      '<div class="sb-meta"><div><div class="sb-title"></div><div class="sb-artist"></div></div><button data-a="like" aria-label="' + t('like') + '">' + IC.add + '</button></div>' +
      '<input type="range" min="0" max="1" value="0" step="500"><div class="sb-times"><span class="sb-pos">0:00</span><span class="sb-dur">0:00</span></div>' +
      '<div class="sb-ctl">' +
        '<button data-a="shuffle" aria-label="' + t('shuffle') + '">' + IC.shuf + '</button>' +
        '<button data-a="prev" aria-label="' + t('prev') + '">' + IC.prev + '</button>' +
        '<button data-a="play" class="sb-play" aria-label="' + t('play') + '">' + IC.play + '</button>' +
        '<button data-a="next" aria-label="' + t('next') + '">' + IC.next + '</button>' +
        '<button data-a="repeat" aria-label="' + t('repeat') + '">' + IC.rep + '</button>' +
      '</div>' +
      '<div class="sb-bot">' +
        '<button data-a="connect" aria-label="' + t('devices') + '">' + IC.dev + '<span class="sb-dev-name"></span></button>' +
        '<button class="sb-now on" data-a="more" aria-label="' + t('more') + '"></button>' +
        '<button data-a="lyrics2" aria-label="' + t('lyrics') + '">' + IC.lyr + '</button>' +
        '<button data-a="queue" aria-label="' + t('queue') + '">' + IC.queue + '</button>' +
      '</div>';
    document.body.appendChild(d);

    var dragging = false, seek = q1('input[type=range]', d);
    seek.addEventListener('pointerdown', function () { dragging = true; });
    seek.addEventListener('input', function () {
      if (dragging) d.querySelector('.sb-pos').textContent = fmtMs(+seek.value);
    });
    seek.addEventListener('change', function () {
      dragging = false;
      var targetMs = +seek.value;
      if (SL.hasState) {
        SL.pos = targetMs; SL.at = performance.now();
        window.postMessage({ sb: 'sb1', seek: targetMs }, '*');
      } else {
        var o = origs();
        if (o && o.range) {
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(o.range, seek.value);
          o.range.dispatchEvent(new Event('input', { bubbles: true }));
          o.range.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }
    });

    // Touch gestures: drag the sheet down to dismiss it, swipe the cover to change track, double tap to seek.
    var coverBox = d.querySelector('.sb-cover'), coverImg = coverBox.querySelector('img');
    var sx = 0, sy = 0, st0 = 0, axis = '', lastTap = 0;
    d.addEventListener('touchstart', function (e) {
      axis = e.touches.length === 1 && !e.target.closest('input') ? '?' : '';
      sx = e.touches[0].clientX; sy = e.touches[0].clientY; st0 = performance.now();
    }, { passive: true });
    d.addEventListener('touchmove', function (e) {
      if (!axis) return;
      var mx = e.touches[0].clientX - sx, my = e.touches[0].clientY - sy;
      if (axis === '?' && Math.max(Math.abs(mx), Math.abs(my)) > 10) {
        axis = my > Math.abs(mx) ? 'y' : Math.abs(mx) > Math.abs(my) && coverBox.contains(e.target) && enabledExts.ext_gestures_pro ? 'x' : '';
        if (axis === 'y') d.classList.add('sb-drag');
        if (axis === 'x') coverImg.style.transition = 'none';
      }
      if (axis === 'y') d.style.transform = 'translateY(' + Math.max(0, my) + 'px)';
      if (axis === 'x') coverImg.style.transform = 'translateX(' + mx * 0.7 + 'px) rotate(' + mx * 0.02 + 'deg)';
    }, { passive: true });
    function endDrag(e) {
      var was = axis; axis = '';
      d.classList.remove('sb-drag'); d.style.transform = '';
      coverImg.style.transition = ''; coverImg.style.transform = '';
      if (was !== 'y' || e.type !== 'touchend') return;
      var my = e.changedTouches[0].clientY - sy, v = my / Math.max(1, performance.now() - st0);
      if (my > innerHeight * 0.22 || (my > 40 && v > 0.55)) closeNp();
    }
    d.addEventListener('touchend', endDrag, { passive: true });
    d.addEventListener('touchcancel', endDrag, { passive: true });
    coverBox.addEventListener('touchend', function (e) {
      if (!e.changedTouches || !e.changedTouches.length) return;
      var tx = e.changedTouches[0].clientX, ty = e.changedTouches[0].clientY;
      var dx = tx - sx, dy = ty - sy;
      if (enabledExts.ext_gestures_pro && Math.abs(dx) > 75 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        haptic(); cmd(dx < 0 ? 'next' : 'prev');
        return;
      }
      if (enabledExts.ext_gestures_pro && Math.abs(dx) < 16 && Math.abs(dy) < 16) {
        var now = Date.now();
        if (now - lastTap < 310) {
          lastTap = 0;
          var rect = coverBox.getBoundingClientRect();
          var isRight = tx > rect.left + rect.width / 2;
          var delta = isRight ? 10000 : -10000;
          var nextPos = Math.max(0, Math.min(SL.dur || 9999999, livePosMs() + delta));
          SL.pos = nextPos; SL.at = performance.now();
          window.postMessage({ sb: 'sb1', seek: nextPos }, '*');
          flashHud(isRight ? 'right' : 'left', isRight ? '+10s' : '-10s');
        } else {
          lastTap = now;
        }
      }
    }, { passive: true });

    // Tap title or artist to open Album / Artist page cleanly
    d.querySelector('.sb-title').addEventListener('click', function () {
      if (SL.meta && SL.meta.albumUri) {
        closeNp();
        window.postMessage({ sb: 'sb1', navigateUri: SL.meta.albumUri }, '*');
      }
    });
    d.querySelector('.sb-artist').addEventListener('click', function () {
      if (SL.meta && SL.meta.artistUri) {
        closeNp();
        window.postMessage({ sb: 'sb1', navigateUri: SL.meta.artistUri }, '*');
      }
    });

    d.addEventListener('click', function (e) {
      var btn = e.target.closest && e.target.closest('button[data-a]'); if (!btn) return;
      var o = origs(true), a = btn.dataset.a;
      haptic();
      if (a === 'close') return closeNp();
      if (a === 'more') return openSheet('#sb-more-sheet');
      if (a === 'play') {
        return togglePlay(o);
      }
      if (a === 'like') return toggleLike(o);
      if (a === 'next' && SL.hasState) { window.postMessage({ sb: 'sb1', cmd: 'next' }, '*'); return; }
      if (a === 'prev' && SL.hasState) { window.postMessage({ sb: 'sb1', cmd: 'prev' }, '*'); return; }
      if (a === 'shuffle' && SL.hasState) { window.postMessage({ sb: 'sb1', cmd: 'toggleShuffle' }, '*'); return; }
      if (a === 'repeat' && SL.hasState) { window.postMessage({ sb: 'sb1', cmd: 'toggleRepeat' }, '*'); return; }

      if (!o) return;
      if (a === 'lyrics2') a = 'lyrics';
      if (a === 'queue' || a === 'connect') SL.own = false;
      if (a === 'lyrics' && !spotifyHas(o)) { SL.own = true; closeNp(); document.body.classList.add('sb-lyrics', 'sb-own'); slSync(true, o); return; }
      if (a === 'lyrics') SL.own = false;
      if (a === 'lyrics' && o.lyrics && o.lyrics.getAttribute('aria-pressed') !== 'true') { document.body.classList.add('sb-lyrics'); lyrGrace = Date.now() + 1500; slSync(true, o); }
      if (a === 'lyrics' && o.lyrics && o.lyrics.getAttribute('aria-pressed') === 'true') { closeNp(); slSync(true, o); return; }
      if (a === 'connect' || a === 'lyrics' || a === 'queue') { closeNp(); setTimeout(function () { if (o[a]) o[a].click(); }, 120); return; }
      if (o[a]) o[a].click();
      setTimeout(syncNp, 120);
    });
    d._dragging = function () { return dragging; };
  }

  function syncPlayStateBody(o) {
    if (!document.body) return;
    var playing = isTrackPlaying(o);
    document.body.classList.toggle('sb-playing', playing);
    document.body.classList.toggle('sb-paused', !playing);

    syncMini(o, playing);
  }

  function likeState(o) { return o && o.like ? o.like.getAttribute('aria-checked') === 'true' : null; }
  function paintLike(btn, liked) {
    btn.style.display = liked === null ? 'none' : '';
    if (liked === null || btn.dataset.l === String(liked)) return;
    btn.dataset.l = String(liked);
    btn.innerHTML = liked ? IC.added : IC.add;
    btn.classList.toggle('on', liked);
  }
  // Spotify opens its playlist picker when a saved song is tapped again, so removing goes through the API.
  function toggleLike(o) { if (likeState(o) === false) o.like.click(); else cmd('toggleHeart'); setTimeout(syncNp, 250); }
  function togglePlay(o) {
    if (!SL.hasState) { if (o && o.play) o.play.click(); return; }
    // Flip at once; the real state arrives right after as an event.
    SL.pos = livePosMs(); SL.at = performance.now();
    SL.isPaused = SL.paused = !SL.isPaused;
    cmd('togglePlay'); syncNp();
  }

  function buildMini() {
    var m = document.createElement('div'); m.id = 'sb-mini';
    m.innerHTML = '<div class="m-in"><img alt=""><div class="m-t"><b></b><span></span></div></div>' +
      '<button data-m="connect" aria-label="' + t('devices') + '">' + IC.dev + '</button>' +
      '<button data-m="like" aria-label="' + t('like') + '">' + IC.add + '</button>' +
      '<button data-m="play" aria-label="' + t('play') + '">' + IC.play + '</button><div id="sb-mini-prog"><i></i></div>';
    m.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('button[data-m]'), o = origs(true);
      haptic();
      if (!b) openNp();
      else if (b.dataset.m === 'play') togglePlay(o);
      else if (b.dataset.m === 'like') toggleLike(o);
      else if (o && o.connect) { leaveStudio(); o.connect.click(); }
    });
    document.body.appendChild(m);
    return m;
  }
  function syncMini(o, playing) {
    var title = (SL.meta && SL.meta.title) || (o && o.title ? o.title.textContent : '');
    document.body.classList.toggle('sb-has-track', !!title);
    if (!title) return;
    var m = q1('#sb-mini') || buildMini();
    setText(q1('b', m), title);
    setText(q1('.m-t span', m), (SL.meta && SL.meta.artist) || (o && o.artist ? o.artist.textContent : ''));
    var src = ((SL.meta && SL.meta.cover) || (o && o.img ? o.img.currentSrc || o.img.src : '')).replace(/(ab67616d0000)[0-9a-f]{4}/, '$11e02'), img = q1('img', m);
    if (src && img.dataset.s !== src) { img.dataset.s = src; img.src = src; }
    var pb = q1('[data-m=play]', m);
    if (pb.dataset.p !== String(playing)) { pb.dataset.p = String(playing); pb.innerHTML = playing ? IC.pause : IC.play; pb.setAttribute('aria-label', playing ? t('pause') : t('play')); }
    paintLike(q1('[data-m=like]', m), likeState(o));
    q1('[data-m=connect]', m).style.display = o && o.connect ? '' : 'none';
    var pct = SL.hasState && SL.dur > 0 ? livePosMs() / SL.dur : o && o.range && +o.range.max > 0 ? o.range.value / o.range.max : 0;
    q1('#sb-mini-prog', m).firstElementChild.style.transform = 'scaleX(' + Math.max(0, Math.min(1, pct)).toFixed(4) + ')';
  }

  function syncNp() {
    if (!document.body) return;
    var o = origs();
    syncPlayStateBody(o);
    var d = q1('#sb-np');
    if (!d || !document.body.classList.contains('sb-np-open')) return;

    var src = (SL.meta && SL.meta.cover) || (o && o.img ? (o.img.currentSrc || o.img.src) : '');
    src = src.replace(/(ab67616d0000)[0-9a-f]{4}/, '$1b273');
    var img = d.querySelector('.sb-cover img');
    if (src && img.dataset.s !== src) {
      img.src = src; img.dataset.s = src;
      d.style.setProperty('--sb-np-cov', 'url("' + src.replace(/(ab67616d0000)[0-9a-f]{4}/, '$14851') + '")');
    }
    setText(d.querySelector('.sb-title'), (SL.meta && SL.meta.title) || (o && o.title ? o.title.textContent : ''));
    setText(d.querySelector('.sb-artist'), (SL.meta && SL.meta.artist) || (o && o.artist ? o.artist.textContent : ''));

    var playing = isTrackPlaying(o);
    var pb = d.querySelector('[data-a=play]');
    if (pb.dataset.p !== String(playing)) {
      pb.dataset.p = String(playing);
      pb.innerHTML = playing ? IC.pause : IC.play;
      pb.setAttribute('aria-label', playing ? t('pause') : t('play'));
    }

    setText(d.querySelector('.sb-st-txt'), SL.isBuffering ? t('buffering') : (SL.meta && SL.meta.albumName) || (playing ? t('nowPlaying') : t('paused')));
    syncLive(d, o);

    var seek = q1('input[type=range]', d);
    if (!d._dragging()) {
      if (SL.hasState && SL.dur > 0) {
        var cur = livePosMs();
        seek.max = String(SL.dur);
        seek.value = String(Math.round(cur));
        setText(d.querySelector('.sb-pos'), fmtMs(cur));
        setText(d.querySelector('.sb-dur'), fmtMs(SL.dur));
      } else if (o && o.range) {
        seek.max = o.range.max; seek.value = o.range.value;
        d.querySelector('.sb-pos').textContent = o.pos ? o.pos.textContent : '0:00';
        d.querySelector('.sb-dur').textContent = o.dur ? o.dur.textContent : '0:00';
      }
    }

    var shufOn = SL.hasState ? !!SL.shuffle : !!(o && o.shuffle && (/desactivar|disable|turn off/i.test(o.shuffle.getAttribute('aria-label') || '') || o.shuffle.getAttribute('aria-checked') === 'true'));
    d.querySelector('[data-a=shuffle]').classList.toggle('on', shufOn);

    var repMode = SL.hasState ? (SL.repeat || 0) : (o && o.repeat ? (o.repeat.getAttribute('aria-checked') === 'mixed' ? 2 : o.repeat.getAttribute('aria-checked') === 'true' ? 1 : 0) : 0);
    var rb = d.querySelector('[data-a=repeat]');
    rb.classList.toggle('on', repMode > 0);
    if (rb.dataset.m !== String(repMode)) {
      rb.dataset.m = String(repMode);
      rb.innerHTML = repMode === 2 ? IC.rep1 : IC.rep;
    }

    paintLike(d.querySelector('[data-a=like]'), likeState(o));

    // Speed and timer only take space here while they are changing how the music plays.
    setText(q1('.sb-now', d), [Math.abs((SL.speed || 1) - 1) > 0.02 ? speedText() : '', sleepText()].filter(Boolean).join('   '));
    setText(q1('.sb-dev-name', d), (SL.meta && SL.meta.device) || SL.deviceName || '');
    if (q1('#sb-more-sheet.open')) syncMore();

    ['queue', 'connect'].forEach(function (k) { d.querySelector('[data-a=' + k + ']').disabled = !o || !o[k] || !!o[k].disabled; });
    d.querySelector('.sb-bot [data-a=lyrics2]').disabled = !spotifyHas(o) && !spicyHas(o);
  }

  function syncLive(d, o) {
    var x = slData(o), synced = !!x && typeof x === 'object' && !x.still && x.lines.length > 1, box = q1('.sb-live span', d), text = '';
    d.classList.toggle('has-live', synced); d.classList.toggle('no-live', !synced);
    if (!synced) return;
    var p = livePosMs();
    for (var k = 0; k < x.lines.length && x.lines[k][0] <= p + 150; k++) text = (x.lines[k][1] || '').trim();
    text = text || '\u266a';
    if (box.textContent === text) return;
    box.textContent = text; box.classList.remove('in'); void box.offsetWidth; box.classList.add('in');
  }

  // Native Messaging port -> Android / Rust Spicetify core
  var native = null;
  try {
    if (typeof browser !== 'undefined' && browser.runtime && browser.runtime.connect) {
      native = browser.runtime.connect({ name: 'sb' });
      native.onMessage.addListener(function (m) {
        if (!m) return;
        if (m.deviceName) setDeviceName(m.deviceName);
        if (m.back) closeTop();
        if (m.openPlugins) cmd('plugins');
        if (typeof m.studio === 'boolean') { document.body.classList.toggle('sb-studio', m.studio); markNav(); }
        if (m.navigateUri) { closeNp(); window.postMessage({ sb: 'sb1', navigateUri: m.navigateUri }, '*'); }
        if (m.bundle) applySpicetifyBundle(m.bundle);
        if (m.sleepTimer) window.postMessage({ sb: 'sb1', sleepTimer: m.sleepTimer }, '*');
      });
      native.postMessage({ requestBundle: true });
    }
  } catch (e) { native = null; }

  var pluginOverlay = false, pluginActions = 0;
  var lyrGrace = 0, lyrAway = 0;
  document.addEventListener('touchmove', function () { if (document.body.classList.contains('sb-lyrics')) lyrAway = Date.now() + 4000; }, { capture: true, passive: true });
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('[data-testid="lyrics-line"]')) lyrAway = 0; }, true);
  function spotifyDialog() {
    // Spotify keeps some dialogs mounted but hidden, so only count the ones on screen.
    return [].filter.call(document.querySelectorAll('dialog[open], [role="dialog"][aria-modal="true"]:not(#onetrust-consent-sdk *)'), function (d) { return d.getClientRects().length; })[0];
  }
  function closeDialog(d) {
    d.dispatchEvent(new Event('cancel', { cancelable: true }));
    d.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true, cancelable: true }));
    setTimeout(function () {
      if (spotifyDialog() === d) { var x = [].filter.call(d.querySelectorAll('button'), function (b) { return /^(close|cerrar|cancel|cancelar)$/i.test(b.getAttribute('aria-label') || b.textContent.trim()); })[0]; if (x) x.click(); }
      setTimeout(report, 200);
    }, 150);
  }
  function overlayOpen() { var c = document.body.classList; return pluginOverlay || !!q1('#context-menu') || !!spotifyDialog() || !!q1('.sb-sheet.open') || c.contains('sb-np-open') || c.contains('sb-panel') || c.contains('sb-lyrics') || c.contains('sb-lib') || !!watchFeed(); }
  function watchFeed() { return q1('[data-testid="watch-feed-view"]'); }

  var colAct = null, spLast = null, spAt = 0;
  window.addEventListener('message', function (e) {
    var m = e.data; if (!m || m.sb !== 'sb1' || e.source !== window) return;
    if (m.pageReady) {
      if (SL.deviceName) window.postMessage({ sb: 'sb1', deviceName: SL.deviceName }, '*');
      if (latestBundle) window.postMessage({ sb: 'sb1', spiceBundle: latestBundle }, '*');
    }
    if (m.route) { syncRoute(); schedClean(); beatSoon(); }
    if (m.tint) setVar('--sb-tint', m.tint);
    if (m.photo) { tops[m.photo.u] = m.photo.c; reportFrame(); }
    if (m.lyrics) SL.map[m.lyrics.id] = m.lyrics;
    if (typeof m.pluginOverlay === 'boolean') { pluginOverlay = m.pluginOverlay; report(); }
    if (typeof m.pluginActions === 'number') { pluginActions = m.pluginActions; schedSync(); }
    if (m.sleepState) { SL.sleep = m.sleepState; schedSync(); }
    if (m.abState) { SL.ab = m.abState; schedSync(); }
    if (m.st) {
      SL.hasState = true;
      SL.meta = m.st;
      SL.cur = m.st.id;
      SL.pos = m.st.pos;
      SL.dur = m.st.dur || 0;
      SL.at = performance.now();
      SL.paused = m.st.paused;
      SL.isPaused = m.st.isPaused;
      SL.isBuffering = !!m.st.isBuffering;
      SL.rate = m.st.rate || 1;
      SL.shuffle = !!m.st.shuffle;
      SL.repeat = m.st.repeat || 0;
      if (typeof m.st.speed === 'number') SL.speed = m.st.speed;
      schedSync();
    }
  });
  try { if (localStorage.getItem('sbLyr') === 'spotify') SL.pref = 'spotify'; if (localStorage.getItem('sbSync') === '0') SL.sync = false; } catch (e) {}

  function spIndex(n) {
    var d = SL.map[SL.cur]; if (!d || d.type !== 'LINE_SYNCED' || d.lines.length !== n) return -2;
    var p = livePosMs(), i = -1;
    for (var k = 0; k < n && d.lines[k][0] <= p; k++) i = k;
    return i;
  }
  var spAway = false;
  setInterval(function () {
    if (document.hidden || !document.body) return;
    var cl = document.body.classList;
    if (!cl.contains('sb-lyrics') || cl.contains('sb-sl')) { spLast = null; return; }
    var ls = [].slice.call(document.querySelectorAll('[data-testid="lyrics-line"]')); if (!ls.length) return;
    var i = spIndex(ls.length), act = i >= 0 ? ls[i] : i === -2 ? colAct : null;
    if (!act) return;
    var first = spLast === null, changed = act !== spLast, back = spAway && Date.now() >= lyrAway;
    spLast = act; if (Date.now() < lyrAway) { spAway = true; return; } spAway = false;
    if (!SL.sync) return;
    for (var node = act; node && getComputedStyle(node).overflowY !== 'auto'; node = node.parentElement);
    if (!node) return;
    var r = act.getBoundingClientRect(), nr = node.getBoundingClientRect(), delta = (r.top + r.bottom) / 2 - (nr.top + nr.height / 2);
    if (changed || back || (Date.now() - spAt > 800 && Math.abs(delta) > 40)) { spAt = Date.now(); node.scrollBy({ top: delta, behavior: first ? 'auto' : 'smooth' }); }
  }, 150);

  function syncBtn() { var b = q1('#sb-sy'); if (b) b.classList.toggle('on', SL.sync); }
  function setSync(v) {
    SL.sync = v; try { localStorage.setItem('sbSync', v ? '1' : '0'); } catch (x) {}
    if (v) { lyrAway = 0; spLast = null; SL.act = -2; }
    syncBtn();
  }
  function setPref(k) { SL.pref = k; try { localStorage.setItem('sbLyr', k); } catch (x) {} }
  function lmBuild() {
    if (q1('#sb-lm') || !document.body) return;
    var b = document.createElement('button'), m = document.createElement('div');
    b.id = 'sb-lm'; b.setAttribute('aria-label', t('lyrStyle')); b.innerHTML = SPICY_ICON;
    m.id = 'sb-lmm'; m.className = 'sb-sheet';
    m.innerHTML = '<div role="menu"><h4>' + t('lyrStyle') + '</h4>' +
      ['spotify', 'spicy'].map(function (k) { return '<button role="menuitemradio" data-k="' + k + '"><span>' + t(k === 'spicy' ? 'lyrSpicy' : 'lyrSpotify') + '</span></button>'; }).join('') + '</div>';
    b.onclick = function () { m.classList.add('open'); };
    m.addEventListener('click', function (e) {
      var o = e.target.closest && e.target.closest('button[data-k]');
      if (o) setPref(o.dataset.k);
      if (o && o.dataset.k === 'spotify' && SL.own) { var or = origs(); SL.own = false; if (or && or.lyrics) or.lyrics.click(); }
      m.classList.remove('open');
    });
    var y = document.createElement('button');
    y.id = 'sb-sy'; y.setAttribute('aria-label', t('follow'));
    y.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm8.9 3A9 9 0 0 0 13 3.1V1h-2v2.1A9 9 0 0 0 3.1 11H1v2h2.1A9 9 0 0 0 11 20.9V23h2v-2.1a9 9 0 0 0 7.9-7.9H23v-2z"/></svg>';
    y.onclick = function () { setSync(!SL.sync); };
    document.body.appendChild(y); syncBtn();
    document.body.appendChild(b); document.body.appendChild(m);
  }

  var lrc = {};
  function parseLrc(s) {
    return (s || '').split('\n').map(function (l) { return /^\[(\d+):(\d+(?:\.\d+)?)\]\s?(.*)/.exec(l); }).filter(Boolean)
      .map(function (m) { return [Math.round((m[1] * 60 + +m[2]) * 1000), m[3]]; });
  }
  function lrcEntry(id, j) {
    var l = parseLrc(j && j.syncedLyrics); if (l.length > 1) return { id: id, lines: l };
    var p = ((j && j.plainLyrics) || '').trim();
    return p ? { id: id, still: true, lines: p.split('\n').map(function (x) { return [0, x]; }) } : null;
  }
  function lrcGet(path, q) {
    var tail = path + '?' + new URLSearchParams(q);
    return browser.runtime.sendMessage({ lrc: tail });
  }
  function lrcAsk() {
    var id = SL.cur, m = SL.meta; if (!id || lrc[id] || !m || !m.title || !m.artist) return;
    lrc[id] = 'wait';
    var sec = Math.round(m.dur / 1000);
    lrcGet('get', { track_name: m.title, artist_name: m.artist, duration: sec }).then(function (j) {
      var e = lrcEntry(id, j); if (e && !e.still) return e;
      var name = m.title.replace(/\s+-\s.*$|\s*[([](feat|with|remaster)[^)\]]*[)\]]/gi, '');
      return lrcGet('search', { track_name: name, artist_name: m.artist }).then(function (all) {
        var found = (all || []).filter(function (x) { return Math.abs(x.duration - sec) <= 3; }).map(function (x) { return lrcEntry(id, x); }).filter(Boolean);
        return found.filter(function (x) { return !x.still; })[0] || e || found[0];
      });
    }).then(function (e) { lrc[id] = e || 'none'; })
      .catch(function () { setTimeout(function () { delete lrc[id]; }, 10000); });
  }
  function spotifyHas(o) { return !!(o && o.lyrics && !o.lyrics.disabled); }
  function slData(o) {
    var d = SL.map[SL.cur];
    if (d && d.type === 'LINE_SYNCED' && d.lines.length > 1) return d;
    if (!d && spotifyHas(o) && !(SL.t0 && Date.now() - SL.t0 > 2500)) return 'wait';
    lrcAsk();
    var x = lrc[SL.cur] || 'wait';
    if (x === 'wait' || (typeof x === 'object' && !x.still)) return x;
    if (d && d.lines.length > 1) { d.still = true; return d; }
    return x;
  }
  function spicyHas(o) { var d = slData(o); return typeof d === 'object' || (d !== 'none' && spotifyHas(o)); }
  function lmSync(o) {
    lmBuild();
    var has = { spotify: spotifyHas(o), spicy: spicyHas(o) };
    var lm = q1('#sb-lm'); if (!lm) return;
    if (lm.dataset.p !== SL.pref) { lm.dataset.p = SL.pref; lm.innerHTML = SL.pref === 'spicy' ? SPICY_ICON : IC.lyr; }
    lm.style.display = (SL.pref === 'spicy' ? has.spotify : has.spicy) ? '' : 'none';
    [].forEach.call(document.querySelectorAll('#sb-lmm button[data-k]'), function (b) {
      b.style.display = has[b.dataset.k] ? '' : 'none'; b.setAttribute('aria-checked', String(SL.pref === b.dataset.k));
    });
  }
  function slBuild(d) {
    var box = q1('#sb-sl'), inn = q1('#sb-sl-in');
    if (!box) {
      box = document.createElement('div'); box.id = 'sb-sl'; inn = document.createElement('div'); inn.id = 'sb-sl-in'; box.appendChild(inn); document.body.appendChild(box);
      var fs = document.createElement('button'); fs.id = 'sb-fs'; fs.setAttribute('aria-label', 'Fullscreen');
      fs.innerHTML = '<svg viewBox="0 0 24 24"><path d="M5 5h5v2H7v3H5zM14 5h5v5h-2V7h-3zM5 14h2v3h3v2H5zM17 14h2v5h-5v-2h3z"/></svg>';
      fs.onclick = function () { if (document.fullscreenElement) document.exitFullscreen(); else document.body.requestFullscreen(); };
      document.body.appendChild(fs);
      var x = document.createElement('button'); x.id = 'sb-x'; x.setAttribute('aria-label', t('close')); x.textContent = '\u00d7';
      x.onclick = closeTop; document.body.appendChild(x);
      box.addEventListener('touchmove', function () { lyrAway = Date.now() + 4000; }, { passive: true });
      box.addEventListener('click', function (e) {
        var l = e.target.closest && e.target.closest('.l'); if (!l || !SL.L) return;
        var ln = SL.L[+l.dataset.i]; lyrAway = 0; SL.pos = ln.t; SL.at = performance.now();
        window.postMessage({ sb: 'sb1', seek: ln.t }, '*');
      });
    }
    inn.textContent = ''; SL.id = d.id; SL.src = d; SL.act = -2;
    q1('#sb-sl').classList.toggle('still', !!d.still); q1('#sb-sl').scrollTop = 0;
    if (d.still) {
      SL.L = null;
      d.lines.forEach(function (x) { var el = document.createElement('div'); el.className = 'l'; el.textContent = x[1] || '\u00a0'; inn.appendChild(el); });
      return;
    }
    SL.L = d.lines.map(function (x, i) {
      var el = document.createElement('div'), txt = (x[1] || '').trim(), ws = [], n = 0;
      el.className = 'l n'; el.dataset.i = i;
      if (!txt || txt === '\u266a') { el.classList.add('i'); el.textContent = '\u266a'; }
      else txt.split(/\s+/).forEach(function (w) { var sp = document.createElement('span'); sp.className = 'w'; sp.textContent = w; el.appendChild(sp); ws.push({ el: sp, a: n, b: (n += w.length + 1) }); });
      inn.appendChild(el);
      return { t: x[0], el: el, ws: ws, n: n };
    });
  }
  function slTick() {
    if (!document.body.classList.contains('sb-sl')) { SL.raf = 0; return; }
    SL.raf = requestAnimationFrame(slTick);
    if (!SL.L) return;
    var away = Date.now() < lyrAway; if (SL.wasAway && !away && SL.sync) SL.act = -3; SL.wasAway = away;
    var L = SL.L, p = livePosMs(), i = Math.max(SL.act, -1);
    while (i + 1 < L.length && L[i + 1].t <= p) i++;
    while (i >= 0 && L[i].t > p) i--;
    if (i !== SL.act) {
      var first = SL.act === -2;
      L.forEach(function (l, j) { l.el.classList.toggle('a', j === i); l.el.classList.toggle('p', j < i); l.el.classList.toggle('n', j > i); l.el.style.setProperty('--d', Math.abs(j - i)); });
      SL.act = i;
      var box = q1('#sb-sl'), el = i >= 0 && L[i].el;
      if (el && SL.sync && (first || Date.now() > lyrAway)) box.scrollTo({ top: el.offsetTop + el.offsetHeight / 2 - box.clientHeight * 0.4, behavior: first ? 'auto' : 'smooth' });
    }
    if (i < 0) return;
    var ln = L[i], end = Math.min(i + 1 < L.length ? L[i + 1].t : Infinity, ln.t + 500 + ln.n * 85), lp = Math.max(0, Math.min(1, (p - ln.t) / Math.max(end - ln.t, 1)));
    ln.ws.forEach(function (w) {
      var v = Math.max(0, Math.min(1, (lp * ln.n - w.a) / Math.max(1, w.b - w.a - 1))).toFixed(2);
      if (v !== w.v) { w.v = v; w.el.style.setProperty('--p', v); }
    });
  }
  function slSync(on, o) {
    if (!on) SL.t0 = 0; else if (!SL.t0 || SL.t0cur !== SL.cur) { SL.t0 = Date.now(); SL.t0cur = SL.cur; }
    var d = on && SL.pref === 'spicy' ? slData(o) : 'none', ok = d !== 'none';
    if (ok && d !== 'wait' && SL.src !== d) slBuild(d);
    if (d === 'wait' && SL.id && SL.id !== SL.cur) { q1('#sb-sl-in').textContent = ''; SL.L = null; SL.id = ''; SL.src = null; }
    document.body.classList.toggle('sb-sl', ok);
    if (!ok) return;
    if (!q1('#sb-sl')) slBuild({ id: '', lines: [] });
    var cover = o && o.img ? (o.img.currentSrc || o.img.src).replace(/(ab67616d0000)[0-9a-f]{4}/, '$1b273') : '', box = q1('#sb-sl');
    if (cover && box.dataset.s !== cover) { box.dataset.s = cover; box.style.setProperty('--sb-cov', 'url("' + cover + '")'); }
    if (!SL.raf) SL.raf = requestAnimationFrame(slTick);
  }

  // Android paints the system bars and leaves room for this dock under the Spicetify tab.
  var lastFrame = '';
  function hex(c) {
    var m = /rgba?\((\d+)[, ]+(\d+)[, ]+(\d+)/.exec(c || '');
    if (m) return '#' + [m[1], m[2], m[3]].map(function (n) { return ('0' + (+n).toString(16)).slice(-2); }).join('');
    m = /#[0-9a-f]{6}/i.exec(c || ''); return m ? m[0].toLowerCase() : '';
  }
  // Artist and playlist headers are full-width photos: the status bar continues the photo's top edge, not Spotify's own tint.
  var tops = {};
  function photoTop() {
    var el = q1('#main-view [data-testid="background-image"]');
    var u = el && (/url\("?(https:[^")]+)/.exec(el.style.backgroundImage || getComputedStyle(el).backgroundImage) || [])[1];
    if (!u) return '';
    if (tops[u] === undefined) {
      // Gecko refuses the picture to a content script, so the page script reads it and answers.
      tops[u] = ''; cmd('photoTop');
    }
    return tops[u];
  }
  function reportFrame() {
    var cl = document.body.classList, bs = document.body.style, page = '', top = '';
    if (cl.contains('sb-r-sub')) {
      var el = q1('#main-view [data-testid="entity-header"] > div[style*="--background-base"]') || q1('#main-view [data-testid="topbar"] > div[style*="--background-base"]');
      if (el) page = hex(el.style.getPropertyValue('--background-base-min-contrast') || el.style.getPropertyValue('--background-base'));
      page = photoTop() || page;
      top = page;
    }
    setVar('--sb-page', page);
    if (cl.contains('sb-np-open')) top = hex(bs.getPropertyValue('--sb-tint')); else if (cl.contains('sb-lib') || cl.contains('sb-panel') || cl.contains('sb-lyrics')) top = '';
    var feed = watchFeed();
    if (feed) top = hex(getComputedStyle(feed).backgroundColor) || '#000000';
    if (pluginOverlay || q1('.sb-sheet.open') || q1('#context-menu') || spotifyDialog()) {
      // Dim the status bar with the rest of the screen while a sheet is up.
      var full = top || hex(getComputedStyle(document.body).getPropertyValue('--spice-main')) || '#121212';
      top = '#' + [1, 3, 5].map(function (i) { return ('0' + Math.round(parseInt(full.substr(i, 2), 16) * 0.35).toString(16)).slice(-2); }).join('');
    }
    var nav = q1('#sb-nav'), dock = nav ? nav.offsetHeight + (cl.contains('sb-has-track') ? 68 : 0) : 0, f = top + '|' + dock;
    if (!native || f === lastFrame) return;
    lastFrame = f; tellNative({ frame: { top: top, dock: Math.round(dock * devicePixelRatio) } });
  }

  var lastReported = null;
  var lastKeepScreen = null;
  function report() {
    var o = overlayOpen();
    reportFrame();
    var keepScreen = document.body.classList.contains('sb-lyrics');
    if (native && o !== lastReported) {
      lastReported = o;
      tellNative({ overlay: o });
    }
    if (native && keepScreen !== lastKeepScreen) {
      lastKeepScreen = keepScreen;
      tellNative({ keepScreenOn: keepScreen });
    }
  }
  function openNp() {
    buildNp(); if (!hasNpUi() || !origs(true)) return;
    leaveStudio();
    // Let the hidden sheet render once so the opening slide starts from a painted frame.
    requestAnimationFrame(function () {
      document.body.classList.add('sb-np-open');
      tick(); report();
    });
  }
  function leaveStudio() { if (document.body.classList.contains('sb-studio')) tellNative({ closeSpicetify: true }); }
  function closeNp() {
    document.body.classList.remove('sb-np-open');
    report();
  }
  function closeTop() {
    if (pluginOverlay) { cmd('closePlugins'); return; }
    var dlg = spotifyDialog();
    if (dlg) { closeDialog(dlg); return; }
    var menu = q1('#context-menu [role="menu"]');
    if (menu) { menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true, cancelable: true })); setTimeout(report, 250); return; }
    var feed = watchFeed();
    if (feed) { var fx = q1('[data-testid="watch-feed-close-button"]', feed); if (fx) fx.click(); setTimeout(report, 250); return; }
    var openSheet = q1('.sb-sheet.open');
    if (openSheet) { openSheet.classList.remove('open'); report(); return; }
    if (document.body.classList.contains('sb-np-open')) { document.body.classList.remove('sb-np-open'); }
    else if (document.body.classList.contains('sb-panel') || document.body.classList.contains('sb-lyrics')) {
      SL.own = false; document.body.classList.remove('sb-own');
      var o = origs(true); if (!(o && o.lyrics && o.lyrics.getAttribute('aria-pressed') === 'true')) document.body.classList.remove('sb-lyrics', 'sb-sl', 'sb-nolyr');
      if (o) [o.queue, o.lyrics, o.connect].forEach(function (b) { if (b && b.getAttribute('aria-pressed') === 'true') b.click(); });
    } else document.body.classList.remove('sb-lib');
    setTimeout(report, 250);
  }
  // The page title moves into the top bar once its header has scrolled away.
  document.addEventListener('scroll', function (e) {
    // Reading only scrollTop keeps scrolling free of forced layouts.
    var el = e.target;
    if (el.closest && el.hasAttribute('data-overlayscrollbars-viewport') && el.closest('#main-view')) {
      var on = el.scrollTop > 240;
      if (on !== document.body.classList.contains('sb-scrolled')) { document.body.classList.toggle('sb-scrolled', on); setTimeout(reportFrame, 60); }
    }
  }, { capture: true, passive: true });

  // Desktop needs a double click to play a track; on a phone one tap anywhere on the row does it.
  document.addEventListener('click', function (e) {
    if (!e.isTrusted || !e.target.closest || !document.body.classList.contains('sb-clean-list')) return;
    var row = e.target.closest('[data-testid="tracklist-row"]');
    if (!row || e.target.closest('button')) return;
    e.preventDefault(); e.stopPropagation(); haptic();
    // Just missing the three dots still opens the menu.
    var more = e.target.closest('[role="gridcell"]:last-child') && row.querySelector('[data-testid="more-button"]');
    if (more) { more.click(); return; }
    var play = row.querySelector('[role="gridcell"][aria-colindex="1"] button');
    // Tapping the song that is already playing opens the player; it must not cut the music.
    if (play && /^(pausar|pausa|pause)/i.test(play.getAttribute('aria-label') || '') && hasNpUi()) openNp();
    else if (play) play.click();
    else row.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
  }, true);

  // Holding a card or a row must open its menu, not start a desktop drag.
  document.addEventListener('dragstart', function (e) {
    if (!e.isTrusted || !e.target.closest || !e.target.closest('#main-view, #Desktop_LeftSidebar_Id, #Desktop_PanelContainer_Id')) return;
    e.preventDefault(); e.stopPropagation();
  }, true);

  // Spotify's menus and dialogs follow the finger down like the app's own sheets.
  var pull = null;
  document.addEventListener('touchstart', function (e) {
    var box = e.touches.length === 1 && e.target.closest && e.target.closest('#context-menu [role="menu"], dialog[open]');
    pull = null;
    if (!box || e.target.closest('input, textarea, [role="slider"]')) return;
    for (var n = e.target; n && n !== box.parentElement; n = n.parentElement) if (n.scrollTop > 0) return;
    pull = { box: box, x: e.touches[0].clientX, y: e.touches[0].clientY, dy: 0, on: false };
    // Only this box listens actively, so the rest of the page keeps scrolling off the main thread.
    if (!box.__sbPull) { box.__sbPull = true; box.addEventListener('touchmove', movePull, { passive: false }); }
  }, { passive: true });
  function movePull(e) {
    if (!pull) return;
    var dy = e.touches[0].clientY - pull.y, dx = Math.abs(e.touches[0].clientX - pull.x);
    if (!pull.on) { if (dy <= dx) { if (Math.max(Math.abs(dy), dx) >= 10) pull = null; return; } if (e.cancelable) e.preventDefault(); if (dy < 10) return; pull.on = true; }
    if (e.cancelable) e.preventDefault();
    pull.dy = Math.max(0, dy);
    pull.box.style.transition = 'none'; pull.box.style.transform = 'translateY(' + pull.dy + 'px)';
  }
  function endPull(e) {
    var g = pull; pull = null;
    if (!g || !g.on) return;
    g.box.style.transition = ''; g.box.style.transform = '';
    if (e.type === 'touchend' && g.dy > Math.min(140, g.box.offsetHeight / 4)) { haptic(); closeTop(); }
  }
  document.addEventListener('touchend', endPull, { passive: true });
  document.addEventListener('touchcancel', endPull, { passive: true });

  // Controls Spotify only shows under a mouse pointer (remove from queue, row menus) stay visible.
  function showHoverControls() {
    [].forEach.call(document.querySelectorAll('#Desktop_PanelContainer_Id button:not([data-sb-t]), dialog[open] button:not([data-sb-t])'), function (b) {
      if (!b.getClientRects().length) return;
      b.dataset.sbT = '0';
      if (/^(reproducir|pausar|play|pause)/i.test(b.getAttribute('aria-label') || '') || b.dataset.testid === 'play-button') return;
      for (var n = b, i = 0; n && i < 4; n = n.parentElement, i++) {
        var c = getComputedStyle(n);
        if (c.opacity === '0' || c.visibility === 'hidden') { n.dataset.sbT = '1'; break; }
      }
    });
  }

  // Mini player: swipe sideways to change track, swipe up to expand.
  var mini = null;
  document.addEventListener('touchstart', function (e) {
    var bar = e.touches.length === 1 && e.target.closest && e.target.closest('#sb-mini');
    mini = bar ? { x: e.touches[0].clientX, y: e.touches[0].clientY, w: q1('.m-in', bar) } : null;
  }, { passive: true });
  document.addEventListener('touchmove', function (e) {
    if (!mini || !mini.w) return;
    var dx = e.touches[0].clientX - mini.x, dy = e.touches[0].clientY - mini.y;
    if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy)) { mini.w.style.transform = 'translateX(' + dx * 0.4 + 'px)'; mini.w.style.opacity = String(1 - Math.min(0.6, Math.abs(dx) / 260)); }
  }, { passive: true });
  function endMini(e) {
    var g = mini; mini = null;
    if (!g) return;
    if (g.w) { g.w.style.transform = ''; g.w.style.opacity = ''; }
    if (e.type !== 'touchend') return;
    var dx = e.changedTouches[0].clientX - g.x, dy = e.changedTouches[0].clientY - g.y;
    if (dy < -45 && Math.abs(dy) > Math.abs(dx) * 1.3) { haptic(); openNp(); }
    else if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) { haptic(); cmd(dx < 0 ? 'next' : 'prev'); }
  }
  document.addEventListener('touchend', endMini, { passive: true });
  document.addEventListener('touchcancel', endMini, { passive: true });

  // State changes arrive as events, so this only advances the clock: 4 times a second with the player
  // open, once a second for the mini bar, and never while the app is in the background.
  var syncQueued = false;
  function schedSync() {
    if (syncQueued || document.hidden) return;
    syncQueued = true;
    requestAnimationFrame(function () { syncQueued = false; syncNp(); });
  }
  var clock = 0;
  function tick() {
    clearTimeout(clock);
    if (document.hidden) return;
    if (document.body) syncNp();
    clock = setTimeout(tick, document.body && document.body.classList.contains('sb-np-open') ? 250 : 1000);
  }
  tick();
  document.addEventListener('visibilitychange', function () {
    if (document.body) document.body.classList.toggle('sb-hidden', document.hidden);
    if (!document.hidden) { cmd('sync'); tick(); }
  });

  // 4-tab Mobile Bottom Navigation: Home | Search | Library | Spicetify Marketplace
  var NAV = [
    ['home', t('home'), IC.home], ['search', t('search'), IC.find], ['library', t('library'), IC.lib], ['spicetify', t('spicetify'), IC.spice]
  ];
  function buildNav() {
    if (q1('#sb-nav') || !document.body || location.hostname !== 'open.spotify.com') return;
    var n = document.createElement('div'); n.id = 'sb-nav';
    n.innerHTML = NAV.map(function (i) { return '<button data-n="' + i[0] + '"><i>' + i[2] + '</i><span>' + i[1] + '</span></button>'; }).join('');
    document.body.appendChild(n);
    n.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('button[data-n]'); if (!b) return;
      var k = b.dataset.n, cl = document.body.classList;
      haptic();
      if (k === 'spicetify') { tellNative({ openSpicetify: true }); return; }
      if (cl.contains('sb-studio')) { leaveStudio(); cl.remove('sb-studio'); if (k === 'library') cl.remove('sb-lib'); }
      if (k === 'library') { cl.toggle('sb-lib'); markNav(); report(); return; }
      if (overlayOpen()) closeTop();
      cl.remove('sb-lib');
      if (k === 'home') go('/');
      else if (cl.contains('sb-r-search')) { var f = q1('[data-testid="search-input"]'); if (f) f.focus(); }
      else go('/search');
      setTimeout(markNav, 60);
    });
  }

  function go(path) { window.postMessage({ sb: 'sb1', navigatePath: path }, '*'); }

  // Which header the page gets. Runs on every in-app navigation, before the new page paints.
  function syncRoute() {
    if (!document.body) return;
    var p = location.pathname.replace(/^\/intl-[a-z-]+/, ''), cl = document.body.classList, home = p === '' || p === '/', search = /^\/search(\/|$)/.test(p);
    cl.toggle('sb-r-home', home); cl.toggle('sb-r-search', search); cl.toggle('sb-r-sub', !home && !search);
    var hour = new Date().getHours();
    setVar('--sb-hello', '"' + t('hello')[hour < 6 || hour >= 20 ? 2 : hour < 13 ? 0 : 1] + '"');
    if (!q1('#sb-back')) {
      var b = document.createElement('button'); b.id = 'sb-back'; b.setAttribute('aria-label', t('back')); b.innerHTML = IC.back;
      b.onclick = function () { haptic(); if (history.length > 1) history.back(); else go('/'); };
      document.body.appendChild(b);
    }
    var f = search && q1('[data-testid="search-input"]');
    if (f && f.placeholder !== t('searchHint')) f.placeholder = t('searchHint');
    if (location.pathname !== navPath) { navPath = location.pathname; cl.remove('sb-lib', 'sb-scrolled'); }
    markNav();
  }

  // Playlists, albums and artists opened on this phone, newest first.
  function recents() {
    try {
      var list = JSON.parse(localStorage.getItem('sbRecent')) || [];
      return list.filter(function (x, i) { return !list.slice(i + 1).some(function (y) { return y.t === x.t && y.i === x.i; }); });
    } catch (e) { return []; }
  }
  // The filter strip has no stable name, so it is found by what it does: the sticky box around the first chips.
  function markChips(home) {
    var chip = q1('[data-encore-id="chip"], [role="list"] [role="checkbox"]', home), n = chip;
    if (!chip || chip.closest('section[data-testid="component-shelf"]')) return false;
    if (chip.closest('[data-sb-chips]')) return true;
    while (n && n !== home && getComputedStyle(n).position !== 'sticky') n = n.parentElement;
    if (!n || n === home || q1('[data-testid="component-shelf"]', n)) return true;
    [].forEach.call(n.children, function (c) { if (!c.contains(chip)) c.dataset.sbChipbg = ''; });
    n.dataset.sbChips = '';
    return true;
  }
  var seenPath = '';
  function syncRecents() {
    var p = location.pathname.replace(/^\/intl-[a-z-]+/, ''), cl = document.body.classList;
    if (cl.contains('sb-r-sub') && p !== seenPath && /^\/(playlist|album|artist|show)\/\w+$/.test(p)) {
      var h = q1('#main-view [data-testid="entity-header"]'), n = h && q1('[data-testid="entityTitle"] h1', h), im = h && q1('button img, [data-testid="entity-image"]', h);
      var bg = (!im || /^\/artist/.test(p)) && q1('#main-view [data-testid="background-image"]');
      var src = bg ? (/url\("?([^")]+)/.exec(bg.style.backgroundImage) || [])[1] : im && im.src;
      // Right after navigating, the header may still belong to the page before.
      var stale = n && recents().some(function (x) { return x.p !== p && x.t === n.textContent.trim() && x.i === src; });
      if (n && !stale && n.textContent.trim() && /^https:/.test(src || '')) {
        seenPath = p;
        try { localStorage.setItem('sbRecent', JSON.stringify([{ p: p, t: n.textContent.trim(), i: src }].concat(recents().filter(function (x) { return x.p !== p; })).slice(0, 8))); } catch (e) {}
      }
    }
    if (!cl.contains('sb-r-home')) return;
    seenPath = '';
    var home = q1('#main-view [data-testid="home-page"]'), box = q1('#sb-recent');
    if (!home) return;
    var filters = markChips(home);
    // Signed-in accounts already get Spotify's own shortcut grid.
    if (filters || q1('[data-testid*="shortcut" i], [class*="shortcut" i]', home)) { if (box) box.remove(); return; }
    var list = recents(), show = list.slice(0, Math.min(6, list.length - list.length % 2)), key = show.map(function (x) { return x.p; }).join();
    if (!show.length || (box && box.isConnected && box.dataset.k === key)) return;
    if (!box) {
      box = document.createElement('div'); box.id = 'sb-recent'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', t('recent'));
      box.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { haptic(); go(b.dataset.p); } });
    }
    box.dataset.k = key; box.textContent = '';
    show.forEach(function (x) {
      var b = document.createElement('button'), i = document.createElement('img'), n = document.createElement('span');
      b.dataset.p = x.p; i.src = x.i; i.alt = ''; n.textContent = x.t; b.appendChild(i); b.appendChild(n); box.appendChild(b);
    });
    home.insertBefore(box, home.firstChild);
  }

  function markNav() {
    var n = q1('#sb-nav'); if (!n) return;
    var p = location.pathname;
    var cur = document.body.classList.contains('sb-studio') ? 'spicetify' : document.body.classList.contains('sb-lib') ? 'library' : /\/search(\/|$)/.test(p) ? 'search' : /^\/(intl-[a-z-]+\/)?$/.test(p) ? 'home' : '';
    [].forEach.call(n.children, function (b) { b.classList.toggle('on', b.dataset.n === cur); });
  }

  var BROWSER_TEXT_PATTERNS = [
    [/Escuchando en este navegador web/gi, function (d) { return 'Escuchando en ' + d; }],
    [/Listening on this web browser/gi, function (d) { return 'Listening on ' + d; }],
    [/En este navegador web/gi, function (d) { return 'En ' + d; }],
    [/On this web browser/gi, function (d) { return 'On ' + d; }],
    [/Este navegador web/gi, function (d) { return d; }],
    [/This web browser/gi, function (d) { return d; }],
    [/Web Player\s*\([^)]*\)/gi, function (d) { return d; }],
    [/Reproductor web\s*\([^)]*\)/gi, function (d) { return d; }],
    [/^Reproductor web$/gi, function (d) { return d; }]
  ];
  var APP_NAG_RE = /(instala(r)?|descarga(r)?|obt[eé]n|abre|abrir)(\s+en)?\s+(la\s+)?(aplicaci[oó]n|app)(\s+de\s+spotify|\s+de\s+escritorio|\s+para\s+m[oó]vil)?|(install|download|get|open(\s+in)?)(\s+the)?(\s+spotify)?(\s+(desktop|mobile))?\s+app|est[aá]s\s+usando\s+un\s+navegador|mejor\s+experiencia\s+en\s+la\s+app|escucha\s+en\s+la\s+aplicaci[oó]n|navegador\s+no\s+(es\s+)?compatible|browser\s+is\s+not\s+supported|you.?re\s+using\s+a\s+web\s+browser|switch\s+to\s+the\s+spotify\s+app|listen\s+in\s+the\s+app|para\s+una\s+mejor\s+experiencia.*aplicaci[oó]n/i;
  var DISMISS_BTN_RE = /^(ahora no|m[aá]s tarde|not now|later|continuar en el navegador|continue in browser|seguir en la web|cerrar|close|dismiss|no,?\s*gracias|no thanks)$/i;

  function rewriteDeviceTextIn(root, devName) {
    if (!root || !devName) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var node;
    while ((node = walker.nextNode())) {
      var p = node.parentElement;
      if (!p || p.tagName === 'SCRIPT' || p.tagName === 'STYLE' || p.tagName === 'INPUT' || p.tagName === 'TEXTAREA') continue;
      var orig = node.nodeValue;
      if (!orig || orig.length > 140) continue;
      var next = orig;
      for (var i = 0; i < BROWSER_TEXT_PATTERNS.length; i++) {
        next = next.replace(BROWSER_TEXT_PATTERNS[i][0], BROWSER_TEXT_PATTERNS[i][1](devName));
      }
      if (next !== orig) node.nodeValue = next;
    }
  }

  function cleanBrowserUi() {
    if (!document.body) return;
    showHoverControls();
    document.body.classList.toggle('sb-feed', !!watchFeed());
    var dev = SL.deviceName;
    if (dev) {
      [].forEach.call(document.querySelectorAll('#Desktop_PanelContainer_Id, [data-testid="now-playing-bar"], [data-testid*="connect" i], [data-testid*="device" i]'), function (el) {
        rewriteDeviceTextIn(el, dev);
      });
    }
    // Auto-dismiss and hide modals / dialogs telling the user to install the app or warning about browser usage.
    [].forEach.call(document.querySelectorAll('dialog[open], [role="dialog"], [role="alertdialog"]'), function (d) {
      if (d.id === 'sp-actions' || d.id === 'spicetify-popup-modal' || d.closest('#onetrust-consent-sdk') || d.closest('#sb-np') || d.closest('.sb-sheet')) return;
      if (d.querySelector('input, form, [data-testid="device-picker-row"]')) return;
      var txt = (d.textContent || '').trim();
      var hasDl = !!d.querySelector('a[href*="/download"], a[href^="spotify:"]');
      if (txt && APP_NAG_RE.test(txt) && (txt.length < 700 || hasDl)) {
        if (!d.dataset.sbDismissed) {
          d.dataset.sbDismissed = '1';
          var dismissBtn = [].filter.call(d.querySelectorAll('button'), function (b) {
            return DISMISS_BTN_RE.test((b.getAttribute('aria-label') || b.textContent || '').trim());
          })[0];
          if (dismissBtn) dismissBtn.click();
          else closeDialog(d);
        }
        d.style.setProperty('display', 'none', 'important');
      }
    });
    // Remove "Open in Desktop App" / "Install App" entries from context menus.
    [].forEach.call(document.querySelectorAll('#context-menu li'), function (li) {
      var txt = (li.textContent || '').trim();
      if (txt && APP_NAG_RE.test(txt)) li.style.setProperty('display', 'none', 'important');
    });
    // Hide floating tooltips, banners, alerts, and Connect promo cards nudging to install the app or mentioning browser mode.
    [].forEach.call(document.querySelectorAll('[data-tippy-root], [data-testid*="banner" i], [data-testid*="upsell" i], [data-testid*="promo" i], [role="alert"], [role="status"]'), function (el) {
      if (el.id === 'spicetify-toast' || el.id.indexOf('sb-') === 0 || el.closest('#onetrust-consent-sdk') || el.querySelector('#context-menu, #main-view, [data-testid="device-picker-row"]')) return;
      var txt = (el.textContent || '').trim();
      if (txt && txt.length < 400 && APP_NAG_RE.test(txt)) {
        el.style.setProperty('display', 'none', 'important');
      }
    });
    var panel = q1('#Desktop_PanelContainer_Id');
    if (panel) {
      [].forEach.call(panel.querySelectorAll('div, section, aside'), function (el) {
        if (el.querySelector('[data-testid*="device" i], [role="listitem"], ul')) return;
        var txt = (el.textContent || '').trim();
        if (txt && txt.length < 280 && (APP_NAG_RE.test(txt) || el.querySelector('a[href*="/download"]'))) {
          el.style.setProperty('display', 'none', 'important');
        }
      });
    }
  }

  var cleanTimer = 0, lastCleanAt = 0;
  function schedClean() {
    if (document.hidden || cleanTimer) return;
    var wait = Math.max(0, 250 - (Date.now() - lastCleanAt));
    cleanTimer = setTimeout(function () {
      cleanTimer = 0;
      lastCleanAt = Date.now();
      cleanBrowserUi();
    }, wait);
  }
  function attachCleanObserver() {
    if (!document.body || document.body.__sbCleanObs) return;
    document.body.__sbCleanObs = true;
    try {
      // Lists recycle rows inside #main-view all the time while scrolling; prompts never show up there.
      new MutationObserver(function (list) {
        if (document.body.classList.contains('sb-feed') && !watchFeed()) { document.body.classList.remove('sb-feed'); report(); }
        if (cleanTimer || document.hidden) return;
        for (var i = 0; i < list.length; i++) {
          var n = list[i].target;
          if (n.closest && list[i].addedNodes.length && !n.closest('#main-view, #sb-np, #sb-mini, #sb-sl, #sb-nav')) { schedClean(); return; }
        }
      }).observe(document.body, { childList: true, subtree: true });
    } catch (_) {}
  }

  var navPath = location.pathname;
  var lastExpand = 0, noLyrSince = 0;
  var beatTimer = 0, beats = 0;
  // Anything the person does is reflected right away; the timer is only a safety net for changes Spotify makes alone.
  function beatSoon() { [40, 220].forEach(function (ms) { setTimeout(beat, ms); }); }
  document.addEventListener('click', beatSoon, true);
  function beatLoop() {
    beat();
    var cl = document.body && document.body.classList, ready = cl && q1('#sb-nav') && origs();
    beatTimer = setTimeout(beatLoop, !ready || cl.contains('sb-lyrics') ? 400 : 1200);
  }
  function beat() {
    if (document.hidden || !document.body) return;
    applyBaseCss();
    buildNav();
    applySnippetClasses();
    attachCleanObserver();
    if (beats++ % 4 === 0) cleanBrowserUi();
    syncRoute(); syncRecents();
    var lib = q1('#Desktop_LeftSidebar_Id');
    if (lib && document.body.classList.contains('sb-lib')) {
      var tb = lib.querySelector('button');
      if (tb && /^(abre|open|expand|ampl)/i.test(tb.getAttribute('aria-label') || '') && Date.now() - lastExpand > 1500) { lastExpand = Date.now(); tb.click(); }
    }
    var o = origs(); if (!o) { report(); return; }
    var on = function (x) { return !!x && x.getAttribute('aria-pressed') === 'true'; };
    document.body.classList.toggle('sb-panel', on(o.queue) || on(o.connect));
    document.body.classList.toggle('sb-lyrics', on(o.lyrics) || Date.now() < lyrGrace || !!SL.own);
    document.body.classList.toggle('sb-own', !!SL.own);
    var lyrOn = document.body.classList.contains('sb-lyrics'), hasLines = !!q1('[data-testid="lyrics-line"]');
    if (!lyrOn || hasLines) noLyrSince = 0; else if (!noLyrSince) noLyrSince = Date.now();
    slSync(lyrOn, o);
    var showNo = lyrOn && !hasLines && !document.body.classList.contains('sb-sl') && Date.now() - noLyrSince > 1500;
    if (!lyrOn) lyrAway = 0;
    // Colour sampling is only needed for Spotify's own lyrics view, not under the Spicy overlay.
    if (lyrOn && hasLines && !document.body.classList.contains('sb-sl')) {
      var ls = [].slice.call(document.querySelectorAll('[data-testid="lyrics-line"]')), cc = {}, top = '', act = null;
      ls.forEach(function (l) { var c = getComputedStyle(l).color; cc[c] = (cc[c] || 0) + 1; if (!top || cc[c] > cc[top]) top = c; });
      var odd = ls.filter(function (l) { var c = getComputedStyle(l); return c.color !== top && c.textDecorationLine !== 'underline'; }),
          words = odd.filter(function (l) { return l.textContent.trim() !== '\u266a'; });
      act = words.length === 1 ? words[0] : !words.length && odd.length === 1 ? odd[0] : null;
      ls.forEach(function (l) { l.classList.toggle('sb-act', l === act); });
      if (top) setVar('--sb-lyr', top);
      colAct = act;
    }
    if (showNo && !q1('#sb-nolyr')) {
      var nl = document.createElement('div'); nl.id = 'sb-nolyr'; nl.innerHTML = '<span>' + t('noLyrics') + '</span>'; document.body.appendChild(nl);
    }
    document.body.classList.toggle('sb-nolyr', showNo);
    if (showNo && o.img) {
      var cover = (o.img.currentSrc || o.img.src).replace(/(ab67616d0000)[0-9a-f]{4}/, '$1b273'), nlEl = q1('#sb-nolyr');
      if (nlEl && nlEl.dataset.s !== cover) { nlEl.dataset.s = cover; nlEl.style.backgroundImage = 'url("' + cover + '")'; }
    }
    if (lyrOn) lmSync(o);
    var ln = document.body.classList.contains('sb-lyrics') && q1('[data-testid="lyrics-line"]');
    for (var a = ln; a && a !== document.body && a.parentElement && getComputedStyle(a).position !== 'fixed'; a = a.parentElement) {
      [].forEach.call(a.parentElement.children, function (k) {
        if (k !== a && !k.classList.contains('sb-hd') && getComputedStyle(k).position === 'absolute' && k.querySelector('button')) k.classList.add('sb-hd');
        if (k.classList.contains('sb-hd')) setVar('--sb-hd', k.offsetHeight + 'px');
      });
    }
    report();
  }
  beatLoop();

  if (!applyBaseCss()) document.addEventListener('DOMContentLoaded', applyBaseCss);
})();
