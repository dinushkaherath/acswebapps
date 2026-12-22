// Offline cache for this app. Bump VERSION whenever you change index.html
// (or add/remove files), so installed devices pick up the new version.
// Also update the acswebapps-updater data-version in index.html to match.
var VERSION = "verse-inserter-v25";
var FILES = ["./", "index.html", "style.css", "verse-inserter.js", "extraction.js", "app.js", "manifest.webmanifest", "icons/icon.svg"];

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(VERSION).then(function (c) { return c.addAll(FILES.map(function(file){return new Request(file,{cache:"reload"})})); })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return acsPruneCaches(keys, "verse-inserter-v", VERSION);
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (e) { if (acsPinned(e)) return;
  var request = e.request;
  if (request.method !== "GET") return;
  // Never intercept downloaded Bible data; the app fetches it live
  // and stores it itself for offline use.
  if (/raw\.githubusercontent\.com|cdn\.rapidfile\.cc/.test(request.url)) return;
  e.respondWith(
    caches.match(request, { ignoreSearch: true }).then(function (hit) {
      return hit || fetch(request).catch(function () {
        return request.mode === "navigate" ? caches.match("index.html") : Response.error();
      });
    })
  );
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
