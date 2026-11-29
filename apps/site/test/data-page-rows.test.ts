import { test } from "node:test";
import assert from "node:assert/strict";
import { DATA_PAGE_ROWS, DATA_PAGE_ROWS_FALLBACK, clampDataPageRows } from "../src/tools/data-limits.ts";

test("a playground page keeps exactly 500 rows and clamps one more", () => {
  assert.equal(DATA_PAGE_ROWS, 500);
  assert.equal(DATA_PAGE_ROWS_FALLBACK, 100);
  assert.equal(clampDataPageRows(500), 500);
  assert.equal(clampDataPageRows(501), 500);
  assert.equal(clampDataPageRows(10.9), 10);
  assert.equal(clampDataPageRows(0), 1);
  assert.equal(clampDataPageRows(-1), 1);
  assert.equal(clampDataPageRows(Number.NaN), 100);
  assert.equal(clampDataPageRows(Number.POSITIVE_INFINITY), 100);
});
