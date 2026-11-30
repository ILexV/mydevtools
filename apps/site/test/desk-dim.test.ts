import { test } from "node:test";
import assert from "node:assert/strict";
import { DESK_DIM_MAX, clampDeskDim, parsePrefs } from "../src/desktop/persistence.ts";

test("wallpaper dim of exactly 0 or exactly 60 stays and one step outside is clamped", () => {
  assert.equal(DESK_DIM_MAX, 60);
  assert.equal(clampDeskDim(0), 0);
  assert.equal(clampDeskDim(60), 60);
  assert.equal(clampDeskDim(61), 60);
  assert.equal(clampDeskDim(-1), 0);
  assert.equal(clampDeskDim(10.4), 10);
  assert.equal(clampDeskDim(10.5), 11);
  assert.equal(clampDeskDim(60.5), 60);

  const slugs = new Set<string>();
  const categories = new Set(["encoding"]);
  const dimOf = (dim: unknown) => parsePrefs(JSON.stringify({
    v: 1,
    catalogCategories: ["encoding"],
    shortcuts: [],
    dim,
  }), slugs, categories)?.dim;

  assert.equal(dimOf(0), 0);
  assert.equal(dimOf(60), 60);
  assert.equal(dimOf(61), 60);
  assert.equal(dimOf(-1), 0);
  assert.equal(dimOf(10.6), 11);
  assert.equal(dimOf(null), 0);
  assert.equal(parsePrefs(JSON.stringify({ v: 1, catalogCategories: ["encoding"], shortcuts: [] }), slugs, categories)?.dim, 0);
});
