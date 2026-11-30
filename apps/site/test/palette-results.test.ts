import { test } from "node:test";
import assert from "node:assert/strict";
import { PALETTE_MAX_RESULTS, paletteVisibleCount } from "../src/scripts/palette-results.ts";

test("a palette search keeps exactly 12 hits and leaves one more off the list", () => {
  assert.equal(PALETTE_MAX_RESULTS, 12);
  assert.equal(paletteVisibleCount(12), 12);
  assert.equal(paletteVisibleCount(13), 12);
  assert.equal(paletteVisibleCount(0), 0);
  assert.equal(paletteVisibleCount(4.5), 4.5);
  assert.equal(paletteVisibleCount(-1), -1);
});
