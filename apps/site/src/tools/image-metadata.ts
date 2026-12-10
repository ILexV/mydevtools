/**
 * JPEG, PNG and WebP metadata: show EXIF (including GPS) and build a copy
 * without EXIF, XMP, IPTC, comments, PNG text or tIME. ICC profiles stay.
 * The container is copied; pixels are not re-encoded.
 */
import { LocalToolError } from "./local-tool-error.ts";

export type ImageFormat = "jpeg" | "png" | "webp";

export interface ImageField {
  /** Stable id: make, model, datetime, orientation, description, software, artist, copyright, iso, exposure, fnumber, focal, pixel-width, pixel-height, datetime-original. */
  id: string;
  value: string;
}

export interface ImageNote {
  /** xmp, iptc, comment, png-text, png-compressed, time. */
  id: string;
  detail: string;
}

export interface ImageGps {
  latitude: string;
  longitude: string;
}

export interface ImageInspection {
  format: ImageFormat;
  width: number | null;
  height: number | null;
  fields: ImageField[];
  notes: ImageNote[];
  gps: ImageGps | null;
  stripped: Uint8Array;
  /** True when the copy dropped a metadata chunk or cleared a WebP metadata flag. */
  changed: boolean;
}

const MAX_BYTES = 32 * 1024 * 1024;

/** Files larger than this are refused before a marker walk. */
export const IMAGE_META_MAX_BYTES = MAX_BYTES;

/** JPEG, PNG or WebP from the magic bytes, or null when the file is something else. */
export function detectImageFormat(bytes: Uint8Array): ImageFormat | null {
  if (isJpeg(bytes)) return "jpeg";
  if (isPng(bytes)) return "png";
  if (isWebp(bytes)) return "webp";
  return null;
}

const JPEG_SOF = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);

/** Download name for the copy: photo.jpg → photo-clean.jpg. A missing name uses image-clean plus the format. */
export function cleanImageName(name: string, format: ImageFormat): string {
  const fallback = format === "jpeg" ? "jpg" : format;
  const trimmed = name.trim().replace(/[/\\]/g, "");
  const dot = trimmed.lastIndexOf(".");
  const ext = dot > 0 ? trimmed.slice(dot + 1).toLowerCase() : fallback;
  const stem = (dot > 0 ? trimmed.slice(0, dot) : trimmed) || "image";
  const safeExt = ext === "jpg" || ext === "jpeg" || ext === "png" || ext === "webp" ? ext : fallback;
  return `${stem}-clean.${safeExt}`;
}

/** Read metadata and return a copy with EXIF, XMP, IPTC, comments and PNG text removed. */
export function inspectImage(bytes: Uint8Array): ImageInspection {
  if (bytes.byteLength > MAX_BYTES) throw new LocalToolError("too-large");
  const format = detectImageFormat(bytes);
  if (format === "jpeg") return inspectJpeg(bytes);
  if (format === "png") return inspectPng(bytes);
  if (format === "webp") return inspectWebp(bytes);
  throw new LocalToolError("unsupported");
}

function isJpeg(bytes: Uint8Array): boolean {
  return bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xd8;
}

function isPng(bytes: Uint8Array): boolean {
  return bytes.length >= 8
    && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
    && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;
}

function isWebp(bytes: Uint8Array): boolean {
  return bytes.length >= 12 && latin1(bytes, 0, 4) === "RIFF" && latin1(bytes, 8, 4) === "WEBP";
}

function u16be(bytes: Uint8Array, offset: number): number {
  return ((bytes[offset] ?? 0) << 8) | (bytes[offset + 1] ?? 0);
}

function u16le(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] ?? 0) | ((bytes[offset + 1] ?? 0) << 8);
}

function u32be(bytes: Uint8Array, offset: number): number {
  return (((bytes[offset] ?? 0) << 24) | ((bytes[offset + 1] ?? 0) << 16) | ((bytes[offset + 2] ?? 0) << 8) | (bytes[offset + 3] ?? 0)) >>> 0;
}

