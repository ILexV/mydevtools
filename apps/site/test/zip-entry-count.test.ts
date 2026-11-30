import assert from "node:assert/strict";
import test from "node:test";
import { ZIP_ENTRY_COUNT_SENTINEL, zipEnd, zipEntryCountOverflows } from "../src/tools/archive-format.ts";

test("a ZIP of exactly 65535 entries needs a ZIP64 end record and one less stays classic", () => {
  assert.equal(ZIP_ENTRY_COUNT_SENTINEL, 0xffff);
  assert.equal(zipEntryCountOverflows(ZIP_ENTRY_COUNT_SENTINEL), true);
  assert.equal(zipEntryCountOverflows(ZIP_ENTRY_COUNT_SENTINEL - 1), false);
  assert.equal(zipEntryCountOverflows(ZIP_ENTRY_COUNT_SENTINEL - 0.5), false);
  assert.equal(zipEntryCountOverflows(ZIP_ENTRY_COUNT_SENTINEL + 0.5), true);
  assert.equal(zipEntryCountOverflows(0), false);
  assert.equal(zipEntryCountOverflows(-1), false);

  assert.equal(zipEnd(ZIP_ENTRY_COUNT_SENTINEL, 0, 0).length, 98);
  assert.equal(zipEnd(ZIP_ENTRY_COUNT_SENTINEL - 1, 0, 0).length, 22);
});
