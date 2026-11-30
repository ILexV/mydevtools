import { test } from "node:test";
import assert from "node:assert/strict";
import { OPEN_WINDOW_INSTANCE_MIN, openWindowInstance, parseLayout } from "../src/desktop/persistence.ts";

test("a tool instance of exactly 1 stays and zero falls back to 1", () => {
  assert.equal(OPEN_WINDOW_INSTANCE_MIN, 1);
  assert.equal(openWindowInstance(1), 1);
  assert.equal(openWindowInstance(2), 2);
  assert.equal(openWindowInstance(0), 1);
  assert.equal(openWindowInstance(-1), 1);
  assert.equal(openWindowInstance(1.5), 1);
  assert.equal(openWindowInstance(undefined), 1);

  const slugs = new Set(["hash-calculator"]);
  const categories = new Set(["encoding"]);
  const opened = (instance?: number) => parseLayout(JSON.stringify({
    v: 1,
    windows: [{
      id: "a",
      kind: "tool",
      slug: "hash-calculator",
      bounds: { x: 0, y: 0, width: 1, height: 1 },
      mode: "normal",
      z: 1,
      ...(instance === undefined ? {} : { instance }),
    }],
  }), slugs, categories)?.windows[0]?.instance;

  assert.equal(opened(1), 1);
  assert.equal(opened(2), 2);
  assert.equal(opened(0), 1);
  assert.equal(opened(-1), 1);
  assert.equal(opened(1.5), 1);
  assert.equal(opened(), 1);
});
