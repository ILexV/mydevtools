import { test } from "node:test";
import assert from "node:assert/strict";
import { PARQUET_GROUP_PAGE_ROWS, clampParquetGroupPageRows } from "../src/tools/parquet-explorer.ts";

test("a parquet group page keeps exactly 500 rows and clamps one more", () => {
  assert.equal(PARQUET_GROUP_PAGE_ROWS, 500);
  assert.equal(clampParquetGroupPageRows(500), 500);
  assert.equal(clampParquetGroupPageRows(501), 500);
  assert.equal(clampParquetGroupPageRows(10.9), 10.9);
  assert.equal(clampParquetGroupPageRows(0), 0);
  assert.equal(clampParquetGroupPageRows(-1), -1);
});
