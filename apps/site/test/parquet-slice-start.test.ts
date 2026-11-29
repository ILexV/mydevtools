import assert from "node:assert/strict";
import test from "node:test";
import { clampParquetSliceStart } from "../src/tools/parquet-explorer.ts";

test("a Parquet file slice keeps a positive fraction and raises a negative start to zero", () => {
  assert.equal(clampParquetSliceStart(0), 0);
  assert.equal(clampParquetSliceStart(-1), 0);
  assert.equal(clampParquetSliceStart(-1.9), 0);
  assert.equal(clampParquetSliceStart(10.9), 10.9);
  assert.equal(clampParquetSliceStart(500), 500);
  assert.equal(clampParquetSliceStart(1_000_000), 1_000_000);
});
