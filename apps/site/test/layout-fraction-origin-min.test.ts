import { test } from "node:test";
import assert from "node:assert/strict";
import { LAYOUT_FRACTION_ORIGIN_MIN, layoutFractionOriginNegative, parsePrefs } from "../src/desktop/persistence.ts";

test("a saved window origin of exactly 0 stays and a negative origin is left out", () => {
  assert.equal(LAYOUT_FRACTION_ORIGIN_MIN, 0);
  assert.equal(layoutFractionOriginNegative(0), false);
  assert.equal(layoutFractionOriginNegative(-0.001), true);
  assert.equal(layoutFractionOriginNegative(1), false);

  const slugs = new Set(["hash-calculator"]);
  const categories = new Set(["encoding"]);
  const layout = (id: string, x: number, y: number) => ({
    id,
    name: "Desk",
    windows: [{ slug: "hash-calculator", bounds: { x, y, width: 1, height: 1 }, mode: "normal" }],
  });
  const prefs = parsePrefs(JSON.stringify({
    v: 1,
    catalogCategories: ["encoding"],
    shortcuts: [],
    workspaces: [layout("origin", 0, 0), layout("left", -0.001, 0), layout("above", 0, -0.001)],
  }), slugs, categories);
  assert.deepEqual(prefs?.workspaces.map((workspace) => workspace.id), ["origin"]);
  assert.deepEqual(prefs?.workspaces[0]?.windows[0]?.bounds, { x: 0, y: 0, width: 1, height: 1 });
});
