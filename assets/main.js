/*
 * ACS Web Apps — home page behaviour: theme, layout, filters, search, app cards, favorites.
 * The app registry itself lives in apps.js (window.APPS).
 */
(function () {
  "use strict";

  const apps = window.APPS || [];
  const root = document.documentElement;
  const grid = document.getElementById("grid");
  const tagsEl = document.getElementById("tags");
  const search = document.getElementById("search");
  const empty = document.getElementById("empty");
  const themeToggle = document.getElementById("theme-toggle");
  const installedDirectory = navigator.standalone === true ||
    window.matchMedia("(display-mode: standalone), (display-mode: minimal-ui)").matches;
  const appsPath = new URL("apps/", location.href).pathname;
  const launchKey = "acswebapps-directory-launch";
  let activeTags = [];

  /* ---------- footer year ---------- */
  const year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();

  /* ---------- theme ---------- */
  const themeDialog = document.getElementById("theme-dialog");
  const themePresets = document.getElementById("theme-presets");
  const themeNameEl = document.getElementById("theme-name");
  const saveThemeBtn = document.getElementById("save-theme");
  const THEME_NAMES = ["light", "dark", "dawn", "paper", "sage", "ocean", "rose", "dusk", "midnight"];

  function currentTheme() {
    return root.getAttribute("data-theme") || (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  }

  function applyTheme(theme, persist) {
    root.setAttribute("data-theme", theme);
    if (themeNameEl) themeNameEl.textContent = theme.charAt(0).toUpperCase() + theme.slice(1);
    if (persist) {
      try { localStorage.setItem("acswebapps-theme", theme); } catch (e) {}
    }
  }

  let savedTheme = null;
  try { savedTheme = localStorage.getItem("acswebapps-theme"); } catch (e) {}
  if (savedTheme && THEME_NAMES.includes(savedTheme)) {
    applyTheme(savedTheme, false);
  } else if (savedTheme === "dark") {
    applyTheme("dark", false);
  } else {
    applyTheme(window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light", false);
  }

  function previewTheme(name) {
    applyTheme(name, false);
    document.querySelectorAll("#theme-presets [data-theme-choice]").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.themeChoice === name));
    });
  }

  if (themeToggle) {
    themeToggle.addEventListener("click", () => {
      if (!themeDialog) return;
      previewTheme(currentTheme());
      themeDialog.showModal();
    });
  }

  if (themePresets) {
    themePresets.addEventListener("click", (event) => {
      const btn = event.target.closest("[data-theme-choice]");
      if (btn) previewTheme(btn.dataset.themeChoice);
    });
  }

  if (saveThemeBtn) {
    saveThemeBtn.addEventListener("click", () => {
      applyTheme(currentTheme(), true);
      themeDialog.close();
    });
  }

  if (themeDialog) {
    themeDialog.addEventListener("cancel", () => applyTheme(currentTheme(), false));
    themeDialog.addEventListener("keydown", (event) => {
      if (event.key === "Escape") themeDialog.close();
    });
  }

  /* ---------- directory updates ---------- */
  const helpDialog = document.getElementById("help-dialog");
  const updateButton = document.getElementById("check-for-updates");
  document.getElementById("help-toggle")?.addEventListener("click", () => helpDialog.showModal());
  function checkForUpdates() {
    document.querySelector("[data-acs-update-button]")?.click();
  }
  // Self-contained app updater. Keep data-version aligned with this app's service-worker cache.
  // Shows the current version, prompts when an online check finds a new version
  // (Update / Later — never forced), and can revert to the previous saved version.
  (function () {
    'use strict';
    if (window.__acsVersionUI) return;
    window.__acsVersionUI = true;
    const pageVersion = document.currentScript.dataset.version;
    const prefix = pageVersion.replace(/\d+$/, '');
    const num = v => { const m = /(\d+)$/.exec(v || ''); return m ? Number(m[1]) : 0; };
    const short = v => 'v' + num(v);
    const pinKey = 'acs-pin-' + prefix;
    const dismissKey = 'acs-dismissed-' + prefix;
    let busy = false;
    let registration = null;
    let waitingWorker = null;
    let waitingVersion = null;
    let previousVersion = null;

    function report(message) {
      document.querySelectorAll('[data-acs-update-status]').forEach(node => { node.textContent = message; });
    }
    function deadline(task, milliseconds) {
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(Error('The update check timed out. Please try again.')), milliseconds);
        Promise.resolve(task).then(value => { clearTimeout(timer); resolve(value); }, error => { clearTimeout(timer); reject(error); });
      });
    }
    function versionOf(worker) {
      return new Promise((resolve, reject) => {
        const channel = new MessageChannel();
        const timer = setTimeout(() => finish(Error('Could not verify the app version. Please try again.')), 5000);
        function finish(error, value) {
          clearTimeout(timer);
          channel.port1.close();
          if (error) reject(error); else resolve(value);
        }
        channel.port1.onmessage = event => {
          const version = event.data && event.data.version;
          if (typeof version !== 'string' || !/^.+-v\d+$/.test(version)) finish(Error('The app returned an invalid update version.'));
          else finish(null, version);
        };
        try { worker.postMessage({ type: 'ACS_GET_VERSION' }, [channel.port2]); } catch (error) { finish(error); }
      });
    }
    function pinned() {
      try { return localStorage.getItem(pinKey); } catch (error) { return null; }
    }
    async function setPin(version) {
      try {
        if (version) localStorage.setItem(pinKey, version); else localStorage.removeItem(pinKey);
      } catch (error) { /* storage unavailable */ }
      if (window.caches && registration) {
        const cache = await caches.open('acs-version-pin');
        const key = new URL('pin', registration.scope).href;
        if (version) await cache.put(key, new Response(version));
        else await cache.delete(key);
      }
      const worker = registration && (registration.active || navigator.serviceWorker.controller);
      if (worker) { try { worker.postMessage({ type: 'ACS_SET_PIN', version: version || null }); } catch (error) { /* ignore */ } }
    }
    async function findPrevious() {
      if (!window.caches) return null;
      const keys = await caches.keys();
      const versions = keys.filter(k => k.indexOf(prefix) !== -1 && /-v\d+$/.test(k) && num(k) < num(pageVersion));
      versions.sort((a, b) => num(b) - num(a));
      // Cache names may carry a scope prefix (Define); keep the full cache name.
      return versions.length ? versions[0] : null;
    }

    /* ---------- UI: version line, revert button, update banner ---------- */
    let versionLine = null;
    let revertButton = null;
    let banner = null;
    function ensureUI() {
      const containers = document.querySelectorAll('[data-acs-update]');
      containers.forEach(container => {
        if (container.querySelector('[data-acs-version-line]')) return;
        versionLine = document.createElement('p');
        versionLine.setAttribute('data-acs-version-line', '');
        versionLine.className = 'acs-update-note';
        container.insertBefore(versionLine, container.firstChild);
        revertButton = document.createElement('button');
        revertButton.type = 'button';
        revertButton.setAttribute('data-acs-revert-button', '');
        revertButton.hidden = true;
        container.appendChild(revertButton);
      });
      refreshUI();
    }
    function refreshUI() {
      const pin = pinned();
      document.querySelectorAll('[data-acs-version-line]').forEach(node => {
        node.textContent = pin && pin !== pageVersion
          ? 'Version ' + short(pin) + ' (reverted; ' + short(pageVersion) + ' is saved)'
          : 'Version ' + short(pageVersion) + (pin ? ' (reverted)' : '');
      });
      document.querySelectorAll('[data-acs-revert-button]').forEach(button => {
        if (pin) {
          button.hidden = false;
          button.textContent = 'Update to ' + short(pageVersion);
          button.onclick = async () => { await setPin(null); location.reload(); };
        } else if (previousVersion) {
          button.hidden = false;
          button.textContent = 'Revert to previous version ' + short(previousVersion);
          button.onclick = async () => {
            await setPin(previousVersion);
            report('Reverting to ' + short(previousVersion) + '…');
            location.reload();
          };
        } else {
          button.hidden = true;
        }
      });
    }
    function showBanner(version) {
      hideBanner();
      banner = document.createElement('div');
      banner.setAttribute('data-acs-update-banner', '');
      banner.setAttribute('role', 'status');
      banner.style.cssText = 'position:fixed;left:12px;right:12px;bottom:12px;z-index:2147483647;' +
        'display:flex;gap:10px;align-items:center;justify-content:center;flex-wrap:wrap;' +
        'background:#20242b;color:#f8fafc;border-radius:12px;padding:12px 16px;' +
        'font:14px/1.4 system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.35)';
      const text = document.createElement('span');
      text.textContent = 'New version ' + short(version) + ' available.';
      const update = document.createElement('button');
      update.type = 'button';
      update.textContent = 'Update';
      update.style.cssText = 'font:inherit;font-weight:600;border:0;border-radius:8px;padding:8px 16px;cursor:pointer;background:#527dff;color:#fff';
      update.onclick = applyUpdate;
      const later = document.createElement('button');
      later.type = 'button';
      later.textContent = 'Later';
      later.style.cssText = 'font:inherit;border:1px solid #8a93a5;border-radius:8px;padding:8px 16px;cursor:pointer;background:transparent;color:inherit';
      later.onclick = () => {
        try { localStorage.setItem(dismissKey, version); } catch (error) { /* ignore */ }
        hideBanner();
        report('New version ' + short(version) + ' available. Use Check for updates when you are ready.');
      };
      banner.append(text, update, later);
      document.body.appendChild(banner);
    }
    function hideBanner() {
      if (banner) { banner.remove(); banner = null; }
    }
    async function applyUpdate() {
      hideBanner();
      await setPin(null);
      try { localStorage.removeItem(dismissKey); } catch (error) { /* ignore */ }
      if (waitingWorker) {
        report('Updating…');
        let reloaded = false;
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          if (!reloaded) { reloaded = true; location.reload(); }
        });
        try { waitingWorker.postMessage({ type: 'ACS_SKIP_WAITING' }); } catch (error) { location.reload(); }
        setTimeout(() => { if (!reloaded) location.reload(); }, 5000);
      } else {
        location.reload();
      }
    }

    /* ---------- update check ---------- */
    async function noteCandidate(worker, manual) {
      if (!worker) return false;
      let version = null;
      try { version = await versionOf(worker); } catch (error) { /* fall through */ }
      if (!version || num(version) <= num(pageVersion)) return false;
      waitingWorker = worker;
      waitingVersion = version;
      let dismissed = null;
      try { dismissed = localStorage.getItem(dismissKey); } catch (error) { /* ignore */ }
      if (manual || dismissed !== version) showBanner(version);
      report('New version ' + short(version) + ' available.');
      return true;
    }
    async function check(manual) {
      if (busy) return;
      if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) {
        if (manual) report('Updates are available from the website or installed app.');
        return;
      }
      if (navigator.onLine === false) {
        if (manual) report('You’re offline. Connect to the internet and try again.');
        return;
      }
      busy = true;
      document.querySelectorAll('[data-acs-update-button]').forEach(button => { button.disabled = true; });
      if (manual) report('Checking for updates…');
      try {
        registration = await deadline(navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }), 20000);
        watchRegistration();
        await deadline(registration.update(), 20000);
        const candidate = registration.waiting || registration.installing;
        if (candidate && await noteCandidate(candidate, manual)) return;
        if (manual) report('This app is up to date (' + short(pageVersion) + ').');
      } catch (error) {
        if (manual) {
          report(error.message && /update|version|install|reload/i.test(error.message)
            ? error.message : 'Could not check for updates. Check your connection and try again.');
        }
      } finally {
        busy = false;
        document.querySelectorAll('[data-acs-update-button]').forEach(button => { button.disabled = false; });
      }
    }
    function watchRegistration() {
      if (!registration || registration.__acsWatched) return;
      registration.__acsWatched = true;
      registration.addEventListener('updatefound', () => {
        const worker = registration.installing;
        if (!worker) return;
        worker.addEventListener('statechange', () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) noteCandidate(worker, false);
        });
      });
    }

    async function init() {
      ensureUI();
      if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
        try {
          registration = await navigator.serviceWorker.getRegistration();
          if (registration) watchRegistration();
        } catch (error) { /* ignore */ }
      }
      previousVersion = await findPrevious().catch(() => null);
      refreshUI();
      const pin = pinned();
      if (pin && pin !== pageVersion && registration) {
        // A reverted version is pinned but this page came from the newer cache
        // (e.g. the service worker restarted). Re-apply the pin and reload once.
        let guard = null;
        try { guard = sessionStorage.getItem(pinKey + '-reload'); } catch (error) { /* ignore */ }
        if (guard !== pin) {
          try { sessionStorage.setItem(pinKey + '-reload', pin); } catch (error) { /* ignore */ }
          await setPin(pin);
          location.reload();
          return;
        }
      }
      if (!pin) check(false);
    }

    // Some apps dismiss help on any click/key. Keep updater interactions inside help.
    document.addEventListener('pointerdown', event => {
      if (event.target.closest('[data-acs-update],[data-acs-update-banner]')) event.stopPropagation();
    }, true);
    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape' && event.target.closest('[data-acs-update],[data-acs-update-banner]')) event.stopPropagation();
    }, true);
    document.addEventListener('click', event => {
      if (!event.target.closest('[data-acs-update-button]')) return;
      event.preventDefault(); event.stopPropagation(); check(true);
    }, true);
    window.addEventListener('online', () => { if (!pinned()) check(false); });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && !pinned()) check(false);
    });
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
  }());

  /* ---------- keyboard shortcuts ---------- */
  document.addEventListener("keydown", (event) => {
    if (
      updateButton && event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey &&
      event.key.toLowerCase() === "u"
    ) {
      event.preventDefault();
      if (!event.repeat) {
        if (!helpDialog.open) helpDialog.showModal();
        checkForUpdates();
      }
      return;
    }

    if (
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      document.activeElement !== search &&
      !document.activeElement?.closest("dialog") &&
      !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)
    ) {
      if (!minimal && (event.key === "/" || event.key === "?")) {
        event.preventDefault();
        search?.focus();
      }
      if (!event.shiftKey && !event.repeat && !event.isComposing && !document.activeElement?.isContentEditable) {
        if (event.key === "m") {
          event.preventDefault();
          toggleMinimalDisplay();
        }
        if (event.key === "c" && !minimal && compactToggle) {
          event.preventDefault();
          compactToggle.click();
        }
      }
    }

    if (event.key === "Escape" && document.activeElement === search) {
      search.value = "";
      search.dispatchEvent(new Event("input", { bubbles: true }));
      search.blur();
    }
  });

  /* ---------- tags ---------- */
  const allTags = ["All"];
  apps.forEach((app) => {
    (app.tags || []).forEach((tag) => {
      if (allTags.indexOf(tag) === -1) allTags.push(tag);
    });
  });
  allTags.push("Hide Beta");

  function renderTags() {
    tagsEl.innerHTML = "";
    allTags.forEach((tag) => {
      const on = tag === "All" ? activeTags.length === 0 : activeTags.includes(tag);
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "chip" + (tag === "Hide Beta" ? " modifier" : "") + (on ? " active" : "");
      chip.textContent = tag;
      chip.setAttribute("aria-pressed", on ? "true" : "false");
      chip.addEventListener("click", () => {
        if (tag === "All") {
          activeTags = [];
        } else {
          const i = activeTags.indexOf(tag);
          if (i === -1) {
            activeTags.push(tag);
          } else {
            activeTags.splice(i, 1);
          }
        }
        renderTags();
        renderApps();
      });
      tagsEl.appendChild(chip);
    });
  }

  /* ---------- directory layout ---------- */
  const compactToggle = document.getElementById("compact-view");
  const minimalToggle = document.getElementById("minimal-display-toggle");
  const layoutKey = "acswebapps-layout";
  const minimalKey = "acswebapps-minimal-display";
  let compact = false;
  let minimal = false;

  try {
    compact = localStorage.getItem(layoutKey) === "compact";
    minimal = localStorage.getItem(minimalKey) === "true";
  } catch (e) {}

  function applyLayout() {
    root.classList.toggle("minimal-display", minimal);
    grid.classList.toggle("compact", compact || minimal);
    compactToggle?.setAttribute("aria-pressed", String(compact));
    minimalToggle.textContent = minimal ? "Exit minimal display" : "Enter minimal display";
  }

  function toggleMinimalDisplay() {
    minimal = !minimal;
    applyLayout();
    if (activeTags.length || search.value.trim()) renderApps();
    try { localStorage.setItem(minimalKey, String(minimal)); } catch (e) {}
  }

  applyLayout();
  minimalToggle.addEventListener("click", () => {
    toggleMinimalDisplay();
    helpDialog.close();
  });
  if (compactToggle) {
    compactToggle.hidden = false;
    compactToggle.addEventListener("click", () => {
      compact = !compact;
      applyLayout();
      try { localStorage.setItem(layoutKey, compact ? "compact" : "cards"); } catch (e) {}
    });
  }

  /* ---------- cards ---------- */
  const STATUS_LABEL = { live: "Live", beta: "Beta", soon: "Coming soon" };
  const STATUS_ORDER = { live: 0, beta: 1, soon: 2 };
  const appsById = new Map(apps.map((app) => [app.id, app]));
  const groupedApps = new Map();
  const groupParents = new Map();
  apps.forEach((app) => {
    const parent = appsById.get(app.groupWith);
    if (!parent || parent === app || parent.groupWith || parent.status === "soon" || app.status === "soon") return;
    if (!groupedApps.has(parent.id)) groupedApps.set(parent.id, []);
    groupedApps.get(parent.id).push(app);
    groupParents.set(app.id, parent.id);
  });
  const pinnedKey = "acswebapps-pinned-apps";
  const offlineToggle = document.getElementById("offline-first");
  let offlineFirst = false;
  let offlineApps = new Set();
  const pinnedApps = new Set();
  try {
    const saved = JSON.parse(localStorage.getItem(pinnedKey));
    if (Array.isArray(saved)) {
      saved.forEach((id) => {
        if (typeof id === "string") pinnedApps.add(groupParents.get(id) || id);
      });
    }
  } catch (e) {}

  const sortedApps = apps.filter((app) => !groupParents.has(app.id)).sort((a, b) =>
    ((STATUS_ORDER[a.status || "live"] ?? 3) - (STATUS_ORDER[b.status || "live"] ?? 3)) ||
    (a.name || "").localeCompare(b.name || "", "en", { sensitivity: "base" })
  );

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function addImageFallback(img, app) {
    img.onerror = () => {
      img.onerror = null;
      // Fall back to the registry emoji, then to the site favicon.
      if (app.icon) {
        img.replaceWith(el("span", "card-icon-emoji", app.icon));
      } else {
        img.src = "assets/favicon.svg";
      }
    };
  }

  function localAppFolder(url) {
    const appPath = url.pathname.slice(appsPath.length);
    if (url.origin === location.origin && url.pathname.startsWith(appsPath) &&
        /^[^/]+(?:\/(?:index\.html)?)?$/.test(appPath)) {
      return appsPath + appPath.split("/")[0] + "/";
    }
  }

  async function refreshOfflineApps() {
    if (!offlineFirst) return;
    const available = await Promise.all(apps.map(async (app) => {
      if (app.status === "soon") return;
      const url = new URL(app.url || "apps/" + app.id + "/", location.href);
      const folder = localAppFolder(url);
      if (!folder) return;
      try {
        const scope = new URL(folder, url.origin).href;
        const registration = await navigator.serviceWorker.getRegistration(scope);
        if (registration?.active && registration.scope === scope &&
            (await caches.match(new URL("index.html", scope).href))?.ok) return app.id;
      } catch (error) {}
    }));
    const next = new Set(available.filter(Boolean));
    const changed = next.size !== offlineApps.size || [...next].some((id) => !offlineApps.has(id));
    offlineApps = next;
    if (offlineFirst && changed) renderApps();
  }

  function appLink(app, className) {
    const link = el("a", className);
    const url = new URL(app.url || "apps/" + app.id + "/", location.href);
    link.target = "_blank";
    link.rel = "noopener";
    const folder = localAppFolder(url);
    // A URL without the trailing slash would need a server redirect when offline.
    if (folder && !url.pathname.endsWith("/index.html")) url.pathname = folder;
    link.href = url.href;
    if (installedDirectory && folder) {
      link.target = "_self";
      link.addEventListener("click", (event) => {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
            event.shiftKey || event.altKey) return;
        try { sessionStorage.setItem(launchKey, folder); } catch (error) {}
        event.preventDefault();
        location.assign(link.href);
      });
    }
    return link;
  }

  const optionsDialog = document.getElementById("app-options-dialog");
  const optionsTitle = document.getElementById("app-options-title");
  const optionsList = document.getElementById("app-options-list");

  function showAppOptions(app, alternatives) {
    optionsTitle.textContent = app.name;
    optionsList.replaceChildren(...[app, ...alternatives].map((option) => {
      const link = appLink(option, "app-option");
      link.append(el("strong", null, option.name), el("span", null, option.description));
      if (offlineFirst && offlineApps.has(option.id)) link.append(el("span", null, "Opens offline"));
      link.addEventListener("click", () => optionsDialog.close());
      return link;
    }));
    optionsDialog.showModal();
  }

  function card(app) {
    const status = app.status || "live";
    const clickable = status !== "soon";
    const alternatives = groupedApps.get(app.id);
    const node = clickable && !alternatives ? appLink(app, "card") :
      el(alternatives ? "button" : "div", "card" + (clickable ? "" : " disabled"));
    if (alternatives) {
      node.type = "button";
      node.setAttribute("aria-label", app.name);
      node.setAttribute("aria-haspopup", "dialog");
      node.setAttribute("aria-controls", optionsDialog.id);
      node.addEventListener("click", () => showAppOptions(app, alternatives));
    }

    const top = el("span", "card-top");
    const icon = el("span", "card-icon");
    icon.title = app.name;
    const img = document.createElement("img");
    img.src = app.iconUrl || "apps/" + app.id + "/icons/icon-192.png";
    img.alt = "";
    img.width = 40;
    img.height = 40;
    addImageFallback(img, app);
    icon.appendChild(img);
    top.appendChild(icon);
    top.appendChild(el("span", "badge " + status, STATUS_LABEL[status] || status));
    node.appendChild(top);

    node.appendChild(el(alternatives ? "span" : "h3", "card-title", app.name));
    node.appendChild(el(alternatives ? "span" : "p", "card-description", app.description || ""));

    const meta = el("span", "card-tags");
    if (offlineFirst && opensOffline(app)) meta.appendChild(el("span", "mini-tag", "Opens offline"));
    (app.tags || []).forEach((tag) => meta.appendChild(el("span", "mini-tag", tag)));
    node.appendChild(meta);

    const item = el("div", "card-item");
    item.appendChild(node);
    if (clickable) {
      item.classList.add("pinnable");
      const pin = el("button", "pin-button");
      const pinned = pinnedApps.has(app.id);
      pin.type = "button";
      pin.dataset.appId = app.id;
      pin.setAttribute("aria-label", "Pin " + app.name);
      pin.setAttribute("aria-pressed", String(pinned));
      pin.title = (pinned ? "Unpin " : "Pin ") + app.name;
      pin.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3h8v6l3 3v3H5v-3l3-3z"/><path d="M12 15v6"/></svg>';
      pin.addEventListener("click", () => {
        const hadFocus = document.activeElement === pin;
        if (pinnedApps.has(app.id)) {
          pinnedApps.delete(app.id);
        } else {
          pinnedApps.add(app.id);
        }
        try { localStorage.setItem(pinnedKey, JSON.stringify([...pinnedApps])); } catch (e) {}
        renderApps();
        if (hadFocus) {
          grid.querySelector(`.pin-button[data-app-id="${CSS.escape(app.id)}"]`)?.focus();
        }
      });
      item.appendChild(pin);
    }
    return item;
  }

  function opensOffline(app) {
    return offlineApps.has(app.id) || (groupedApps.get(app.id) || []).some((option) => offlineApps.has(option.id));
  }

  function renderApps() {
    const query = minimal ? "" : search.value.trim().toLowerCase();
    const hideBetaTag = !minimal && activeTags.includes("Hide Beta");
    const categoryTags = minimal ? [] : activeTags.filter((tag) => tag !== "Hide Beta");
    const orderedApps = sortedApps.slice().sort((a, b) =>
      (offlineFirst ? Number(opensOffline(b)) - Number(opensOffline(a)) : 0) ||
      Number(pinnedApps.has(b.id)) - Number(pinnedApps.has(a.id))
    );
    grid.innerHTML = "";
    let shown = 0;
    orderedApps.forEach((app) => {
      const inTag =
        categoryTags.length === 0 || (app.tags || []).some((t) => categoryTags.indexOf(t) !== -1);
      const isBeta = (app.status || "live") === "beta";
      const matchesQuery = !query || [app, ...(groupedApps.get(app.id) || [])].some((option) =>
        [option.name, option.description, ...(option.tags || [])].join(" ").toLowerCase().includes(query)
      );
      if (inTag && (!hideBetaTag || !isBeta) && matchesQuery) {
        grid.appendChild(card(app));
        shown++;
      }
    });
    empty.hidden = shown !== 0;
  }

  search.addEventListener("input", renderApps);
  if (navigator.serviceWorker && window.caches) {
    offlineToggle.hidden = false;
    offlineToggle.addEventListener("click", () => {
      offlineFirst = !offlineFirst;
      offlineToggle.setAttribute("aria-pressed", String(offlineFirst));
      renderApps();
      refreshOfflineApps();
    });
    window.addEventListener("focus", refreshOfflineApps);
    window.addEventListener("pageshow", refreshOfflineApps);
  }
  renderTags();
  renderApps();
})();
