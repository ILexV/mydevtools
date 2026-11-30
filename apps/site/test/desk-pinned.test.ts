import { test } from "node:test";
import assert from "node:assert/strict";
import { DESK_PINNED_LIMIT, deskPinnedCount, parsePrefs } from "../src/desktop/persistence.ts";

test("a desk keeps exactly 64 pinned shortcuts and leaves one more off", () => {
  assert.equal(DESK_PINNED_LIMIT, 64);
  assert.equal(deskPinnedCount(64), 64);
  assert.equal(deskPinnedCount(65), 64);
  assert.equal(deskPinnedCount(0), 0);
  assert.equal(deskPinnedCount(4.5), 4.5);
  assert.equal(deskPinnedCount(-1), -1);

  const slugs = new Set(Array.from({ length: DESK_PINNED_LIMIT + 1 }, (_, index) => `tool-${index + 1}`));
  const categories = new Set(["encoding"]);
  const pinned = [...slugs].map((slug) => `tool:${slug}`);
  const prefs = parsePrefs(JSON.stringify({ v: 1, shortcuts: [], pinned }), slugs, categories);
  assert.equal(prefs?.pinned.length, DESK_PINNED_LIMIT);
  assert.equal(prefs?.pinned[0], "tool:tool-1");
  assert.equal(prefs?.pinned[DESK_PINNED_LIMIT - 1], "tool:tool-64");
  assert.equal(prefs?.pinned.includes("tool:tool-65"), false);

  const copies = Array.from({ length: DESK_PINNED_LIMIT + 1 }, () => "tool:tool-1");
  const repeated = parsePrefs(JSON.stringify({ v: 1, shortcuts: [], pinned: copies }), slugs, categories);
  assert.deepEqual(repeated?.pinned, ["tool:tool-1"]);

  const empty = parsePrefs(JSON.stringify({ v: 1, shortcuts: [], pinned: [] }), slugs, categories);
  assert.equal(empty?.pinned.length, 0);
});
