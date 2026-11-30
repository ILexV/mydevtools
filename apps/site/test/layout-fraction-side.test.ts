import { test } from "node:test";
import assert from "node:assert/strict";
import { LAYOUT_FRACTION_SIDE, layoutFractionSideTooLarge, parsePrefs } from "../src/desktop/persistence.ts";

test("a saved window side of exactly 1 stays and a side of 1.001 is left out", () => {
  assert.equal(LAYOUT_FRACTION_SIDE, 1);
  assert.equal(layoutFractionSideTooLarge(1), false);
  assert.equal(layoutFractionSideTooLarge(1.001), true);
  assert.equal(layoutFractionSideTooLarge(0.5), false);
  assert.equal(layoutFractionSideTooLarge(0), false);
  assert.equal(layoutFractionSideTooLarge(-1), false);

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
    workspaces: [
      layout("full", 1, 1),
      layout("half", 0.5, 1),
      layout("wide", 1.001, 1),
      layout("tall", 1, 1.001),
    ],
  }), slugs, categories);
  const windows = Object.fromEntries((prefs?.workspaces ?? []).map((workspace) => [workspace.id, workspace.windows[0]?.bounds]));
  assert.deepEqual(windows.full, { x: 0, y: 0, width: 1, height: 1 });
  assert.deepEqual(windows.half, { x: 0, y: 0, width: 0.5, height: 1 });
  assert.equal(windows.wide, undefined);
  assert.equal(windows.tall, undefined);
  assert.equal(prefs?.workspaces.length, 2);
});
