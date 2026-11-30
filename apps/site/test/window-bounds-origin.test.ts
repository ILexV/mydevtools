import { test } from "node:test";
import assert from "node:assert/strict";
import { WINDOW_BOUNDS_ORIGIN_MIN, parseWindowBounds, windowBoundsOriginNegative } from "../src/desktop/persistence.ts";

test("a remembered window origin of exactly 0 stays and a negative origin is left out", () => {
  assert.equal(WINDOW_BOUNDS_ORIGIN_MIN, 0);
  assert.equal(windowBoundsOriginNegative(0), false);
  assert.equal(windowBoundsOriginNegative(-0.001), true);
  assert.equal(windowBoundsOriginNegative(1), false);

  const slugs = new Set(["hash-calculator"]);
  const saved = (x: number, y: number) => parseWindowBounds(JSON.stringify({
    v: 1,
    bounds: { "hash-calculator": { x, y, width: 1, height: 1 } },
  }), slugs)["hash-calculator"];

  assert.deepEqual(saved(0, 0), { x: 0, y: 0, width: 1, height: 1 });
  assert.deepEqual(saved(0, 12), { x: 0, y: 12, width: 1, height: 1 });
  assert.deepEqual(saved(12, 0), { x: 12, y: 0, width: 1, height: 1 });
  assert.equal(saved(-0.001, 0), undefined);
  assert.equal(saved(0, -0.001), undefined);
});
