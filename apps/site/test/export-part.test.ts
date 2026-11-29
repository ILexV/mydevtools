import { test } from "node:test";
import assert from "node:assert/strict";
import { EXPORT_PART_CHARS, exportPartReady } from "../src/scripts/stream-save.ts";

test("a text export part of exactly 256 KiB is flushed and one character fewer stays pending", () => {
  assert.equal(EXPORT_PART_CHARS, 256 * 1024);
  assert.equal(exportPartReady(EXPORT_PART_CHARS), true);
  assert.equal(exportPartReady(EXPORT_PART_CHARS - 1), false);
  assert.equal(exportPartReady(EXPORT_PART_CHARS + 1), true);
  assert.equal(exportPartReady(0), false);
});
