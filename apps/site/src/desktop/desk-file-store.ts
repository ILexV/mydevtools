import type { ShortcutCell } from "./types.ts";

/** A missing file denotes a folder. IDs and cells never enter shortcut preferences. */
export interface DeskEntry {
  id: string;
  parent: string | null;
  name: string;
  file?: File;
  cell?: ShortcutCell;
  opens: number;
}

const DATABASE = "mdt.desktop.files";
const STORE = "entries";

function openStore(create: boolean): Promise<IDBDatabase | null> {
  const { promise, resolve, reject } = Promise.withResolvers<IDBDatabase | null>();
  const request = indexedDB.open(DATABASE, 1);
  request.onupgradeneeded = () => {
    if (create) request.result.createObjectStore(STORE, { keyPath: "id" });
    else {
      // A first visit must not create a database just to look for files.
      request.transaction!.abort();
      resolve(null);
    }
  };
  request.onerror = () => reject(request.error);
  request.onsuccess = () => resolve(request.result);
  return promise;
}

export async function readDeskEntries(): Promise<DeskEntry[]> {
  if (!window.indexedDB) return [];
  const db = await openStore(false);
  if (!db) return [];
  try {
    const { promise, resolve, reject } = Promise.withResolvers<DeskEntry[]>();
    const request = db.transaction(STORE).objectStore(STORE).getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    return promise;
  } finally {
    db.close();
  }
}

/** Commit a branch in one transaction, without overwriting unrelated files from other tabs. */
export async function writeDeskEntries(put: DeskEntry[], remove: string[]): Promise<void> {
  const db = await openStore(true);
  if (!db) return;
  try {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    const { promise, resolve, reject } = Promise.withResolvers<void>();
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
    for (const entry of put) store.put(entry);
    for (const id of remove) store.delete(id);
    await promise;
  } finally {
    db.close();
  }
}
