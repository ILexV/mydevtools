/**
 * Check one password against a PHC string. Argon2id (32-byte tag) and
 * 32-byte PBKDF2-SHA512 go through the existing WASM KDFs. PBKDF2-SHA256
 * and any other SHA-512 length use Web Crypto, because the WASM SHA-512
 * helper always returns 32 bytes and would reject a longer hash as a
 * mismatch. No other passwords are tried. The password bytes are not returned.
 */
import { LocalToolError } from "./local-tool-error.ts";

export const PHC_MAX_CHARS = 4096;
export const PHC_MAX_PASSWORD_BYTES = 1024;
export const PHC_MAX_ARGON_KIB = 131_072;
export const PHC_MAX_ARGON_TIME = 16;
export const PHC_MAX_ARGON_LANES = 8;
export const PHC_MAX_PBKDF2 = 1_000_000;

export interface PhcDerivations {
  argon2id(
    password: Uint8Array,
    salt: Uint8Array,
    memKib: number,
    iterations: number,
    parallelism: number,
  ): Promise<Uint8Array>;
  /** First 32 bytes of PBKDF2-HMAC-SHA512, matching `kdf_pbkdf2_sha512`. */
  pbkdf2Sha51232(password: Uint8Array, salt: Uint8Array, iterations: number): Promise<Uint8Array>;
}

export interface PhcRecord {
  algorithm: "argon2id" | "pbkdf2-sha256" | "pbkdf2-sha512";
  salt: Uint8Array;
  hash: Uint8Array;
  memKib: number;
  iterations: number;
  parallelism: number;
}

/** Constant-time compare. Length is already public in the PHC string. */
export function sameBytes(left: Uint8Array, right: Uint8Array): boolean {
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i++) diff |= left[i] ^ right[i];
  return diff === 0;
}

/** PHC / passlib / URL-safe Base64. `.` is passlib's `+`. */
export function decodePhcBase64(text: string): Uint8Array {
  const cleaned = text.replace(/\s/g, "");
  if (!cleaned || /[^A-Za-z0-9+/=._-]/.test(cleaned)) throw new LocalToolError("syntax");
  let standard = cleaned.replace(/-/g, "+").replace(/_/g, "/").replace(/\./g, "+").replace(/=+$/, "");
  if (standard.length % 4 === 1) throw new LocalToolError("syntax");
  standard += "=".repeat((4 - (standard.length % 4)) % 4);
  let binary: string;
  try {
    binary = atob(standard);
  } catch {
    throw new LocalToolError("syntax");
  }
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

function integerParam(value: string | undefined): number | null {
  if (!value || !/^[1-9]\d*$/.test(value)) return null;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) return null;
  return parsed;
}

/**
 * Parse and reject a PHC string before any KDF runs. Unsupported algorithms
 * and a non-32-byte Argon2id tag throw here, so they are never reported as
 * a wrong password. Cost above the page caps throws `cost`.
 */
