/**
 * MyDevTools Service Worker (build-time template).
 *
 * SCOPE
 *   The site is served from GitHub Pages at the root of mydevtools.app
 *   (Astro `base`). This file is emitted at <base>sw.js, so its controlling
 *   scope is the whole site. Every precache URL is an absolute path prefixed
 *   with the base (no trailing slash for files). The trailing-slash offline
 *   URL (<base>offline/) is the one
 *   navigation entry point the fallback serves.
 *
 * STRATEGIES
 *   1. Navigations (request.mode === "navigate") — NETWORK-FIRST.
 *        Try the network; on success cache the rendered page into the runtime
 *        pages cache and return it. On failure (offline / 5xx) fall back to a
 *        cached copy of that page (runtime pages, then precache), and finally
 *        to the offline shell served from the precache.
 *   2. Same-origin static assets (CSS/JS/WASM/fonts) — STALE-WHILE-REVALIDATE.
 *        Return a cached copy immediately when available and refresh it in the
 *        background; uncached requests go to the network and are cached on
 *        success. Never throws — total failure yields the network response or
 *        a synthetic 504.
 *   3. Everything else (cross-origin, non-GET, chrome-extension:, …) — passthrough.
 *
 * UPDATE FLOW (message-driven, no auto skipWaiting)
 *   - `install` populates the new precache cache but does NOT activate, so the
 *     previous SW keeps serving until the page asks for the switch.
 *   - `activate` purges every stale `mdt-sw-*` cache (previous version's
 *     precache) and claims open clients.
 *   - A controlling page promotes the waiting worker by posting the message
 *     { data: "SKIP_WAITING" } (or { data: { type: "SKIP_WAITING" } }).
 *
 * This file is NOT runnable as-is: three build-time tokens are string-replaced
 * by build-sw.mjs before dist/sw.js is written (see the assignment block below):
 *   - CACHE_VERSION    becomes a quoted 8-char content hash, e.g. "a1b2c3d4"
 *   - PRECACHE_MANIFEST becomes a JSON array of { url, revision }
 *   - OFFLINE_URL      becomes a quoted offline URL, e.g. "/offline/"
 */
/* eslint-disable no-restricted-globals */

// === Replaced at build time by build-sw.mjs ===
const CACHE_VERSION = "3eec2067";
const PRECACHE_MANIFEST = [{"url":"/_astro/AnalyticsVote.astro_astro_type_script_index_0_lang.BjCK6Cl4.js","revision":"f398b83d"},{"url":"/_astro/BaseLayout.BiEG5JoY.css","revision":"f722e789"},{"url":"/_astro/BaseLayout.astro_astro_type_script_index_0_lang.DT_2w8iQ.js","revision":"13205cda"},{"url":"/_astro/BaseLayout.astro_astro_type_script_index_1_lang.tsOJZQc1.js","revision":"4d659faf"},{"url":"/_astro/DesktopDemo.astro_astro_type_script_index_0_lang.-ckOuvq-.js","revision":"ae459ea5"},{"url":"/_astro/HomeCatalog.astro_astro_type_script_index_0_lang.emXc6uuF.js","revision":"598d3e17"},{"url":"/_astro/global.CN4mzwds.css","revision":"b2e8160a"},{"url":"/_astro/index.5sW9_Sya.css","revision":"850d37ec"},{"url":"/_astro/index.astro_astro_type_script_index_0_lang.D5QXOdW9.js","revision":"54ad3202"},{"url":"/_astro/inter-cyrillic-wght-normal.DqGufNeO.woff2","revision":"9f73b2f4"},{"url":"/_astro/launch-store.CJ9EgUWN.js","revision":"f6b8ea19"},{"url":"/_astro/launch.astro_astro_type_script_index_0_lang.B0o9edkX.js","revision":"d38076a6"},{"url":"/_astro/url.BdFTd2a1.js","revision":"ead41e7f"},{"url":"/de/index.html","revision":"82bb91dc"},{"url":"/en/index.html","revision":"c253f922"},{"url":"/es/index.html","revision":"cf7ea599"},{"url":"/fr/index.html","revision":"51e40810"},{"url":"/hi/index.html","revision":"cee3c7b4"},{"url":"/icons/apple-touch-icon.png","revision":"60434206"},{"url":"/icons/favicon.svg","revision":"7a7cf47a"},{"url":"/icons/icon-192.png","revision":"a3ed4720"},{"url":"/icons/icon-512-maskable.png","revision":"18055474"},{"url":"/icons/icon-512.png","revision":"7ae31a5c"},{"url":"/icons/logo-header.png","revision":"a1b1a587"},{"url":"/index.html","revision":"1e5b05ee"},{"url":"/ja/index.html","revision":"f8e3dd62"},{"url":"/ko/index.html","revision":"0b58164d"},{"url":"/launch/index.html","revision":"2b44a85a"},{"url":"/manifest.webmanifest","revision":"c3e35ee6"},{"url":"/offline/","revision":"92c1b02c"},{"url":"/offline/index.html","revision":"92c1b02c"},{"url":"/pt/index.html","revision":"09cf6c50"},{"url":"/ru/index.html","revision":"dbf5bf92"},{"url":"/zh/index.html","revision":"18d6bb5f"}];
const OFFLINE_URL = "/offline/";
// =============================================

