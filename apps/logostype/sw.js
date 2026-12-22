// Bump the version whenever a cached app asset changes.
const CACHE = 'logostype-v289';
const ASSETS = ['./', 'index.html', 'reading.html', 'reading.js', 'dist/index.html', 'dist/reading.html', 'app.js', 'collaborative.js', 'data.js', 'history-store.js', 'replay.js', 'friends-records.js', 'rooms.js', 'race.js',
  'scripture-references.js', 'scripture-text.js', 'vendor/peerjs.min.js',
  'icons/mode-time.svg', 'icons/mode-words.svg', 'icons/mode-verse.svg', 'icons/mode-custom.svg',
  'pwa.js', 'navigation.js', 'themes.css', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS.map(function(file){return new Request(file,{cache:"reload"})}))));
});

// New versions activate after existing app windows close, keeping each session consistent.
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    await acsPruneCaches(await caches.keys(), 'logostype-v', CACHE);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => { if (acsPinned(event)) return;
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  const root = new URL('./', self.location.href);
  const asset = ASSETS.find(path => new URL(path, root).pathname === url.pathname);
  // A recovery request must bypass the offline copy, which may be outdated.
  if (url.searchParams.has('retry')) return;
  if (!asset && event.request.mode !== 'navigate') return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(new URL(asset || 'index.html', root));
    return cached || fetch(event.request);
  })());
});

// Manual upgrades requested from this app’s help/About panel.
self.addEventListener("message",function(event){if(event.data&&event.data.type==="ACS_GET_VERSION"&&event.ports[0])event.ports[0].postMessage({version:CACHE});if(event.data&&event.data.type==="ACS_SKIP_WAITING")event.waitUntil(self.skipWaiting())});
var ACS_CURRENT_VERSION = CACHE;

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
