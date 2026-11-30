import assert from "node:assert/strict";
import test from "node:test";
import {
  EXPLORER_MAX_TRACK_HEIGHT,
  EXPLORER_ROW_HEIGHT,
  explorerScrollTop,
  explorerTrackCompressed,
} from "../src/scripts/explorer-window.ts";

test("a virtual table of exactly 8000000 px stays linear and one more row compresses the scroll", () => {
  const rowsAtCap = EXPLORER_MAX_TRACK_HEIGHT / EXPLORER_ROW_HEIGHT;
  assert.equal(EXPLORER_MAX_TRACK_HEIGHT, 8_000_000);
  assert.equal(EXPLORER_ROW_HEIGHT, 40);
  assert.equal(rowsAtCap, 200_000);
  assert.equal(explorerTrackCompressed(rowsAtCap), false);
  assert.equal(explorerTrackCompressed(rowsAtCap + 1), true);
  assert.equal(explorerTrackCompressed(rowsAtCap - 0.5), false);
  assert.equal(explorerTrackCompressed(rowsAtCap + 0.5), true);
  assert.equal(explorerTrackCompressed(0), false);
  assert.equal(explorerTrackCompressed(-1), false);

  assert.equal(explorerScrollTop(rowsAtCap, 400, 1), EXPLORER_ROW_HEIGHT);
  const compressedTop = explorerScrollTop(rowsAtCap + 1, 400, 1);
  assert.ok(compressedTop < EXPLORER_ROW_HEIGHT);
  assert.notEqual(compressedTop, EXPLORER_ROW_HEIGHT);
});
