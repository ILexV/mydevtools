import { test } from "node:test";
import assert from "node:assert/strict";
import { BOUNDS_SIDE_MIN, boundsSideMissing, parsePrefs, parseWindowBounds } from "../src/desktop/persistence.ts";

test("a saved window side of exactly 0 is missing and a positive side stays", () => {
  assert.equal(BOUNDS_SIDE_MIN, 0);
  assert.equal(boundsSideMissing(0), true);
  assert.equal(boundsSideMissing(-1), true);
  assert.equal(boundsSideMissing(0.0001), false);
  assert.equal(boundsSideMissing(1), false);

  const slugs = new Set(["hash-calculator"]);
  const categories = new Set(["encoding"]);
  const layout = (id: string, width: number, height: number) => ({
    id,
    name: "Desk",
    windows: [{ slug: "hash-calculator", bounds: { x: 0, y: 0, width, height }, mode: "normal" }],
  });
  const prefs = parsePrefs(JSON.stringify({
    v: 1,
    catalogCategories: ["encoding"],
    shortcuts: [],
    workspaces: [layout("thin", 0.0001, 1), layout("flat", 1, 0), layout("gone", 0, 1), layout("back", -1, 1)],
  }), slugs, categories);
  assert.deepEqual(prefs?.workspaces.map((workspace) => workspace.id), ["thin"]);

  const pixels = (width: number, height: number) => parseWindowBounds(JSON.stringify({
    v: 1,
    bounds: { "hash-calculator": { x: 0, y: 0, width, height } },
  }), slugs)["hash-calculator"];
  assert.deepEqual(pixels(1, 1), { x: 0, y: 0, width: 1, height: 1 });
  assert.equal(pixels(0, 1), undefined);
  assert.equal(pixels(1, -1), undefined);
});
