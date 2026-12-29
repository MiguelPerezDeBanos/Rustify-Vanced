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
    const now = Date.now(), tries = (bundled.tries = bundled.tries || {});
    // Plugins poll for these getters, and one scan reads thousands of modules: back off after each miss.
    if (bundled.triedAt[name] && now - bundled.triedAt[name] < 1500 * Math.pow(3, Math.min(6, tries[name] || 0))) return undefined;
    bundled.triedAt[name] = now;
    tries[name] = (tries[name] || 0) + 1;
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

  // Spotify's persisted GraphQL queries. The web bundle declares each one as `new X("getAlbum","query","<sha256>",null)`,
  // so they are read from the module sources without running any module. The ones that belong to pages not opened
  // yet (search, artist, profile) are read from those chunks once per Spotify version and remembered.
  const gqlDefs = {};
  const gqlQueryDefs = {};
  const gqlMutDefs = {};
  const GQL_RE = /"(\w+)","(query|mutation)","([0-9a-f]{64})"/g;
  const GQL_CHUNKS = /routes-(search|artist|album|profile|track|playlist|show|episode)|root-dialogs/;
  const seenModules = new Set();
  let gqlReady = null;
  function addDef(name, operation, sha256Hash) {
    if (gqlDefs[name]) return;
    gqlDefs[name] = { name, operation, sha256Hash, value: null };
    (operation === 'query' ? gqlQueryDefs : gqlMutDefs)[name] = gqlDefs[name];
  }
  function defaultVariable(name, type, vars) {
    if (/^Boolean/.test(type)) return false;
    if (/^Int/.test(type)) return /offset/i.test(name) ? 0 : 20;
    if (name === 'locale') return '';
    if (/^\[/.test(type)) { const list = Object.values(vars).find(Array.isArray); return list || (typeof vars.uri === 'string' ? [vars.uri] : undefined); }
    if (name === 'uri' && typeof vars.uris === 'string') return vars.uris;
    return undefined;
  }
  function harvestSource(src) { for (const m of src.matchAll(GQL_RE)) addDef(m[1], m[2], m[3]); }
  function scanLoadedModules() {
    for (const req of chunkRequires()) {
      for (const id in req.m) {
        if (seenModules.has(id)) continue;
        seenModules.add(id);
        const src = Function.prototype.toString.call(req.m[id]);
        if (src.includes('"query","') || src.includes('"mutation","')) harvestSource(src);
      }
    }
  }
  function loadGraphQL() {
    if (gqlReady) return gqlReady;
    if (!livePlatform) return Promise.resolve();
    return (gqlReady = (async () => {
      attempt(scanLoadedModules);
      const version = String(livePlatform.version || '');
      const saved = attempt(() => JSON.parse(localStorage.getItem('rustifyGql')), null);
      if (saved && saved.version === version) { saved.defs.forEach(d => addDef(d[0], d[1], d[2])); return; }
      const req = chunkRequires().find(x => typeof x.u === 'function' && typeof x.p === 'string');
      if (!req) return;
      const ids = [...new Set([...String(req.u).matchAll(/(\d+):"/g)].map(m => m[1]))];
      const files = ids.map(id => attempt(() => req.u(id), '')).filter(f => GQL_CHUNKS.test(f || ''));
      const got = await Promise.all(files.map(f => origFetch(req.p + f).then(x => (x.ok ? x.text() : null)).catch(() => null)));
      got.forEach(t => t && harvestSource(t));
      if (got.length && got.every(Boolean)) {
        attempt(() => localStorage.setItem('rustifyGql', JSON.stringify({ version, defs: Object.values(gqlDefs).map(d => [d.name, d.operation, d.sha256Hash]) })));
      }
    })().catch(e => warn('GraphQL', e)));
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

  // Tracks from the web queue carry `name`/`artists`; desktop plugins read `metadata`.
  function withMetadata(t) {
    if (!t || !t.uri) return t;
    const md = Object.assign({}, t.metadata), a = t.artists || [], al = t.album || t.show || {}, imgs = (t.images && t.images.length ? t.images : al.images) || [];
    const fill = (k, v) => { if (!md[k] && v) md[k] = String(v); };
    fill('title', t.name); fill('artist_name', a.map(x => x.name).filter(Boolean).join(', ')); fill('artist_uri', a[0] && a[0].uri);
    fill('album_title', al.name); fill('album_uri', al.uri); fill('duration', t.duration && t.duration.milliseconds);
    if (imgs.length) { fill('image_url', imgs[0].url); fill('image_xlarge_url', imgs[imgs.length - 1].url); fill('image_small_url', imgs[0].url); }
    return Object.assign({}, t, { metadata: md });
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
    if (stateSubs.size) { const st = legacyState(); stateSubs.forEach(fn => { try { fn(st); } catch (e) { warn('sub', e); } }); }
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
    /* Themes restyle every dialog as a floating desktop window; here it is always a sheet on the bottom edge. */
    html body .sp-pop:not(#sb-none) > div { width: 100% !important; margin: 0 auto !important; border: 0 !important; border-radius: 22px 22px 0 0 !important; box-shadow: none !important; }
    html body .sp-pop:not(#sb-none) .sp-grab { width: 36px !important; min-width: 0 !important; max-width: 36px !important; height: 4px !important; min-height: 0 !important; padding: 0 !important; border: 0 !important; border-radius: 4px !important; margin: 0 auto 12px !important; background: rgba(var(--spice-rgb-text, 255,255,255), .3); }
    .sp-pop header { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
    .sp-pop h3 { margin: 0; font-size: 18px; font-weight: 800; }
    .sp-pop h4 { margin: 16px 0 4px; font-size: 13px; font-weight: 700; color: var(--spice-subtext, #b3b3b3); }
    .sp-pop header button { width: 48px; height: 48px; margin-right: -12px; background: none; border: 0; color: inherit; font-size: 26px; }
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
          const badge = st.status === 'ok' ? '✓ Activo' : st.status === 'limited' ? '✓ Activo, con límites' : st.status === 'missing' ? 'Sin respuesta' : '✕ No arrancó';
          const color = st.status === 'ok' || st.status === 'limited' ? 'var(--spice-accent,#1db954)' : st.status === 'missing' ? '#FACC15' : '#FF7B7B';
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

  // V2 items get the props of the thing that was pressed instead of a list of URIs.
  const v2Context = u => ({ props: { uri: u[0], uris: u, reference: { uri: u[0] }, contextUri: currentPageUri(), item: (pstate() || {}).item }, trigger: 'click', target: null });
  const v2Should = fn => u => (typeof fn === 'function' ? !!fn(v2Context(u).props, 'click', null) : true);
  class ContextItemV2 extends ContextItem {
    constructor(o) {
      const c = o || {};
      super(String(c.children || 'Plugin'), u => c.onClick && c.onClick(v2Context(u), this, undefined), v2Should(c.shouldAdd), c.leadingIcon, c.disabled);
    }
  }
  class ContextSubMenuV2 extends ContextSubMenu {
    constructor(o) { const c = o || {}; super(String(c.text || c.children || 'Plugin'), c.items, v2Should(c.shouldAdd), c.disabled); }
  }
  // Turns whatever a plugin passes as content (text, DOM node or React element) into a DOM node.
  function asNode(v) {
    if (v instanceof Node) return v;
    const box = el('div'), R = Spicetify.React, D = Spicetify.ReactDOM;
    if (R && D && R.isValidElement(v)) {
      const root = D.createRoot(box);
      box._root = root;
      if (D.flushSync) D.flushSync(() => root.render(v)); else root.render(v);
    } else box.textContent = String(v == null ? '' : v);
    return box;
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
    SHOW: 'show', USER: 'user', PROFILE: 'profile', COLLECTION: 'collection', SEARCH: 'search', FOLDER: 'folder', LOCAL: 'local',
    AD: 'ad', APPLICATION: 'application', COLLECTION_ALBUM: 'collection-album', COLLECTION_ARTIST: 'collection-artist', CONCERT: 'concert', GENRE: 'genre',
    LOCAL_TRACK: 'local', LOCAL_ALBUM: 'local-album', LOCAL_ARTIST: 'local-artist', PRERELEASE: 'prerelease', RADIO: 'radio', STATION: 'station', USER_TOPLIST: 'user-toplist'
  };
  ['track', 'album', 'artist', 'episode', 'show', 'folder', 'prerelease'].forEach(k => { SpURI[k + 'URI'] = id => new SpURI(k, { id }); });
  Object.assign(SpURI, {
    playlistV2URI: id => new SpURI('playlist-v2', { id }), playlistURI: (_user, id) => new SpURI('playlist-v2', { id }), profileURI: name => new SpURI('user', { id: name }),
    searchURI: query => new SpURI('search', { query }), collectionURI: (_user, category) => new SpURI('collection', { category }), uriToString: u => String(u), uriToURL: u => SpURI.from(u).toURL()
  });
  const typeIs = (...types) => u => { const x = SpURI.from(u); return !!x && types.includes(x.type); };
  Object.assign(SpURI, {
    isTrack: typeIs('track'), isAlbum: typeIs('album'), isArtist: typeIs('artist'), isEpisode: typeIs('episode'), isShow: typeIs('show'),
    isPlaylistV1: typeIs('playlist'), isPlaylistV2: typeIs('playlist-v2'), isPlaylistV1OrV2: typeIs('playlist', 'playlist-v2'),
    isCollection: typeIs('collection'), isSearch: typeIs('search'), isProfile: typeIs('user', 'profile'), isFolder: typeIs('folder'),
    isLocal: typeIs('local'), isLocalTrack: typeIs('local'), isTrackOrEpisode: typeIs('track', 'episode'), isGenre: typeIs('genre'), isPrerelease: typeIs('prerelease'), isStation: typeIs('station'), isRadio: typeIs('radio'), isAd: typeIs('ad'), is: v => !!SpURI.from(v), isURI: v => v instanceof SpURI
  });

  // ---------------------------------------------------------------- Spicetify.CosmosAsync

  function accessToken_() {
    const api = livePlatform && Spicetify.Platform.AuthorizationAPI;
    const st = api && attempt(() => api.getState());
    return (st && ((st.token && st.token.accessToken) || st.accessToken)) || attempt(() => livePlatform.getSession().accessToken) || '';
  }
  // Desktop plugins talk to the client through `sp://` routes. Each one is answered from the web client's own
  // Platform APIs (whole lists, no Web API quota) and falls back to the public Web API. `wg://` and `hm://` are
  // the same HTTPS services the web player calls. Ad, subscription and DRM routes are not provided.
  const USES_CLOSED = /sp:\/\/(?:ads|product-state)\/|\bAdManagers\b|\bproductStateApi\b|_product_state\b/;
  const CLOSED_ROUTES = /^(ads|product-state|login|storage-resolve|audio-license|melody|playplay)$/i;
  const API = 'https://api.spotify.com/v1/';
  const papi = name => (Spicetify.Platform || {})[name];
  const idOf = (seg, type) => {
    const v = attempt(() => decodeURIComponent(seg), seg) || '';
    if (/^[0-9a-f]{32}$/i.test(v)) return SpURI.hexToId(v);
    if (/^[A-Za-z0-9]{1,40}$/.test(v)) return v;
    const u = SpURI.from(v);
    return u && (u.type === type || (type === 'playlist' && u.type === 'playlist-v2')) && u.id ? u.id : null;
  };
  async function allPages(url) {
    const items = [];
    let data = null;
    for (let next = url, n = 0; next && n < 200; n++) {
      const page = (await cosmosRaw('GET', next)).body;
      if (!page || !Array.isArray(page.items)) { if (!data) throw new Error((page && page.message) || 'Respuesta no válida'); break; }
      data = data || page;
      items.push(...page.items);
      next = page.next;
    }
    return items;
  }
  const secs = ms => Math.round((ms || 0) / 1000);
  // One row shape for both sources: Platform (`duration.milliseconds`) and Web API (`duration_ms`).
  function asRow(x, i) {
    const t = x.track || x, al = t.album || {}, len = t.duration_ms || (t.duration && t.duration.milliseconds) || 0;
    const artists = (t.artists || []).map(a => ({ link: a.uri || '', uri: a.uri || '', name: a.name || '' }));
    const added = x.added_at || x.addedAt || t.addedAt;
    return {
      link: t.uri || '', uri: t.uri || '', name: t.name || '', length: secs(len), rowId: x.uid || t.uid || String(i),
      addTime: added ? Math.floor(new Date(added).getTime() / 1000) : 0, addedAt: added ? Math.floor(new Date(added).getTime() / 1000) : 0,
      artists, artist: artists[0] || {}, playable: t.isPlayable !== false && t.is_playable !== false, isExplicit: !!(t.explicit || t.isExplicit),
      album: { link: al.uri || '', uri: al.uri || '', name: al.name || '', covers: al.images || [], images: al.images || [], artist: artists[0] || {} }
    };
  }
  const collection = rows => ({
    items: rows, item: rows.map(x => ({ trackMetadata: x, addTime: x.addTime })), rows, length: rows.length, unfilteredLength: rows.length, unrangedLength: rows.length, loadingContents: false
  });
  async function savedTracks() {
    const lib = papi('LibraryAPI');
    const got = lib && await Promise.resolve(attempt(() => lib.getTracks({ limit: 100000, offset: 0 }))).catch(() => null);
    return (got && Array.isArray(got.items) ? got.items : await allPages(API + 'me/tracks?limit=50')).map(asRow);
  }
  const flatRootlist = items => items.flatMap(x => (x && x.type === 'folder' ? flatRootlist(x.items || []) : x ? [x] : []));
  async function rootlist() {
    const api = papi('RootlistAPI');
    const got = api && await Promise.resolve(attempt(() => api.getContents({ limit: 100000 }))).catch(() => null);
    const nodes = got && Array.isArray(got.items) ? got.items : await allPages(API + 'me/playlists?limit=50');
    const row = p => ({ type: 'playlist', link: p.uri, uri: p.uri, name: p.name || '', owner: p.owner || {}, totalLength: p.totalLength || (p.tracks && p.tracks.total) || 0,
      ownedBySelf: !!p.isOwnedBySelf, collaborative: !!(p.isCollaborative || p.collaborative), images: p.images || [] });
    const tree = l => l.map(p => (p.type === 'folder' ? { type: 'folder', id: p.uri, link: p.uri, name: p.name, rows: tree(p.items || []) } : row(p)));
    return { rows: tree(nodes), items: flatRootlist(nodes).map(row), length: nodes.length };
  }
  async function playlistParts(id, want) {
    const uri = 'spotify:playlist:' + id, api = papi('PlaylistAPI');
    const via = (fn, web) => Promise.resolve(api ? attempt(fn) : null).catch(() => null).then(x => x || web());
    const [meta, body] = await Promise.all([
      want === 'rows' ? null : via(() => api.getMetadata(uri), () => cosmosRaw('GET', API + 'playlists/' + id).then(x => x.body)),
      want === 'metadata' ? null : via(() => api.getContents(uri, { limit: 100000, offset: 0 }), () => allPages(API + 'playlists/' + id + '/tracks?limit=100').then(items => ({ items: items.filter(x => x && x.track) })))
    ]);
    const rows = body ? (body.items || []).map(asRow) : [];
    const m = meta || {};
    const metadata = { link: uri, uri, name: m.name || '', description: m.description || '', owner: m.owner || {}, totalLength: m.totalLength || (m.tracks && m.tracks.total) || rows.length,
      picture: ((m.images || [])[0] || {}).url || '', images: m.images || [], collaborative: !!(m.isCollaborative || m.collaborative), ownedBySelf: !!m.isOwnedBySelf, followers: m.totalLikes || (m.followers && m.followers.total) || 0 };
    return { uri, name: metadata.name, metadata, playlist: metadata, rows, items: rows, length: rows.length, unfilteredLength: rows.length };
  }
  function tokenInfo() {
    const st = attempt(() => papi('AuthorizationAPI').getState(), null) || {}, t = st.token || {};
    const accessToken = accessToken_();
    if (!accessToken) throw new Error('Inicia sesión en Spotify');
    return { accessToken, tokenType: 'Bearer', expiresAtTime: t.accessTokenExpirationTimestampMs || Date.now() + 1800000 };
  }
  async function ownProfile() {
    const u = (await papi('UserAPI').getUser()) || {}, img = ((u.images || [])[0] || {}).url || '';
    return { uri: u.uri || '', username: u.username || (u.uri || '').split(':').pop(), name: u.displayName || '', displayName: u.displayName || '', imageUrl: img, image: img, images: u.images || [] };
  }
  // The classic player snapshot (`player/v2/main`) many plugins still read or subscribe to.
  function legacyState() {
    const s = normalizePlayerData(pstate());
    if (!s || !s.item) return {};
    const q = Spicetify.Queue, md = t => ({ uri: t.contextTrack.uri, uid: t.contextTrack.uid, metadata: t.contextTrack.metadata, provider: t.provider });
    return {
      timestamp: s.timestamp, context_uri: (s.context && s.context.uri) || '', context_url: (s.context && s.context.url) || '', context_metadata: (s.context && s.context.metadata) || {},
      track: s.item, index: s.index, playback_id: s.playbackId || '', playback_speed: playRate(s), position_as_of_timestamp: s.positionAsOfTimestamp || 0, position: progressOf(s),
      duration: s.duration || 0, is_playing: true, is_paused: !!s.isPaused, is_buffering: !!s.isBuffering, playback_quality: s.playbackQuality || {},
      options: { shuffling_context: !!s.shuffle, repeating_context: s.repeat === 1, repeating_track: s.repeat === 2 },
      restrictions: s.restrictions || {}, next_tracks: q.nextTracks.map(md), prev_tracks: q.prevTracks.map(md)
    };
  }
  const CATALOG = { album: 'albums', artist: 'artists', track: 'tracks', show: 'shows', episode: 'episodes' };

  // Returns { body } when answered here, { url } to go on over HTTPS, or null when the route does not exist on the web.
  async function desktopRoute(method, raw, body) {
    const scheme = raw.slice(0, 2), rest = raw.slice(5), seg = rest.split('?')[0].split('/').filter(Boolean), get = method === 'GET';
    if (!seg.length || CLOSED_ROUTES.test(seg[0])) return null;
    if (seg[0] === 'lyrics' && seg[2] === 'track' && seg[3]) {
      const id = idOf(seg[3], 'track'), got = id && (await cosmosRaw('GET', 'https://spclient.wg.spotify.com/color-lyrics/v2/track/' + id + '?format=json&market=from_token')).body;
      const l = got && got.lyrics;
      return l ? { body: Object.assign({ kind: l.syncType === 'LINE_SYNCED' ? 'LINE' : 'UNSYNCED', lines: l.lines.map(x => ({ time: +x.startTimeMs, startTimeMs: x.startTimeMs, words: [{ string: x.words }] })) }, got) } : null;
    }
    if (scheme === 'wg' || scheme === 'hm') return { url: 'https://spclient.wg.spotify.com/' + rest };
    const head = seg[0], tail = seg.slice(1).join('/'), last = seg[seg.length - 1];
    if (head === 'player' && seg[2] === 'main') {
      if (seg[3] === 'queue') { const st = legacyState(); return get ? { body: { track: st.track, next_tracks: st.next_tracks || [], prev_tracks: st.prev_tracks || [], queue_revision: '' } } : null; }
      if (get) return { body: legacyState() };
      const o = attempt(() => (typeof body === 'string' ? JSON.parse(body) : body), null) || {}, uri = o.playing_uri || o.uri || (o.track && o.track.uri);
      if (uri) await Player.playUri(uri);
      if (typeof o.position === 'number') await Player.seek(Math.round(o.position));
      return uri || typeof o.position === 'number' ? { body: {} } : null;
    }
    if ((head === 'oauth' || head === 'auth') && last === 'token' && get) return { body: tokenInfo() };
    if (head === 'identity' && last === 'profile' && get) return { body: await ownProfile() };
    if (head === 'core-profile') return { body: await ownProfile() };
    if (head === 'desktop' && last === 'version' && get) return { body: { version: livePlatform.version } };
    if (head === 'core-playlist' && seg[2] === 'rootlist' && get) return { body: await rootlist() };
    if (head === 'core-playlist' && seg[2] === 'playlist') {
      const id = idOf(seg[3], 'playlist');
      if (!id) return null;
      if (get) return { body: await playlistParts(id, last === 'rows' || last === 'metadata' ? last : '') };
      if (last === 'set-base-permission') {
        const level = ((attempt(() => (typeof body === 'string' ? JSON.parse(body) : body), null) || {}).permission_level) || 'VIEWER';
        return { body: (await papi('PlaylistPermissionsAPI').setBasePermission('spotify:playlist:' + id, level)) || {} };
      }
      return null;
    }
    if (head === 'core-collection' && get) {
      if (/list\/tracks\/artist\//.test(tail)) { const a = idOf(last, 'artist'); return { body: collection((await savedTracks()).filter(x => x.artists.some(y => y.uri === 'spotify:artist:' + a))) }; }
      if (/list\/tracks\/album\//.test(tail)) { const a = idOf(last, 'album'); return { body: collection((await savedTracks()).filter(x => x.album.uri === 'spotify:album:' + a)) }; }
      if (/tracks/.test(tail)) return { body: collection(await savedTracks()) };
      if (/albums/.test(tail)) return { body: collection((await allPages(API + 'me/albums?limit=50')).map(x => ({ link: x.album.uri, uri: x.album.uri, name: x.album.name, artists: x.album.artists, covers: x.album.images, addTime: Math.floor(Date.parse(x.added_at) / 1000) }))) };
      if (/artists/.test(tail)) { const f = (await cosmosRaw('GET', API + 'me/following?type=artist&limit=50')).body; return { body: collection((f.artists.items || []).map(x => ({ link: x.uri, uri: x.uri, name: x.name, images: x.images }))) }; }
    }
    const kind = head === 'metadata' ? seg[2] : head.replace(/^core-/, '');
    if (get && CATALOG[kind] && seg.length >= 4) {
      const id = idOf(seg[3], kind);
      if (!id) return null;
      const data = (await cosmosRaw('GET', API + CATALOG[kind] + '/' + id)).body;
      return { body: Object.assign({ link: data.uri, header: { showMetadata: data, link: data.uri, name: data.name } }, data) };
    }
    return null;
  }

  async function cosmosRaw(method, url, body, headers) {
    let targetUrl = String(url || '');
    if (/^(sp|wg|hm):\/\//.test(targetUrl)) {
      const hit = await desktopRoute(String(method || 'GET').toUpperCase(), targetUrl, body);
      if (hit && 'body' in hit) return { status: 200, ok: true, headers: {}, body: hit.body };
      if (hit) targetUrl = hit.url;
    }
    if (!/^https:/.test(targetUrl)) {
      const shortUrl = String(url || '').slice(0, 80);
      pluginStatuses.set('__desktop_api:' + shortUrl, {
        name: 'API de escritorio',
        status: 'missing',
        detail: 'Un plugin solicitó ' + shortUrl + ' (solo existe en Spotify PC)'
      });
      throw new Error('Solo existe en el cliente de escritorio: ' + url);
    }
    const m = String(method || 'GET').toUpperCase();
    const u = new URL(targetUrl);
    const init = { method: m, headers: Object.assign({}, headers) };
    // The account token only ever goes to Spotify's own API hosts.
    if (/(^|\.)spotify\.com$/.test(u.hostname)) {
      const tok = accessToken_();
      if (tok && !init.headers.Authorization) init.headers.Authorization = 'Bearer ' + tok;
      if (!init.headers['App-Platform']) init.headers['App-Platform'] = 'WebPlayer';
    }
    if (body && (m === 'GET' || m === 'HEAD')) Object.keys(body).forEach(k => u.searchParams.set(k, body[k]));
    else if (body) {
      if (!init.headers['Content-Type']) init.headers['Content-Type'] = 'application/json';
      init.body = typeof body === 'string' ? body : JSON.stringify(body);
    }
    let r = await origFetch(u.toString(), init);
    // The Web API quota is shared by every plugin: wait it out when Spotify asks for a short pause.
    for (let n = 0; r.status === 429 && n < 2; n++) {
      const wait = Number(r.headers.get('Retry-After')) || 2 + n * 2;
      if (wait > 10) break;
      await new Promise(ok => setTimeout(ok, wait * 1000));
      r = await origFetch(u.toString(), init);
    }
    const respHeaders = {};
    attempt(() => r.headers.forEach((v, k) => { respHeaders[k] = v; }));
    if (m === 'HEAD') return { status: r.status, ok: r.ok, headers: respHeaders, body: {} };
    if (!r.ok) return { status: r.status, ok: false, headers: respHeaders, body: { code: r.status, error: r.statusText, message: 'Failed to fetch', stack: undefined } };
    if (r.status === 204) return { status: 204, ok: true, headers: respHeaders, body: {} };
    const txt = await r.text();
    const parsed = attempt(() => JSON.parse(txt), txt);
    return { status: r.status, ok: true, headers: respHeaders, body: parsed };
  }
  const cosmos = (method, url, body, headers) => cosmosRaw(method, url, body, headers).then(r => r.body);
  const stateSubs = new Set();
  function subscribe(url, cb, onError) {
    const live = /^sp:\/\/player\/v\d\/main\/?($|\?)/.test(String(url));
    const stop = () => stateSubs.delete(cb), handle = { cancel: stop, unsubscribe: stop };
    if (typeof cb !== 'function') return Promise.resolve(handle);
    if (live) stateSubs.add(cb);
    if (!live || pstate()) cosmos('GET', url).then(cb).catch(e => (onError ? onError(e) : warn('sub ' + url, e)));
    return Object.assign(Promise.resolve(handle), handle);
  }
  const CosmosAsync = {
    get: (u, b, h) => cosmos('GET', u, b, h), post: (u, b, h) => cosmos('POST', u, b, h), put: (u, b, h) => cosmos('PUT', u, b, h),
    del: (u, b, h) => cosmos('DELETE', u, b, h), patch: (u, b, h) => cosmos('PATCH', u, b, h),
    head: (u, h) => cosmosRaw('HEAD', u, null, h).then(r => r.headers),
    request: (m, u, b, h) => cosmosRaw(m, u, b, h),
    resolve: (mOrReq, u, b, h) => (mOrReq && typeof mOrReq === 'object')
      ? cosmosRaw(mOrReq.method || 'GET', mOrReq.uri || mOrReq.url || '', mOrReq.body, mOrReq.headers)
      : cosmosRaw(mOrReq, u, b, h),
    sub: (u, cb, onError) => subscribe(u, cb, onError),
    postSub: (u, _b, cb, onError) => subscribe(u, cb, onError)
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
    known.Snackbar = {
      wrapper: p => h('div', { style: { display: 'flex', alignItems: 'center', gap: '10px', textAlign: 'start' } }, p.children),
      simpleLayout: p => h('div', { style: { display: 'flex', alignItems: 'center', gap: '10px' } }, p.leading, p.center, p.trailing),
      ctaText: p => h('strong', null, p.ctaText || p.children),
      styledImage: p => h('img', { src: httpImage(p.src || p.imageSrc), alt: p.alt || '', width: 36, height: 36, style: { borderRadius: '4px' } })
    };
    const plain = p => h('div', { className: p.className, style: p.style, onClick: p.onClick }, p.children);
    return new Proxy(known, { get: (o, k) => (typeof k === 'symbol' ? undefined : o[k] || (o[k] = k === 'Cards' ? {} : p => plain(p))) });
  }

  let curLocale = (document.documentElement && document.documentElement.lang) || navigator.language || 'es';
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
    Snackbar: {
      enqueueSnackbar: (msg, o) => showNotification(asNode(msg), !!o && o.variant === 'error', o && o.autoHideDuration),
      enqueueCustomSnackbar: (_key, o) => showNotification(asNode(o && o.children), false, o && o.autoHideDuration),
      closeSnackbar: () => { const t = document.getElementById('spicetify-toast'); if (t) t.remove(); }
    },
    Menu: { Item: MenuItem, SubMenu: MenuSubMenu },
    ContextMenu: { Item: ContextItem, SubMenu: ContextSubMenu },
    ContextMenuV2: { Item: ContextItemV2, ItemSubMenu: ContextSubMenuV2, registerItem: it => it.register && it.register(), unregisterItem: it => it.deregister && it.deregister() },
    ReactDOMServer: {
      renderToString: node => { const box = asNode(node); const html = box.innerHTML; if (box._root) box._root.unmount(); return html; },
      renderToStaticMarkup: node => Spicetify.ReactDOMServer.renderToString(node)
    },
    createInternalMap: o => new Map(Object.entries(o || {})),
    RemoteConfigResolver: { value: { localConfiguration: { values: { get: k => attempt(() => papi('RemoteConfiguration').values.get(k)) } }, setOverrides() {} } },
    Topbar: { Button: buttonClass('topbar') },
    Playbar: { Button: buttonClass('playbar'), Widget: buttonClass('playbar') },
    Events: { webpackLoaded: once(), platformLoaded: once() },
    Config: {
      current_theme: 'catppuccin_mocha', color_scheme: 'catppuccin_mocha', playback_speed: 1.0, preserves_pitch: true,
      extensions: [], custom_apps: [], version: '3.6.1-gecko'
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
    Keyboard: { KEYS: new Proxy({}, { get: (_o, k) => (typeof k === 'string' ? k : undefined) }), ValidKey: {}, registerShortcut() {}, registerIsolatedShortcut() {}, registerImportantShortcut() {}, _deregisterShortcut() {}, deregisterImportantShortcut() {}, changeShortcut() {} },
    Mousetrap: Object.assign(function () { return { bind() {}, unbind() {}, reset() {} }; }, { bind() {}, unbind() {}, reset() {}, trigger() {} }),
    GraphQL: {
      Definitions: gqlDefs, QueryDefinitions: gqlQueryDefs, MutationDefinitions: gqlMutDefs,
      Context: {},
      Handler: fn => fn,
      Request: async (def, vars, ctx) => {
        await loadGraphQL();
        const query = typeof def === 'string' ? gqlDefs[def] : def;
        if (!query) throw new Error('Consulta GraphQL desconocida: ' + def);
        const load = Spicetify.Platform && Spicetify.Platform.GraphQLLoader;
        if (typeof load !== 'function') throw new Error('Spotify no ha cargado GraphQL');
        // Plugins written for another client version may miss variables that the current query requires.
        const filled = Object.assign({}, vars);
        for (let tries = 0; ; tries++) {
          try {
            const res = await load(query, filled, ctx || {});
            // The web client renamed the album track list; plugins still read the desktop name.
            const album = res && res.data && res.data.albumUnion;
            if (album && !album.tracks && album.tracksV2) attempt(() => Object.defineProperty(album, 'tracks', { value: album.tracksV2, configurable: true }));
            return res;
          } catch (e) {
            const errors = attempt(() => e.response.body.errors, null) || [];
            const missing = tries < 4 ? errors.map(x => /missing variable `\$(\w+)`.*type `([^`]+)`/.exec(x.message || '')).filter(x => x && !(x[1] in filled)) : [];
            const known = missing.map(x => [x[1], defaultVariable(x[1], x[2], filled)]).filter(x => x[1] !== undefined);
            if (!known.length) throw e;
            known.forEach(x => { filled[x[0]] = x[1]; });
          }
        }
      }
    },
    ReactComponent: reactComponents(),
    ReactHook: { DragHandler: () => () => {}, useExtractedColor: (_uri, fallback) => fallback || '#1DB954' },
    ReactFlipToolkit: { Flipper: p => (p && p.children) || null, Flipped: p => (p && p.children) || null, spring: () => {} },
    expFeatureOverride: x => x,
    Tippy: () => ({ setContent() {}, setProps() {}, destroy() {}, hide() {}, show() {}, enable() {}, disable() {} }), TippyProps: { delay: 0, arrow: false, onMount() {}, onHide() {}, render: null },
    SVGIcons: {
      play: icon('M3 1.7v12.6a.7.7 0 0 0 1.05.6l10.9-6.3a.7.7 0 0 0 0-1.2L4.05 1.1A.7.7 0 0 0 3 1.7z'), pause: icon('M3 2h3.5v12H3zM9.5 2H13v12H9.5z'),
      check: icon('M15.5 2.5a.75.75 0 0 1 0 1.06L4.9 14.15.47 9.72a.75.75 0 0 1 1.06-1.06l3.38 3.37L14.47 2.5a.75.75 0 0 1 1.03 0z'),
      x: icon('M2.5 1.4 8 6.9l5.5-5.5 1.1 1.1L9.1 8l5.5 5.5-1.1 1.1L8 9.1l-5.5 5.5-1.1-1.1L6.9 8 1.4 2.5z'),
      heart: icon('M8 14.5S1 10.3 1 5.6A3.6 3.6 0 0 1 8 4a3.6 3.6 0 0 1 7 1.6c0 4.7-7 8.9-7 8.9z'),
      album: icon('M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1zm0 1.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11zM8 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4z'),
      artist: icon('M8 1.5a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4zM1.8 14.5c.4-3.300 2.900-5 6.200-5s5.800 1.700 6.200 5z'),
      copy: icon('M5 1h9v10h-1.500V2.500H5zM2 4h9v11H2zm1.500 1.500v8h6v-8z'), edit: icon('M11.500 1 15 4.500 5.500 14H2v-3.500zM3.500 11.100v1.400h1.400l8-8-1.400-1.400z'),
      playlist: icon('M1 3h14v1.500H1zm0 4h14v1.500H1zm0 4h8v1.500H1zm10-1 4 2.500-4 2.500z'), projector: icon('M1 2h14v10H1zm1.500 1.500v7h11v-7zM4 13.500h8V15H4z'),
      search: icon('M7 1a6 6 0 1 0 3.700 10.700l3.200 3.300 1.100-1.100-3.300-3.200A6 6 0 0 0 7 1zm0 1.500a4.500 4.500 0 1 1 0 9 4.500 4.500 0 0 1 0-9z'),
      shuffle: icon('M11 1l4 3-4 3V5h-1L4.500 12H1v-1.500h2.700L9.300 3.500H11zM1 4h3.500l1.600 2-1 1.200-1.400-1.700H1zm10 5 4 3-4 3v-2H9.300l-2-2.500 1-1.200 1.700 2.200h1z'),
      volume: icon('M8 1.500v13L4 11H1V5h3zM10 5a4 4 0 0 1 0 6zm0-3.500a7 7 0 0 1 0 13V13a5.500 5.500 0 0 0 0-10z'),
      brightness: icon('M8 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM7.250 0h1.500v3h-1.500zm0 13h1.500v3h-1.500zM0 7.250h3v1.500H0zm13 0h3v1.500h-3z'),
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
      const wrap = t => ({ contextTrack: withMetadata(t), provider: (t && t.provider) || 'context' });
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
      return cosmosRaw('GET', 'wg://audio-attributes/v1/audio-analysis/' + parsed.id + '?format=json').then(x => {
        if (!x.ok) throw new Error('Spotify no tiene análisis de audio de esta canción (' + x.status + ')');
        return x.body;
      });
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
        status: 'error',
        detail: isDesktopOnly ? 'Necesita al arrancar una función que solo existe en Spotify para PC' : msg.slice(0, 120)
      });
    }
    warn(name, err);
    if (!isDesktopOnly) showNotification(name + ': ' + msg, true, 4200);
  }

  // Errors thrown later (timers, promises, events) carry the script name set below, so they reach the plugin's status.
  const extTags = [];
  const tagFor = (id, name) => extTags.push({ id, name }) - 1;
  function blame(err) {
    const m = /rustify-ext-(\d+)\.js/.exec(String((err && err.stack) || '')), who = m && extTags[+m[1]];
    if (!who || !who.id || !pluginStatuses.has(who.id)) return;
    pluginStatuses.set(who.id, { name: who.name, status: 'error', detail: String((err && err.message) || err).slice(0, 120) });
  }
  window.addEventListener('error', e => blame(e.error));
  window.addEventListener('unhandledrejection', e => blame(e.reason));

  function runCode(name, code, id, trackStatus) {
    if (trackStatus && id) {
      pluginStatuses.set(id, { name, status: 'ok', detail: '' });
    }
    try {
      const result = new Function(code + '\n//# sourceURL=rustify-ext-' + tagFor(id, name) + '.js')();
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
      if (ext.builtin) return runCode(ext.name, ext.code, ext.id, false);
      const go = () => {
        runCode(ext.name, ext.code, ext.id, true);
        const now = pluginStatuses.get(ext.id);
        if (now && now.status === 'ok' && USES_CLOSED.test(ext.code)) pluginStatuses.set(ext.id, { name: ext.name, status: 'limited', detail: 'Se ejecuta como los demás. Las llamadas a anuncios o suscripción no tienen respuesta en Rustify.' });
      };
      startDesktopDom();
      if (/GraphQL/.test(ext.code)) Promise.race([loadGraphQL(), new Promise(ok => setTimeout(ok, 6000))]).then(go);
      else go();
    });
    const js = (pendingBundle.custom_js || '').trim();
    if (platformReady && js && js !== lastCustomJs) {
      lastCustomJs = js;
      (/GraphQL/.test(js) ? loadGraphQL() : Promise.resolve()).then(() => runCode('custom.js', js, '__custom_js', true));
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

  // ---------------------------------------------------------------- Desktop DOM
  // Desktop plugins look elements up by the class names of the Windows client. The web page has the same parts
  // under other names, so the desktop classes are added to them. Runs only while an external plugin is active.
  const DESKTOP_CLASSES = [
    ['[data-testid="root"]', 'Root__top-container'], ['#main-view', 'Root__main-view'], ['#Desktop_LeftSidebar_Id', 'Root__nav-bar main-yourLibraryX-entryPoints'],
    ['[data-testid="now-playing-bar"]', 'Root__now-playing-bar main-nowPlayingBar-container'], ['[data-testid="global-nav-bar"]', 'Root__globalNav'], ['#main-view + div', 'Root__right-sidebar'],
    ['[data-testid="topbar-content"]', 'main-topBar-topbarContent main-entityHeader-topbarContent'], ['[data-testid="now-playing-widget"]', 'main-nowPlayingWidget-nowPlaying'],
    ['[data-testid="context-item-info-title"]', 'main-trackInfo-name'], ['[data-testid="context-item-info-artist"]', 'main-trackInfo-artists'], ['[data-testid="cover-art-image"]', 'cover-art main-image-image'],
    ['[data-testid="player-controls"]', 'player-controls'], ['[data-testid="playback-progressbar"]', 'playback-bar playback-progressbar'], ['[data-testid="progress-bar"]', 'progress-bar'],
    ['[data-testid="progress-bar-background"]', 'x-progressBar-progressBarBg'], ['[data-testid="volume-bar"]', 'main-nowPlayingBar-volumeBar'],
    ['[data-testid="control-button-playpause"]', 'main-playPauseButton-button'], ['[data-testid="control-button-skip-back"]', 'main-skipBackButton-button'], ['[data-testid="control-button-skip-forward"]', 'main-skipForwardButton-button'],
    ['[data-testid="track-list"]', 'main-trackList-trackList main-trackList-indexable'], ['[data-testid="tracklist-row"]', 'main-trackList-trackListRow main-trackList-trackListRowGrid'],
    ['[data-testid="tracklist-row"] > :first-child', 'main-trackList-rowSectionStart'], ['[data-testid="tracklist-row"] > :last-child', 'main-trackList-rowSectionEnd'], ['[data-testid="internal-track-link"]', 'main-trackList-rowTitle'],
    ['[data-testid="entity-header"]', 'main-entityHeader-container'], ['[data-testid="entityTitle"]', 'main-entityHeader-title'], ['[data-testid="entity-image"]', 'main-entityHeader-image'],
    ['[data-testid="action-bar-row"]', 'main-actionBar-ActionBarRow'], ['[data-testid="play-button"]', 'main-playButton-PlayButton'], ['[data-encore-id="card"]', 'main-card-card'],
    ['#context-menu', 'main-contextMenu-tippy'], ['#context-menu [role="menu"]', 'main-contextMenu-menu'], ['#context-menu [role="menuitem"]', 'main-contextMenu-menuItemButton'], ['[data-testid="lyrics-line"]', 'lyrics-lyricsContent-lyric']
  ].map(([sel, names]) => [sel, names.split(' ')]);
  const adopted = new Map();
  function markDesktopDom() {
    DESKTOP_CLASSES.forEach(([sel, names]) => document.querySelectorAll(sel).forEach(n => { if (!n.classList.contains(names[0])) n.classList.add(...names); }));
    const bar = document.querySelector('[data-testid="now-playing-bar"]');
    const row = bar && [...bar.children].find(c => c.querySelector('[data-testid="player-controls"], [data-testid="control-button-playpause"]'));
    if (!row) return;
    row.classList.add('main-nowPlayingBar-nowPlayingBar');
    const parts = row.children;
    if (parts.length >= 3) {
      parts[0].classList.add('main-nowPlayingBar-left');
      parts[1].classList.add('main-nowPlayingBar-center');
      parts[parts.length - 1].classList.add('main-nowPlayingBar-right');
      const right = parts[parts.length - 1], extra = right.querySelector('[data-testid="control-button-queue"]');
      (extra ? extra.parentElement : right).classList.add('main-nowPlayingBar-extraControls');
    }
    // That bar is hidden behind the mini player, so buttons plugins put there show up in the plugin actions sheet.
    row.querySelectorAll('button').forEach(b => {
      if (adopted.has(b) || Object.keys(b).some(k => k.startsWith('__reactFiber$'))) return;
      const name = b.getAttribute('aria-label') || b.title || b.textContent.trim();
      if (!name) return;
      const svg = b.querySelector('svg'), it = { name: name.slice(0, 60), icon: svg ? svg.outerHTML : '', element: b, run: () => b.click() };
      adopted.set(b, it);
      Snack.add('playbar', it);
    });
    adopted.forEach((it, b) => { if (!b.isConnected) { adopted.delete(b); Snack.remove('playbar', it); } });
  }
  let domWatch = null, domTimer = 0;
  function startDesktopDom() {
    if (domWatch || !document.body) return;
    markDesktopDom();
    domWatch = new MutationObserver(() => {
      if (domTimer || document.hidden) return;
      domTimer = setTimeout(() => { domTimer = 0; attempt(markDesktopDom); }, 300);
    });
    domWatch.observe(document.body, { childList: true, subtree: true });
  }

  // ---------------------------------------------------------------- Messages from boost.js

  const COMMANDS = {
    togglePlay: Player.togglePlay, next: Player.next, prev: Player.back, toggleShuffle: Player.toggleShuffle, toggleRepeat: Player.toggleRepeat,
    toggleHeart: Player.toggleHeart, abCycle: () => Spicetify.ABLoop && Spicetify.ABLoop.cycle(), plugins: () => Snack.open(), sync: publish,
    photoTop: () => {
      const el = document.querySelector('#main-view [data-testid="background-image"]');
      const u = el && (/url\("?(https:[^")]+)/.exec(el.style.backgroundImage || getComputedStyle(el).backgroundImage) || [])[1];
      if (!u) return;
      const im = new Image(); im.crossOrigin = 'anonymous';
      im.onload = () => attempt(() => {
        const c = document.createElement('canvas'); c.width = c.height = 1;
        const x = c.getContext('2d'); x.drawImage(im, 0, 0, im.naturalWidth, Math.max(1, im.naturalHeight * 0.06), 0, 0, 1, 1);
        const d = x.getImageData(0, 0, 1, 1).data;
        send({ photo: { u, c: '#' + [d[0], d[1], d[2]].map(n => n.toString(16).padStart(2, '0')).join('') } });
      });
      im.src = u;
    },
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

  // Private fields of the desktop player that plugins reach into, backed by the public web ones.
  function fillPlayerInternals(p) {
    const lend = (o, k, get) => { if (o && !(k in o)) attempt(() => Object.defineProperty(o, k, { configurable: true, get })); };
    const api = p.PlayerAPI, volume = p.PlaybackAPI;
    const queue = {
      get _events() { return attempt(() => api.getEvents(), null); },
      get _queue() { return Spicetify.Queue; },
      get _state() { return Spicetify.Queue; },
      get _queueState() { const q = attempt(() => api.getQueue(), null) || {}; return Object.assign({}, q, { current: q.current || null, queued: q.queued || [], nextUp: q.nextUp || [] }); },
      getQueue: () => api.getQueue(), addToQueue: (...a) => api.addToQueue(...a), removeFromQueue: (...a) => api.removeFromQueue(...a), clearQueue: (...a) => api.clearQueue(...a),
      insertIntoQueue: (...a) => api.insertIntoQueue(...a), reorderQueue: (...a) => api.reorderQueue(...a)
    };
    const done = go => Promise.resolve(go()).then(() => ({ error: 0, reasons: [] }));
    const context = {
      getPositionState: () => Promise.resolve({ position: Math.round(Player.getProgress()) }), getState: () => Promise.resolve(legacyState()),
      skipNext: () => done(Player.next), skipPrev: () => done(Player.back), resume: () => done(Player.play), pause: () => done(Player.pause)
    };
    lend(api, '_events', () => attempt(() => api.getEvents(), null));
    lend(api, '_queue', () => queue);
    lend(api, '_contextPlayer', () => context);
    lend(api, '_volume', () => volume);
    lend(api, '_cosmos', () => CosmosAsync);
    lend(volume, '_isLocal', () => { const d = attempt(() => p.ConnectDevicesAPI.getActiveDevice(), null); return !d || !!d.isLocal; });
    lend(p.PlatformData, 'os_name', () => 'android');
    lend(p.UpdateAPI, '_updateUiClient', () => ({ updateTitlebarHeight: () => Promise.resolve(), setButtonsVisibility: () => Promise.resolve() }));
    lend(p.ConnectAPI, 'state', () => { const s = attempt(() => p.ConnectAPI.getState(), null) || {}; return Object.assign({ activeDevice: (s.devices || []).find(d => d.isActive) || null }, s); });
    if (!p.ContextualShuffleAPI) p.ContextualShuffleAPI = { setContextualShuffleMode: (_uri, mode) => Promise.resolve(api.setShuffle(!!mode)) };
    // Desktop playlist edits, expressed with the add / remove / move calls of the web client.
    const lists = p.PlaylistAPI;
    const modify = async (uri, change) => {
      const rows = (change.rows || []).map(r => (typeof r === 'string' ? { uid: r } : r));
      const place = change.before != null ? { before: change.before } : change.after != null ? { after: change.after } : { after: 'end' };
      ['before', 'after'].forEach(k => { if (place[k] && place[k] !== 'start' && place[k] !== 'end' && typeof place[k] === 'string') place[k] = { uid: place[k] }; });
      if (change.operation === 'add') return lists.add(uri, change.uris || rows.map(r => r.uri), place);
      if (change.operation === 'remove') return lists.remove(uri, rows);
      if (change.operation === 'move') return lists.move(uri, rows, place);
      throw new Error('Cambio de playlist no admitido: ' + change.operation);
    };
    lend(lists, 'applyModification', () => modify);
    lend(lists, '_playlistServiceClient', () => ({ modify: x => modify(x.uri, x.request) }));
    lend(p.Session, 'accessToken', () => accessToken_());
    lend(p.AuthorizationAPI, 'getAccessToken', () => () => accessToken_());
  }

  function boot(p) {
    livePlatform = p;
    Spicetify.Platform = Spicetify._platform = buildPlatform(p);
    patchConnectDeviceName();
    attempt(() => fillPlayerInternals(p));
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
