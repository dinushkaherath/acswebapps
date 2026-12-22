// Verse Lookup offline cache. Bump VERSION when you replace index.html.
var VERSION = "verse-lookup-v72";
var FILES = ["./", "./index.html", "./display.html", "./manifest.webmanifest", "./icons/icon-192.png", "./icons/icon-512.png", "./icons/maskable-512.png", "./icons/apple-touch-icon.png"];
self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(FILES.map(function(file){return new Request(file,{cache:"reload"})})); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return acsPruneCaches(ks, "verse-lookup-v", VERSION);
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) { if (acsPinned(e)) return;
  var r = e.request;
  if (r.method !== "GET" || new URL(r.url).origin !== location.origin) return;   // leave the dictionary lookup alone
  if (r.mode === "navigate") {
    e.respondWith(caches.open(VERSION).then(function (cache) {
      return cache.match(r, { ignoreSearch: true }).then(function (hit) { return hit || fetch(r); });
    }));
    return;
  }
  e.respondWith(caches.match(r, { ignoreSearch: true }).then(function (hit) {
    return hit || fetch(r).catch(function () { return caches.match("./index.html"); });
  }));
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
