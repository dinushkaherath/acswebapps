// Show Songs service worker: lets the app open and work offline.
// - The page itself is network-first, so a new version shows up as soon as you are online.
// - Icons, manifest and the Google Fonts files are served from cache and refreshed in the background.
// Bump VERSION to drop old caches.
var VERSION = 'big-text-v184';
var SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(VERSION)
      .then(function (c) { return c.addAll(SHELL.map(function(file){return new Request(file,{cache:"reload"})})); })
      
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys()
      .then(function (keys) {
        return acsPruneCaches(keys, "big-text-v", VERSION);
      })
      .then(function () { return self.clients.claim(); })
  );
});

function cacheable(res) { return res && (res.ok || res.type === 'opaque'); }

function networkFirst(req) {
  return fetch(req).then(function (res) {
    if (cacheable(res)) { var copy = res.clone(); caches.open(VERSION).then(function (c) { c.put(req, copy); }); }
    return res;
  }).catch(function () {
    return caches.match(req).then(function (hit) { return hit || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error()); });
  });
}

function staleWhileRevalidate(req) {
  return caches.match(req).then(function (hit) {
    var net = fetch(req).then(function (res) {
      if (cacheable(res)) { var copy = res.clone(); caches.open(VERSION).then(function (c) { c.put(req, copy); }); }
      return res;
    }).catch(function () { return hit; });
    return hit || net;
  });
}

self.addEventListener('fetch', function (e) { if (acsPinned(e)) return;
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  var fonts = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (url.origin === self.location.origin) {
    // The page stores the Songbase library in IndexedDB; keep it out of this cache.
    if (url.pathname === new URL('./songbase_all.json', self.location.href).pathname) return;
    e.respondWith(req.mode === 'navigate' ? acsInjectUI(networkFirst(req)) : staleWhileRevalidate(req));
  } else if (fonts) {
    e.respondWith(staleWhileRevalidate(req));
  }
});

// Manual upgrades requested from this app’s help/About panel.
self.addEventListener("message",function(event){if(event.data&&event.data.type==="ACS_GET_VERSION"&&event.ports[0])event.ports[0].postMessage({version:VERSION});if(event.data&&event.data.type==="ACS_SKIP_WAITING")event.waitUntil(self.skipWaiting())});
var ACS_CURRENT_VERSION = VERSION;

/* --- ACS versioning: update prompt + revert to previous version ---
   A new version installs and waits; the page prompts Update / Later and
   only then sends ACS_SKIP_WAITING. Activate keeps the previous version's
   cache (acsPruneCaches) so the page can pin/revert to it: while pinned,
   acsPinned() serves that cache, online or offline. Pin state lives in the
   "acs-version-pin" cache keyed by scope, mirrored in page localStorage. */
var acsPin = null;
function acsPinKey() { return new URL("pin", self.registration.scope).href; }
function acsReadPin() {
  return caches.open("acs-version-pin").then(function (c) { return c.match(acsPinKey()); })
    .then(function (r) { return r ? r.text() : null; })
    .then(function (v) { acsPin = v || null; return acsPin; })
    .catch(function () { acsPin = null; return null; });
}
self.addEventListener("activate", function (e) { e.waitUntil(acsReadPin()); });
self.addEventListener("message", function (e) {
  if (!e.data) return;
  if (e.data.type === "ACS_SET_PIN") acsPin = e.data.version || null;
  if (e.data.type === "ACS_GET_STATE" && e.ports[0]) {
    e.ports[0].postMessage({ version: ACS_CURRENT_VERSION, pin: acsPin });
  }
});
function acsPinned(e) {
  if (!acsPin || e.request.method !== "GET") return false;
  var url = new URL(e.request.url);
  var scope = new URL(self.registration.scope).pathname;
  if (url.origin !== self.location.origin || url.pathname.indexOf(scope) !== 0) return false;
  if (url.pathname.indexOf(scope + "apps/") === 0) return false;
  e.respondWith(caches.open(acsPin).then(function (c) {
    return c.match(e.request, { ignoreSearch: true }).then(function (hit) {
      return hit || c.match("index.html") || fetch(e.request);
    });
  }));
  return true;
}
function acsPruneCaches(keys, prefix, current) {
  var num = function (v) { var m = /(\d+)$/.exec(v); return m ? Number(m[1]) : 0; };
  var versions = keys.filter(function (k) { return k.indexOf(prefix) === 0 && /-v\d+$/.test(k); });
  var previous = versions.filter(function (k) { return num(k) < num(current); })
    .sort(function (a, b) { return num(b) - num(a); })[0];
  return Promise.all(versions.filter(function (k) { return k !== current && k !== previous; })
    .map(function (k) { return caches.delete(k); }));
}

