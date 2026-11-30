import { test } from "node:test";
import assert from "node:assert/strict";
import { DESK_UNDO_LIMIT, deskUndoOverflow } from "../src/desktop/shortcut-history.ts";

test("desk shortcut undo keeps exactly 20 snapshots and one more is too many", () => {
  assert.equal(DESK_UNDO_LIMIT, 20);
  assert.equal(deskUndoOverflow(20), false);
  assert.equal(deskUndoOverflow(21), true);
  assert.equal(deskUndoOverflow(20.5), true);
  assert.equal(deskUndoOverflow(0), false);
  assert.equal(deskUndoOverflow(4.5), false);
  assert.equal(deskUndoOverflow(-1), false);
});
