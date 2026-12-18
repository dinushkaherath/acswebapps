"use strict";
/* Deep-link auto-load.
   #data=<base64url(deflate(JSON))>  — hash fragments are never sent to a server.
   ?src=<url>                        — fallback for large payloads; fetches a signed export.
   After a successful hash load the fragment is cleared with history.replaceState
   so the data does not sit in browser history or get re-shared by copying the URL. */
window.ACSDeepLink = (function () {
  function base64UrlToBytes(s) {
    s = s.replace(/-/g, "+").replace(/_/g, "/");
    while (s.length % 4) s += "=";
    const bin = atob(s), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }
  async function inflate(bytes) {
    if (typeof DecompressionStream === "undefined") throw new Error("This browser cannot decompress deep-link data.");
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate"));
    return new Response(stream).text();
  }
  async function decodePayload(encoded) {
    return JSON.parse(await inflate(base64UrlToBytes(encoded)));
  }
  /* Returns parsed JSON object or null. onStatus(message) optional. */
  async function load(onStatus) {
    const hash = new URLSearchParams(location.hash.replace(/^#/, ""));
    const data = hash.get("data");
    if (data) {
      try {
        const parsed = await decodePayload(data);
        history.replaceState(null, "", location.pathname + location.search);
        return parsed;
      } catch (e) {
        if (onStatus) onStatus("Deep-link data could not be read: " + e.message);
        return null;
      }
    }
    const src = new URLSearchParams(location.search).get("src");
    if (src) {
      try {
        const res = await fetch(src, { credentials: "omit" });
        if (!res.ok) throw new Error("HTTP " + res.status);
        return await res.json();
      } catch (e) {
        if (onStatus) onStatus("Could not load data from link: " + e.message);
        return null;
      }
    }
    return null;
  }
  return { load, decodePayload, base64UrlToBytes };
})();
if (typeof module !== "undefined") module.exports = window.ACSDeepLink;
