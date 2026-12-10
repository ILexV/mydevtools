/**
 * PHC verify: published PBKDF2 and Argon2id tags, Web Crypto against Node,
 * and the 32-byte SHA-512 path that must call the WASM-shaped helper.
 */
import assert from "node:assert/strict";
import { pbkdf2Sync } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { LocalToolError } from "../src/tools/local-tool-error.ts";
import { inspectPhc, matchPhc, passwordBytes, sameBytes, type PhcDerivations } from "../src/tools/phc.ts";

const PBKDF2_32 = "867f70cf1ade02cff3752599a3a53dc4af34c7a669815ae5d513554e1c8cf252";
const ARGON_P1 = "9dfeb910e80bad0311fee20f9c0e2b12c17987b4cac90c2ef54d5b3021c68bfe";

function b64(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("base64").replace(/=+$/, "");
}

function code(error: unknown): string {
  assert.ok(error instanceof LocalToolError);
  return error.code;
}

function derivations(impl: Partial<PhcDerivations> = {}): PhcDerivations {
  return {
    argon2id: impl.argon2id ?? (async () => {
      throw new Error("argon2");
    }),
    pbkdf2Sha51232: impl.pbkdf2Sha51232 ?? (async () => {
      throw new Error("pbkdf2");
    }),
  };
}

test("equal tags match and a different byte does not", () => {
  const tag = Buffer.from(PBKDF2_32, "hex");
  assert.equal(sameBytes(tag, Buffer.from(PBKDF2_32, "hex")), true);
  const other = Buffer.from(tag);
  other[0] ^= 1;
  assert.equal(sameBytes(tag, other), false);
  assert.equal(sameBytes(tag, tag.subarray(0, 16)), false);
});

test("PBKDF2-SHA512 at 32 bytes uses the injected helper and matches the published tag", async () => {
  const node = pbkdf2Sync("password", "salt", 1, 64, "sha512");
  assert.equal(node.subarray(0, 32).toString("hex"), PBKDF2_32);
  const subtle = await crypto.subtle.importKey("raw", new TextEncoder().encode("password"), "PBKDF2", false, ["deriveBits"]);
  const bits = new Uint8Array(await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-512", salt: new TextEncoder().encode("salt"), iterations: 1 },
    subtle,
    64 * 8,
  ));
  assert.equal(Buffer.from(bits.subarray(0, 32)).toString("hex"), PBKDF2_32);

  const phc = `$pbkdf2-sha512$i=1$${b64(new TextEncoder().encode("salt"))}$${b64(node.subarray(0, 32))}`;
  let called = false;
  const match = await matchPhc(inspectPhc(phc), "password", derivations({
    pbkdf2Sha51232: async (password, salt, iterations) => {
      called = true;
      assert.equal(iterations, 1);
      assert.equal(Buffer.from(password).toString(), "password");
      assert.equal(Buffer.from(salt).toString(), "salt");
      return node.subarray(0, 32);
    },
  }));
  assert.equal(called, true);
  assert.equal(match, true);
  const miss = await matchPhc(inspectPhc(phc), "nope", derivations({
    pbkdf2Sha51232: async (password, salt, iterations) => pbkdf2Sync(password, salt, iterations, 32, "sha512"),
  }));
  assert.equal(miss, false);
});

test("a longer PBKDF2-SHA512 tag is checked in full and does not use the 32-byte helper", async () => {
  const node = pbkdf2Sync("password", "salt", 2, 64, "sha512");
  const phc = `$pbkdf2-sha512$i=2$${b64(new TextEncoder().encode("salt"))}$${b64(node)}`;
  const match = await matchPhc(inspectPhc(phc), "password", derivations());
  assert.equal(match, true);
});

test("PBKDF2-SHA256 uses Web Crypto at the hash length", async () => {
  const node = pbkdf2Sync("password", "salt", 1, 32, "sha256");
  const phc = `$pbkdf2-sha256$29000$${b64(new TextEncoder().encode("salt"))}$${b64(pbkdf2Sync("password", "salt", 29000, 32, "sha256"))}`;
  assert.equal(await matchPhc(inspectPhc(phc), "password", derivations()), true);
  assert.equal(node.length, 32);
});

