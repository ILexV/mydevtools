import { test } from "node:test";
import assert from "node:assert/strict";
import { CSV_SAMPLE_BYTES, csvSampleBytes } from "../src/tools/csv-explorer.ts";

test("a CSV format sample of exactly 256 KiB is read and one extra byte is left out", () => {
  assert.equal(CSV_SAMPLE_BYTES, 256 * 1024);
  assert.equal(csvSampleBytes(CSV_SAMPLE_BYTES), CSV_SAMPLE_BYTES);
  assert.equal(csvSampleBytes(CSV_SAMPLE_BYTES + 1), CSV_SAMPLE_BYTES);
  assert.equal(csvSampleBytes(0), 0);
  assert.equal(csvSampleBytes(10.9), 10.9);
  assert.equal(csvSampleBytes(-1), -1);
});