function u32le(bytes: Uint8Array, offset: number): number {
  return ((bytes[offset] ?? 0) | ((bytes[offset + 1] ?? 0) << 8) | ((bytes[offset + 2] ?? 0) << 16) | ((bytes[offset + 3] ?? 0) << 24)) >>> 0;
}

function latin1(bytes: Uint8Array, offset: number, length: number): string {
  let text = "";
  const end = Math.min(bytes.length, offset + length);
  for (let i = offset; i < end; i += 1) text += String.fromCharCode(bytes[i] ?? 0);
  return text;
}

function startsWith(bytes: Uint8Array, offset: number, text: string): boolean {
  if (offset + text.length > bytes.length) return false;
  for (let i = 0; i < text.length; i += 1) {
    if (bytes[offset + i] !== text.charCodeAt(i)) return false;
  }
  return true;
}

function concat(parts: Uint8Array[]): Uint8Array {
  const size = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function inspectJpeg(bytes: Uint8Array): ImageInspection {
  const kept: Uint8Array[] = [bytes.subarray(0, 2)];
  const fields: ImageField[] = [];
  const notes: ImageNote[] = [];
  let gps: ImageGps | null = null;
  let width: number | null = null;
  let height: number | null = null;
  let changed = false;
  let i = 2;
  while (i + 1 < bytes.length) {
    if (bytes[i] !== 0xff) throw new LocalToolError("unsupported");
    let markerAt = i + 1;
    while (markerAt < bytes.length && bytes[markerAt] === 0xff) markerAt += 1;
    if (markerAt >= bytes.length) throw new LocalToolError("unsupported");
    const marker = bytes[markerAt] ?? 0;
    if (marker === 0xd9) {
      kept.push(bytes.subarray(i, markerAt + 1));
      break;
    }
    if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      kept.push(bytes.subarray(i, markerAt + 1));
      i = markerAt + 1;
      continue;
    }
    if (markerAt + 3 > bytes.length) throw new LocalToolError("unsupported");
    const length = u16be(bytes, markerAt + 1);
    if (length < 2 || markerAt + 1 + length > bytes.length) throw new LocalToolError("unsupported");
    const end = markerAt + 1 + length;
    const payload = bytes.subarray(markerAt + 3, end);
    if (marker === 0xda) {
      kept.push(bytes.subarray(i));
      break;
    }
    if (JPEG_SOF.has(marker) && payload.length >= 5) {
      height = u16be(payload, 1);
      width = u16be(payload, 3);
    }
    const drop = jpegDrops(marker, payload, fields, notes, (point) => {
      gps = point;
    });
    if (drop) changed = true;
    else kept.push(bytes.subarray(i, end));
    i = end;
  }
  return { format: "jpeg", width, height, fields, notes, gps, stripped: concat(kept), changed };
}

function jpegDrops(
  marker: number,
  payload: Uint8Array,
  fields: ImageField[],
  notes: ImageNote[],
  setGps: (gps: ImageGps) => void,
): boolean {
  if (marker === 0xe1 && startsWith(payload, 0, "Exif\0\0")) {
    const read = readTiff(payload.subarray(6));
    fields.push(...read.fields);
    if (read.gps) setGps(read.gps);
    return true;
  }
  if (marker === 0xe1 && (startsWith(payload, 0, "http://ns.adobe.com/xap/1.0/") || startsWith(payload, 0, "http://ns.adobe.com/xmp/extension/"))) {
    notes.push({ id: "xmp", detail: String(payload.length) });
    return true;
  }
  if (marker === 0xed) {
    notes.push({ id: "iptc", detail: String(payload.length) });
    return true;
  }
  if (marker === 0xfe) {
    notes.push({ id: "comment", detail: commentText(payload) });
    return true;
  }
  return false;
}

function commentText(payload: Uint8Array): string {
  if (payload.length > 180) return String(payload.length);
  let text = "";
  for (const byte of payload) {
    if (byte === 0) break;
    if (byte !== 0x09 && byte !== 0x0a && byte !== 0x0d && (byte < 0x20 || byte > 0x7e)) return String(payload.length);
    text += String.fromCharCode(byte);
  }
  return text;
}

