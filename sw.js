// ACS Web Apps home-page service worker: lets the app directory open offline.
// - Navigations and shell code/data are network-first (new versions and the
//   app registry show up on first load when online; cache is offline fallback).
// - Icons and the Inter font are stale-while-revalidate.
// - Everything under apps/ is left alone: each app has its own service worker and cache.
// Bump VERSION whenever index.html, manifest.json, sw.js or anything in SHELL changes.
const VERSION = "acswebapps-home-v59";
const SHELL = [
  "./",
  "index.html",
  "manifest.json",
  "assets/style.css",
  "assets/apps.js",
  "assets/main.js",
  "assets/favicon.svg",
  "apps/tune/icons/icon.svg",
  "assets/icons/icon-192.png",
  "assets/icons/icon-512.png",
  "assets/icons/maskable-512.png",
  "assets/icons/apple-touch-icon.png"
];

self.addEventListener("install", (e) => {
  const shell = SHELL.map((path) => new Request(new URL(path, self.registration.scope), { cache: "reload" }));
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(shell)));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => acsPruneCaches(keys, "acswebapps-home-v", VERSION))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (e) => {
  if (e.data?.type === "ACS_GET_VERSION" && e.ports[0]) e.ports[0].postMessage({ version: VERSION });
  if (e.data?.type === "ACS_SKIP_WAITING") e.waitUntil(self.skipWaiting());
});

const cacheable = (res) => res && (res.ok || res.type === "opaque");
const store = (req, res) => {
  if (cacheable(res)) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
  return res;
};

const networkFirst = (req) =>
  fetch(req).then((res) => store(req, res)).catch(() =>
    caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match("index.html")));

const staleWhileRevalidate = (req) =>
  caches.match(req).then((hit) => {
    const net = fetch(req).then((res) => store(req, res)).catch(() => hit || Response.error());
    return hit || net;
  });

self.addEventListener("fetch", (e) => { if (acsPinned(e)) return;
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const fonts = url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com";
  if (fonts) return e.respondWith(staleWhileRevalidate(req));
  if (url.origin !== self.location.origin) return;
  // Leave the apps (and their own service workers) alone.
  const scopePath = new URL(self.registration.scope).pathname;
  if (url.pathname.startsWith(scopePath + "apps/")) return;
  const shellPath = url.pathname.slice(scopePath.length);
  const shellCode = ["", "index.html", "manifest.json", "assets/apps.js", "assets/main.js", "assets/style.css"].includes(shellPath);
  e.respondWith(req.mode === "navigate" || shellCode ? networkFirst(req) : staleWhileRevalidate(req));
});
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
