/**
 * UUID generation + formatting. Pure browser JS (Web Crypto CSPRNG) — no WASM.
 * v4: fully random. v7: 48-bit unix-ms timestamp + random (sortable).
 * Mirrors the legacy uuid-generator behavior.
 */

export type UuidVersion = "v4" | "v7";
export type UuidFormat = "hyphenated" | "plain" | "braces" | "urn";
export type UuidCase = "lower" | "upper";

/** Batch size limit (legacy UI: 1–100). */
export const MAX_BATCH = 100;

// v7 monotonicity state (RFC 9562 §6.2 method 1: 12-bit counter in rand_a).
let lastMs = -1;
let seq = 0;

/**
 * Next (timestamp, 12-bit counter) pair for v7. A new millisecond seeds the
 * counter randomly in the lower half (room to increment); within the same ms
 * (or if the clock goes backwards) the counter increments, and on overflow the
 * timestamp is advanced by 1 ms — so ids from one tab are strictly increasing.
 */
function nextV7Clock(now: number): { ms: number; counter: number } {
  if (now > lastMs) {
    lastMs = now;
    const r = new Uint16Array(1);
    crypto.getRandomValues(r);
    seq = r[0] & 0x7ff;
  } else {
    seq++;
    if (seq > 0xfff) {
      lastMs++;
      seq = 0;
    }
  }
  return { ms: lastMs, counter: seq };
}

/** Raw 16-byte UUID with version/variant bits already set. */
export function randomUuidBytes(version: UuidVersion, now: number = Date.now()): Uint8Array {
  const b = new Uint8Array(16);
  if (version === "v7") {
    const { ms, counter } = nextV7Clock(now);
    const view = new DataView(b.buffer);
    view.setUint32(0, Math.floor(ms / 0x10000)); // high 32 bits of 48-bit ms timestamp
    view.setUint16(4, ms % 0x10000); // low 16 bits
    crypto.getRandomValues(b.subarray(8));
    b[6] = 0x70 | (counter >> 8); // version 7 + counter high nibble
    b[7] = counter & 0xff;
  } else {
    crypto.getRandomValues(b);
    b[6] = (b[6] & 0x0f) | 0x40; // version 4
  }
  b[8] = (b[8] & 0x3f) | 0x80; // variant 10xx
  return b;
}

/** Canonical (any case) hyphenated UUID with RFC 9562 variant and version 1–8. */
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Accept the generator's four notations, plus the RFC nil and max UUIDs. */
export function canonicalUuid(input: string): string | null {
  let value = input.trim().toLowerCase();
  if (value.startsWith("urn:uuid:")) value = value.slice(9);
  else if (value.startsWith("{") && value.endsWith("}")) value = value.slice(1, -1);
  else if (/^[0-9a-f]{32}$/.test(value)) {
    value = `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}-${value.slice(16, 20)}-${value.slice(20)}`;
  }
  return UUID_RE.test(value) || value === "00000000-0000-0000-0000-000000000000"
    || value === "ffffffff-ffff-ffff-ffff-ffffffffffff" ? value : null;
}

/** Unix-ms timestamp embedded in a v7 UUID (any supported format), or null. */
export function v7Timestamp(uuid: string): number | null {
  const hex = uuid.replace(/^urn:uuid:|[{}-]/gi, "");
  if (!/^[0-9a-f]{32}$/i.test(hex) || hex[12] !== "7") return null;
  return parseInt(hex.slice(0, 12), 16);
}

/** Format raw bytes as a canonical hyphenated hex string. */
function toHyphenated(b: Uint8Array): string {
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0"));
  return `${h[0]}${h[1]}${h[2]}${h[3]}-${h[4]}${h[5]}-${h[6]}${h[7]}-${h[8]}${h[9]}-${h[10]}${h[11]}${h[12]}${h[13]}${h[14]}${h[15]}`;
}

/**
 * One formatted UUID. Case applies to the hex digits only: the URN prefix stays
 * the canonical lower-case `urn:uuid:` (RFC 9562 §4) even in UPPERCASE mode.
 */
export function generateUuid(version: UuidVersion, format: UuidFormat, casing: UuidCase): string {
  const hex = toHyphenated(randomUuidBytes(version));
  const raw = casing === "upper" ? hex.toUpperCase() : hex;
  switch (format) {
    case "plain":
      return raw.replaceAll("-", "");
    case "braces":
      return `{${raw}}`;
    case "urn":
      return `urn:uuid:${raw}`;
    default:
      return raw;
  }
}

export function generateBatch(version: UuidVersion, format: UuidFormat, casing: UuidCase, count: number): string[] {
  const n = clampCount(count);
  return Array.from({ length: n }, () => generateUuid(version, format, casing));
}

/** Clamp a batch size to 1..MAX_BATCH. A non-finite count becomes 1. */
export function clampCount(count: number): number {
  return Number.isFinite(count) ? Math.max(1, Math.min(MAX_BATCH, Math.floor(count))) : 1;
}