function inspectPng(bytes: Uint8Array): ImageInspection {
  const kept: Uint8Array[] = [bytes.subarray(0, 8)];
  const fields: ImageField[] = [];
  const notes: ImageNote[] = [];
  let gps: ImageGps | null = null;
  let width: number | null = null;
  let height: number | null = null;
  let changed = false;
  let i = 8;
  while (i + 12 <= bytes.length) {
    const length = u32be(bytes, i);
    const end = i + 12 + length;
    if (length > bytes.length || end > bytes.length) throw new LocalToolError("unsupported");
    const type = latin1(bytes, i + 4, 4);
    const data = bytes.subarray(i + 8, i + 8 + length);
    if (type === "IHDR" && data.length >= 8) {
      width = u32be(data, 0);
      height = u32be(data, 4);
    }
    if (type === "eXIf") {
      const read = readTiff(data);
      fields.push(...read.fields);
      if (read.gps) gps = read.gps;
      changed = true;
    } else if (type === "tEXt" || type === "zTXt" || type === "iTXt" || type === "tIME") {
      const note = pngNote(type, data);
      if (note) notes.push(note);
      changed = true;
    } else {
      kept.push(bytes.subarray(i, end));
    }
    i = end;
    if (type === "IEND") break;
  }
  if (i !== bytes.length) throw new LocalToolError("unsupported");
  return { format: "png", width, height, fields, notes, gps, stripped: concat(kept), changed };
}

function pngNote(type: string, data: Uint8Array): ImageNote | null {
  if (type === "tIME" && data.length >= 7) {
    const year = u16be(data, 0);
    const month = String(data[2] ?? 0).padStart(2, "0");
    const day = String(data[3] ?? 0).padStart(2, "0");
    const hour = String(data[4] ?? 0).padStart(2, "0");
    const minute = String(data[5] ?? 0).padStart(2, "0");
    const second = String(data[6] ?? 0).padStart(2, "0");
    return { id: "time", detail: `${year}-${month}-${day} ${hour}:${minute}:${second}` };
  }
  const nul = data.indexOf(0);
  const keyword = latin1(data, 0, nul < 0 ? Math.min(data.length, 80) : nul).replace(/[^\x20-\x7e]/g, "");
  if (!keyword) return null;
  if (type === "tEXt" && nul >= 0) {
    const text = latin1(data, nul + 1, data.length - nul - 1);
    return { id: "png-text", detail: text.length <= 500 ? `${keyword}: ${text}` : keyword };
  }
  return { id: "png-compressed", detail: keyword };
}

function inspectWebp(bytes: Uint8Array): ImageInspection {
  const chunks: { id: string; data: Uint8Array }[] = [];
  let i = 12;
  while (i + 8 <= bytes.length) {
    const id = latin1(bytes, i, 4);
    const size = u32le(bytes, i + 4);
    const end = i + 8 + size;
    if (end > bytes.length) throw new LocalToolError("unsupported");
    chunks.push({ id, data: bytes.subarray(i + 8, end) });
    i = end + (size & 1);
  }
  const fields: ImageField[] = [];
  const notes: ImageNote[] = [];
  let gps: ImageGps | null = null;
  let width: number | null = null;
  let height: number | null = null;
  let changed = false;
  const kept: { id: string; data: Uint8Array }[] = [];
  for (const chunk of chunks) {
    if (chunk.id === "VP8X" && chunk.data.length >= 10) {
      width = 1 + (chunk.data[4] ?? 0) + ((chunk.data[5] ?? 0) << 8) + ((chunk.data[6] ?? 0) << 16);
      height = 1 + (chunk.data[7] ?? 0) + ((chunk.data[8] ?? 0) << 8) + ((chunk.data[9] ?? 0) << 16);
      const flags = chunk.data[0] ?? 0;
      if ((flags & 0x18) !== 0) {
        const next = new Uint8Array(chunk.data);
        next[0] = flags & ~0x18;
        kept.push({ id: chunk.id, data: next });
        changed = true;
        continue;
      }
    } else if (chunk.id === "VP8 " && chunk.data.length >= 10 && width === null) {
      width = u16le(chunk.data, 6) & 0x3fff;
      height = u16le(chunk.data, 8) & 0x3fff;
    } else if (chunk.id === "VP8L" && chunk.data.length >= 5 && (chunk.data[0] ?? 0) === 0x2f && width === null) {
      const bits = u32le(chunk.data, 1);
      width = (bits & 0x3fff) + 1;
      height = ((bits >>> 14) & 0x3fff) + 1;
    }
    if (chunk.id === "EXIF") {
      const tiff = startsWith(chunk.data, 0, "Exif\0\0") ? chunk.data.subarray(6) : chunk.data;
      const read = readTiff(tiff);
      fields.push(...read.fields);
      if (read.gps) gps = read.gps;
      changed = true;
      continue;
    }
    if (chunk.id === "XMP ") {
      notes.push({ id: "xmp", detail: String(chunk.data.length) });
      changed = true;
      continue;
    }
    kept.push(chunk);
  }
  return { format: "webp", width, height, fields, notes, gps, stripped: buildWebp(kept), changed };
}

