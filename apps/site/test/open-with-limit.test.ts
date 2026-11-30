import { test } from "node:test";
import assert from "node:assert/strict";
import { OPEN_WITH_LIMIT, openWithVisibleCount, toolsForFiles } from "../src/desktop/file-routes.ts";

test("the Open with menu keeps exactly 8 tools and leaves one more off", () => {
  assert.equal(OPEN_WITH_LIMIT, 8);
  assert.equal(openWithVisibleCount(8), 8);
  assert.equal(openWithVisibleCount(9), 8);
  assert.equal(openWithVisibleCount(0), 0);
  assert.equal(openWithVisibleCount(3.5), 3.5);
  assert.equal(openWithVisibleCount(-1), -1);

  const slugs = new Set([
    "image-batch", "image-compressor", "image-converter", "image-resizer", "qr-scanner",
    "hash-calculator", "file-signature", "hex-viewer", "aead-file", "base64-encoder",
  ]);
  const tools = toolsForFiles([{ name: "a.png", type: "image/png" }], slugs);
  const shown = tools.slice(0, openWithVisibleCount(tools.length));
  assert.equal(tools.length, 10);
  assert.equal(shown.length, 8);
  assert.equal(shown[7], tools[7]);
  assert.equal(shown.includes(tools[8]!), false);
  assert.equal(toolsForFiles([], slugs).length, 0);
});
