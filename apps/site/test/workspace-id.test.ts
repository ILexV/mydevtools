import { test } from "node:test";
import assert from "node:assert/strict";
import { parsePrefs } from "../src/desktop/persistence.ts";
import { WORKSPACE_ID_MAX, isWorkspaceId } from "../src/desktop/workspaces.ts";

test("a layout id of exactly 64 allowed characters is kept and one more is refused", () => {
  assert.equal(WORKSPACE_ID_MAX, 64);
  assert.equal(isWorkspaceId("a"), true);
  assert.equal(isWorkspaceId("a".repeat(64)), true);
  assert.equal(isWorkspaceId("a".repeat(65)), false);
  assert.equal(isWorkspaceId(""), false);
  assert.equal(isWorkspaceId("a b"), false);
  const snowman = `${"a".repeat(63)}☃`;
  assert.equal(snowman.length, 64);
  assert.equal(isWorkspaceId(snowman), false);

  const slugs = new Set(["hash-calculator"]);
  const categories = new Set(["encoding"]);
  const layout = (id: string) => ({
    id,
    name: "Desk",
    windows: [{ slug: "hash-calculator", bounds: { x: 0, y: 0, width: 1, height: 1 }, mode: "normal" }],
  });
  const prefs = parsePrefs(JSON.stringify({
    v: 1,
    catalogCategories: ["encoding"],
    shortcuts: [],
    workspaces: [layout("a".repeat(64)), layout("a".repeat(65)), layout("")],
  }), slugs, categories);
  assert.deepEqual(prefs?.workspaces.map((workspace) => workspace.id), ["a".repeat(64)]);
});
