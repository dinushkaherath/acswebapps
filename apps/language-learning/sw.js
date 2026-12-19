// Offline cache for this app. Bump VERSION whenever app files change,
// and update the acswebapps-updater data-version in index.html to match.
var VERSION = "language-learning-v1";
var FILES = ["./", "index.html", "style.css", "data.js", "engine.js", "app.js", "manifest.webmanifest", "icons/icon.svg"];
self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) {
    return c.addAll(FILES.map(function (f) { return new Request(f, {cache: "reload"}); }));
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys()
      .then(function (keys) { return Promise.all(keys.filter(function (k) { return k.startsWith("language-learning-v") && k !== VERSION; }).map(function (k) { return caches.delete(k); })); })
      .then(function () { return self.clients.claim(); })
  );
});
self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET") return;
  e.respondWith(caches.match(e.request, {ignoreSearch: true}).then(function (hit) {
    return hit || fetch(e.request).catch(function () {
      return e.request.mode === "navigate" ? caches.match("index.html") : Response.error();
    });
  }));
});
self.addEventListener("message", function (event) {
  if (event.data && event.data.type === "ACS_GET_VERSION" && event.ports[0])
    event.ports[0].postMessage({version: VERSION});
  if (event.data && event.data.type === "ACS_SKIP_WAITING") event.waitUntil(self.skipWaiting());
});
