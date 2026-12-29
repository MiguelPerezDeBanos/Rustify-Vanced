// Runs inside open.spotify.com's main page context (loaded by boost.js).
// Implements the desktop Spicetify API on top of the web client's own Platform registry, React and
// PlayerAPI, so regular Spicetify extensions run unmodified. Playback state is pushed by Spotify's
// player events instead of being polled.
(function () {
  if (window.__rustifySpicePage) return;
  window.__rustifySpicePage = 1;

  const TAG = 'sb1';
  const send = m => window.postMessage(Object.assign({ sb: TAG }, m), '*');
  const warn = (what, e) => console.warn('[Rustify Spicetify]', what, e);
  const attempt = (fn, fallback) => { try { return fn(); } catch (_) { return fallback; } };

  // Real Android device name bridged from MainActivity (replaces "Web Player (Firefox)" in Spotify Connect).
  let deviceName = (document.documentElement && document.documentElement.dataset.rustifyDevice)
    || attempt(() => localStorage.getItem('rustifyDeviceName'), '') || '';
  const BROWSER_DEV_RE = /^(web\s*player|reproductor\s*web)(\s*\([^)]*\))?$|^(this\s+web\s+browser|este\s+navegador(\s+web)?)$/i;
  const isBrowserDevName = s => typeof s === 'string' && BROWSER_DEV_RE.test(s.trim());
  const CONNECT_DEV_URL_RE = /^https:\/\/[^/]*\.spotify\.com\/(?:.*\/)?(track-playback|connect-state)\/v\d+\/devices/i;

  // Suppress PWA "Install app" browser prompt.
  window.addEventListener('beforeinstallprompt', e => e.preventDefault());

  function rewriteDevicePayload(urlStr, body) {
    if (!deviceName || typeof body !== 'string' || !CONNECT_DEV_URL_RE.test(urlStr)) return body;
    const trimmed = body.trim();
    if (!trimmed.startsWith('{')) return body;
    const parsed = attempt(() => JSON.parse(trimmed), null);
    if (!parsed || typeof parsed !== 'object') return body;
    let changed = false;
    const walk = (node, depth) => {
      if (!node || typeof node !== 'object' || depth > 6) return;
      if (Array.isArray(node)) { node.forEach(x => walk(x, depth + 1)); return; }
      const looksLikeDevice = ('device_id' in node || 'brand' in node || 'model' in node || 'device_type' in node || 'capabilities' in node);
      if (typeof node.name === 'string' && (isBrowserDevName(node.name) || (looksLikeDevice && (node.model === 'web_player' || /web\s*player|reproductor\s*web|firefox|chrome|browser|navegador/i.test(node.name))))) {
        node.name = deviceName;
        changed = true;
      }
      if (typeof node.display_name === 'string' && (isBrowserDevName(node.display_name) || (looksLikeDevice && node.model === 'web_player'))) {
        node.display_name = deviceName;
        changed = true;
      }
      Object.keys(node).forEach(k => {
        const v = node[k];
        if (v && typeof v === 'object') walk(v, depth + 1);
      });
    };
    walk(parsed, 0);
    return changed ? JSON.stringify(parsed) : body;
  }

  // ---------------------------------------------------------------- Spotify internals

  function findPlatform() {
    const isRoot = e => e && Object.keys(e).some(k => k.startsWith('__reactContainer$'));
    const rootEl = [document.body, ...(document.body ? document.body.children : [])].find(isRoot);
    if (!rootEl) return null;
    const key = Object.keys(rootEl).find(k => k.startsWith('__reactContainer$'));
    const stack = [rootEl[key]];
    for (let n = 0; stack.length && n < 300000; n++) {
      const f = stack.pop();
      if (!f) continue;
      const p = f.memoizedProps;
      if (p && p.platform && p.platform.version) return p.platform;
      if (f.sibling) stack.push(f.sibling);
      if (f.child) stack.push(f.child);
    }
    return null;
  }

  // React & friends live in Spotify's bundle. Scan all webpack/rspack chunks lazily per missing symbol.
  const bundled = { React: undefined, ReactDOM: undefined, ReactJSX: undefined, ReactQuery: undefined, triedAt: {} };
  function chunkRequires() {
    const out = [];
    const chunkKeys = Object.keys(window).filter(k => /^(webpackChunk|rspackChunk)/.test(k) && Array.isArray(window[k]));
    for (const chunkKey of chunkKeys) {
      let req = null;
      attempt(() => window[chunkKey].push([[Symbol('rustify')], {}, r => { req = r; }]));
      if (req && req.m) out.push(req);
    }
    return out;
  }
  function fromBundle(name) {
    if (bundled[name] || !livePlatform) return bundled[name];
    const now = Date.now();
    if (bundled.triedAt[name] && now - bundled.triedAt[name] < 1500) return undefined;
    bundled.triedAt[name] = now;
    attempt(() => {
      const wanted = [
        ['React', /(useSyncExternalStore|useLayoutEffect|createElement)/, m => m && typeof m.createElement === 'function' && typeof m.useState === 'function' && typeof m.useEffect === 'function'],
        ['ReactDOM', /(createPortal|createRoot|flushSync)/, m => m && typeof m.createPortal === 'function' && (typeof m.createRoot === 'function' || typeof m.render === 'function')],
        ['ReactJSX', /(\.jsxs\s*=|exports\.jsxs)/, m => m && typeof m.jsx === 'function' && typeof m.jsxs === 'function'],
        ['ReactQuery', /(useQuery|QueryClientProvider)/, m => m && typeof m.useQuery === 'function' && typeof m.QueryClient === 'function']
      ];
      for (const req of chunkRequires()) {
        // Check already-loaded module cache first (fastest and zero side effects)
        if (req.c) {
          for (const id in req.c) {
            const exp = req.c[id] && req.c[id].exports;
            if (!exp || (typeof exp !== 'object' && typeof exp !== 'function')) continue;
            for (const [key, , valid] of wanted) {
              if (!bundled[key] && valid(exp)) bundled[key] = exp;
            }
            if (bundled.React && bundled.ReactDOM && bundled.ReactJSX && bundled.ReactQuery) return;
          }
        }
        for (const id in req.m) {
          const src = Function.prototype.toString.call(req.m[id]);
          for (const [key, pattern, valid] of wanted) {
            if (bundled[key] || !pattern.test(src)) continue;
            const mod = attempt(() => req(id));
            if (mod && valid(mod)) bundled[key] = mod;
          }
          if (bundled.React && bundled.ReactDOM && bundled.ReactJSX && bundled.ReactQuery) return;
        }
      }
    });
    return bundled[name];
  }

  // Harvest Spotify Web's own persisted GraphQL query/mutation definitions for Spicetify.GraphQL.Definitions.
  const gqlDefs = {};
  const gqlQueryDefs = {};
  const gqlMutDefs = {};
  let gqlScanTries = 0;
  let gqlScannedAt = 0;
  function harvestGqlObj(obj) {
    if (!obj || typeof obj !== 'object') return;
    const take = v => {
      if (v && typeof v === 'object' && typeof v.name === 'string' && typeof v.sha256Hash === 'string' && (v.operation === 'query' || v.operation === 'mutation')) {
        gqlDefs[v.name] = v;
        if (v.operation === 'query') gqlQueryDefs[v.name] = v;
        else gqlMutDefs[v.name] = v;
      }
    };
    take(obj);
    for (const k in obj) {
      if (!Object.prototype.hasOwnProperty.call(obj, k)) continue;
      take(attempt(() => obj[k], null));
    }
  }
  function scanGraphQLDefinitions() {
    if (!livePlatform || gqlScanTries >= 3) return;
    const now = Date.now();
    if (now - gqlScannedAt < 1500) return;
    gqlScannedAt = now;
    gqlScanTries++;
    attempt(() => {
      for (const req of chunkRequires()) {
        if (req.c) {
          for (const id in req.c) harvestGqlObj(req.c[id] && req.c[id].exports);
        }
        if (Object.keys(gqlDefs).length < 15) {
          for (const id in req.m) {
            const src = Function.prototype.toString.call(req.m[id]);
            if (src.indexOf('sha256Hash') === -1) continue;
            if (!/["'](query|mutation)["']/.test(src)) continue;
            harvestGqlObj(attempt(() => req(id), null));
          }
        }
      }
    });
    if (Object.keys(gqlDefs).length >= 15) gqlScanTries = 3;
  }

  // Relay Spotify's own synced lyrics response (line timestamps) to boost.js for Spicy Lyrics,
  // and replace the browser display name ("Web Player (Firefox)") in Connect device JSON registrations.
  const origFetch = window.fetch;
  window.fetch = function (u, init) {
    const urlStr = typeof u === 'string' ? u : (u && (u.url || u.href)) || '';
    let args = arguments;
    if (init && typeof init.body === 'string' && deviceName) {
      const rewritten = rewriteDevicePayload(urlStr, init.body);
      if (rewritten !== init.body) {
        args = [u, Object.assign({}, init, { body: rewritten })];
      }
    }
    const r = origFetch.apply(this, args);
    const m = /color-lyrics\/v2\/track\/(\w+)/.exec(urlStr);
    if (m) {
      r.then(x => (x.ok ? x.clone().json() : null)).then(j => {
        const l = j && j.lyrics;
        if (l && l.lines) {
          send({ lyrics: { id: m[1], type: l.syncType, lines: l.lines.map(x => [+x.startTimeMs, x.words]) } });
        }
      }).catch(() => {});
    }
    return r;
  };
  const origXhrOpen = XMLHttpRequest.prototype.open;
  const origXhrSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (_method, url) {
    this.__rustifyUrl = typeof url === 'string' ? url : String(url || '');
    return origXhrOpen.apply(this, arguments);
  };
  XMLHttpRequest.prototype.send = function (body) {
    if (this.__rustifyUrl && typeof body === 'string' && deviceName) {
      const rewritten = rewriteDevicePayload(this.__rustifyUrl, body);
      if (rewritten !== body) return origXhrSend.call(this, rewritten);
    }
    return origXhrSend.apply(this, arguments);
  };

  // Spotify's media element is not always attached to the document: remember it when it plays.
  const mediaEls = new Set();
  const wantedRate = { rate: 1, pitch: true };
  const tuneMedia = m => attempt(() => {
    if (Math.abs(m.playbackRate - wantedRate.rate) > 0.01) m.playbackRate = wantedRate.rate;
    if (m.preservesPitch !== wantedRate.pitch) m.preservesPitch = wantedRate.pitch;
  });
  const origPlay = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    if (!mediaEls.has(this)) {
      mediaEls.add(this);
      // Spotify resets the rate on every track load.
      this.addEventListener('playing', () => { if (wantedRate.rate !== 1) tuneMedia(this); });
    }
    if (wantedRate.rate !== 1) tuneMedia(this);
    return origPlay.apply(this, arguments);
  };
  function applyRate(rate, pitch) {
    wantedRate.rate = rate;
    wantedRate.pitch = pitch;
    mediaEls.forEach(tuneMedia);
    document.querySelectorAll('audio, video').forEach(tuneMedia);
    publish();
  }

  // ---------------------------------------------------------------- Player state

  let livePlatform = null;
  let livePlayer = null;
  let livePlayback = null;
  let liveHistory = null;
  let lastUri = '';
  let lastPaused = null;
  let bufTimer = 0;
  let buffering = false;

  const pstate = () => (livePlayer && attempt(() => (livePlayer.getState ? livePlayer.getState() : livePlayer._state))) || null;
  const playRate = s => (wantedRate.rate !== 1 ? wantedRate.rate : (s && s.speed) || 1);

  function progressOf(s) {
    if (!s) return 0;
    const at = s.positionAsOfTimestamp || 0;
    const pos = s.isPaused || s.isBuffering ? at : at + (Date.now() - s.timestamp) * playRate(s);
    return Math.max(0, s.duration ? Math.min(s.duration, pos) : pos);
  }

  const httpImage = u => String(u || '').replace(/^spotify:image:/, 'https://i.scdn.co/image/');
  function coverUrl(size) {
    const it = (pstate() || {}).item;
    if (!it) return '';
    const md = it.metadata || {};
    const imgs = (it.images && it.images.length ? it.images : (it.album && it.album.images) || []).filter(i => i && i.url);
    const sorted = imgs.slice().sort((a, b) => (a.width || 0) - (b.width || 0));
    const pick = size === 'small' ? sorted[0] : sorted[sorted.length - 1];
    const url = httpImage((pick && pick.url) || md.image_xlarge_url || md.image_url);
    return url.replace(/(ab67616d0000)[0-9a-f]{4}/, '$1' + (size === 'small' ? '4851' : 'b273'));
  }

  const listeners = {};
  function dispatch(evt) {
    (listeners[evt.type] || []).slice().forEach(fn => { try { fn(evt); } catch (e) { warn(evt.type + ' listener', e); } });
    return !evt.defaultPrevented;
  }
  // Same shape as the desktop events (event.data), plus the flat fields older Rustify plugins read.
  const emit = (type, data, extra) => dispatch(Object.assign(new Event(type), { data }, extra));

  function describe(s) {
    const it = s.item;
    const md = it.metadata || {};
    const artists = it.artists || [];
    const parent = it.album || it.show || {};
    return {
      id: (it.uri || '').split(':')[2] || '',
      uri: it.uri || '',
      title: it.name || md.title || '',
      artist: artists.map(a => a.name).filter(Boolean).join(', ') || md.artist_name || parent.name || '',
      artistUri: (artists[0] && artists[0].uri) || md.artist_uri || '',
      albumUri: parent.uri || md.album_uri || '',
      albumName: parent.name || md.album_title || '',
      cover: coverUrl('large')
    };
  }

  function setBuffering(on) {
    if (buffering === on) return;
    buffering = on;
    if (document.body) document.body.classList.toggle('sb-buf', on);
    publish();
  }

  // Sends the current state to boost.js, which interpolates the position until the next change.
  let tintOf = '';
  function sendTint() {
    const url = coverUrl('small');
    if (!url || url === tintOf) return;
    tintOf = url;
    sampleColors(url).then(c => { if (url === tintOf) send({ tint: c.TINT }); }, () => {});
  }

  function activeDeviceName() {
    const devApi = Spicetify.Platform && Spicetify.Platform.ConnectDevicesAPI;
    const devs = (devApi && attempt(() => devApi.getDevices())) || [];
    const active = devs.find(d => d && d.isActive) || devs.find(d => d && d.isLocal);
    if (active) {
      if ((active.isLocal || isBrowserDevName(active.name)) && deviceName) return deviceName;
      if (active.name) return active.name;
    }
    return deviceName || '';
  }

  function publish() {
    sendTint();
    const s = pstate();
    if (!s || !s.item) return;
    send({
      st: Object.assign(describe(s), {
        pos: progressOf(s),
        paused: !!s.isPaused || !!s.isBuffering,
        isPaused: !!s.isPaused,
        isBuffering: buffering,
        dur: s.duration || 0,
        shuffle: !!s.shuffle,
        repeat: s.repeat || 0,
        rate: playRate(s),
        speed: Spicetify.Config.playback_speed || 1,
        device: activeDeviceName()
      })
    });
  }

  function normalizePlayerData(s) {
    if (!s || !s.item) return s;
    const d = describe(s);
    const it = s.item;
    if (!it.metadata) it.metadata = {};
    if (!it.metadata.title && d.title) it.metadata.title = d.title;
    if (!it.metadata.artist_name && d.artist) it.metadata.artist_name = d.artist;
    if (!it.metadata.album_title && d.albumName) it.metadata.album_title = d.albumName;
    if (!it.metadata.album_uri && d.albumUri) it.metadata.album_uri = d.albumUri;
    if (!it.metadata.artist_uri && d.artistUri) it.metadata.artist_uri = d.artistUri;
    if (!it.metadata.image_url && d.cover) it.metadata.image_url = d.cover;
    if (!it.metadata.image_xlarge_url && d.cover) it.metadata.image_xlarge_url = d.cover;
    if (!it.metadata.duration && s.duration) it.metadata.duration = String(s.duration);
    // Legacy desktop Spicetify extensions read Player.data.track and Player.data.is_paused
    if (!('track' in s)) {
      attempt(() => Object.defineProperty(s, 'track', { configurable: true, get: () => s.item }));
    }
    if (!('is_paused' in s)) {
      attempt(() => Object.defineProperty(s, 'is_paused', { configurable: true, get: () => !!s.isPaused }));
    }
    return s;
  }

  function onPlayerUpdate() {
    const s = pstate();
    const stalled = !!(s && s.isBuffering && !s.isPaused);
    clearTimeout(bufTimer);
    if (stalled) bufTimer = setTimeout(() => setBuffering(true), 250);
    else setBuffering(false);
    if (!s || !s.item) return;
    Spicetify.Player.data = normalizePlayerData(s);
    publish();
    if (s.item.uri && s.item.uri !== lastUri) {
      lastUri = s.item.uri;
      const d = describe(s);
      emit('songchange', s, { id: d.id, title: d.title, artist: d.artist, item: s.item });
      Snack.refreshContext();
    }
    if (lastPaused !== !!s.isPaused) {
      lastPaused = !!s.isPaused;
      emit('onplaypause', s, { isPaused: lastPaused });
    }
  }

  // Desktop fires onprogress continuously; here it costs nothing unless a plugin listens and music plays.
  setInterval(() => {
    if (!listeners.onprogress || !listeners.onprogress.length) return;
    const s = pstate();
    if (s && s.item && !s.isPaused) emit('onprogress', progressOf(s));
  }, 250);

  // ---------------------------------------------------------------- UI helpers for plugins

  function el(tag, props, kids) {
    const n = Object.assign(document.createElement(tag), props || {});
    (kids || []).forEach(k => k && n.append(k));
    return n;
  }
  const css = `
    .sp-pop { position: fixed; inset: 0; z-index: 999998; background: rgba(0,0,0,.72); display: flex; align-items: flex-end; justify-content: center; }
    .sp-pop > div { width: 100%; max-width: 560px; max-height: 86dvh; overflow: auto; overscroll-behavior: contain; box-sizing: border-box;
      border-radius: 22px 22px 0 0; padding: 10px 18px calc(18px + env(safe-area-inset-bottom, 0px)); background: var(--spice-card, #202020); color: var(--spice-text, #fff);
      animation: sp-up .24s cubic-bezier(.2,.8,.2,1); }
    @keyframes sp-up { from { transform: translateY(100%); } }
    .sp-pop .sp-grab { width: 36px !important; height: 4px; border-radius: 4px; margin: 0 auto 12px; background: rgba(var(--spice-rgb-text, 255,255,255), .3); }
    .sp-pop header { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
    .sp-pop h3 { margin: 0; font-size: 18px; font-weight: 800; }
    .sp-pop h4 { margin: 16px 0 4px; font-size: 13px; font-weight: 700; color: var(--spice-subtext, #b3b3b3); }
    .sp-pop header button { width: 44px; height: 44px; margin-right: -10px; background: none; border: 0; color: inherit; font-size: 26px; }
    .sp-pop p { color: var(--spice-subtext, #b3b3b3); font-size: 14px; line-height: 1.45; }
    .sp-row { display: flex; width: 100%; min-height: 50px; align-items: center; gap: 14px; background: none; border: 0; padding: 6px 2px; color: inherit; font: 600 15px/1.25 inherit; text-align: start; }
    .sp-row:active { opacity: .6; }
    .sp-row:disabled { opacity: .4; }
    .sp-row[aria-checked=true] { color: var(--spice-accent, #1db954); }
    .sp-row[aria-checked=true]::after { content: "\\2713"; margin-inline-start: auto; font-weight: 900; }
    .sp-row .sp-ic { flex: none; width: 20px; height: 20px; display: inline-flex; }
    .sp-row .sp-ic svg, .sp-row .sp-ic img { width: 100%; height: 100%; fill: currentColor; }
    #spicetify-toast { position: fixed; top: calc(14px + env(safe-area-inset-top, 0px)); left: 50%; transform: translateX(-50%); z-index: 999999; max-width: 88vw; box-sizing: border-box;
      padding: 11px 18px; border-radius: 22px; font-size: 13.5px; font-weight: 700; line-height: 1.3; text-align: center; pointer-events: none; transition: opacity .25s; animation: sp-toast .22s ease-out; }
    @keyframes sp-toast { from { opacity: 0; translate: 0 -14px; } }
    @media (prefers-reduced-motion: reduce) { .sp-pop > div, #spicetify-toast { animation: none; } }
  `;
  function ensureCss() {
    if (!document.getElementById('sp-css')) (document.head || document.documentElement).append(el('style', { id: 'sp-css', textContent: css }));
  }

  function openPopup(id, title, content, onHide) {
    ensureCss();
    closePopup(id);
    const wrap = el('div', { id, className: 'sp-pop' });
    const close = () => closePopup(id);
    wrap._onHide = onHide;
    wrap.append(el('div', { role: 'dialog', ariaLabel: title }, [
      el('div', { className: 'sp-grab' }),
      el('header', {}, [el('h3', { textContent: title }), el('button', { textContent: '×', ariaLabel: 'Cerrar', onclick: close })]),
      content
    ]));
    wrap.addEventListener('click', e => { if (e.target === wrap) close(); });
    (document.body || document.documentElement).append(wrap);
    send({ pluginOverlay: true });
  }
  function closePopup(id) {
    const old = document.getElementById(id);
    if (!old) return false;
    old.remove();
    if (old._onHide) attempt(old._onHide);
    if (!document.querySelector('.sp-pop')) send({ pluginOverlay: false });
    return true;
  }

  const PopupModal = {
    display(opts) {
      const o = opts || {};
      const body = el('div', { style: 'font-size:14px;line-height:1.45' });
      const React = window.Spicetify.React;
      let unmount = null;
      if (o.content instanceof Node) body.append(o.content);
      else if (React && React.isValidElement(o.content)) {
        const root = window.Spicetify.ReactDOM.createRoot(body);
        root.render(o.content);
        unmount = () => root.unmount();
      } else if (typeof o.content === 'string') body.innerHTML = o.content;
      openPopup('spicetify-popup-modal', o.title || 'Spicetify', body, unmount);
    },
    hide() { closePopup('spicetify-popup-modal'); }
  };

  function showNotification(msg, isError, ms) {
    ensureCss();
    const old = document.getElementById('spicetify-toast');
    if (old) old.remove();
    const t = el('div', { id: 'spicetify-toast', role: 'status' });
    t.style.background = isError ? '#d92d20' : 'var(--spice-accent, #1db954)';
    t.style.color = isError ? '#fff' : '#000';
    if (msg instanceof Node) t.append(msg); else t.textContent = String(msg == null ? '' : msg);
    (document.body || document.documentElement).append(t);
    setTimeout(() => { t.style.opacity = '0'; setTimeout(() => t.remove(), 260); }, ms || 2600);
  }

  // ---------------------------------------------------------------- Plugin actions & diagnostics sheet
  // Desktop plugins hang their buttons on the profile menu, top bar, playbar and right-click menus.
  // A phone has no room for those, so every registered action is collected in one touch sheet.

  const pluginStatuses = new Map();

  function currentPageUri() {
    const clean = location.pathname.replace(/^\/intl-[a-z-]+/, '').replace(/^\/+|\/+$/g, '');
    const m = /^(playlist|album|artist|track|show|episode|user)\/([A-Za-z0-9]+)$/.exec(clean);
    if (m) return 'spotify:' + m[1] + ':' + m[2];
    if (clean === 'collection/tracks') return 'spotify:collection:tracks';
    return '';
  }

  const Snack = (function () {
    const groups = { playbar: [], topbar: [], menu: [], context: [] };
    const titles = { playbar: 'Reproductor', topbar: 'Barra superior', menu: 'Menú', pageContext: 'Esta página', context: 'Esta canción' };
    let countTimer = 0;

    function iconNode(icon) {
      const box = el('span', { className: 'sp-ic' });
      const svg = Spicetify.SVGIcons[icon] || (typeof icon === 'string' ? icon : '');
      if (/^\s*<svg/i.test(svg)) box.innerHTML = svg;
      else if (/^\s*</.test(svg)) box.innerHTML = '<svg viewBox="0 0 16 16">' + svg + '</svg>';
      return box;
    }
    const trackUris = () => [((pstate() || {}).item || {}).uri].filter(Boolean);
    const pageUris = () => [currentPageUri()].filter(Boolean);
    const appliesFor = (it, u) => u.length > 0 && (!it.shouldAdd || !!attempt(() => it.shouldAdd(u, [], undefined), false));

    function row(it, ctxUris) {
      const b = el('button', { className: 'sp-row', type: 'button', disabled: !!it.disabled }, [
        iconNode(it.icon), el('span', { textContent: it.name || 'Plugin' })
      ]);
      if (typeof it.checked === 'boolean') { b.setAttribute('role', 'menuitemcheckbox'); b.setAttribute('aria-checked', String(it.checked)); }
      b.addEventListener('click', () => {
        if (it.items) return open(it.name, [['', it.items, ctxUris]]);
        closePopup('sp-actions');
        try {
          const res = it.run(it.element || b, ctxUris);
          if (res && typeof res.catch === 'function') {
            res.catch(e => { warn(it.name, e); showNotification((it.name || 'Plugin') + ': ' + (e && e.message ? e.message : e), true); });
          }
        } catch (e) { warn(it.name, e); showNotification((it.name || 'Plugin') + ': ' + e.message, true); }
      });
      return b;
    }
    function open(title, sections) {
      const body = el('div');
      const pUris = pageUris(), tUris = trackUris();
      const pageItems = groups.context.filter(it => appliesFor(it, pUris));
      const trackItems = groups.context.filter(it => appliesFor(it, tUris) && !pageItems.includes(it));
      const list = sections || [
        [titles.pageContext, pageItems, pUris],
        [titles.context, trackItems, tUris],
        [titles.playbar, groups.playbar, tUris],
        [titles.topbar, groups.topbar, tUris],
        [titles.menu, groups.menu, tUris]
      ];
      list.filter(s => s[1].length).forEach(([name, items, ctxUris]) => {
        if (name) body.append(el('h4', { textContent: name }));
        items.forEach(it => body.append(row(it, ctxUris)));
      });
      if (!body.childElementCount) {
        body.append(el('p', { textContent: 'Ningún plugin activo ha añadido botones en esta pantalla todavía. Instala más desde Spicetify, pestaña Tienda.' }));
      }
      if (!sections && pluginStatuses.size) {
        body.append(el('h4', { textContent: 'Estado de plugins externos' }));
        pluginStatuses.forEach(st => {
          const badge = st.status === 'ok' ? '✓ Activo' : st.status === 'desktop-only' ? '⚠ Solo escritorio' : '✕ Error';
          const color = st.status === 'ok' ? 'var(--spice-accent,#1db954)' : st.status === 'desktop-only' ? '#FACC15' : '#FF7B7B';
          const p = el('p', { style: 'margin:6px 0;font-size:13px' }, [
            el('strong', { textContent: st.name + ' ' }),
            el('span', { textContent: '· ' + badge, style: 'color:' + color + ';font-weight:700' }),
            st.detail ? el('span', { textContent: ' — ' + st.detail, style: 'display:block;font-size:12px;opacity:.85;margin-top:2px' }) : null
          ]);
          body.append(p);
        });
      }
      openPopup('sp-actions', title || 'Acciones de plugins', body);
    }
    function changed() {
      clearTimeout(countTimer);
      countTimer = setTimeout(() => {
        const pUris = pageUris(), tUris = trackUris();
        const ctxCount = groups.context.filter(it => appliesFor(it, pUris) || appliesFor(it, tUris)).length;
        send({ pluginActions: groups.playbar.length + groups.topbar.length + groups.menu.length + ctxCount });
      }, 60);
    }
    return {
      open,
      add(group, it) { if (!groups[group].includes(it)) groups[group].push(it); changed(); },
      remove(group, it) { groups[group] = groups[group].filter(x => x !== it); changed(); },
      refreshContext() { if (groups.context.length) changed(); },
      changed
    };
  })();

  // Shared behaviour of Spicetify.Topbar.Button / Playbar.Button.
  function buttonClass(group) {
    return class {
      constructor(label, icon, onClick, disabled, active) {
        this._it = { name: label, icon, disabled: !!disabled, run: () => onClick && onClick(this) };
        this.element = this._it.element = el('button', { type: 'button', ariaLabel: String(label || '') });
        if (group === 'playbar' && active) this._it.checked = true;
        this.tippy = { setContent: c => { this.label = c; }, setProps() {}, destroy() {}, hide() {}, show() {} };
        this.register();
      }
      get label() { return this._it.name; } set label(v) { this._it.name = v; }
      get icon() { return this._it.icon; } set icon(v) { this._it.icon = v; }
      get onClick() { return this._it.run; } set onClick(fn) { this._it.run = () => fn(this); }
      get disabled() { return this._it.disabled; } set disabled(v) { this._it.disabled = !!v; }
      get active() { return !!this._it.checked; } set active(v) { this._it.checked = !!v; }
      register() { Snack.add(group, this._it); }
      deregister() { Snack.remove(group, this._it); }
    };
  }

  class MenuItem {
    constructor(name, isEnabled, onClick, icon) {
      this._it = { name, checked: !!isEnabled, icon, run: () => onClick && onClick(this) };
    }
    get name() { return this._it.name; } set name(v) { this._it.name = v; }
    get isEnabled() { return this._it.checked; } set isEnabled(v) { this._it.checked = !!v; }
    setName(v) { this.name = v; }
    setState(v) { this.isEnabled = v; }
    setIcon(v) { this._it.icon = v; }
    register() { Snack.add('menu', this._it); }
    deregister() { Snack.remove('menu', this._it); }
  }
  class MenuSubMenu {
    constructor(name, items) { this._it = { name, items: (items || []).map(i => i._it) }; }
    addItem(i) { this._it.items.push(i._it); }
    removeItem(i) { this._it.items = this._it.items.filter(x => x !== i._it); }
    setName(v) { this._it.name = v; }
    register() { Snack.add('menu', this._it); }
    deregister() { Snack.remove('menu', this._it); }
  }
  class ContextItem {
    constructor(name, onClick, shouldAdd, icon, disabled) {
      this._it = {
        name, icon, disabled: !!disabled, shouldAdd: shouldAdd || (() => true),
        run: (_el, ctxUris) => {
          const u = (ctxUris && ctxUris.length) ? ctxUris : [currentPageUri() || (((pstate() || {}).item || {}).uri)].filter(Boolean);
          return onClick && onClick(u, [], undefined);
        }
      };
    }
    get name() { return this._it.name; } set name(v) { this._it.name = v; }
    set icon(v) { this._it.icon = v; } set disabled(v) { this._it.disabled = !!v; }
    register() { Snack.add('context', this._it); }
    deregister() { Snack.remove('context', this._it); }
  }
  class ContextSubMenu {
    constructor(name, items, shouldAdd, disabled) {
      this._it = { name, items: [...(items || [])].map(i => i._it), shouldAdd: shouldAdd || (() => true), disabled: !!disabled };
    }
    addItem(i) { this._it.items.push(i._it); }
    removeItem(i) { this._it.items = this._it.items.filter(x => x !== i._it); }
    register() { Snack.add('context', this._it); }
    deregister() { Snack.remove('context', this._it); }
  }

  // ---------------------------------------------------------------- Spicetify.URI

  const B62 = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
  class SpURI {
    constructor(type, props) { this.type = type; Object.assign(this, props); }
    getBase62Id() { return this.id; }
    toURI() { return this.toString(); }
    toString() {
      if (this.type === 'search') return 'spotify:search:' + encodeURIComponent(this.query || '');
      if (this.type === 'collection') return 'spotify:collection' + (this.category ? ':' + this.category : '');
      return 'spotify:' + (this.type === 'playlist-v2' ? 'playlist' : this.type) + ':' + (this.id || '');
    }
    toURLPath(slash) {
      const p = this.toString().split(':').slice(1).join('/');
      return (slash === false ? '' : '/') + p;
    }
    toURL() { return 'https://open.spotify.com' + this.toURLPath(); }
    static from(v) { return v instanceof SpURI ? v : attempt(() => SpURI.fromString(v), null); }
    static fromString(v) {
      let str = String(v || '');
      const web = /^https?:\/\/open\.spotify\.com\/(?:intl-[\w-]+\/)?([^?#]+)/.exec(str);
      if (web) str = 'spotify:' + web[1].replace(/\/+$/, '').replace(/\//g, ':');
      const p = str.split(':');
      if (p[0] !== 'spotify' || !p[1]) throw new TypeError('Argument `uri` must be a valid Spotify URI');
      if (p[1] === 'user' && p[3] === 'playlist') return new SpURI('playlist-v2', { id: p[4], _base62Id: p[4], username: p[2] });
      if (p[1] === 'user' && p[3] === 'collection') return new SpURI('collection', { username: p[2] });
      if (p[1] === 'collection') return new SpURI('collection', { category: p[2] });
      if (p[1] === 'search') return new SpURI('search', { query: decodeURIComponent(p.slice(2).join(':')) });
      return new SpURI(p[1] === 'playlist' ? 'playlist-v2' : p[1], { id: p[2] || '', _base62Id: p[2] || '' });
    }
    static idToHex(id) {
      let n = 0n;
      for (const c of String(id)) n = n * 62n + BigInt(B62.indexOf(c));
      return n.toString(16).padStart(32, '0');
    }
    static hexToId(hex) {
      let n = BigInt('0x' + hex), out = '';
      while (n > 0n) { out = B62[Number(n % 62n)] + out; n /= 62n; }
      return out.padStart(22, '0');
    }
    static isSameIdentity(a, b) { return String(SpURI.from(a)) === String(SpURI.from(b)); }
  }
  SpURI.Type = {
    TRACK: 'track', ALBUM: 'album', ARTIST: 'artist', PLAYLIST: 'playlist', PLAYLIST_V2: 'playlist-v2', EPISODE: 'episode',
    SHOW: 'show', USER: 'user', PROFILE: 'profile', COLLECTION: 'collection', SEARCH: 'search', FOLDER: 'folder', LOCAL: 'local'
  };
  const typeIs = (...types) => u => { const x = SpURI.from(u); return !!x && types.includes(x.type); };
  Object.assign(SpURI, {
    isTrack: typeIs('track'), isAlbum: typeIs('album'), isArtist: typeIs('artist'), isEpisode: typeIs('episode'), isShow: typeIs('show'),
    isPlaylistV1: typeIs('playlist'), isPlaylistV2: typeIs('playlist-v2'), isPlaylistV1OrV2: typeIs('playlist', 'playlist-v2'),
    isCollection: typeIs('collection'), isSearch: typeIs('search'), isProfile: typeIs('user', 'profile'), isFolder: typeIs('folder'),
    isLocal: typeIs('local'), isLocalTrack: typeIs('local'), isTrackOrEpisode: typeIs('track', 'episode')
  });

  // ---------------------------------------------------------------- Spicetify.CosmosAsync

  function accessToken() {
    const api = livePlatform && Spicetify.Platform.AuthorizationAPI;
    const st = api && attempt(() => api.getState());
    return (st && ((st.token && st.token.accessToken) || st.accessToken)) || attempt(() => livePlatform.getSession().accessToken) || '';
  }
  // Translates legitimate desktop `sp://` Cosmos data routes (playlists, library, catalog metadata, player state)
  // to official Spotify HTTPS Web API endpoints. Ad/entitlement/DRM routes (`sp://ads/...`, `sp://product-state/...`)
  // remain strictly unsupported.
  function translateLegitSpRoute(rawUrl) {
    if (typeof rawUrl !== 'string' || !rawUrl.startsWith('sp://')) return null;
    const clean = rawUrl.slice(5).split('?')[0].replace(/\/+$/, '');
    const segs = clean.split('/').filter(Boolean);
    if (!segs.length) return null;
    const head = segs[0].toLowerCase();
    if (head === 'ads' || head === 'product-state' || head === 'login' || head === 'storage-resolve' || head === 'audio-license') return null;
    const extractId = (seg, type) => {
      const p = String(seg || '').split(':');
      if (p.length === 3 && p[0] === 'spotify' && p[1] === type && /^[A-Za-z0-9]+$/.test(p[2])) return p[2];
      if (type === 'playlist' && p.length === 5 && p[0] === 'spotify' && p[1] === 'user' && p[3] === 'playlist' && /^[A-Za-z0-9]+$/.test(p[4])) return p[4];
      return /^[A-Za-z0-9]+$/.test(seg || '') ? seg : null;
    };
    if (head === 'player' && (segs[1] === 'v2' || segs[1] === 'v1') && segs[2] === 'main') return { kind: 'player_state', url: '' };
    if (head === 'core-playlist' && segs[1] === 'v1' && segs[2] === 'rootlist') return { kind: 'rootlist', url: 'https://api.spotify.com/v1/me/playlists?limit=50' };
    if (head === 'core-playlist' && segs[1] === 'v1' && segs[2] === 'playlist' && segs[3]) {
      const id = extractId(segs[3], 'playlist');
      return id ? { kind: 'playlist', url: 'https://api.spotify.com/v1/playlists/' + id, id } : null;
    }
    if (head === 'core-collection') {
      if (clean.includes('/tracks')) return { kind: 'collection_tracks', url: 'https://api.spotify.com/v1/me/tracks?limit=50' };
      if (clean.includes('/albums')) return { kind: 'collection_albums', url: 'https://api.spotify.com/v1/me/albums?limit=50' };
    }
    const coreMap = { 'core-album': ['album', 'albums'], 'core-artist': ['artist', 'artists'], 'core-track': ['track', 'tracks'], 'core-show': ['show', 'shows'], 'core-episode': ['episode', 'episodes'] };
    if (coreMap[head] && segs[2] === coreMap[head][0] && segs[3]) {
      const id = extractId(segs[3], coreMap[head][0]);
      return id ? { kind: coreMap[head][0], url: 'https://api.spotify.com/v1/' + coreMap[head][1] + '/' + id, id } : null;
    }
    if (head === 'metadata' && segs[2] && segs[3]) {
      const plural = { track: 'tracks', album: 'albums', artist: 'artists', show: 'shows', episode: 'episodes' }[segs[2]];
      if (!plural) return null;
      const id = /^[0-9a-f]{32}$/i.test(segs[3]) ? attempt(() => SpURI.hexToId(segs[3]), null) : (/^[A-Za-z0-9]+$/.test(segs[3]) ? segs[3] : null);
      return id ? { kind: segs[2], url: 'https://api.spotify.com/v1/' + plural + '/' + id, id } : null;
    }
    return null;
  }

  function shapeSpResponse(kind, data) {
    if (!data || typeof data !== 'object') return data;
    if (kind === 'playlist' && data.tracks && Array.isArray(data.tracks.items)) {
      const rows = data.tracks.items.filter(x => x && x.track).map((x, idx) => {
        const t = x.track;
        return {
          link: t.uri || '',
          name: t.name || '',
          length: Math.round((t.duration_ms || 0) / 1000),
          rowId: String(idx),
          addedAt: x.added_at ? Math.floor(Date.parse(x.added_at) / 1000) : 0,
          artists: (t.artists || []).map(a => ({ link: a.uri || '', name: a.name || '' })),
          album: t.album ? { link: t.album.uri || '', name: t.album.name || '', covers: t.album.images || [] } : {}
        };
      });
      return Object.assign({ rows, playlist: { link: data.uri || '', name: data.name || '', totalLength: rows.length } }, data);
    }
    if (kind === 'rootlist' && Array.isArray(data.items)) {
      return Object.assign({ rows: data.items.map(p => ({ link: p.uri || '', name: p.name || '', totalLength: (p.tracks && p.tracks.total) || 0 })) }, data);
    }
    if (kind === 'collection_tracks' && Array.isArray(data.items)) {
      return Object.assign({ items: data.items.filter(x => x && x.track).map(x => ({ link: x.track.uri || '', name: x.track.name || '', artists: x.track.artists || [], album: x.track.album || {}, length: Math.round((x.track.duration_ms || 0) / 1000) })) }, data);
    }
    return data;
  }

  async function cosmosRaw(method, url, body, headers) {
    let targetUrl = url;
    let spKind = null;
    if (typeof url === 'string' && url.startsWith('sp://')) {
      const translated = translateLegitSpRoute(url);
      if (translated) {
        if (translated.kind === 'player_state') {
          return { status: 200, ok: true, headers: {}, body: normalizePlayerData(pstate()) || {} };
        }
        targetUrl = translated.url;
        spKind = translated.kind;
      }
    }
    if (!/^https:/.test(targetUrl)) {
      const shortUrl = String(url || '').slice(0, 80);
      pluginStatuses.set('__desktop_api:' + shortUrl, {
        name: 'API de escritorio',
        status: 'desktop-only',
        detail: 'Un plugin solicitó ' + shortUrl + ' (solo existe en Spotify PC)'
      });
      throw new Error('Solo existe en el cliente de escritorio: ' + url);
    }
    const m = String(method || 'GET').toUpperCase();
    const u = new URL(targetUrl);
    const init = { method: m, headers: Object.assign({}, headers) };
    // The account token only ever goes to Spotify's own API hosts.
    if (/(^|\.)spotify\.com$/.test(u.hostname)) {
      const tok = accessToken();
      if (tok && !init.headers.Authorization) init.headers.Authorization = 'Bearer ' + tok;
      if (!init.headers['App-Platform']) init.headers['App-Platform'] = 'WebPlayer';
    }
    if (body && (m === 'GET' || m === 'HEAD')) Object.keys(body).forEach(k => u.searchParams.set(k, body[k]));
    else if (body) {
      if (!init.headers['Content-Type']) init.headers['Content-Type'] = 'application/json';
      init.body = typeof body === 'string' ? body : JSON.stringify(body);
    }
    const r = await origFetch(u.toString(), init);
    const respHeaders = {};
    attempt(() => r.headers.forEach((v, k) => { respHeaders[k] = v; }));
    if (m === 'HEAD') return { status: r.status, ok: r.ok, headers: respHeaders, body: {} };
    if (!r.ok) return { status: r.status, ok: false, headers: respHeaders, body: { code: r.status, error: r.statusText, message: 'Failed to fetch', stack: undefined } };
    if (r.status === 204) return { status: 204, ok: true, headers: respHeaders, body: {} };
    const txt = await r.text();
    const parsed = attempt(() => JSON.parse(txt), txt);
    return { status: r.status, ok: true, headers: respHeaders, body: spKind ? shapeSpResponse(spKind, parsed) : parsed };
  }
  const cosmos = (method, url, body, headers) => cosmosRaw(method, url, body, headers).then(r => r.body);
  const CosmosAsync = {
    get: (u, b, h) => cosmos('GET', u, b, h), post: (u, b, h) => cosmos('POST', u, b, h), put: (u, b, h) => cosmos('PUT', u, b, h),
    del: (u, b, h) => cosmos('DELETE', u, b, h), patch: (u, b, h) => cosmos('PATCH', u, b, h),
    head: (u, h) => cosmosRaw('HEAD', u, null, h).then(r => r.headers),
    request: (m, u, b, h) => cosmosRaw(m, u, b, h),
    resolve: (mOrReq, u, b, h) => (mOrReq && typeof mOrReq === 'object')
      ? cosmosRaw(mOrReq.method || 'GET', mOrReq.uri || mOrReq.url || '', mOrReq.body, mOrReq.headers)
      : cosmosRaw(mOrReq, u, b, h),
    sub: () => Promise.resolve({ unsubscribe() {} }),
    postSub: () => Promise.resolve({ unsubscribe() {} })
  };

  const titleSubs = new Set();
  const initialDocTitle = document.title || 'Spotify';
  const AppTitle = {
    set(t) {
      document.title = String(t || initialDocTitle);
      titleSubs.forEach(fn => attempt(() => fn(document.title)));
      return Promise.resolve({ cancel: () => { document.title = initialDocTitle; } });
    },
    reset() { document.title = initialDocTitle; return Promise.resolve(); },
    get() { return Promise.resolve(document.title); },
    sub(cb) { if (typeof cb === 'function') titleSubs.add(cb); return { clear: () => titleSubs.delete(cb) }; }
  };

  function copyText(text) {
    const str = String(text == null ? '' : text);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(str).catch(() => copyFallback(str));
    }
    return Promise.resolve(copyFallback(str));
  }
  function copyFallback(str) {
    const ta = el('textarea', { value: str, style: 'position:fixed;opacity:0;pointer-events:none' });
    (document.body || document.documentElement).append(ta);
    ta.select();
    attempt(() => document.execCommand('copy'));
    ta.remove();
  }

  // ---------------------------------------------------------------- window.Spicetify

  const call = (name, ...args) => {
    if (!livePlayer || typeof livePlayer[name] !== 'function') return Promise.resolve();
    return Promise.resolve(attempt(() => livePlayer[name](...args))).catch(e => warn(name, e));
  };
  const once = () => {
    let cbs = [], fired = false;
    return { on: cb => (fired ? attempt(cb) : cbs.push(cb)), fire: () => { fired = true; cbs.splice(0).forEach(cb => attempt(cb)); } };
  };
  const bundleHooks = [];
  const enabledExtIds = new Set();
  const asTracks = v => (Array.isArray(v) ? v : [v]).map(x => (typeof x === 'string' ? { uri: x } : x));

  const Player = {
    data: null,
    eventListeners: listeners,
    formatTime: ms => { const s = Math.max(0, Math.floor((ms || 0) / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); },
    play: () => call('resume'),
    pause: () => call('pause'),
    togglePlay: () => (Player.isPlaying() ? Player.pause() : Player.play()),
    next: () => call('skipToNext'),
    back: () => call('skipToPrevious'),
    // Like desktop: fractions between 0 and 1 are a share of the track, anything else is milliseconds.
    seek: v => call('seekTo', Math.max(0, Math.round(!Number.isInteger(v) && v >= 0 && v <= 1 ? v * Player.getDuration() : v))),
    skipBack: ms => Player.seek(Math.max(0, Math.round(Player.getProgress() - (ms || 15000)))),
    skipForward: ms => Player.seek(Math.min(Player.getDuration() || Infinity, Math.round(Player.getProgress() + (ms || 15000)))),
    isPlaying: () => { const s = pstate(); return !!(s && s.item && !s.isPaused); },
    getProgress: () => progressOf(pstate()),
    getDuration: () => (pstate() || {}).duration || 0,
    getProgressPercent: () => { const d = Player.getDuration(); return d ? Player.getProgress() / d : 0; },
    getShuffle: () => !!(pstate() || {}).shuffle,
    setShuffle: v => call('setShuffle', !!v),
    toggleShuffle: () => Player.setShuffle(!Player.getShuffle()),
    getRepeat: () => (pstate() || {}).repeat || 0,
    setRepeat: m => call('setRepeat', m),
    toggleRepeat: () => Player.setRepeat((Player.getRepeat() + 1) % 3),
    getVolume: () => { const v = livePlayback && livePlayback._volume; return typeof v === 'number' ? v : 1; },
    setVolume: v => { if (livePlayback) attempt(() => livePlayback.setVolume(Math.max(0, Math.min(1, v))).catch(e => warn('setVolume', e))); },
    increaseVolume: () => { if (livePlayback) attempt(() => livePlayback.raiseVolume()); },
    decreaseVolume: () => { if (livePlayback) attempt(() => livePlayback.lowerVolume()); },
    getMute: () => Player.getVolume() === 0,
    setMute: v => {
      if (!!v === Player.getMute()) return;
      if (v) { Player._unmuted = Player.getVolume(); Player.setVolume(0); } else Player.setVolume(Player._unmuted || 1);
    },
    toggleMute: () => Player.setMute(!Player.getMute()),
    getHeart: () => {
      const it = (pstate() || {}).item;
      if (!it) return false;
      const known = attempt(() => Spicetify.Platform.LibraryAPI.containsSync(it.uri));
      return typeof known === 'boolean' ? known : (it.metadata || {})['collection.in_collection'] === 'true';
    },
    setHeart: v => {
      const uri = ((pstate() || {}).item || {}).uri;
      const lib = Spicetify.Platform && Spicetify.Platform.LibraryAPI;
      if (uri && lib) attempt(() => (v ? lib.add({ uris: [uri] }) : lib.remove({ uris: [uri] })));
    },
    toggleHeart: () => Player.setHeart(!Player.getHeart()),
    playUri: (uri, context, options) => call('play', { uri }, context || {}, options || {}),
    setPlaybackRate: (rate, pitch) => {
      Spicetify.Config.playback_speed = rate;
      if (typeof pitch === 'boolean') Spicetify.Config.preserves_pitch = pitch;
      applyRate(rate, Spicetify.Config.preserves_pitch !== false);
    },
    addEventListener: (type, fn) => { (listeners[type] = listeners[type] || []).push(fn); },
    removeEventListener: (type, fn) => { listeners[type] = (listeners[type] || []).filter(x => x !== fn); },
    dispatchEvent: dispatch
  };

  // Touch versions of the desktop React components plugins build their menus and dialogs with.
  function reactComponents() {
    const h = (...a) => Spicetify.React.createElement(...a);
    const button = p => h('button', { type: 'button', className: 'sp-row ' + (p.className || ''), disabled: p.disabled, onClick: p.onClick, 'aria-label': p['aria-label'] },
      p.leadingIcon || p.icon || null, h('span', null, p.children), p.trailingIcon || null);
    const known = {
      MenuItem: button, ButtonPrimary: button, ButtonSecondary: button, ButtonTertiary: button, Chip: button,
      TooltipWrapper: p => h(Spicetify.React.Fragment, null, p.children),
      TextComponent: p => h('span', { className: p.className, style: p.style }, p.children),
      IconComponent: p => h('svg', { viewBox: p.viewBox || '0 0 16 16', width: p.iconSize || 16, height: p.iconSize || 16, fill: 'currentColor', dangerouslySetInnerHTML: p.dangerouslySetInnerHTML }),
      Toggle: p => h('input', { type: 'checkbox', checked: !!p.value, disabled: p.disabled, onChange: e => p.onSelected && p.onSelected(e.target.checked) }),
      Slider: p => h('input', { type: 'range', min: 0, max: p.max || 1, step: p.step || 0.01, value: p.value || 0, onChange: e => p.onDragMove && p.onDragMove(+e.target.value), onPointerUp: e => p.onDragEnd && p.onDragEnd(+e.target.value) }),
      ConfirmDialog: p => h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px', padding: '8px 0' } },
        p.titleText ? h('h3', { style: { margin: 0 } }, p.titleText) : null,
        p.descriptionText ? h('p', { style: { margin: 0 } }, p.descriptionText) : null,
        h('div', { style: { display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '6px' } },
          p.cancelText !== false ? h('button', { type: 'button', className: 'sp-row', style: { width: 'auto', padding: '8px 14px' }, onClick: p.onClose || p.onOutside }, p.cancelText || 'Cancelar') : null,
          h('button', { type: 'button', className: 'sp-row', style: { width: 'auto', padding: '8px 16px', background: 'var(--spice-accent,#1db954)', color: '#000', borderRadius: '999px' }, onClick: p.onConfirm }, p.confirmText || 'Aceptar')
        )
      )
    };
    const plain = p => h('div', { className: p.className, style: p.style, onClick: p.onClick }, p.children);
    return new Proxy(known, { get: (o, k) => (typeof k === 'symbol' ? undefined : o[k] || (o[k] = k === 'Cards' ? {} : p => plain(p))) });
  }

  const gqlProxy = (target) => new Proxy(target, {
    get(o, k) {
      if (typeof k === 'string' && !(k in o)) scanGraphQLDefinitions();
      return o[k];
    },
    ownKeys(o) { scanGraphQLDefinitions(); return Reflect.ownKeys(o); },
    getOwnPropertyDescriptor(o, k) { if (typeof k === 'string' && !(k in o)) scanGraphQLDefinitions(); return Reflect.getOwnPropertyDescriptor(o, k); }
  });

  let curLocale = document.documentElement.lang || navigator.language || 'es';
  let curUrlLocale = curLocale.split('-')[0];
  let curDict = {};

  const icon = d => '<path d="' + d + '"/>';
  const Spicetify = window.Spicetify = {
    Platform: null,
    Player,
    URI: SpURI,
    PopupModal,
    CosmosAsync,
    AppTitle,
    showNotification,
    Snackbar: { enqueueSnackbar: (msg, o) => showNotification(msg, !!o && o.variant === 'error', o && o.autoHideDuration) },
    Menu: { Item: MenuItem, SubMenu: MenuSubMenu },
    ContextMenu: { Item: ContextItem, SubMenu: ContextSubMenu },
    Topbar: { Button: buttonClass('topbar') },
    Playbar: { Button: buttonClass('playbar'), Widget: buttonClass('playbar') },
    Events: { webpackLoaded: once(), platformLoaded: once() },
    Config: {
      current_theme: 'catppuccin_mocha', color_scheme: 'catppuccin_mocha', playback_speed: 1.0, preserves_pitch: true,
      extensions: [], custom_apps: [], version: '3.4.1-gecko'
    },
    fetch: (url, opts) => origFetch(url, opts),
    ReactRouter: {
      useLocation: () => (liveHistory && liveHistory.location) || { pathname: location.pathname, search: location.search, hash: location.hash },
      useNavigate: () => (to) => { if (liveHistory) attempt(() => liveHistory.push(to)); },
      useParams: () => ({}),
      Link: p => Spicetify.React && Spicetify.React.createElement('a', { href: p.to, onClick: e => { e.preventDefault(); if (liveHistory) liveHistory.push(p.to); } }, p.children),
      Route: () => null,
      Routes: p => (p && p.children) || null
    },
    // Phones have no hardware shortcuts: accept registrations so plugins that add them keep loading.
    Keyboard: { KEYS: {}, registerShortcut() {}, registerIsolatedShortcut() {}, registerImportantShortcut() {}, _deregisterShortcut() {}, deregisterImportantShortcut() {}, changeShortcut() {} },
    Mousetrap: Object.assign(function () { return { bind() {}, unbind() {}, reset() {} }; }, { bind() {}, unbind() {}, reset() {}, trigger() {} }),
    GraphQL: {
      Definitions: gqlProxy(gqlDefs), QueryDefinitions: gqlProxy(gqlQueryDefs), MutationDefinitions: gqlProxy(gqlMutDefs),
      Context: {},
      Handler: fn => fn,
      Request: (def, vars, ctx) => {
        const queryDef = typeof def === 'string' ? Spicetify.GraphQL.Definitions[def] : def;
        const client = Spicetify.Platform && (Spicetify.Platform.GraphQLClient || Spicetify.Platform.PartnerAPI);
        if (client && queryDef) {
          if (typeof client.query === 'function') return attempt(() => client.query(queryDef, vars || {}, ctx), Promise.reject(new Error('GraphQL query failed')));
          if (typeof client.request === 'function') return attempt(() => client.request(queryDef, vars || {}, ctx), Promise.reject(new Error('GraphQL request failed')));
        }
        return Promise.reject(new Error('Solo existe en el cliente de escritorio: GraphQL'));
      }
    },
    ReactComponent: reactComponents(),
    ReactHook: { DragHandler: () => () => {}, useExtractedColor: (_uri, fallback) => fallback || '#1DB954' },
    ReactFlipToolkit: { Flipper: p => (p && p.children) || null, Flipped: p => (p && p.children) || null, spring: () => {} },
    expFeatureOverride: x => x,
    Tippy: () => ({ setContent() {}, setProps() {}, destroy() {}, hide() {}, show() {}, enable() {}, disable() {} }), TippyProps: {},
    SVGIcons: {
      play: icon('M3 1.7v12.6a.7.7 0 0 0 1.05.6l10.9-6.3a.7.7 0 0 0 0-1.2L4.05 1.1A.7.7 0 0 0 3 1.7z'), pause: icon('M3 2h3.5v12H3zM9.5 2H13v12H9.5z'),
      check: icon('M15.5 2.5a.75.75 0 0 1 0 1.06L4.9 14.15.47 9.72a.75.75 0 0 1 1.06-1.06l3.38 3.37L14.47 2.5a.75.75 0 0 1 1.03 0z'),
      x: icon('M2.5 1.4 8 6.9l5.5-5.5 1.1 1.1L9.1 8l5.5 5.5-1.1 1.1L8 9.1l-5.5 5.5-1.1-1.1L6.9 8 1.4 2.5z'),
      heart: icon('M8 14.5S1 10.3 1 5.6A3.6 3.6 0 0 1 8 4a3.6 3.6 0 0 1 7 1.6c0 4.7-7 8.9-7 8.9z'),
      lyrics: icon('M2 2h12v9H6l-4 3zM4 5v1.5h8V5zm0 3v1.5h5V8z'), repeat: icon('M4 4h7v2l3-3-3-3v2H2v5h2zm8 8H5v-2l-3 3 3 3v-2h9V9h-2z')
    },
    LocalStorage: {
      get: k => attempt(() => localStorage.getItem(k), null),
      set: (k, v) => attempt(() => localStorage.setItem(k, v)),
      remove: k => attempt(() => localStorage.removeItem(k)),
      clear() {}
    },
    Locale: {
      get _locale() { return curLocale; },
      get _urlLocale() { return curUrlLocale; },
      get _dictionary() { return curDict; },
      _supportedLocales: {},
      _dateTimeFormats: {},
      _relativeTimeFormat: null,
      getLocale: () => curLocale,
      getUrlLocale: () => curUrlLocale,
      setLocale: l => { if (l) curLocale = String(l); },
      setUrlLocale: l => { if (l) curUrlLocale = String(l); },
      setDictionary: d => { if (d && typeof d === 'object') curDict = d; },
      getDictionary: () => curDict,
      get: (k, ...args) => {
        const raw = (curDict && curDict[k]) || k;
        return typeof raw === 'string' && args.length ? raw.replace(/\{(\d+)\}/g, (_, i) => (args[+i] != null ? args[+i] : '')) : raw;
      },
      getDateTimeFormat: o => new Intl.DateTimeFormat(curLocale, o),
      getRelativeTimeFormat: o => new Intl.RelativeTimeFormat(curLocale, o),
      formatDate: (d, o) => new Intl.DateTimeFormat(curLocale, o).format(d),
      formatRelativeTime: (d, o) => {
        const diffSec = Math.round(((d instanceof Date ? d.getTime() : Number(d)) - Date.now()) / 1000);
        const abs = Math.abs(diffSec);
        const rtf = new Intl.RelativeTimeFormat(curLocale, o || { numeric: 'auto' });
        if (abs < 60) return rtf.format(diffSec, 'second');
        if (abs < 3600) return rtf.format(Math.round(diffSec / 60), 'minute');
        if (abs < 86400) return rtf.format(Math.round(diffSec / 3600), 'hour');
        return rtf.format(Math.round(diffSec / 86400), 'day');
      },
      formatNumber: (n, o) => new Intl.NumberFormat(curLocale, o).format(n),
      formatNumberCompact: (n, o) => new Intl.NumberFormat(curLocale, Object.assign({ notation: 'compact' }, o)).format(n),
      getSeparator: () => ' • ',
      toLocaleLowerCase: s => String(s || '').toLocaleLowerCase(curLocale),
      toLocaleUpperCase: s => String(s || '').toLocaleUpperCase(curLocale)
    },
    get Queue() {
      const q = (livePlayer && attempt(() => livePlayer.getQueue())) || {};
      const s = pstate() || {};
      const wrap = t => ({ contextTrack: t, provider: t && t.provider });
      return {
        track: wrap(q.current || s.item), nextTracks: [...(q.queued || []), ...(q.nextUp || s.nextItems || [])].map(wrap),
        prevTracks: (s.previousItems || []).map(wrap), queueRevision: ''
      };
    },
    addToQueue: t => call('addToQueue', asTracks(t)),
    removeFromQueue: t => call('removeFromQueue', asTracks(t)),
    getAudioData: (uri) => {
      const parsed = SpURI.from(uri || (((pstate() || {}).item || {}).uri));
      if (!parsed || !parsed.id) return Promise.reject(new Error('Sin pista activa'));
      return CosmosAsync.get('https://api.spotify.com/v1/audio-analysis/' + parsed.id);
    },
    colorExtractor: () => sampleColors(coverUrl('small')),
    getAblumArtColors: () => sampleColors(coverUrl('small')),
    extractColorPreset: (image) => {
      const list = Array.isArray(image) ? image : [image || coverUrl('small')];
      return Promise.all(list.map(u => sampleColors(httpImage(u || coverUrl('small'))).then(c => ({
        colorRaw: { hex: c.PROMINENT },
        colorLight: { hex: c.LIGHT_VIBRANT },
        colorDark: { hex: c.DARK_VIBRANT },
        isFallback: false
      })).catch(() => ({
        colorRaw: { hex: '#1DB954' },
        colorLight: { hex: '#1ED760' },
        colorDark: { hex: '#14532D' },
        isFallback: true
      }))));
    },
    classnames: (...a) => a.flatMap(x => (x && typeof x === 'object' ? Object.keys(x).filter(k => x[k]) : x || [])).join(' '),
    isExtensionEnabled: id => enabledExtIds.has(id),
    _onBundle: fn => bundleHooks.push(fn),
    _applyRate: applyRate,
    _coverUrl: coverUrl
  };
  ['React', 'ReactDOM', 'ReactJSX', 'ReactQuery'].forEach(k => Object.defineProperty(Spicetify, k, { configurable: true, get: () => fromBundle(k) }));

  function sampleColors(url) {
    return new Promise((resolve, reject) => {
      if (!url) return reject(new Error('Sin carátula'));
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onerror = () => reject(new Error('No se pudo leer la carátula'));
      img.onload = () => {
        const c = el('canvas', { width: 16, height: 16 });
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0, 16, 16);
        const px = ctx.getImageData(0, 0, 16, 16).data;
        let best = [29, 185, 84], score = -1;
        for (let i = 0; i < px.length; i += 4) {
          const p = [px[i], px[i + 1], px[i + 2]], max = Math.max(...p), min = Math.min(...p);
          const sc = max ? ((max - min) / max) * (max / 255) : 0;
          if (sc > score) { score = sc; best = p; }
        }
        const hex = k => '#' + best.map(v => Math.max(0, Math.min(255, Math.round(v * k))).toString(16).padStart(2, '0')).join('');
        // Backdrop for white text: the vivid colour, kept dark enough to read on whatever the cover is.
        const luma = (best[0] * 0.299 + best[1] * 0.587 + best[2] * 0.114) || 1;
        resolve({ TINT: hex(Math.min(0.75, 78 / luma)), DESATURATED: hex(0.7), LIGHT_VIBRANT: hex(1.35), PROMINENT: hex(1), VIBRANT: hex(1), VIBRANT_NON_ALARMING: hex(0.85), DARK_VIBRANT: hex(0.45) });
      };
      img.src = url;
    });
  }

  // ---------------------------------------------------------------- Extensions

  const executed = new Set();
  let pendingBundle = null;
  let platformReady = false;
  let lastCustomJs = '';

  function recordPluginError(id, name, err) {
    const msg = (err && err.message) ? String(err.message) : String(err || 'Error');
    const isDesktopOnly = /solo existe en el cliente de escritorio|sp:\/\/|admanagers|graphql/i.test(msg);
    if (id) {
      pluginStatuses.set(id, {
        name,
        status: isDesktopOnly ? 'desktop-only' : 'error',
        detail: isDesktopOnly ? 'Requiere API exclusiva de Spotify Escritorio' : msg.slice(0, 120)
      });
    }
    warn(name, err);
    if (!isDesktopOnly) showNotification(name + ': ' + msg, true, 4200);
  }

  function runCode(name, code, id, trackStatus) {
    if (trackStatus && id) {
      pluginStatuses.set(id, { name, status: 'ok', detail: '' });
    }
    try {
      const result = new Function(code)();
      if (result && typeof result.catch === 'function') {
        result.catch(e => recordPluginError(trackStatus ? id : null, name, e));
      }
    } catch (e) {
      recordPluginError(trackStatus ? id : null, name, e);
    }
  }
  function runExtensions() {
    if (!pendingBundle) return;
    (pendingBundle.extensions || []).forEach(ext => {
      // Marketplace plugins expect a booted client; the built-in ones only need the shim above.
      if (!ext || !ext.id || !ext.code || executed.has(ext.id) || (!ext.builtin && !platformReady)) return;
      executed.add(ext.id);
      runCode(ext.name, ext.code, ext.id, !ext.builtin);
    });
    const js = (pendingBundle.custom_js || '').trim();
    if (platformReady && js && js !== lastCustomJs) {
      lastCustomJs = js;
      runCode('custom.js', js, '__custom_js', true);
    }
  }
  function applyBundle(bundle) {
    pendingBundle = bundle;
    if (bundle && typeof bundle.deviceName === 'string' && bundle.deviceName.trim()) {
      deviceName = bundle.deviceName.trim();
    }
    Object.assign(Spicetify.Config, {
      current_theme: bundle.theme_id || 'catppuccin_mocha', color_scheme: bundle.theme_id || 'catppuccin_mocha',
      playback_speed: typeof bundle.speed === 'number' ? bundle.speed : 1.0, preserves_pitch: bundle.preserves_pitch !== false,
      extensions: (bundle.extensions || []).map(e => e.name)
    });
    enabledExtIds.clear();
    (bundle.enabled_ext_ids || []).forEach(id => enabledExtIds.add(id));
    runExtensions();
    bundleHooks.forEach(fn => attempt(fn));
  }

  // ---------------------------------------------------------------- Messages from boost.js

  const COMMANDS = {
    togglePlay: Player.togglePlay, next: Player.next, prev: Player.back, toggleShuffle: Player.toggleShuffle, toggleRepeat: Player.toggleRepeat,
    toggleHeart: Player.toggleHeart, abCycle: () => Spicetify.ABLoop && Spicetify.ABLoop.cycle(), plugins: () => Snack.open(), sync: publish,
    closePlugins: () => closePopup('sp-actions') || closePopup('spicetify-popup-modal')
  };
  window.addEventListener('message', e => {
    const m = e.data;
    if (e.source !== window || !m || m.sb !== TAG) return;
    if (typeof m.seek === 'number') Player.seek(Math.round(m.seek));
    if (m.cmd && COMMANDS[m.cmd]) COMMANDS[m.cmd]();
    if (m.navigateUri && liveHistory) attempt(() => liveHistory.push(SpURI.fromString(m.navigateUri).toURLPath()));
    if (m.navigatePath && liveHistory) attempt(() => liveHistory.push(m.navigatePath));
    if (m.sleepTimer && Spicetify.SleepTimer) {
      if (m.sleepTimer.endOfTrack) Spicetify.SleepTimer.stopAtTrackEnd();
      else if (m.sleepTimer.minutes > 0) Spicetify.SleepTimer.start(m.sleepTimer.minutes);
      else Spicetify.SleepTimer.clear();
    }
    if (m.deviceName && typeof m.deviceName === 'string') {
      deviceName = m.deviceName.trim();
      publish();
    }
    if (m.spiceBundle) applyBundle(m.spiceBundle);
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) publish(); });
  send({ pageReady: true });

  // ---------------------------------------------------------------- Boot

  function buildPlatform(p) {
    const lazy = (key, make) => {
      if (key in p) return;
      let value, done = false;
      Object.defineProperty(p, key, {
        configurable: true, enumerable: true,
        get() { if (!done) { value = attempt(make, undefined); done = value != null; } return value; },
        set(v) { value = v; done = true; }
      });
    };
    const reg = p.getRegistry();
    p.Registry = reg;
    const EXTRA_PLATFORM_SERVICES = new Set([
      'History', 'GraphQLClient', 'RequestBuilder', 'EventSender', 'ReduxStore',
      'RemoteConfiguration', 'FeatureFlags', 'Translations', 'Session', 'PartnerAPI'
    ]);
    [...reg._map.keys()].forEach(k => {
      const name = k && k.description;
      if (name && (name.endsWith('API') || EXTRA_PLATFORM_SERVICES.has(name))) lazy(name, () => reg.resolve(k));
    });
    Object.keys(p).forEach(k => { if (k.startsWith('get') && k.length > 3 && typeof p[k] === 'function') lazy(k.slice(3), () => p[k]()); });
    if (!('ClipboardAPI' in p)) {
      p.ClipboardAPI = { copy: copyText };
    }
    return p;
  }

  // If a previous Rustify session is still listed as the active Connect device, take playback over once.
  function adoptStaleSession() {
    let tries = 0;
    const timer = setInterval(() => {
      const devApi = Spicetify.Platform.ConnectDevicesAPI, transfer = Spicetify.Platform.ConnectTransferAPI;
      const devs = (devApi && attempt(() => devApi.getDevices())) || [];
      const me = devs.find(d => d.isLocal), active = devs.find(d => d.isActive);
      if (!me && devApi && transfer && ++tries < 30) return;
      clearInterval(timer);
      if (me && active && !active.isLocal && active.name === me.name) {
        attempt(() => transfer.pullToLocalDevice({}).catch(() => {}));
      }
    }, 1000);
  }

  function patchConnectDeviceName() {
    const devApi = Spicetify.Platform && Spicetify.Platform.ConnectDevicesAPI;
    if (!devApi || devApi.__rustifyPatched || typeof devApi.getDevices !== 'function') return;
    attempt(() => {
      const origGet = devApi.getDevices.bind(devApi);
      devApi.getDevices = function () {
        const list = origGet();
        if (!Array.isArray(list) || !deviceName) return list;
        return list.map(d => (d && (d.isLocal || isBrowserDevName(d.name)) ? Object.assign({}, d, { name: deviceName }) : d));
      };
      devApi.__rustifyPatched = true;
    });
  }

  function boot(p) {
    livePlatform = p;
    Spicetify.Platform = Spicetify._platform = buildPlatform(p);
    patchConnectDeviceName();
    livePlayer = p.PlayerAPI || null;
    livePlayback = p.PlaybackAPI || null;
    liveHistory = p.History || null;
    if (liveHistory) attempt(() => liveHistory.listen((loc) => setTimeout(() => { send({ route: true }); emit('appchange', loc || liveHistory.location); Snack.refreshContext(); }, 0)));
    if (livePlayer) {
      // The signed-out player hides its state behind getState(); plugins read origin._state.
      if (!('_state' in livePlayer)) attempt(() => Object.defineProperty(livePlayer, '_state', { configurable: true, get: () => livePlayer.getState() }));
      Player.origin = Player.origin2 = livePlayer;
      const events = attempt(() => livePlayer.getEvents());
      const subscribed = !!events && attempt(() => { events.addListener('update', onPlayerUpdate); return true; }, false);
      // Safety net only: corrects drift, or drives the UI if Spotify ever renames the event.
      setInterval(() => { if (!subscribed || !document.hidden) onPlayerUpdate(); }, subscribed ? 5000 : 500);
      onPlayerUpdate();
    }
    platformReady = true;
    setTimeout(scanGraphQLDefinitions, 700);
    Spicetify.Events.platformLoaded.fire();
    Spicetify.Events.webpackLoaded.fire();
    if (pendingBundle) applyBundle(pendingBundle); else send({ pageReady: true });
    adoptStaleSession();
  }

  let waits = 0;
  (function wait() {
    const p = attempt(findPlatform, null);
    if (p) return boot(p);
    setTimeout(wait, ++waits < 60 ? 250 : 1500);
  })();
})();
