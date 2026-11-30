import { test } from "node:test";
import assert from "node:assert/strict";
import { LAYOUT_FRACTION_SLACK, layoutFractionSumTooLarge, parsePrefs } from "../src/desktop/persistence.ts";

test("a saved window whose origin plus side is exactly 1.001 stays and 1.002 is left out", () => {
  assert.equal(LAYOUT_FRACTION_SLACK, 1.001);
  assert.equal(layoutFractionSumTooLarge(1.001), false);
  assert.equal(layoutFractionSumTooLarge(1.002), true);
  assert.equal(layoutFractionSumTooLarge(1), false);
  assert.equal(layoutFractionSumTooLarge(0), false);
  assert.equal(layoutFractionSumTooLarge(-1), false);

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
      layout("right", 0.001, 0, 1, 1),
      layout("bottom", 0, 0.001, 1, 1),
      layout("past-right", 0.002, 0, 1, 1),
      layout("past-bottom", 0, 0.002, 1, 1),
    ],
  }), slugs, categories);
  const windows = Object.fromEntries((prefs?.workspaces ?? []).map((workspace) => [workspace.id, workspace.windows[0]?.bounds]));
  assert.deepEqual(windows.right, { x: 0.001, y: 0, width: 1, height: 1 });
  assert.deepEqual(windows.bottom, { x: 0, y: 0.001, width: 1, height: 1 });
  assert.equal(windows["past-right"], undefined);
  assert.equal(windows["past-bottom"], undefined);
  assert.equal(prefs?.workspaces.length, 2);
});
