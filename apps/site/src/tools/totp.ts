/**
 * TOTP (RFC 6238) and HOTP (RFC 4226) from a Base32 secret.
 * HMAC runs in Web Crypto, including SHA-1, which the cryptography WASM
 * crate does not export. The secret stays with the caller; this module
 * does not read or write localStorage.
 */

export type TotpHash = "SHA-1" | "SHA-256" | "SHA-512";

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

/** RFC 4648 Base32. Spaces and padding are ignored. 0 and 1 are rejected, not mapped to O or I. */
export function decodeBase32(input: string): Uint8Array {
  const cleaned = input.replace(/[\s=]/g, "").toUpperCase();
  if (!cleaned) throw new Error("empty");
  const out: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const char of cleaned) {
    const value = BASE32.indexOf(char);
    if (value < 0) throw new Error("base32");
    buffer = (buffer << 5) | value;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      out.push((buffer >> bits) & 0xff);
    }
  }
  return Uint8Array.from(out);
}

/** Eight-byte big-endian HOTP counter. */
export function counterBytes(counter: bigint): Uint8Array {
  const out = new Uint8Array(8);
  let value = counter;
  for (let i = 7; i >= 0; i--) {
    out[i] = Number(value & 0xffn);
    value >>= 8n;
  }
  return out;
}

/** Moving-factor counter for a Unix time. `step` is the period in seconds. */
export function totpCounter(unixSeconds: number, step: number): bigint {
  if (!Number.isFinite(unixSeconds) || !Number.isFinite(step) || step <= 0) throw new Error("step");
  return BigInt(Math.floor(unixSeconds / step));
}

/**
 * Seconds left in the current window. On an exact boundary the new code
 * has just started, so the full period remains.
 */
export function totpRemaining(unixSeconds: number, step: number): number {
  if (!Number.isFinite(step) || step <= 0) throw new Error("step");
  const rest = unixSeconds % step;
  return rest === 0 ? step : step - rest;
}

function assertDigits(digits: number): void {
  if (digits !== 6 && digits !== 7 && digits !== 8) throw new Error("digits");
}

/** Dynamic truncation (RFC 4226) of an HMAC, zero-padded to `digits`. */
export function truncateHotp(mac: Uint8Array, digits: number): string {
  assertDigits(digits);
  const offset = mac[mac.length - 1] & 0x0f;
  const bin =
    ((mac[offset] & 0x7f) << 24) |
    (mac[offset + 1] << 16) |
    (mac[offset + 2] << 8) |
    mac[offset + 3];
  return String(bin % 10 ** digits).padStart(digits, "0");
}

/** A fresh ArrayBuffer view. Web Crypto rejects a SharedArrayBuffer-backed Uint8Array. */
function cryptoBytes(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy;
}

/** HOTP over an 8-byte counter. `secret` is the raw key, not Base32 text. */
export async function hotpCode(secret: Uint8Array, counter: bigint, digits: number, hash: TotpHash): Promise<string> {
  assertDigits(digits);
  const key = await crypto.subtle.importKey("raw", cryptoBytes(secret), { name: "HMAC", hash }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, cryptoBytes(counterBytes(counter))));
  return truncateHotp(mac, digits);
}

/** TOTP at a fixed Unix time. The UI calls this once a second; that tick is not an analytics event. */
export async function totpAt(
  secret: Uint8Array,
  unixSeconds: number,
  step: number,
  digits: number,
  hash: TotpHash,
): Promise<string> {
  return hotpCode(secret, totpCounter(unixSeconds, step), digits, hash);
}
