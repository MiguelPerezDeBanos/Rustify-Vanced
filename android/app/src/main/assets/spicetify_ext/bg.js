// Native messaging relay between content script (boost.js) and Android/Rust core (MainActivity.kt).
let content = null;
let nat = null;
let cachedBundle = null;
let cachedDeviceName = '';

function app() {
  if (!nat) {
    nat = browser.runtime.connectNative('rustify');
    nat.onMessage.addListener(m => {
      if (m && m.deviceName) cachedDeviceName = String(m.deviceName);
      if (m && m.bundle) {
        cachedBundle = m.bundle;
        if (m.bundle.deviceName) cachedDeviceName = String(m.bundle.deviceName);
      }
      if (content) content.postMessage(m);
    });
    nat.onDisconnect.addListener(() => {
      nat = null;
    });
  }
  return nat;
}

browser.runtime.onConnect.addListener(p => {
  content = p;
  if (cachedDeviceName) {
    try { p.postMessage({ deviceName: cachedDeviceName }); } catch (_) {}
  }
  if (cachedBundle) {
    try { p.postMessage({ bundle: cachedBundle }); } catch (_) {}
  }
  p.onMessage.addListener(m => {
    try { app().postMessage(m); } catch (_) {}
  });
  p.onDisconnect.addListener(() => {
    if (content === p) {
      content = null;
      if (nat) {
        try { nat.postMessage({ overlay: false }); } catch (_) {}
      }
    }
  });
});

// LRCLIB proxy for Spicy Lyrics (bypasses Spotify page CSP cleanly).
browser.runtime.onMessage.addListener(m => {
  if (!m || typeof m.lrc !== 'string' || !/^(get|search)\?/.test(m.lrc)) return;
  return fetch('https://lrclib.net/api/' + m.lrc).then(r => {
    if (r.ok) return r.json();
    if (r.status === 404) return null;
    throw new Error(String(r.status));
  });
});
