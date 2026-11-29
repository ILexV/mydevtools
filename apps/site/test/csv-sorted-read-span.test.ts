import { test } from "node:test";
import assert from "node:assert/strict";
import { CSV_SORTED_READ_MAX_BYTES, csvSortedReadSpanSplits } from "../src/tools/csv-explorer.ts";

test("a coalesced sorted CSV read of exactly 8 MiB still joins and one extra byte splits", () => {
  assert.equal(CSV_SORTED_READ_MAX_BYTES, 8 * 1024 * 1024);
  assert.equal(csvSortedReadSpanSplits(CSV_SORTED_READ_MAX_BYTES), false);
  assert.equal(csvSortedReadSpanSplits(CSV_SORTED_READ_MAX_BYTES + 1), true);
  assert.equal(csvSortedReadSpanSplits(0), false);
  assert.equal(csvSortedReadSpanSplits(-1), false);
});
