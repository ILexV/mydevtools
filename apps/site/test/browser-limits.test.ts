import { test } from "node:test";
import assert from "node:assert/strict";
import { getTool } from "../src/registry/tools.ts";
import { browserLimits } from "../src/lib/browser-limits.ts";

function limits(slug: string): string[] {
  const tool = getTool(slug);
  assert.ok(tool, slug);
  return browserLimits(tool);
}

test("browser limits name only the bounds that tool actually hits", () => {
  assert.deepEqual(limits("uuid-generator"), []);
  assert.deepEqual(limits("http-client"), ["cors"]);
  assert.deepEqual(limits("port-scanner"), ["cors"]);
  assert.deepEqual(limits("hash-calculator"), ["memory-chunked", "single-thread"]);
  assert.deepEqual(limits("csv-explorer"), ["memory-chunked", "single-thread", "filesystem-picker"]);
  assert.deepEqual(limits("sqlite-explorer"), ["memory-whole", "single-thread", "filesystem-picker"]);
  assert.deepEqual(limits("pdf-merger"), ["memory-whole", "single-thread", "filesystem-download"]);
  assert.deepEqual(limits("image-compressor"), ["memory-whole", "single-thread", "filesystem-download"]);
  assert.deepEqual(limits("aead-file"), ["memory-chunked", "single-thread", "filesystem-download"]);
  assert.deepEqual(limits("regex-tester"), ["single-thread"]);
  assert.deepEqual(limits("base58-encoder"), ["memory-whole", "single-thread"]);
});
