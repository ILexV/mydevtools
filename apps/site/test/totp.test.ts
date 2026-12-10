/**
 * RFC 6238 appendix B. The same counter is also checked against Node HMAC
 * so a Web Crypto mistake cannot agree with a copied expected string only.
 */
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import { decodeBase32, hotpCode, totpAt, totpRemaining, truncateHotp } from "../src/tools/totp.ts";

const SHA1 = "12345678901234567890";
const SHA256 = "12345678901234567890123456789012";
const SHA512 = "12345678901234567890".repeat(3) + "1234";

function nodeHotp(secret: string, counter: bigint, digits: number, alg: "sha1" | "sha256" | "sha512"): string {
  const counterBytes = Buffer.alloc(8);
  counterBytes.writeBigUInt64BE(counter);
  const mac = createHmac(alg, secret).update(counterBytes).digest();
  return truncateHotp(mac, digits);
}

test("Base32 secret matches the RFC 6238 seed and rejects 0 and 1", () => {
  assert.equal(new TextDecoder().decode(decodeBase32("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ")), SHA1);
  assert.equal(new TextDecoder().decode(decodeBase32("gez dgnb vgy3 tqoj qgez dgnb vgy3 tqoj q====")), SHA1);
  assert.throws(() => decodeBase32("GEZD0"), /base32/);
  assert.throws(() => decodeBase32("GEZD1"), /base32/);
  assert.throws(() => decodeBase32("   "), /empty/);
});

test("TOTP matches RFC 6238 appendix B and Node HMAC", async () => {
  const sha1 = [
    [59, "94287082"],
    [1111111109, "07081804"],
    [1111111111, "14050471"],
    [1234567890, "89005924"],
    [2000000000, "69279037"],
    [20000000000, "65353130"],
  ] as const;
  for (const [time, code] of sha1) {
    const secret = decodeBase32("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
    assert.equal(await totpAt(secret, time, 30, 8, "SHA-1"), code, String(time));
    assert.equal(nodeHotp(SHA1, BigInt(Math.floor(time / 30)), 8, "sha1"), code);
  }
  const sha256Secret = decodeBase32("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQGEZA");
  assert.equal(new TextDecoder().decode(sha256Secret), SHA256);
  assert.equal(await hotpCode(sha256Secret, 1n, 8, "SHA-256"), "46119246");
  assert.equal(nodeHotp(SHA256, 1n, 8, "sha256"), "46119246");
  assert.equal(await hotpCode(new TextEncoder().encode(SHA512), 1n, 8, "SHA-512"), "90693936");
  assert.equal(nodeHotp(SHA512, 1n, 8, "sha512"), "90693936");
});

test("TOTP remaining is a full period on an exact boundary", () => {
  assert.equal(totpRemaining(59, 30), 1);
  assert.equal(totpRemaining(30, 30), 30);
  assert.equal(totpRemaining(0, 30), 30);
});
