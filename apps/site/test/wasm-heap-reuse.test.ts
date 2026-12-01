/**
 * WASM linear memory grows to a high-water mark and does not shrink.
 * A leak is a later same-size call that grows it again. Hash, gzip, and
 * Base64 copy each input into the module and must reuse that space.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const GENERATED = fileURLToPath(new URL("../src/generated/wasm/", import.meta.url));
const CHUNK = 64 * 1024;
const REPEATS = 4;

interface WasmExports {
  memory: { buffer: ArrayBuffer };
}

interface Loaded {
  mod: Record<string, unknown>;
  wasm: WasmExports;
}

async function loadDomain(domain: string, moduleFile: string): Promise<Loaded | null> {
  const dir = path.join(GENERATED, domain);
  const wasmName = existsSync(dir) ? readdirSync(dir).find((name) => name.endsWith("_bg.wasm")) : undefined;
  if (!wasmName || !existsSync(path.join(dir, moduleFile))) return null;
  const mod = await import(pathToFileURL(path.join(dir, moduleFile)).href) as { default: (options: { module_or_path: Uint8Array }) => Promise<WasmExports> };
  const bytes = readFileSync(path.join(dir, wasmName));
  const wasm = await mod.default({ module_or_path: bytes });
  return { mod, wasm };
}

/** Sizes after the first call. The first call may grow the module; the rest must match. */
function assertSettled(samples: number[], label: string): void {
  assert.equal(samples.length, REPEATS);
  const settled = samples[1];
  assert.ok(settled > 0, label);
  for (const size of samples.slice(1)) {
    assert.equal(size, settled, `${label} heap grew from ${settled} to ${size}`);
  }
}

test("repeated hash, gzip, and base64 reuse the wasm heap", async (t) => {
  const hash = await loadDomain("hash", "hash.js");
  const compression = await loadDomain("compression", "compression.js");
  const encoding = await loadDomain("encoding", "encoding.js");
  if (!hash || !compression || !encoding) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const chunk = new Uint8Array(CHUNK);
  chunk.fill(7);

  const Hasher = hash.mod.Hasher as new (algorithm: string) => { update(chunk: Uint8Array): void; finalize(): string; free(): void };
  const hashSamples: number[] = [];
  for (let n = 0; n < REPEATS; n++) {
    const hasher = new Hasher("sha256");
    hasher.update(chunk);
    const hex = hasher.finalize();
    assert.equal(hex.length, 64);
    hashSamples.push(hash.wasm.memory.buffer.byteLength);
  }
  assertSettled(hashSamples, "sha256");

  const Encoder = compression.mod.Encoder as new (codec: string, level: number, size: number, name: string | null) => { push(chunk: Uint8Array): Uint8Array; finish(): Uint8Array; free(): void };
  const gzipSamples: number[] = [];
  for (let n = 0; n < REPEATS; n++) {
    const encoder = new Encoder("gzip", 6, chunk.length, null);
    const pushed = encoder.push(chunk);
    const tail = encoder.finish();
    encoder.free();
    assert.ok(pushed.length + tail.length > 0);
    gzipSamples.push(compression.wasm.memory.buffer.byteLength);
  }
  assertSettled(gzipSamples, "gzip");

  const base64Encode = encoding.mod.base64_encode as (bytes: Uint8Array, alphabet: string, padding: string, lineWrap: number) => string;
  const base64Samples: number[] = [];
  for (let n = 0; n < REPEATS; n++) {
    const text = base64Encode(chunk, "standard", "required", 0);
    assert.ok(text.startsWith("BwcH"));
    base64Samples.push(encoding.wasm.memory.buffer.byteLength);
  }
  assertSettled(base64Samples, "base64");
});

test("free after finalize throws, so only an unfinished hasher is released", async (t) => {
  const hash = await loadDomain("hash", "hash.js");
  if (!hash) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const Hasher = hash.mod.Hasher as new (algorithm: string) => { finalize(): string; free(): void };
  const done = new Hasher("sha256");
  done.finalize();
  assert.throws(() => done.free(), /null pointer/);
  const live = new Hasher("sha256");
  live.free();
  assert.throws(() => live.free(), /null pointer/);
});
