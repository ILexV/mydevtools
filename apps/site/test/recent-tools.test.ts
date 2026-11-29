import { test } from "node:test";
import assert from "node:assert/strict";
import { RECENT_CAP, recentToolsOverflow } from "../src/scripts/recent-tools.ts";

test("recent tools keep exactly 10 visits and drop one more", () => {
  assert.equal(RECENT_CAP, 10);
  assert.equal(recentToolsOverflow(10), false);
  assert.equal(recentToolsOverflow(11), true);
  assert.equal(recentToolsOverflow(0), false);
});
