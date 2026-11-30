import { test } from "node:test";
import assert from "node:assert/strict";
import { LAYOUT_FRACTION_ORIGIN, layoutFractionOriginTooLarge, parsePrefs } from "../src/desktop/persistence.ts";

test("a saved window origin of exactly 1 stays and an origin of 1.001 is left out", () => {
  assert.equal(LAYOUT_FRACTION_ORIGIN, 1);
  assert.equal(layoutFractionOriginTooLarge(1), false);
  assert.equal(layoutFractionOriginTooLarge(1.001), true);
  assert.equal(layoutFractionOriginTooLarge(0), false);
  assert.equal(layoutFractionOriginTooLarge(-0.001), false);

  const slugs = new Set(["hash-calculator"]);
  const categories = new Set(["encoding"]);
  const layout = (id: string, x: number, y: number, width: number, height: number) => ({
    id,
    name: "Desk",
    windows: [{ slug: "hash-calculator", bounds: { x, y, width, height }, mode: "normal" }],
  });
  const prefs = parsePrefs(JSON.stringify({
    v: 1,
    catalogCategories: ["encoding"],
    shortcuts: [],
    workspaces: [
      layout("right", 1, 0, 0.0001, 1),
      layout("bottom", 0, 1, 1, 0.0001),
      layout("past-right", 1.001, 0, 0.0001, 1),
      layout("past-bottom", 0, 1.001, 1, 0.0001),
    ],
  }), slugs, categories);
  const windows = Object.fromEntries((prefs?.workspaces ?? []).map((workspace) => [workspace.id, workspace.windows[0]?.bounds]));
  assert.deepEqual(windows.right, { x: 1, y: 0, width: 0.0001, height: 1 });
  assert.deepEqual(windows.bottom, { x: 0, y: 1, width: 1, height: 0.0001 });
  assert.equal(windows["past-right"], undefined);
  assert.equal(windows["past-bottom"], undefined);
  assert.equal(prefs?.workspaces.length, 2);
});
