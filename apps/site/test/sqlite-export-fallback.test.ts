import assert from "node:assert/strict";
import test from "node:test";
import { fallbackExportTooLarge } from "../src/scripts/stream-save.ts";
import { SQLITE_EXPORT_FALLBACK_BYTES } from "../src/tools/sqlite-explorer-engine.ts";

test("a SQLite export whose bytes sum to exactly 256 MiB is kept and one extra byte is refused", () => {
  const cap = SQLITE_EXPORT_FALLBACK_BYTES;
  assert.equal(cap, 256 * 1024 * 1024);
  assert.equal(fallbackExportTooLarge(0, cap, cap), false);
  assert.equal(fallbackExportTooLarge(cap - 1, 1, cap), false);
  assert.equal(fallbackExportTooLarge(cap, 1, cap), true);
});
