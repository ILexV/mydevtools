import { test } from "node:test";
import assert from "node:assert/strict";
import { ANY_FILE_SLUGS, OPEN_WITH_LIMIT, openWithVisibleCount, toolsForFiles } from "../src/desktop/file-routes.ts";
import { TOOLS } from "../src/registry/tools.ts";

test("the Open with menu keeps exactly 8 tools and leaves one more off", () => {
  assert.equal(OPEN_WITH_LIMIT, 8);
  assert.equal(openWithVisibleCount(8), 8);
  assert.equal(openWithVisibleCount(9), 8);
  assert.equal(openWithVisibleCount(0), 0);
  assert.equal(openWithVisibleCount(3.5), 3.5);
  assert.equal(openWithVisibleCount(-1), -1);
  assert.deepEqual(ANY_FILE_SLUGS.slice(0, 5), [
    "hash-calculator", "file-signature", "hex-viewer", "aead-file", "base64-encoder",
  ]);
  assert.deepEqual(ANY_FILE_SLUGS.slice(5), ["hex-encoder", "base32-encoder", "base58-encoder"]);

  const slugs = new Set(TOOLS.map((tool) => tool.slug));
  const tools = toolsForFiles([{ name: "a.png", type: "image/png" }], slugs);
  const shown = tools.slice(0, openWithVisibleCount(tools.length));
  assert.equal(tools.length, 14);
  assert.deepEqual(shown, [
    "image-batch", "image-compressor", "image-converter", "image-resizer", "image-metadata", "qr-scanner",
    "hash-calculator", "file-signature",
  ]);
  assert.deepEqual(tools.slice(-3), ["hex-encoder", "base32-encoder", "base58-encoder"]);
  assert.equal(toolsForFiles([], slugs).length, 0);

  const text = toolsForFiles([{ name: "notes.txt", type: "text/plain" }], slugs);
  const markdown = toolsForFiles([{ name: "README.md", type: "" }], slugs);
  assert.equal(text.slice(0, OPEN_WITH_LIMIT).includes("hex-encoder"), false);
  assert.equal(markdown.slice(0, OPEN_WITH_LIMIT).at(-1), "base64-encoder");
  assert.equal(markdown.slice(0, OPEN_WITH_LIMIT).includes("hex-encoder"), false);

  const binary = toolsForFiles([{ name: "notes.bin", type: "" }], slugs);
  assert.deepEqual(binary, [...ANY_FILE_SLUGS]);
});
