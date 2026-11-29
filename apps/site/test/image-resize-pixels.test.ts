import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_RESIZE_PIXELS, parseResizeDimensions, resizePixelsTooLarge } from "../src/tools/image-tools.ts";

test("a resize of exactly 64 mebipixels still fits and one extra pixel does not", () => {
  assert.equal(MAX_RESIZE_PIXELS, 64 * 1024 * 1024);
  assert.equal(8192 * 8192, MAX_RESIZE_PIXELS);
  assert.equal(resizePixelsTooLarge(MAX_RESIZE_PIXELS), false);
  assert.equal(resizePixelsTooLarge(MAX_RESIZE_PIXELS + 1), true);
  assert.equal(resizePixelsTooLarge(0), false);
  assert.deepEqual(parseResizeDimensions("8192", "8192"), { width: 8192, height: 8192 });
});