test("passlib dot Base64 and Argon2id caps", async () => {
  const salt = Uint8Array.from([0xfb, 0xff, 1, 2, 3, 4, 5, 6]);
  const hash = pbkdf2Sync("password", salt, 1, 32, "sha256");
  const phc = `$pbkdf2-sha256$i=1$${b64(salt).replaceAll("+", ".")}$${b64(hash).replaceAll("+", ".")}`;
  assert.equal(await matchPhc(inspectPhc(phc), "password", derivations()), true);

  const argon = `$argon2id$v=19$m=256,t=2,p=1$${b64(new TextEncoder().encode("somesalt"))}$${b64(Buffer.from(ARGON_P1, "hex"))}`;
  const record = inspectPhc(argon);
  assert.equal(record.algorithm, "argon2id");
  assert.equal(record.memKib, 256);
  assert.equal(record.iterations, 2);
  assert.equal(record.parallelism, 1);
  let used = false;
  assert.equal(await matchPhc(record, "password", derivations({
    argon2id: async () => {
      used = true;
      return Buffer.from(ARGON_P1, "hex");
    },
  })), true);
  assert.equal(used, true);
});

test("unsupported Argon2 and a non-32-byte tag are not a mismatch", () => {
  assert.equal(code(catchError(() => inspectPhc("$argon2i$v=19$m=256,t=2,p=1$c29tZXNhbHQ$aaaa"))), "unsupported");
  assert.equal(code(catchError(() => inspectPhc("$argon2d$v=19$m=256,t=2,p=1$c29tZXNhbHQ$aaaa"))), "unsupported");
  const long = `$argon2id$v=19$m=256,t=2,p=1$${b64(new TextEncoder().encode("somesalt"))}$${b64(new Uint8Array(64))}`;
  assert.equal(code(catchError(() => inspectPhc(long))), "argon2-length");
  assert.equal(code(catchError(() => inspectPhc("$argon2id$v=16$m=256,t=2,p=1$c29tZXNhbHRzb21lc2FsdA$aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"))), "version");
  assert.equal(code(catchError(() => inspectPhc(`$argon2id$v=19$m=${200_000},t=2,p=1$c29tZXNhbHQ$${b64(new Uint8Array(32))}`))), "cost");
  assert.equal(code(catchError(() => inspectPhc("$pbkdf2-sha256$i=1000001$c2FsdA$aaaa"))), "cost");
  assert.equal(code(catchError(() => passwordBytes("x".repeat(1025)))), "password-too-long");
  assert.equal(code(catchError(() => inspectPhc(""))), "syntax");
  assert.equal(code(catchError(() => inspectPhc(`$${ "x".repeat(5000) }`))), "too-long");
});

function catchError(run: () => unknown): unknown {
  try {
    run();
    return undefined;
  } catch (error) {
    return error;
  }
}

const wasmPath = new URL("../src/generated/wasm/cryptography/cryptography_bg.wasm", import.meta.url);
const skipWasm = !existsSync(wasmPath) && "cryptography WASM is not generated";

test("generated Argon2id and PBKDF2-SHA512 match the published tags", { skip: skipWasm }, async () => {
  const mod = await import(new URL("../src/generated/wasm/cryptography/cryptography.js", import.meta.url).href);
  await mod.default({ module_or_path: readFileSync(wasmPath) });
  const password = new TextEncoder().encode("password");
  const argon = mod.kdf_argon2id(password, new TextEncoder().encode("somesalt"), 256, 2, 1);
  assert.equal(Buffer.from(argon).toString("hex"), ARGON_P1);
  const pbkdf2 = mod.kdf_pbkdf2_sha512(password, new TextEncoder().encode("salt"), 1);
  assert.equal(Buffer.from(pbkdf2).toString("hex"), PBKDF2_32);
});
