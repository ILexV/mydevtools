import assert from "node:assert/strict";
import test from "node:test";
import {
  EXPLORER_MAX_TRACK_HEIGHT,
  EXPLORER_ROW_HEIGHT,
  explorerTrackHeight,
  explorerWindow,
} from "../src/scripts/explorer-window.ts";

test("a virtual-table track of exactly 8000000 px stays and one more row stays clamped", () => {
  const rowsAtCap = EXPLORER_MAX_TRACK_HEIGHT / EXPLORER_ROW_HEIGHT;
  assert.equal(rowsAtCap, 200_000);
  assert.equal(explorerTrackHeight(rowsAtCap), EXPLORER_MAX_TRACK_HEIGHT);
  assert.equal(explorerTrackHeight(rowsAtCap + 1), EXPLORER_MAX_TRACK_HEIGHT);
  assert.equal(explorerTrackHeight(rowsAtCap - 1), (rowsAtCap - 1) * EXPLORER_ROW_HEIGHT);
  assert.equal(explorerTrackHeight(rowsAtCap - 0.5), (rowsAtCap - 0.5) * EXPLORER_ROW_HEIGHT);
  assert.equal(explorerTrackHeight(rowsAtCap + 0.5), EXPLORER_MAX_TRACK_HEIGHT);
  assert.equal(explorerTrackHeight(0), 0);
  assert.equal(explorerTrackHeight(-1), -EXPLORER_ROW_HEIGHT);

  assert.equal(explorerWindow(rowsAtCap, 400, 0).trackHeight, EXPLORER_MAX_TRACK_HEIGHT);
  assert.equal(explorerWindow(rowsAtCap + 1, 400, 0).trackHeight, EXPLORER_MAX_TRACK_HEIGHT);
  assert.equal(explorerWindow(rowsAtCap - 1, 400, 0).trackHeight, (rowsAtCap - 1) * EXPLORER_ROW_HEIGHT);
});