export function inspectPhc(phc: string): PhcRecord {
  const text = phc.trim();
  if (!text) throw new LocalToolError("syntax");
  if (text.length > PHC_MAX_CHARS) throw new LocalToolError("too-long");
  if (!text.startsWith("$") || /\s/.test(text)) throw new LocalToolError("syntax");
  const parts = text.split("$");
  if (parts.length < 4 || parts[0] !== "") throw new LocalToolError("syntax");
  const id = parts[1].toLowerCase();
  if (id === "argon2i" || id === "argon2d") throw new LocalToolError("unsupported");
  if (id !== "argon2id" && id !== "pbkdf2-sha256" && id !== "pbkdf2-sha512") throw new LocalToolError("unsupported");

  let version: number | undefined;
  const params = new Map<string, string>();
  let bare: number | undefined;
  const payload: string[] = [];
  for (const part of parts.slice(2)) {
    if (!part) throw new LocalToolError("syntax");
    if (/^v=\d+$/i.test(part)) {
      version = integerParam(part.slice(2)) ?? undefined;
      if (version === undefined) throw new LocalToolError("version");
      continue;
    }
    if (/^[A-Za-z]+=[^,]+(?:,[A-Za-z]+=[^,]+)*$/.test(part)) {
      for (const pair of part.split(",")) {
        const eq = pair.indexOf("=");
        params.set(pair.slice(0, eq).toLowerCase(), pair.slice(eq + 1));
      }
      continue;
    }
    if (/^[1-9]\d*$/.test(part) && bare === undefined && payload.length === 0) {
      bare = integerParam(part) ?? undefined;
      if (bare === undefined) throw new LocalToolError("syntax");
      continue;
    }
    payload.push(part);
  }
  if (payload.length !== 2) throw new LocalToolError("syntax");
  const salt = decodePhcBase64(payload[0]);
  const hash = decodePhcBase64(payload[1]);
  if (salt.length === 0 || hash.length === 0) throw new LocalToolError("syntax");

  if (id === "argon2id") {
    if (version !== undefined && version !== 19) throw new LocalToolError("version");
    const memKib = integerParam(params.get("m"));
    const iterations = integerParam(params.get("t"));
    const parallelism = integerParam(params.get("p"));
    if (memKib === null || iterations === null || parallelism === null) throw new LocalToolError("syntax");
    if (memKib > PHC_MAX_ARGON_KIB || iterations > PHC_MAX_ARGON_TIME || parallelism > PHC_MAX_ARGON_LANES) {
      throw new LocalToolError("cost");
    }
    if (salt.length < 8) throw new LocalToolError("salt");
    if (hash.length !== 32) throw new LocalToolError("argon2-length");
    return { algorithm: "argon2id", salt, hash, memKib, iterations, parallelism };
  }

  const iterations = bare ?? integerParam(params.get("i") ?? params.get("c") ?? params.get("rounds"));
  if (iterations === null) throw new LocalToolError("syntax");
  if (iterations > PHC_MAX_PBKDF2) throw new LocalToolError("cost");
  return { algorithm: id, salt, hash, memKib: 0, iterations, parallelism: 1 };
}

/** UTF-8 password bytes. Over the cap is refused before a KDF starts. */
export function passwordBytes(password: string): Uint8Array {
  const bytes = new TextEncoder().encode(password);
  if (bytes.length > PHC_MAX_PASSWORD_BYTES) throw new LocalToolError("password-too-long");
  return bytes;
}

/** A fresh ArrayBuffer view. Web Crypto rejects a SharedArrayBuffer-backed Uint8Array. */
function cryptoBytes(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy;
}

async function pbkdf2Bits(
  password: Uint8Array,
  salt: Uint8Array,
  iterations: number,
  hash: "SHA-256" | "SHA-512",
  length: number,
): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", cryptoBytes(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash, salt: cryptoBytes(salt), iterations },
    key,
    length * 8,
  );
  return new Uint8Array(bits);
}

/**
 * Derive the tag and compare it. `password` is encoded here and not retained
 * on the result. A match and a mismatch are both successful checks.
 */
export async function matchPhc(record: PhcRecord, password: string, derive: PhcDerivations): Promise<boolean> {
  const secret = passwordBytes(password);
  let tag: Uint8Array;
  if (record.algorithm === "argon2id") {
    tag = await derive.argon2id(secret, record.salt, record.memKib, record.iterations, record.parallelism);
    if (tag.length !== record.hash.length) throw new LocalToolError("argon2-length");
  } else if (record.algorithm === "pbkdf2-sha512" && record.hash.length === 32) {
    tag = await derive.pbkdf2Sha51232(secret, record.salt, record.iterations);
    if (tag.length !== 32) throw new Error("pbkdf2-sha512");
  } else {
    const hash = record.algorithm === "pbkdf2-sha256" ? "SHA-256" : "SHA-512";
    tag = await pbkdf2Bits(secret, record.salt, record.iterations, hash, record.hash.length);
  }
  return sameBytes(tag, record.hash);
}
