import { test } from "node:test";
import assert from "node:assert/strict";
import { OPEN_WINDOW_GROUP_ID_MAX, openWindowGroupIdKept, parseLayout } from "../src/desktop/persistence.ts";

test("an open window group id of exactly 128 allowed characters is kept and one more drops only the group", () => {
  assert.equal(OPEN_WINDOW_GROUP_ID_MAX, 128);
  assert.equal(openWindowGroupIdKept("a"), true);
  assert.equal(openWindowGroupIdKept("a".repeat(128)), true);
  assert.equal(openWindowGroupIdKept("a".repeat(129)), false);
  assert.equal(openWindowGroupIdKept(""), false);
  const snowman = `${"a".repeat(127)}☃`;
  assert.equal(snowman.length, 128);
  assert.equal(openWindowGroupIdKept(snowman), false);

  const slugs = new Set(["hash-calculator"]);
  const categories = new Set(["encoding"]);
  const opened = (groupId?: string) => parseLayout(JSON.stringify({
    v: 1,
    windows: [{
      id: "a",
      kind: "tool",
      slug: "hash-calculator",
      instance: 1,
      bounds: { x: 0, y: 0, width: 1, height: 1 },
      mode: "normal",
      z: 1,
      ...(groupId === undefined ? {} : { groupId }),
    }],
  }), slugs, categories);

  assert.equal(opened("a".repeat(128))?.windows[0]?.groupId, "a".repeat(128));
  assert.equal(opened("a")?.windows[0]?.groupId, "a");
  const long = opened("a".repeat(129));
  assert.equal(long?.windows.length, 1);
  assert.equal(long?.windows[0]?.groupId, undefined);
  assert.equal(opened("")?.windows[0]?.groupId, undefined);
  assert.equal(opened(snowman)?.windows[0]?.groupId, undefined);
  assert.equal(opened()?.windows.length, 1);
  assert.equal(opened()?.windows[0]?.groupId, undefined);
});
