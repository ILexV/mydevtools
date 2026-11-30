import assert from "node:assert/strict";
import test from "node:test";
import { ZIP_ENTRY_COUNT_SENTINEL, zipClassicEntryCount, zipEnd } from "../src/tools/archive-format.ts";

function storedCount(bytes: Uint8Array): number {
  const at = bytes.length - 22;
  return bytes[at + 10] | (bytes[at + 11] << 8);
}

test("a classic ZIP entry count of exactly 65535 stays and one more is clamped", () => {
  assert.equal(zipClassicEntryCount(ZIP_ENTRY_COUNT_SENTINEL), ZIP_ENTRY_COUNT_SENTINEL);
  assert.equal(zipClassicEntryCount(ZIP_ENTRY_COUNT_SENTINEL + 1), ZIP_ENTRY_COUNT_SENTINEL);
  assert.equal(zipClassicEntryCount(ZIP_ENTRY_COUNT_SENTINEL - 1), ZIP_ENTRY_COUNT_SENTINEL - 1);
  assert.equal(zipClassicEntryCount(ZIP_ENTRY_COUNT_SENTINEL - 0.5), ZIP_ENTRY_COUNT_SENTINEL - 0.5);
  assert.equal(zipClassicEntryCount(ZIP_ENTRY_COUNT_SENTINEL + 0.5), ZIP_ENTRY_COUNT_SENTINEL);
  assert.equal(zipClassicEntryCount(0), 0);
  assert.equal(zipClassicEntryCount(-1), -1);

  assert.equal(storedCount(zipEnd(ZIP_ENTRY_COUNT_SENTINEL, 0, 0)), ZIP_ENTRY_COUNT_SENTINEL);
  assert.equal(storedCount(zipEnd(ZIP_ENTRY_COUNT_SENTINEL + 1, 0, 0)), ZIP_ENTRY_COUNT_SENTINEL);
  assert.equal(storedCount(zipEnd(ZIP_ENTRY_COUNT_SENTINEL - 1, 0, 0)), ZIP_ENTRY_COUNT_SENTINEL - 1);
});
