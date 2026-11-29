import { test } from "node:test";
import assert from "node:assert/strict";
import { CSV_SORTED_READ_GAP_BYTES, csvSortedReadGapSplits } from "../src/tools/csv-explorer.ts";

test("a sorted CSV read gap of exactly 256 KiB still joins and one extra byte splits", () => {
  assert.equal(CSV_SORTED_READ_GAP_BYTES, 256 * 1024);
  assert.equal(csvSortedReadGapSplits(CSV_SORTED_READ_GAP_BYTES), false);
  assert.equal(csvSortedReadGapSplits(CSV_SORTED_READ_GAP_BYTES + 1), true);
  assert.equal(csvSortedReadGapSplits(0), false);
  assert.equal(csvSortedReadGapSplits(-1), false);
});