function buildWebp(chunks: { id: string; data: Uint8Array }[]): Uint8Array {
  let payload = 4;
  for (const chunk of chunks) payload += 8 + chunk.data.length + (chunk.data.length & 1);
  const out = new Uint8Array(8 + payload);
  out.set([0x52, 0x49, 0x46, 0x46], 0);
  out[4] = payload & 0xff;
  out[5] = (payload >>> 8) & 0xff;
  out[6] = (payload >>> 16) & 0xff;
  out[7] = (payload >>> 24) & 0xff;
  out.set([0x57, 0x45, 0x42, 0x50], 8);
  let offset = 12;
  for (const chunk of chunks) {
    for (let i = 0; i < 4; i += 1) out[offset + i] = chunk.id.charCodeAt(i);
    const size = chunk.data.length;
    out[offset + 4] = size & 0xff;
    out[offset + 5] = (size >>> 8) & 0xff;
    out[offset + 6] = (size >>> 16) & 0xff;
    out[offset + 7] = (size >>> 24) & 0xff;
    out.set(chunk.data, offset + 8);
    offset += 8 + size + (size & 1);
  }
  return out;
}

interface TiffRead {
  fields: ImageField[];
  gps: ImageGps | null;
}

function readTiff(tiff: Uint8Array): TiffRead {
  if (tiff.length < 8) return { fields: [], gps: null };
  const little = tiff[0] === 0x49 && tiff[1] === 0x49;
  const big = tiff[0] === 0x4d && tiff[1] === 0x4d;
  if (!little && !big) return { fields: [], gps: null };
  const u16 = (offset: number) => (little ? u16le(tiff, offset) : u16be(tiff, offset));
  const u32 = (offset: number) => (little ? u32le(tiff, offset) : u32be(tiff, offset));
  if (u16(2) !== 42) return { fields: [], gps: null };
  const fields: ImageField[] = [];
  let gps: ImageGps | null = null;
  const readIfd = (offset: number, root: boolean) => {
    if (offset + 2 > tiff.length) return;
    const count = u16(offset);
    if (offset + 2 + count * 12 > tiff.length) return;
    let exifAt = 0;
    let gpsAt = 0;
    for (let index = 0; index < count; index += 1) {
      const entry = offset + 2 + index * 12;
      const tag = u16(entry);
      const type = u16(entry + 2);
      const n = u32(entry + 4);
      if (tag === 0x8769 && root) exifAt = u32(entry + 8);
      else if (tag === 0x8825 && root) gpsAt = u32(entry + 8);
      else pushTag(fields, tiff, little, entry, tag, type, n);
    }
    if (exifAt) readIfd(exifAt, false);
    if (gpsAt) gps = readGps(tiff, little, gpsAt);
  };
  readIfd(u32(4), true);
  return { fields, gps };
}

const FIELD_TAGS: Record<number, string> = {
  0x010e: "description",
  0x010f: "make",
  0x0110: "model",
  0x0112: "orientation",
  0x0131: "software",
  0x0132: "datetime",
  0x013b: "artist",
  0x8298: "copyright",
  0x829a: "exposure",
  0x829d: "fnumber",
  0x8827: "iso",
  0x9003: "datetime-original",
  0x920a: "focal",
  0xa002: "pixel-width",
  0xa003: "pixel-height",
};

