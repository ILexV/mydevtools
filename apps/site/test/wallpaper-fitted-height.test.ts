import assert from "node:assert/strict";
import test from "node:test";
import { fittedSize } from "../src/desktop/wallpaper.ts";

test("a fitted wallpaper height of exactly 1 stays and a rounded height below 1 becomes 1", () => {
  assert.deepEqual(fittedSize(100, 1), { width: 100, height: 1 });
  assert.deepEqual(fittedSize(100, 0), { width: 100, height: 1 });
  assert.deepEqual(fittedSize(100, 0.4), { width: 100, height: 1 });
  assert.deepEqual(fittedSize(100, 1.5), { width: 100, height: 2 });
  assert.deepEqual(fittedSize(100, -1), { width: 100, height: 1 });
});
