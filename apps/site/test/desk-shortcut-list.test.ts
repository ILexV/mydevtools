import { test } from "node:test";
import assert from "node:assert/strict";
import { DESK_SHORTCUT_LIMIT, deskShortcutCount, parsePrefs } from "../src/desktop/persistence.ts";

test("a desk keeps exactly 256 saved shortcuts and leaves one more out", () => {
  assert.equal(DESK_SHORTCUT_LIMIT, 256);
  assert.equal(deskShortcutCount(256), 256);
  assert.equal(deskShortcutCount(257), 256);
  assert.equal(deskShortcutCount(0), 0);
  assert.equal(deskShortcutCount(4.5), 4.5);
  assert.equal(deskShortcutCount(-1), -1);

  const slugs = new Set(Array.from({ length: DESK_SHORTCUT_LIMIT + 1 }, (_, index) => `tool-${index + 1}`));
  const categories = new Set(["encoding"]);
  const shortcuts = [...slugs].map((slug) => `tool:${slug}`);
  const prefs = parsePrefs(JSON.stringify({
    v: 1,
    catalogCategories: ["encoding"],
    shortcuts,
  }), slugs, categories);
  assert.equal(prefs?.shortcuts.length, DESK_SHORTCUT_LIMIT);
  assert.equal(prefs?.shortcuts[0], "tool:tool-1");
  assert.equal(prefs?.shortcuts[DESK_SHORTCUT_LIMIT - 1], "tool:tool-256");
  assert.equal(prefs?.shortcuts.includes("tool:tool-257"), false);

  const copies = [...Array.from({ length: DESK_SHORTCUT_LIMIT }, () => "tool:tool-1"), "tool:tool-2"];
  const repeated = parsePrefs(JSON.stringify({
    v: 1,
    catalogCategories: ["encoding"],
    shortcuts: copies,
  }), slugs, categories);
  assert.deepEqual(repeated?.shortcuts, ["tool:tool-1"]);

  const empty = parsePrefs(JSON.stringify({
    v: 1,
    catalogCategories: ["encoding"],
    shortcuts: [],
  }), slugs, categories);
  assert.deepEqual(empty?.shortcuts, []);
});
