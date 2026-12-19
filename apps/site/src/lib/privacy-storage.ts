/** Inventory metadata only. Never parse or return drafts, tokens or file names. */
export interface StoredItem {
  name: string;
  label: string;
  bytes: number;
  remove: () => void | Promise<void>;
}

const labels: Record<string, string> = {
  "mdt.favorites.v1": "Favorites",
  "mdt.recent.v1": "Recent",
  "mdt.recipes.v1": "Recipes",
  "mdt.local-agent.session.v1": "Session",
  "mdt.http-workspace.v1": "Requests",
  "mdt.http-history.v1": "History",
  "mdt.http-cookies.v1": "Cookies",
  "mdt.path-trace.v1": "Targets",
  "mdt.desktop.prefs.v1": "Preferences",
  "mdt.desktop.layout.v1": "Layout",
  "mdt.desktop.locale.v1": "Language",
  "mdt.desktop.drafts.v1": "Document",
  "mdt.desktop.window-bounds.v1": "Layout",
  "mdt.tools.hash-calculator.algos.v1": "Settings",
  "mdt.locale": "Language",
  theme: "Theme",
  "pwa-install-dismissed": "Settings",
  "cron-date-format": "Settings",
  mydevtools_regex_saved: "Patterns",
  "mydevtools.tools.password-generator.settings.v1": "Settings",
  "json-beautifier-input": "Document",
  "xml-beautifier-input": "Document",
};

// Remove the source of a one-time migration together with its current record;
// otherwise the next page load can silently restore the deleted data.
const legacy: Record<string, string> = {
  mydevtools_favorites: "mdt.favorites.v1",
  mydevtools_recent: "mdt.recent.v1",
  "mydevtools.tools.hash-calculator.selectedAlgorithms.v1": "mdt.tools.hash-calculator.algos.v1",
  locale: "mdt.locale",
};

export function webStorageItems(storage: Storage): StoredItem[] {
  const groups = new Map<string, string[]>();
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i)!;
    const name = Object.hasOwn(legacy, key) ? legacy[key] : key;
    if (!Object.hasOwn(labels, name) && !/^(mdt\.|(?:json|xml)-beautifier-(?:indent|compact-mode|sort-keys)$)/.test(name)) continue;
    const keys = groups.get(name);
    if (keys) keys.push(key);
    else groups.set(name, [key]);
  }
  return Array.from(groups, ([name, keys]) => ({
    name: keys.join(", "),
    label: labels[name] ?? "Settings",
    bytes: keys.reduce((sum, key) => sum + 2 * (key.length + (storage.getItem(key)?.length ?? 0)), 0),
    remove: () => { for (const key of keys) storage.removeItem(key); },
  }));
}

const databases = [
  ["mdt.desktop", "files", "Wallpaper"],
  ["mdt.desktop.files", "entries", "Document"],
  ["mdt-launch", "handles", "Launch"],
  ["mdt-handoff", "files", "Handoff"],
] as const;

/** The handoff stores contain either blobs or references, never read a handle. */
function fileStore(name: string, store: string, clear = false): Promise<number | null> {
  const { promise, resolve, reject } = Promise.withResolvers<number | null>();
  const request = indexedDB.open(name);
  // On browsers without databases(), don't create an empty database on visit.
  request.onupgradeneeded = () => {
    request.transaction!.abort();
    resolve(null);
  };
  request.onerror = () => reject(request.error);
  request.onsuccess = () => {
    const db = request.result;
    if (!db.objectStoreNames.contains(store)) {
      db.close();
      reject(new Error("unknown-store"));
      return;
    }
    let bytes: number | null = null;
    const tx = db.transaction(store, clear ? "readwrite" : "readonly");
    db.close();
    tx.onabort = () => reject(tx.error);
    tx.oncomplete = () => resolve(bytes);
    const records = tx.objectStore(store);
    if (clear) {
      records.clear();
      return;
    }
    const cursor = records.openCursor();
    cursor.onsuccess = () => {
      const row = cursor.result;
      if (!row) return;
      const data = row.value;
      bytes ??= 0;
      if (data instanceof Blob) bytes += data.size;
      else if (data?.file instanceof Blob) bytes += data.file.size;
      else if (Array.isArray(data?.files)) {
        for (const file of data.files) if (file instanceof Blob) bytes += file.size;
      }
      row.continue();
    };
  };
  return promise;
}

export async function databaseItems(): Promise<StoredItem[]> {
  const existing = await indexedDB.databases?.();
  const items: StoredItem[] = [];
  for (const [name, store, label] of databases) {
    if (existing && !existing.some((db) => db.name === name)) continue;
    const bytes = await fileStore(name, store);
    if (bytes === null) continue;
    items.push({ name, bytes, label, remove: async () => { await fileStore(name, store, true); } });
  }
  return items;
}

async function responseSize(response: Response) {
  const length = response.headers.get("content-length");
  if (length !== null) return Number(length);
  // Chunked responses have no length. Count without buffering whole WASM files.
  const reader = response.body?.getReader();
  if (!reader) return 0;
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) return total;
    total += value.byteLength;
  }
}

export async function cacheItems(workerUrl: string): Promise<StoredItem[]> {
  const items: StoredItem[] = [];
  for (const name of await caches.keys()) {
    const label = name === "mdt-sw-pages" ? "Pages" : name === "mdt-sw-assets" || /^mdt-offline-[a-z]{2}$/.test(name) ? "Assets"
      : name.startsWith("mdt-sw-precache-") ? "Shell" : null;
    if (!label) continue;
    const cache = await caches.open(name);
    const requests = await cache.keys();
    if (!requests.length) continue;
    let bytes = 0;
    for (const request of requests) {
      const response = await cache.match(request);
      if (response) bytes += await responseSize(response);
    }
    items.push({ name, bytes, label, remove: async () => {
      if (label === "Shell" && "serviceWorker" in navigator) {
        // Reinstall the offline fallback on the next online visit, not only
        // when a new version of the site is deployed.
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg?.active?.scriptURL.split("?", 1)[0] === workerUrl) await reg.unregister();
      }
      await caches.delete(name);
      if (typeof BroadcastChannel === "function") {
        const channel = new BroadcastChannel("mdt-offline");
        channel.postMessage("changed");
        channel.close();
      }
    } });
  }
  return items;
}