const PRECACHE = "mdt-sw-precache-" + CACHE_VERSION;
const RUNTIME_PAGES = "mdt-sw-pages";
const RUNTIME_ASSETS = "mdt-sw-assets";
// Workers may fetch their own WASM; the window's resource timings miss it.
const offlineUpdates = typeof BroadcastChannel === "function" ? new BroadcastChannel("mdt-offline") : null;
const PRIVATE_PAGE_PATH = new URL(
  "../admin/analytics",
  new URL(OFFLINE_URL, self.location.origin)
).pathname;
const DOWNLOAD_PATH = new URL(
  "../downloads/",
  new URL(OFFLINE_URL, self.location.origin)
).pathname;

/** Access-protected pages, reports and provider login/logout must remain network-only. */
function isPrivatePath(pathname) {
  return (
    pathname === PRIVATE_PAGE_PATH ||
    pathname.startsWith(PRIVATE_PAGE_PATH + "/") ||
    pathname === "/api/analytics/reports" ||
    pathname.startsWith("/api/analytics/reports/") ||
    pathname === "/cdn-cgi/access" ||
    pathname.startsWith("/cdn-cgi/access/")
  );
}


/** A URL string with any ?query and #hash stripped (used for cache matching). */
function cleanUrl(target) {
  try {
    const u = new URL(typeof target === "string" ? target : target.url);
    u.search = "";
    u.hash = "";
    return u.toString();
  } catch (_) {
    return typeof target === "string" ? target : "";
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(PRECACHE);
      // Bypass HTTP cache when preparing a new generation: unchanged URLs
      // (especially locale homes) may still contain the previous deployment.
      const urls = [...new Set(PRECACHE_MANIFEST.map((e) => e.url))];
      await cache.addAll(urls.map((url) => new Request(url, { cache: "reload" })));
      // Intentionally NOT calling self.skipWaiting() — updates are
      // message-driven so a controlling page can choose when to swap over.
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([PRECACHE, RUNTIME_PAGES, RUNTIME_ASSETS]);
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((name) => name.startsWith("mdt-sw-") && !keep.has(name))
          .map((name) => caches.delete(name))
      );
      // Retire protected responses that an older service worker may have cached.
      for (const name of [RUNTIME_PAGES, RUNTIME_ASSETS]) {
        const cache = await caches.open(name);
        for (const request of await cache.keys()) {
          if (isPrivatePath(new URL(request.url).pathname)) {
            await cache.delete(request);
          }
        }
      }
      await self.clients.claim();
    })()
  );
});