/* This app's index.html is too large to carry the updater snippet inline in
   source control edits, so the worker injects the same version UI into
   navigation responses. Offline it injects into the cached page. */
var ACS_UI_SNIPPET = "// Self-contained app updater. Keep data-version aligned with this app's service-worker cache.\n// Shows the current version, prompts when an online check finds a new version\n// (Update / Later \u2014 never forced), and can revert to the previous saved version.\n(function () {\n  'use strict';\n  if (window.__acsVersionUI) return;\n  window.__acsVersionUI = true;\n  const pageVersion = document.currentScript.dataset.version;\n  const prefix = pageVersion.replace(/\\d+$/, '');\n  const num = v => { const m = /(\\d+)$/.exec(v || ''); return m ? Number(m[1]) : 0; };\n  const short = v => 'v' + num(v);\n  const pinKey = 'acs-pin-' + prefix;\n  const dismissKey = 'acs-dismissed-' + prefix;\n  let busy = false;\n  let registration = null;\n  let waitingWorker = null;\n  let waitingVersion = null;\n  let previousVersion = null;\n\n  function report(message) {\n    document.querySelectorAll('[data-acs-update-status]').forEach(node => { node.textContent = message; });\n  }\n  function deadline(task, milliseconds) {\n    return new Promise((resolve, reject) => {\n      const timer = setTimeout(() => reject(Error('The update check timed out. Please try again.')), milliseconds);\n      Promise.resolve(task).then(value => { clearTimeout(timer); resolve(value); }, error => { clearTimeout(timer); reject(error); });\n    });\n  }\n  function versionOf(worker) {\n    return new Promise((resolve, reject) => {\n      const channel = new MessageChannel();\n      const timer = setTimeout(() => finish(Error('Could not verify the app version. Please try again.')), 5000);\n      function finish(error, value) {\n        clearTimeout(timer);\n        channel.port1.close();\n        if (error) reject(error); else resolve(value);\n      }\n      channel.port1.onmessage = event => {\n        const version = event.data && event.data.version;\n        if (typeof version !== 'string' || !/^.+-v\\d+$/.test(version)) finish(Error('The app returned an invalid update version.'));\n        else finish(null, version);\n      };\n      try { worker.postMessage({ type: 'ACS_GET_VERSION' }, [channel.port2]); } catch (error) { finish(error); }\n    });\n  }\n  function pinned() {\n    try { return localStorage.getItem(pinKey); } catch (error) { return null; }\n  }\n  async function setPin(version) {\n    try {\n      if (version) localStorage.setItem(pinKey, version); else localStorage.removeItem(pinKey);\n    } catch (error) { /* storage unavailable */ }\n    if (window.caches && registration) {\n      const cache = await caches.open('acs-version-pin');\n      const key = new URL('pin', registration.scope).href;\n      if (version) await cache.put(key, new Response(version));\n      else await cache.delete(key);\n    }\n    const worker = registration && (registration.active || navigator.serviceWorker.controller);\n    if (worker) { try { worker.postMessage({ type: 'ACS_SET_PIN', version: version || null }); } catch (error) { /* ignore */ } }\n  }\n  async function findPrevious() {\n    if (!window.caches) return null;\n    const keys = await caches.keys();\n    const versions = keys.filter(k => k.indexOf(prefix) !== -1 && /-v\\d+$/.test(k) && num(k) < num(pageVersion));\n    versions.sort((a, b) => num(b) - num(a));\n    // Cache names may carry a scope prefix (Define); keep the full cache name.\n    return versions.length ? versions[0] : null;\n  }\n\n  /* ---------- UI: version line, revert button, update banner ---------- */\n  let versionLine = null;\n  let revertButton = null;\n  let banner = null;\n  function ensureUI() {\n    const containers = document.querySelectorAll('[data-acs-update]');\n    containers.forEach(container => {\n      if (container.querySelector('[data-acs-version-line]')) return;\n      versionLine = document.createElement('p');\n      versionLine.setAttribute('data-acs-version-line', '');\n      versionLine.className = 'acs-update-note';\n      container.insertBefore(versionLine, container.firstChild);\n      revertButton = document.createElement('button');\n      revertButton.type = 'button';\n      revertButton.setAttribute('data-acs-revert-button', '');\n      revertButton.hidden = true;\n      container.appendChild(revertButton);\n    });\n    refreshUI();\n  }\n  function refreshUI() {\n    const pin = pinned();\n    document.querySelectorAll('[data-acs-version-line]').forEach(node => {\n      node.textContent = pin && pin !== pageVersion\n        ? 'Version ' + short(pin) + ' (reverted; ' + short(pageVersion) + ' is saved)'\n        : 'Version ' + short(pageVersion) + (pin ? ' (reverted)' : '');\n    });\n    document.querySelectorAll('[data-acs-revert-button]').forEach(button => {\n      if (pin) {\n        button.hidden = false;\n        button.textContent = 'Update to ' + short(pageVersion);\n        button.onclick = async () => { await setPin(null); location.reload(); };\n      } else if (previousVersion) {\n        button.hidden = false;\n        button.textContent = 'Revert to previous version ' + short(previousVersion);\n        button.onclick = async () => {\n          await setPin(previousVersion);\n          report('Reverting to ' + short(previousVersion) + '\u2026');\n          location.reload();\n        };\n      } else {\n        button.hidden = true;\n      }\n    });\n  }\n  function showBanner(version) {\n    hideBanner();\n    banner = document.createElement('div');\n    banner.setAttribute('data-acs-update-banner', '');\n    banner.setAttribute('role', 'status');\n    banner.style.cssText = 'position:fixed;left:12px;right:12px;bottom:12px;z-index:2147483647;' +\n      'display:flex;gap:10px;align-items:center;justify-content:center;flex-wrap:wrap;' +\n      'background:#20242b;color:#f8fafc;border-radius:12px;padding:12px 16px;' +\n      'font:14px/1.4 system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.35)';\n    const text = document.createElement('span');\n    text.textContent = 'New version ' + short(version) + ' available.';\n    const update = document.createElement('button');\n    update.type = 'button';\n    update.textContent = 'Update';\n    update.style.cssText = 'font:inherit;font-weight:600;border:0;border-radius:8px;padding:8px 16px;cursor:pointer;background:#527dff;color:#fff';\n    update.onclick = applyUpdate;\n    const later = document.createElement('button');\n    later.type = 'button';\n    later.textContent = 'Later';\n    later.style.cssText = 'font:inherit;border:1px solid #8a93a5;border-radius:8px;padding:8px 16px;cursor:pointer;background:transparent;color:inherit';\n    later.onclick = () => {\n      try { localStorage.setItem(dismissKey, version); } catch (error) { /* ignore */ }\n      hideBanner();\n      report('New version ' + short(version) + ' available. Use Check for updates when you are ready.');\n    };\n    banner.append(text, update, later);\n    document.body.appendChild(banner);\n  }\n  function hideBanner() {\n    if (banner) { banner.remove(); banner = null; }\n  }\n  async function applyUpdate() {\n    hideBanner();\n    await setPin(null);\n    try { localStorage.removeItem(dismissKey); } catch (error) { /* ignore */ }\n    if (waitingWorker) {\n      report('Updating\u2026');\n      let reloaded = false;\n      navigator.serviceWorker.addEventListener('controllerchange', () => {\n        if (!reloaded) { reloaded = true; location.reload(); }\n      });\n      try { waitingWorker.postMessage({ type: 'ACS_SKIP_WAITING' }); } catch (error) { location.reload(); }\n      setTimeout(() => { if (!reloaded) location.reload(); }, 5000);\n    } else {\n      location.reload();\n    }\n  }\n\n  /* ---------- update check ---------- */\n  async function noteCandidate(worker, manual) {\n    if (!worker) return false;\n    let version = null;\n    try { version = await versionOf(worker); } catch (error) { /* fall through */ }\n    if (!version || num(version) <= num(pageVersion)) return false;\n    waitingWorker = worker;\n    waitingVersion = version;\n    let dismissed = null;\n    try { dismissed = localStorage.getItem(dismissKey); } catch (error) { /* ignore */ }\n    if (manual || dismissed !== version) showBanner(version);\n    report('New version ' + short(version) + ' available.');\n    return true;\n  }\n  async function check(manual) {\n    if (busy) return;\n    if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) {\n      if (manual) report('Updates are available from the website or installed app.');\n      return;\n    }\n    if (navigator.onLine === false) {\n      if (manual) report('You\u2019re offline. Connect to the internet and try again.');\n      return;\n    }\n    busy = true;\n    document.querySelectorAll('[data-acs-update-button]').forEach(button => { button.disabled = true; });\n    if (manual) report('Checking for updates\u2026');\n    try {\n      registration = await deadline(navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }), 20000);\n      watchRegistration();\n      await deadline(registration.update(), 20000);\n      const candidate = registration.waiting || registration.installing;\n      if (candidate && await noteCandidate(candidate, manual)) return;\n      if (manual) report('This app is up to date (' + short(pageVersion) + ').');\n    } catch (error) {\n      if (manual) {\n        report(error.message && /update|version|install|reload/i.test(error.message)\n          ? error.message : 'Could not check for updates. Check your connection and try again.');\n      }\n    } finally {\n      busy = false;\n      document.querySelectorAll('[data-acs-update-button]').forEach(button => { button.disabled = false; });\n    }\n  }\n  function watchRegistration() {\n    if (!registration || registration.__acsWatched) return;\n    registration.__acsWatched = true;\n    registration.addEventListener('updatefound', () => {\n      const worker = registration.installing;\n      if (!worker) return;\n      worker.addEventListener('statechange', () => {\n        if (worker.state === 'installed' && navigator.serviceWorker.controller) noteCandidate(worker, false);\n      });\n    });\n  }\n\n  async function init() {\n    ensureUI();\n    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {\n      try {\n        registration = await navigator.serviceWorker.getRegistration();\n        if (registration) watchRegistration();\n      } catch (error) { /* ignore */ }\n    }\n    previousVersion = await findPrevious().catch(() => null);\n    refreshUI();\n    const pin = pinned();\n    if (pin && pin !== pageVersion && registration) {\n      // A reverted version is pinned but this page came from the newer cache\n      // (e.g. the service worker restarted). Re-apply the pin and reload once.\n      let guard = null;\n      try { guard = sessionStorage.getItem(pinKey + '-reload'); } catch (error) { /* ignore */ }\n      if (guard !== pin) {\n        try { sessionStorage.setItem(pinKey + '-reload', pin); } catch (error) { /* ignore */ }\n        await setPin(pin);\n        location.reload();\n        return;\n      }\n    }\n    if (!pin) check(false);\n  }\n\n  // Some apps dismiss help on any click/key. Keep updater interactions inside help.\n  document.addEventListener('pointerdown', event => {\n    if (event.target.closest('[data-acs-update],[data-acs-update-banner]')) event.stopPropagation();\n  }, true);\n  document.addEventListener('keydown', event => {\n    if (event.key !== 'Escape' && event.target.closest('[data-acs-update],[data-acs-update-banner]')) event.stopPropagation();\n  }, true);\n  document.addEventListener('click', event => {\n    if (!event.target.closest('[data-acs-update-button]')) return;\n    event.preventDefault(); event.stopPropagation(); check(true);\n  }, true);\n  window.addEventListener('online', () => { if (!pinned()) check(false); });\n  document.addEventListener('visibilitychange', () => {\n    if (document.visibilityState === 'visible' && !pinned()) check(false);\n  });\n  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);\n  else init();\n}());";
function acsInjectUI(promise) {
  return Promise.resolve(promise).then(function (res) {
    if (!res || !res.ok || (res.headers.get("content-type") || "").indexOf("text/html") === -1) return res;
    return res.text().then(function (html) {
      if (html.indexOf("__acsVersionUI") !== -1) return new Response(html, res);
      var tag = '<script id="acswebapps-updater" data-version="big-text-v184">' + ACS_UI_SNIPPET + '<\/script>';
      html = html.indexOf("</body>") !== -1 ? html.replace("</body>", tag + "</body>") : html + tag;
      return new Response(html, { status: res.status, headers: { "content-type": "text/html; charset=utf-8" } });
    });
  });
}
