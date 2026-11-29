import { test } from "node:test";
import assert from "node:assert/strict";
import { PARQUET_GROUP_PREVIEW_CHARS, parquetGroupCellPreview } from "../src/tools/parquet-explorer.ts";

test("a parquet group cell of exactly 512 characters is shown and one more is cut", () => {
  assert.equal(PARQUET_GROUP_PREVIEW_CHARS, 512);
  const whole = `${"a".repeat(PARQUET_GROUP_PREVIEW_CHARS - 1)}☃`;
  assert.equal(whole.length, PARQUET_GROUP_PREVIEW_CHARS);
  const shown = parquetGroupCellPreview(whole);
  assert.equal(shown.length, PARQUET_GROUP_PREVIEW_CHARS);
  assert.equal(shown.endsWith("☃"), true);
  assert.equal(shown.includes("…"), false);

  const over = `${"a".repeat(PARQUET_GROUP_PREVIEW_CHARS)}b`;
  const cut = parquetGroupCellPreview(over);
  assert.equal(cut.length, PARQUET_GROUP_PREVIEW_CHARS + 1);
  assert.equal(cut.endsWith("…"), true);
  assert.equal(cut.includes("b"), false);

  const split = `${"a".repeat(PARQUET_GROUP_PREVIEW_CHARS - 1)}😀`;
  assert.equal(split.length, PARQUET_GROUP_PREVIEW_CHARS + 1);
  const torn = parquetGroupCellPreview(split);
  assert.equal(torn.includes("\uD83D"), true);
  assert.equal(torn.includes("\uDE00"), false);
  assert.equal(torn.endsWith("…"), true);

  assert.equal(parquetGroupCellPreview(""), "");
});
