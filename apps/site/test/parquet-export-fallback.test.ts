import assert from "node:assert/strict";
import test from "node:test";
import { fallbackExportTooLarge } from "../src/scripts/stream-save.ts";
import { PARQUET_MAX_EXPORT_BYTES } from "../src/tools/parquet-explorer.ts";

test("a streamed Parquet export whose bytes sum to exactly 512 MiB is kept and one extra byte is refused", () => {
  const cap = PARQUET_MAX_EXPORT_BYTES;
  assert.equal(cap, 512 * 1024 * 1024);
  assert.equal(fallbackExportTooLarge(0, cap, cap), false);
  assert.equal(fallbackExportTooLarge(cap - 1, 1, cap), false);
  assert.equal(fallbackExportTooLarge(cap, 1, cap), true);
});
