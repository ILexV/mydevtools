import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { COLD_HASH_LOOPBACK_MS, WASM_MODULE_BYTES } from "../scripts/wasm-size-budget.mjs";

test("built wasm payloads stay under the release size ceilings", (t) => {
  assert.equal(COLD_HASH_LOOPBACK_MS, 500);
  const root = fileURLToPath(new URL("../src/generated/wasm/", import.meta.url));
  if (!existsSync(root)) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const domains = readdirSync(root).filter((name) => statSync(path.join(root, name)).isDirectory());
  assert.deepEqual(domains.sort(), Object.keys(WASM_MODULE_BYTES).sort());
  for (const domain of domains) {
    const wasm = readdirSync(path.join(root, domain)).find((name) => name.endsWith("_bg.wasm"));
    assert.ok(wasm, domain);
    const bytes = statSync(path.join(root, domain, wasm)).size;
    const ceiling = WASM_MODULE_BYTES[domain as keyof typeof WASM_MODULE_BYTES];
    assert.ok(bytes > 0 && bytes <= ceiling, `${domain} is ${bytes} bytes, ceiling ${ceiling}`);
  }
});
