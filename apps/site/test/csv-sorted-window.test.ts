import { test } from "node:test";
import assert from "node:assert/strict";
import { CSV_SORTED_WINDOW_ROWS, csvSortedWindowAcceptsRow } from "../src/tools/csv-explorer.ts";

test("a CSV sorted read window keeps exactly 65536 rows and leaves one more for the next window", () => {
  assert.equal(CSV_SORTED_WINDOW_ROWS, 65_536);
  assert.equal(csvSortedWindowAcceptsRow(65_535), true);
  assert.equal(csvSortedWindowAcceptsRow(65_536), false);
  assert.equal(csvSortedWindowAcceptsRow(0), true);
});
