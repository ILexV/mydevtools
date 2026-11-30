import { test } from "node:test";
import assert from "node:assert/strict";
import { DESK_GROUP_ID_MAX, deskGroupIdKept, parsePrefs } from "../src/desktop/persistence.ts";

test("a window group id of exactly 64 allowed characters is kept and one more drops only the group", () => {
  assert.equal(DESK_GROUP_ID_MAX, 64);
  assert.equal(deskGroupIdKept("a"), true);
  assert.equal(deskGroupIdKept("a".repeat(64)), true);
  assert.equal(deskGroupIdKept("a".repeat(65)), false);
  assert.equal(deskGroupIdKept(""), false);
  const snowman = `${"a".repeat(63)}☃`;
  assert.equal(snowman.length, 64);
  assert.equal(deskGroupIdKept(snowman), false);

  const slugs = new Set(["hash-calculator"]);
  const categories = new Set(["encoding"]);
  const window = (groupId?: string) => ({
    slug: "hash-calculator",
    bounds: { x: 0, y: 0, width: 1, height: 1 },
    mode: "normal",
    ...(groupId === undefined ? {} : { groupId }),
  });
  const layout = (id: string, groupId?: string) => ({ id, name: "Desk", windows: [window(groupId)] });
  const prefs = parsePrefs(JSON.stringify({
    v: 1,
    catalogCategories: ["encoding"],
    shortcuts: [],
    workspaces: [
      layout("kept", "a".repeat(64)),
      layout("long", "a".repeat(65)),
      layout("blank", ""),
      layout("mark", snowman),
      layout("plain"),
    ],
  }), slugs, categories);
  const groups = Object.fromEntries((prefs?.workspaces ?? []).map((workspace) => [workspace.id, workspace.windows[0]?.groupId]));
  assert.equal(groups.kept, "a".repeat(64));
  assert.equal(groups.long, undefined);
  assert.equal(groups.blank, undefined);
  assert.equal(groups.mark, undefined);
  assert.equal(groups.plain, undefined);
  assert.equal(prefs?.workspaces.length, 5);
});
