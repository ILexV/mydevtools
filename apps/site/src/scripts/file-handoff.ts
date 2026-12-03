/**
 * One-shot hand-off of files the person chose to open in another tool.
 * File-system handles are stored as references. A browser without handles
 * stores the file bytes, and only up to HANDOFF_MAX_BLOB_BYTES, because
 * IndexedDB copies them. The record is deleted when the target page reads it.
 * Nothing is written to localStorage.
 */

import { launchHandlesStale } from "@/desktop/launch-store";
import { HANDOFF_MAX_BLOB_BYTES, handoffBlobTooLarge } from "@/tools/whole-file-limits";

export { HANDOFF_MAX_BLOB_BYTES, handoffBlobTooLarge };

const DB_NAME = "mdt-handoff";
const STORE = "files";

interface ParkedFiles {
  at: number;
  files?: File[];
  handles?: FileSystemFileHandle[];
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function run<T>(db: IDBDatabase, mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const request = work(db.transaction(STORE, mode).objectStore(STORE));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** Parks handles when the browser gave them, otherwise the files themselves. Returns the one-time key. */
export async function parkHandoff(payload: { files?: File[]; handles?: FileSystemFileHandle[] }): Promise<string> {
  const key = crypto.randomUUID();
  const db = await openDb();
  try {
    await run(db, "readwrite", (store) => store.clear());
    const record: ParkedFiles = { at: Date.now() };
    if (payload.handles && payload.handles.length > 0) record.handles = payload.handles;
    else record.files = payload.files ?? [];
    await run(db, "readwrite", (store) => store.put(record, key));
  } finally {
    db.close();
  }
  return key;
}

/** Reads and deletes the parked files. A stale, missing or unreadable record gives none. */
export async function takeHandoffFiles(key: string): Promise<File[]> {
  if (!/^[0-9a-f-]{36}$/.test(key) || typeof indexedDB === "undefined") return [];
  let parked: ParkedFiles | undefined;
  try {
    const db = await openDb();
    try {
      parked = await run<ParkedFiles | undefined>(db, "readonly", (store) => store.get(key) as IDBRequest<ParkedFiles | undefined>);
      await run(db, "readwrite", (store) => store.clear());
    } finally {
      db.close();
    }
  } catch {
    return [];
  }
  if (!parked || launchHandlesStale(Date.now() - parked.at)) return [];
  if (parked.handles && parked.handles.length > 0) {
    const files: File[] = [];
    for (const handle of parked.handles) {
      try {
        files.push(await handle.getFile());
      } catch {
        /* permission withdrawn or the file moved */
      }
    }
    return files;
  }
  return parked.files ?? [];
}
