/**
 * Desktop wallpapers. Built-in presets are CSS (no network). A custom picture
 * is decoded in the browser, scaled down, and stored as a blob in IndexedDB
 * so it does not compete with the localStorage quota. SVG and remote URLs
 * are rejected. Metadata is dropped because the pixels are re-encoded.
 */

export const WALLPAPER_PRESETS = [
  { id: "coast", labelKey: "PresetCoast" },
  { id: "dusk", labelKey: "PresetDusk" },
  { id: "dune", labelKey: "PresetDune" },
  { id: "graphite", labelKey: "PresetGraphite" },
  { id: "aurora", labelKey: "PresetAurora" },
  { id: "alpine", labelKey: "PresetAlpine" },
  { id: "silk", labelKey: "PresetSilk" },
  { id: "ember", labelKey: "PresetEmber" },
  { id: "prism", labelKey: "PresetPrism" },
  { id: "blueprint", labelKey: "PresetBlueprint" },
  { id: "facets", labelKey: "PresetFacets" },
] as const;

export type WallpaperPresetId = (typeof WALLPAPER_PRESETS)[number]["id"];

/** A custom wallpaper stays at or under 12 MiB. A larger picture is refused before decode. */
export const WALLPAPER_MAX_BYTES = 12 * 1024 * 1024;
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"]);

/**
 * A JPEG, PNG, or WebP of exactly 12 MiB is still decoded.
 * One extra byte, an empty file, or any other type is refused before decode.
 */
export function wallpaperFileRejected(type: string, fileSize: number): boolean {
  return !ALLOWED.has(type) || fileSize <= 0 || fileSize > WALLPAPER_MAX_BYTES;
}
const DB_NAME = "mdt.desktop";
const STORE = "files";

/** Longer wallpaper side. Exactly 2560 stays. One pixel more is scaled down. */
export const WALLPAPER_MAX_LONG = 2560;

/** True when the longer wallpaper side is past 2560. Exactly 2560 still fits. The short side is a separate check. */
export function wallpaperLongSideTooLarge(side: number, maxLong = WALLPAPER_MAX_LONG): boolean {
  return side > maxLong;
}

/** Shorter wallpaper side. Exactly 1920 stays. One pixel more is scaled down. This is not the long side. */
export const WALLPAPER_MAX_SHORT = 1920;

/** True when the shorter wallpaper side is past 1920. Exactly 1920 still fits. */
export function wallpaperShortSideTooLarge(side: number, maxShort = WALLPAPER_MAX_SHORT): boolean {
  return side > maxShort;
}

/** Smallest fitted wallpaper side. Exactly 1 stays. A rounded side below 1 becomes 1. */
export const WALLPAPER_FITTED_MIN = 1;

/**
 * Fitted wallpaper side after scaling.
 * Exactly 1 stays. A value that rounds below 1 becomes 1. 1.5 rounds to 2.
 * Width and height each use this check.
 */
export function wallpaperFittedSide(side: number): number {
  return Math.max(WALLPAPER_FITTED_MIN, Math.round(side));
}

/** Long side 2560, short side 1920. Smaller images stay at their own size. */
export function fittedSize(width: number, height: number, maxLong = WALLPAPER_MAX_LONG, maxShort = WALLPAPER_MAX_SHORT): { width: number; height: number } {
  const long = Math.max(width, height);
  const short = Math.min(width, height);
  let scale = 1;
  if (wallpaperLongSideTooLarge(long, maxLong)) scale = Math.min(scale, maxLong / long);
  if (wallpaperShortSideTooLarge(short, maxShort)) scale = Math.min(scale, maxShort / short);
  return {
    width: wallpaperFittedSide(width * scale),
    height: wallpaperFittedSide(height * scale),
  };
}

export function wallpaperTooSmall(width: number, height: number): boolean {
  return width < 1600 || height < 1600;
}

export interface PreparedWallpaper {
  blob: Blob;
  tooSmall: boolean;
}

export async function prepareWallpaper(file: File): Promise<PreparedWallpaper> {
  if (wallpaperFileRejected(file.type, file.size)) {
    throw new Error("invalid-wallpaper");
  }
  const bitmap = await createImageBitmap(file);
  try {
    const size = fittedSize(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("invalid-wallpaper");
    context.drawImage(bitmap, 0, 0, size.width, size.height);
    const type = file.type === "image/png" ? "image/png" : "image/jpeg";
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.9));
    if (!blob) throw new Error("invalid-wallpaper");
    return { blob, tooSmall: wallpaperTooSmall(bitmap.width, bitmap.height) };
  } finally {
    bitmap.close();
  }
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveWallpaperBlob(blob: Blob, key: string): Promise<void> {
  await updateWallpaper(key, blob);
}

export async function loadWallpaperBlob(key: string): Promise<Blob | null> {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readonly");
      const request = tx.objectStore(STORE).get(key);
      request.onsuccess = () => {
        const result = request.result;
        resolve(result instanceof Blob ? result : null);
      };
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

export async function clearWallpaperBlob(key: string): Promise<void> {
  await updateWallpaper(key, null);
}

async function updateWallpaper(key: string, blob: Blob | null): Promise<void> {
  const db = await openDb();
  try {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    const { promise, resolve, reject } = Promise.withResolvers<void>();
    if (blob) store.put(blob, key);
    else store.delete(key);
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
    await promise;
  } finally {
    db.close();
  }
}
