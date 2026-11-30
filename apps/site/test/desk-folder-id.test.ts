import { test } from "node:test";
import assert from "node:assert/strict";
import { DESK_FOLDER_ID_MAX, deskFolderIdRejected, parsePrefs } from "../src/desktop/persistence.ts";

test("a folder id of exactly 64 allowed characters is kept and one more is refused", () => {
  assert.equal(DESK_FOLDER_ID_MAX, 64);
  assert.equal(deskFolderIdRejected("a"), false);
  assert.equal(deskFolderIdRejected("a".repeat(64)), false);
  assert.equal(deskFolderIdRejected("a".repeat(65)), true);
  assert.equal(deskFolderIdRejected(""), true);
  assert.equal(deskFolderIdRejected("a b"), true);
  const snowman = `${"a".repeat(63)}☃`;
  assert.equal(snowman.length, 64);
  assert.equal(deskFolderIdRejected(snowman), true);

  const slugs = new Set<string>();
  const categories = new Set(["encoding"]);
  const folder = (id: string) => ({ id, name: "Tools", items: [] });
  const prefs = parsePrefs(JSON.stringify({
    v: 1,
    catalogCategories: ["encoding"],
    shortcuts: [],
    folders: [folder("a".repeat(64)), folder("a".repeat(65)), folder("")],
  }), slugs, categories);
  assert.deepEqual(prefs?.folders.map((item) => item.id), ["a".repeat(64)]);
});
