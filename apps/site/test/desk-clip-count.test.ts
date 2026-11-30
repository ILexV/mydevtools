import { test } from "node:test";
import assert from "node:assert/strict";
import { DESK_CLIP_LIMIT, deskClipCount } from "../src/desktop/workspaces.ts";

test("the desk clipboard keeps exactly 20 copies and clamps one more", () => {
  assert.equal(DESK_CLIP_LIMIT, 20);
  assert.equal(deskClipCount(20), 20);
  assert.equal(deskClipCount(21), 20);
  assert.equal(deskClipCount(0), 0);
  assert.equal(deskClipCount(10.9), 10.9);
  assert.equal(deskClipCount(-1), -1);
});