/**
 * Identifier kind on the UUID page. ULID and NanoID stay on this page so the
 * slug, route and saved links do not change.
 */
export type IdKind = "uuid" | "ulid" | "nanoid";

/** Crockford Base32 (no I, L, O, U). Canonical ULID output is upper case. */
export const ULID_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const ULID_RE = /^[0-9A-HJKMNP-TV-Z]{26}$/;

/** URL-safe NanoID alphabet. Length 64, so a byte masked with 63 has no modulo bias. */
export const NANO_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-";
export const NANO_LENGTH_DEFAULT = 21;
export const NANO_LENGTH_MIN = 1;
export const NANO_LENGTH_MAX = 64;

// ULID monotonicity is separate from the v7 counter (80-bit random, not 12-bit).
let ulidLastMs = -1n;
let ulidRand = 0n;

function random80(): bigint {
  const bytes = new Uint8Array(10);
  crypto.getRandomValues(bytes);
  let value = 0n;
  for (const byte of bytes) value = (value << 8n) | BigInt(byte);
  return value;
}

/**
 * Next ULID clock pair. Within the same millisecond (or when the clock moves
 * backwards) the 80-bit random part increments. Overflow advances the
 * millisecond and wraps the random part to zero, so one tab stays sortable.
 */
function nextUlidClock(now: number): { ms: bigint; rand: bigint } {
  const ms = BigInt(now);
  if (ms > ulidLastMs) {
    ulidLastMs = ms;
    ulidRand = random80();
  } else {
    ulidRand = (ulidRand + 1n) & ((1n << 80n) - 1n);
    if (ulidRand === 0n) ulidLastMs += 1n;
  }
  return { ms: ulidLastMs, rand: ulidRand };
}

/**
 * Encode a 48-bit millisecond and an 80-bit random into 26 Crockford characters.
 * The 128-bit value is written into 130 bits (26 × 5), so the top two bits stay 0.
 */
export function encodeUlid(ms: bigint, rand: bigint): string {
  const time = ms & ((1n << 48n) - 1n);
  const noise = rand & ((1n << 80n) - 1n);
  const value = (time << 80n) | noise;
  let out = "";
  for (let shift = 125; shift >= 0; shift -= 5) {
    out += ULID_ALPHABET[Number((value >> BigInt(shift)) & 31n)];
  }
  return out;
}

/** One ULID. `lower` is the same id with Crockford letters lower-cased. */
export function generateUlid(casing: UuidCase = "upper", now: number = Date.now()): string {
  const { ms, rand } = nextUlidClock(now);
  const id = encodeUlid(ms, rand);
  return casing === "lower" ? id.toLowerCase() : id;
}

/** Unix-ms timestamp from the first 10 Crockford characters, or null. */
export function ulidTimestamp(id: string): number | null {
  const text = id.toUpperCase();
  if (!ULID_RE.test(text)) return null;
  let ms = 0n;
  for (let i = 0; i < 10; i++) {
    const digit = ULID_ALPHABET.indexOf(text[i] ?? "");
    if (digit < 0) return null;
    ms = (ms << 5n) | BigInt(digit);
  }
  return Number(ms & ((1n << 48n) - 1n));
}

/** Clamp a NanoID length to 1..64. A non-finite length becomes the default 21. */
export function clampNanoLength(length: number): number {
  if (!Number.isFinite(length)) return NANO_LENGTH_DEFAULT;
  return Math.max(NANO_LENGTH_MIN, Math.min(NANO_LENGTH_MAX, Math.floor(length)));
}

/** One NanoID. The 64-character alphabet makes `byte & 63` uniform. */
export function generateNanoid(length: number = NANO_LENGTH_DEFAULT): string {
  const n = clampNanoLength(length);
  const bytes = new Uint8Array(n);
  crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < n; i++) out += NANO_ALPHABET[(bytes[i] ?? 0) & 63];
  return out;
}

export interface GenerateIdsOptions {
  kind: IdKind;
  version?: UuidVersion;
  format?: UuidFormat;
  casing?: UuidCase;
  count?: number;
  /** NanoID length before clamping. Ignored for UUID and ULID. */
  nanoLength?: number;
}

/**
 * Batch for the UUID page. `generateBatch` stays UUID-only so existing callers
 * keep their meaning; this picks ULID or NanoID when the kind says so.
 */
export function generateIds(options: GenerateIdsOptions): string[] {
  const n = clampCount(options.count ?? 1);
  const casing = options.casing === "upper" ? "upper" : "lower";
  if (options.kind === "ulid") return Array.from({ length: n }, () => generateUlid(casing));
  if (options.kind === "nanoid") return Array.from({ length: n }, () => generateNanoid(options.nanoLength ?? NANO_LENGTH_DEFAULT));
  return generateBatch(options.version ?? "v4", options.format ?? "hyphenated", casing, n);
}
