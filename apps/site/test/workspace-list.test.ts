import { test } from "node:test";
import assert from "node:assert/strict";
import { parsePrefs } from "../src/desktop/persistence.ts";
import { MAX_WORKSPACES, workspaceListFull } from "../src/desktop/workspaces.ts";

test("a desk keeps exactly 16 saved layouts and leaves one more out", () => {
  assert.equal(MAX_WORKSPACES, 16);
  assert.equal(workspaceListFull(0), false);
  assert.equal(workspaceListFull(15), false);
  assert.equal(workspaceListFull(16), true);

  const slugs = new Set(["hash-calculator"]);
  const categories = new Set(["encoding"]);
  const workspaces = Array.from({ length: MAX_WORKSPACES + 1 }, (_, index) => ({
    id: `w${index + 1}`,
    name: `Desk ${index + 1}`,
    windows: [{ slug: "hash-calculator", bounds: { x: 0, y: 0, width: 1, height: 1 }, mode: "normal" }],
  }));
  const prefs = parsePrefs(JSON.stringify({ v: 1, shortcuts: [], workspaces }), slugs, categories);
  assert.equal(prefs?.workspaces.length, MAX_WORKSPACES);
  assert.equal(prefs?.workspaces[0]?.name, "Desk 1");
  assert.equal(prefs?.workspaces[MAX_WORKSPACES - 1]?.name, "Desk 16");
  assert.equal(prefs?.workspaces.some((workspace) => workspace.name === "Desk 17"), false);

  const empty = parsePrefs(JSON.stringify({ v: 1, shortcuts: [], workspaces: [] }), slugs, categories);
  assert.equal(empty?.workspaces.length, 0);
});
