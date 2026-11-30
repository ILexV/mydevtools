import { test } from "node:test";
import assert from "node:assert/strict";
import { DESK_FOLDER_ITEM_LIMIT, deskFolderItemCount, parsePrefs } from "../src/desktop/persistence.ts";

test("one desk folder keeps exactly 64 tools and leaves one more out", () => {
  assert.equal(DESK_FOLDER_ITEM_LIMIT, 64);
  assert.equal(deskFolderItemCount(64), 64);
  assert.equal(deskFolderItemCount(65), 64);
  assert.equal(deskFolderItemCount(0), 0);
  assert.equal(deskFolderItemCount(4.5), 4.5);
  assert.equal(deskFolderItemCount(-1), -1);

  const slugs = new Set(Array.from({ length: DESK_FOLDER_ITEM_LIMIT + 1 }, (_, index) => `tool-${index + 1}`));
  const categories = new Set(["encoding"]);
  const items = [...slugs].map((slug) => `tool:${slug}`);
  const prefs = parsePrefs(JSON.stringify({
    v: 1,
    shortcuts: [],
    folders: [{ id: "folder", name: "Tools", items }],
  }), slugs, categories);
  assert.equal(prefs?.folders.length, 1);
  assert.equal(prefs?.folders[0]?.items.length, DESK_FOLDER_ITEM_LIMIT);
  assert.equal(prefs?.folders[0]?.items[0], "tool:tool-1");
  assert.equal(prefs?.folders[0]?.items[DESK_FOLDER_ITEM_LIMIT - 1], "tool:tool-64");
  assert.equal(prefs?.folders[0]?.items.includes("tool:tool-65"), false);

  const copies = Array.from({ length: DESK_FOLDER_ITEM_LIMIT + 1 }, () => "tool:tool-1");
  const repeated = parsePrefs(JSON.stringify({
    v: 1,
    shortcuts: [],
    folders: [{ id: "folder", name: "Tools", items: copies }],
  }), slugs, categories);
  assert.deepEqual(repeated?.folders[0]?.items, ["tool:tool-1"]);

  const empty = parsePrefs(JSON.stringify({
    v: 1,
    shortcuts: [],
    folders: [{ id: "folder", name: "Tools", items: [] }],
  }), slugs, categories);
  assert.deepEqual(empty?.folders[0]?.items, []);
});
