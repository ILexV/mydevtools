import { test } from "node:test";
import assert from "node:assert/strict";
import { DESK_CELL_MAX, deskCellOutOfRange, parsePrefs } from "../src/desktop/persistence.ts";

test("a shortcut cell at column 255 and row 255 is kept and one step outside is dropped", () => {
  assert.equal(DESK_CELL_MAX, 255);
  assert.equal(deskCellOutOfRange(0, 0), false);
  assert.equal(deskCellOutOfRange(255, 255), false);
  assert.equal(deskCellOutOfRange(256, 0), true);
  assert.equal(deskCellOutOfRange(0, 256), true);
  assert.equal(deskCellOutOfRange(-1, 0), true);
  assert.equal(deskCellOutOfRange(0, -1), true);
  assert.equal(deskCellOutOfRange(4.5, 0), false);

  const slugs = new Set(["hash-calculator"]);
  const categories = new Set(["encoding"]);
  const saved = (column: number, row: number) => parsePrefs(JSON.stringify({
    v: 1,
    catalogCategories: ["encoding"],
    shortcuts: ["tool:hash-calculator"],
    positions: { "tool:hash-calculator": { column, row } },
  }), slugs, categories)?.positions["tool:hash-calculator"];

  assert.deepEqual(saved(0, 0), { column: 0, row: 0 });
  assert.deepEqual(saved(255, 255), { column: 255, row: 255 });
  assert.equal(saved(256, 0), undefined);
  assert.equal(saved(0, 256), undefined);
  assert.equal(saved(-1, 255), undefined);
  assert.equal(saved(255, -1), undefined);
  assert.equal(saved(4.5, 0), undefined);
});