self.addEventListener("message", (event) => {
  const data = event.data;
  if (data === "SKIP_WAITING" || (data && data.type === "SKIP_WAITING")) {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  const request = event.request;

  // Only intercept same-origin GET requests over http(s).
  if (request.method !== "GET") return;
  let url;
  try {
    url = new URL(request.url);
  } catch (_) {
    return; // malformed URL — let the browser deal with it
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return; // chrome-extension:, data:, …
  if (url.origin !== self.location.origin) return; // cross-origin passthrough
  if (isPrivatePath(url.pathname) || request.cache === "no-store") return;
  // Native releases and checksums must never be served from a stale PWA cache.
  if (url.pathname.startsWith(DOWNLOAD_PATH)) return;

  if (request.mode === "navigate") {
    // Network-first with cache + offline fallback. Any thrown error degrades
    // to a plain network fetch so navigation never breaks.
    event.respondWith(handleNavigation(request, event).catch(() => fetch(request)));
  } else {
    // Stale-while-revalidate for same-origin static assets.
    event.respondWith(handleAsset(request, event).catch(() => fetch(request)));
  }
});

// Explicit language packs are independent of both runtime caches and the
// worker generation. A new deployment must not evict the last complete pack.
async function matchPack(url) {
  for (const name of await caches.keys()) {
    if (!/^mdt-offline-[a-z]{2}$/.test(name)) continue;
    const response = await caches.match(url, { cacheName: name, ignoreVary: true });
    if (response) return response;
  }
}

/** Network-first for HTML navigations, with offline-shell fallback. */
async function handleNavigation(request, event) {
  const pagesCache = await caches.open(RUNTIME_PAGES);

  try {
    const networkResponse = await fetch(request);
    if (networkResponse.status >= 500) {
      const saved = await matchPack(cleanUrl(request));
      if (saved) return saved;
    }
    if (networkResponse.ok && !networkResponse.redirected) {
      // All public pages are static. The desktop's ?embed=1 and one-shot
      // handoff parameters do not need separate (or sensitive) cache keys.
      event.waitUntil(pagesCache.put(cleanUrl(request), networkResponse.clone()).catch(() => {}));
    }
    return networkResponse;
  } catch (err) {
    // Offline or network error → fall through the cache chain.
    // Prefer the complete pack: a newer online visit may only have cached
    // its HTML, not the lazy modules that version of the page needs.
    const url = cleanUrl(request);
    let cached = (await matchPack(url)) || (await pagesCache.match(url));
    if (!cached) {
      const precache = await caches.open(PRECACHE);
      cached = (await precache.match(url)) || (url.endsWith("/") && await precache.match(url + "index.html"));
    }
    if (cached) return cached;

    // Last resort: the offline shell (stripped of query/hash) from precache.
    const precache = await caches.open(PRECACHE);
    const offline =
      (await precache.match(cleanUrl(OFFLINE_URL))) || (await precache.match(OFFLINE_URL));
    if (offline) return offline;

    throw err; // nothing to serve; outer catch degrades to fetch(request)
  }
}

/** Stale-while-revalidate for same-origin static assets. Never throws. */
async function handleAsset(request, event) {
  const assetsCache = await caches.open(RUNTIME_ASSETS);
  const precache = await caches.open(PRECACHE);
  // Module/font requests may carry Origin even when the offline save did not.
  // Only these public build artifacts have a single representation per URL.
  const options = /\/(?:_astro|lib)\//.test(new URL(request.url).pathname) ? { ignoreVary: true } : undefined;
  const cached =
    (await assetsCache.match(request, options)) || (await precache.match(request, options));
  if (!cached && options) {
    const saved = await matchPack(request);
    if (saved) return saved;
  }

  const fetchAndCache = async () => {
    try {
      const response = await fetch(request);
      // Only cache successful, same/cross-origin (basic/cors) responses.
      if (response && response.ok && !response.redirected && (response.type === "basic" || response.type === "cors")) {
        await assetsCache.put(request, response.clone());
        if (!cached && offlineUpdates) offlineUpdates.postMessage(new URL(request.url).pathname);
      }
      return response;
    } catch (_) {
      return null;
    }
  };

  if (cached) {
    // Serve stale immediately; refresh in the background.
    if (event && typeof event.waitUntil === "function") {
      event.waitUntil(fetchAndCache());
    }
    return cached;
  }

  const fresh = await fetchAndCache();
  if (fresh) return fresh;

  // Total failure (offline + uncached): synthetic 504.
  return new Response("Gateway Timeout", {
    status: 504,
    statusText: "Gateway Timeout",
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
