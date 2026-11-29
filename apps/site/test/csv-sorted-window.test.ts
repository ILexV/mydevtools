import { test } from "node:test";
import assert from "node:assert/strict";
import { CSV_SORTED_WINDOW_BYTES, CSV_SORTED_WINDOW_ROWS, csvSortedWindowAcceptsRow, csvSortedWindowBytesFit } from "../src/tools/csv-explorer.ts";

test("a CSV sorted read window keeps exactly 65536 rows and leaves one more for the next window", () => {
  assert.equal(CSV_SORTED_WINDOW_ROWS, 65_536);
  assert.equal(csvSortedWindowAcceptsRow(65_535), true);
  assert.equal(csvSortedWindowAcceptsRow(65_536), false);
  assert.equal(csvSortedWindowAcceptsRow(0), true);
});

test("a CSV sorted read window keeps a byte sum of exactly 32 MiB and leaves one extra byte out", () => {
  const cap = CSV_SORTED_WINDOW_BYTES;
  assert.equal(cap, 32 * 1024 * 1024);
  assert.equal(csvSortedWindowBytesFit(cap, 0), true);
  assert.equal(csvSortedWindowBytesFit(cap - 1, 1), true);
  assert.equal(csvSortedWindowBytesFit(0, cap), true);
  assert.equal(csvSortedWindowBytesFit(cap, 1), false);
  assert.equal(csvSortedWindowBytesFit(0, 0), true);
});
