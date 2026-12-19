/**
 * Registers the build-generated service worker (production only) and surfaces a
 * "new version available" prompt so users always run the latest deploy instead
 * of getting stuck on a stale cached shell.
 *
 * Update lifecycle:
 *   1. Browser/`registration.update()` finds a new SW with a new CACHE_VERSION.
 *   2. New SW installs + precaches, then enters `waiting` (we do not auto-skip).
 *   3. We show a localized banner; the user taps "Update" → we `postMessage("SKIP_WAITING")`.
 *   4. Only the page that explicitly requested a reload may reload. Desktops
 *      and other tabs keep their live documents through controller changes.
 *
 * build-sw.mjs regenerates the precache list and versions both its contents and
 * the worker template. A content/strategy change gets its own cache generation;
 * activation deletes previous generations after the user confirms the update.
 */
import { BASE_URL } from "@/lib/url";

let reloadRequested = false;

/**
 * Reveal the localized update banner (`#sw-update-prompt`, rendered by
 * InstallPrompt.astro). "Update" promotes the waiting worker; "Later" just
 * hides the banner — the new version still activates once every tab is closed.
 */
function showUpdate(waiting: ServiceWorker): void {
  document.dispatchEvent(new CustomEvent("mdt:update-ready", { detail: waiting }));
  const banner = document.getElementById("sw-update-prompt");
  if (!banner) return;
  banner.hidden = false;

  const update = document.getElementById("sw-update-btn") as HTMLButtonElement | null;
  if (update) {
    update.disabled = false;
    update.onclick = () => {
      update.disabled = true;
      reloadRequested = true;
      waiting.postMessage("SKIP_WAITING");
    };
  }
  const dismiss = document.getElementById("sw-update-dismiss");
  if (dismiss) dismiss.onclick = () => { banner.hidden = true; };
}

// The shell owns registration. Reloading a frame on controllerchange would discard live input.
if (import.meta.env.PROD && window.top === window && "serviceWorker" in navigator) {
  window.addEventListener("load", async () => {
    try {
      const reg = await navigator.serviceWorker.register(`${BASE_URL}sw.js?v=${import.meta.env.SW_BUILD}`);
      let watched: ServiceWorker | null = null;
      const observe = () => {
        const next = reg.installing;
        if (!next || next === watched) return;
        watched = next;
        next.addEventListener("statechange", () => {
          if (next.state === "installed" && reg.active && reg.waiting) showUpdate(reg.waiting);
        });
      };
      reg.addEventListener("updatefound", observe);
      // A worker may already be installing or waiting when register resolves.
      observe();
      if (reg.waiting) showUpdate(reg.waiting);
    } catch (err) {
      console.warn("Service worker registration failed:", err);
    }
  });

  navigator.serviceWorker.addEventListener("controllerchange", () => {
    const banner = document.getElementById("sw-update-prompt");
    if (banner) banner.hidden = true;
    if (!reloadRequested) return;
    reloadRequested = false;
    location.reload();
  });
}
