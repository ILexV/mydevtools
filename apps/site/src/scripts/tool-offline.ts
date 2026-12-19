import { formatBytes } from "@/lib/format";
import { withBase } from "@/lib/url";

import { OFFLINE_ASSETS, OFFLINE_PAGES, packName } from "@/lib/offline-storage";

function bindOffline(root: HTMLElement) {
  const manifest = root.dataset.offlineAssets!;
  if (manifest === "pending" || !("serviceWorker" in navigator) || !("caches" in window)) return;
  const assets = new Map(manifest.split(" ").map((entry) => {
    const [url, bytes] = entry.split(":");
    return [url, Number(bytes)];
  }));
  const status = root.querySelector("span")!;
  const button = root.querySelector("button")!;
  const page = location.pathname;
  const pack = packName(document.documentElement.lang);
  const marker = `data-offline-assets="${manifest}"`;
  const worker = new URL(withBase("sw.js"), location.origin).href;
  let checking = 0;
  let saving = false;

  function display(message: string, action = "", ready = false) {
    status.textContent = message;
    status.hidden = !message;
    button.textContent = action;
    button.hidden = !action;
    root.classList.toggle("is-ready", ready);
  }

  async function inspect() {
    // A pack is installed atomically. A later visit may have a newer marker
    // but the saved version is still available and is updated as a unit.
    if ((await caches.match(page, { cacheName: pack, ignoreVary: true }))?.ok) {
      return { needsPage: false, missing: [], bytes: 0 };
    }
    const cached = await caches.match(page, { cacheName: OFFLINE_PAGES });
    const needsPage = !cached?.ok || !(await cached.text()).includes(marker);
    const missing: string[] = [];
    let bytes = 0;
    await Promise.all(Array.from(assets, async ([url, size]) => {
      if (!(await caches.match(url, { cacheName: OFFLINE_ASSETS, ignoreVary: true }))?.ok) {
        missing.push(url);
        bytes += size;
      }
    }));
    return { needsPage, missing, bytes };
  }

  async function refresh() {
    if (saving) return;
    const id = ++checking;
    if (navigator.serviceWorker.controller?.scriptURL.split("?", 1)[0] !== worker) {
      display(root.dataset.unavailable!);
      return;
    }
    try {
      const { needsPage, missing, bytes } = await inspect();
      if (id !== checking) return;
      if (!needsPage && !missing.length) display(root.dataset.ready!, "", true);
      else display("", root.dataset.save! + (bytes ? ` · ${formatBytes(bytes)}` : ""));
    } catch {
      if (id === checking) display(root.dataset.unavailable!);
    }
  }

  button.addEventListener("click", async () => {
    saving = true;
    ++checking;
    display(root.dataset.loading!);
    try {
      const { needsPage, missing } = await inspect();
      if (needsPage) {
        const response = await fetch(page, { cache: "no-store" });
        if (!response.ok || !(await response.clone().text()).includes(marker)) throw new Error("page-version");
        await (await caches.open(OFFLINE_PAGES)).put(page, response);
      }
      if (missing.length) {
        const cache = await caches.open(OFFLINE_ASSETS);
        // Keep memory bounded even for tools with multiple large WASM bundles.
        for (const url of missing) {
          const response = await fetch(url, { cache: "no-store" });
          if (!response.ok || response.headers.get("content-type")?.includes("text/html")) throw new Error("asset");
          await cache.put(url, response);
        }
      }
    } catch {
      display("", root.dataset.retry!);
      return;
    } finally {
      saving = false;
    }
    channel?.postMessage("changed");
    void refresh();
  });

  let timer: number;
  const channel = typeof BroadcastChannel === "function" ? new BroadcastChannel("mdt-offline") : null;
  channel?.addEventListener("message", ({ data }) => {
    if (data !== "changed" && !assets.has(data)) return;
    window.clearTimeout(timer);
    timer = window.setTimeout(refresh, 120);
  });
  navigator.serviceWorker.addEventListener("controllerchange", refresh);
  window.addEventListener("focus", refresh);
  if (document.readyState === "complete") void refresh();
  window.addEventListener("pageshow", refresh);
  window.addEventListener("offline", refresh);
}

const root = document.querySelector<HTMLElement>("[data-offline-assets]");
if (root && !document.documentElement.classList.contains("is-embed")) bindOffline(root);
