import { test } from "node:test";
import assert from "node:assert/strict";
import { CSV_TABLE_CELL_CHARS, csvTableCellPreview } from "../src/tools/csv-explorer.ts";

test("a CSV table cell of exactly 512 characters stays whole and one more is cut", () => {
  assert.equal(CSV_TABLE_CELL_CHARS, 512);
  const snowman = `${"a".repeat(511)}☃`;
  assert.equal(csvTableCellPreview(snowman), snowman);
  assert.equal(csvTableCellPreview(`${snowman}b`), `${snowman}…`);
  const emoji = `${"a".repeat(511)}😀`;
  assert.equal(csvTableCellPreview(emoji), `${"a".repeat(511)}…`);
  assert.equal(csvTableCellPreview(""), "");
});
