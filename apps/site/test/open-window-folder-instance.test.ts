import { test } from "node:test";
import assert from "node:assert/strict";
import { OPEN_WINDOW_INSTANCE_MIN, openWindowKindInstance, parseLayout } from "../src/desktop/persistence.ts";

test("a folder window stores instance 1 even when a larger instance was saved", () => {
  assert.equal(openWindowKindInstance("folder", 9), OPEN_WINDOW_INSTANCE_MIN);
  assert.equal(openWindowKindInstance("folder", 1), 1);
  assert.equal(openWindowKindInstance("tool", 9), 9);

  const slugs = new Set(["hash-calculator"]);
  const categories = new Set(["encoding"]);
  const folder = parseLayout(JSON.stringify({
    v: 1,
    windows: [{
      id: "f",
      kind: "folder",
      slug: "encoding",
      instance: 9,
      bounds: { x: 0, y: 0, width: 1, height: 1 },
      mode: "normal",
      z: 1,
    }],
  }), slugs, categories);
  assert.equal(folder?.windows.length, 1);
  assert.equal(folder?.windows[0]?.instance, 1);
});