function pushTag(fields: ImageField[], tiff: Uint8Array, little: boolean, entry: number, tag: number, type: number, count: number): void {
  const id = FIELD_TAGS[tag];
  if (!id || count === 0 || count > 1024) return;
  const value = formatTag(tiff, little, entry, type, count);
  if (value) fields.push({ id, value });
}

function formatTag(tiff: Uint8Array, little: boolean, entry: number, type: number, count: number): string {
  if (type === 2) return readAscii(tiff, little, entry, count);
  if (type === 3 && count === 1) return String(little ? u16le(tiff, valueOffset(tiff, little, entry, 2, 1)) : u16be(tiff, valueOffset(tiff, little, entry, 2, 1)));
  if ((type === 4 || type === 9) && count === 1) return String(readLong(tiff, little, entry, type === 9));
  if ((type === 5 || type === 10) && count === 1) {
    const offset = valueOffset(tiff, little, entry, 8, 1);
    return formatRational(readLong(tiff, little, offset, type === 10), readLong(tiff, little, offset + 4, false));
  }
  return "";
}

function valueOffset(tiff: Uint8Array, little: boolean, entry: number, size: number, count: number): number {
  if (size * count <= 4) return entry + 8;
  return little ? u32le(tiff, entry + 8) : u32be(tiff, entry + 8);
}

function readLong(tiff: Uint8Array, little: boolean, offset: number, signed: boolean): number {
  const value = little ? u32le(tiff, offset) : u32be(tiff, offset);
  if (!signed) return value;
  return value > 0x7fffffff ? value - 0x100000000 : value;
}

function readAscii(tiff: Uint8Array, little: boolean, entry: number, count: number): string {
  const offset = valueOffset(tiff, little, entry, 1, count);
  if (offset + count > tiff.length) return "";
  return latin1(tiff, offset, count).replace(/\0+$/g, "").replace(/\0/g, "");
}

function formatRational(numerator: number, denominator: number): string {
  if (denominator === 0) return String(numerator);
  if (denominator === 1) return String(numerator);
  if (numerator === 1) return `1/${denominator}`;
  return `${numerator}/${denominator}`;
}

function readGps(tiff: Uint8Array, little: boolean, offset: number): ImageGps | null {
  if (offset + 2 > tiff.length) return null;
  const u16 = (at: number) => (little ? u16le(tiff, at) : u16be(tiff, at));
  const count = u16(offset);
  if (offset + 2 + count * 12 > tiff.length) return null;
  let latRef = "";
  let lonRef = "";
  let lat: number[] | null = null;
  let lon: number[] | null = null;
  for (let index = 0; index < count; index += 1) {
    const entry = offset + 2 + index * 12;
    const tag = u16(entry);
    const type = u16(entry + 2);
    const n = little ? u32le(tiff, entry + 4) : u32be(tiff, entry + 4);
    if (tag === 1 && type === 2) latRef = readAscii(tiff, little, entry, n);
    if (tag === 3 && type === 2) lonRef = readAscii(tiff, little, entry, n);
    if ((tag === 2 || tag === 4) && type === 5 && n === 3) {
      const at = valueOffset(tiff, little, entry, 8, 3);
      const parts = [0, 1, 2].map((part) => {
        const num = readLong(tiff, little, at + part * 8, false);
        const den = readLong(tiff, little, at + part * 8 + 4, false);
        return den === 0 ? 0 : num / den;
      });
      if (tag === 2) lat = parts;
      else lon = parts;
    }
  }
  if (!lat || !lon) return null;
  const latitude = lat[0]! + lat[1]! / 60 + lat[2]! / 3600;
  const longitude = lon[0]! + lon[1]! / 60 + lon[2]! / 3600;
  const latSign = latRef.startsWith("S") ? -1 : 1;
  const lonSign = lonRef.startsWith("W") ? -1 : 1;
  return { latitude: (latSign * latitude).toFixed(6), longitude: (lonSign * longitude).toFixed(6) };
}
