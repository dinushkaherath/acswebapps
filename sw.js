// ACS Web Apps home-page service worker: lets the app directory open offline.
// - Navigations and shell code/data are network-first (new versions and the
//   app registry show up on first load when online; cache is offline fallback).
// - Icons and the Inter font are stale-while-revalidate.
// - Everything under apps/ is left alone: each app has its own service worker and cache.
// Bump VERSION whenever index.html, manifest.json, sw.js or anything in SHELL changes.
const VERSION = "acswebapps-home-v61";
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
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(shell)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("acswebapps-home-v") && k !== VERSION).map((k) => caches.delete(k))))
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

self.addEventListener("fetch", (e) => {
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
