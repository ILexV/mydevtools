import { test } from "node:test";
import assert from "node:assert/strict";
import { DESK_FOLDER_LIMIT, deskFolderListFull, parsePrefs } from "../src/desktop/persistence.ts";

test("a desk keeps exactly 64 folders and leaves one more out", () => {
  assert.equal(DESK_FOLDER_LIMIT, 64);
  assert.equal(deskFolderListFull(0), false);
  assert.equal(deskFolderListFull(63), false);
  assert.equal(deskFolderListFull(64), true);

  const slugs = new Set(["hash-calculator"]);
  const categories = new Set(["encoding"]);
  const folders = Array.from({ length: DESK_FOLDER_LIMIT + 1 }, (_, index) => ({
    id: `f${index + 1}`,
    name: `Folder ${index + 1}`,
    items: ["tool:hash-calculator"],
  }));
  const prefs = parsePrefs(JSON.stringify({ v: 1, shortcuts: [], folders }), slugs, categories);
  assert.equal(prefs?.folders.length, DESK_FOLDER_LIMIT);
  assert.equal(prefs?.folders[0]?.name, "Folder 1");
  assert.equal(prefs?.folders[DESK_FOLDER_LIMIT - 1]?.name, "Folder 64");
  assert.equal(prefs?.folders.some((folder) => folder.name === "Folder 65"), false);

  const empty = parsePrefs(JSON.stringify({ v: 1, shortcuts: [], folders: [] }), slugs, categories);
  assert.equal(empty?.folders.length, 0);
});
