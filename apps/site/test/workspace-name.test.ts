import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_WORKSPACE_NAME, isWorkspaceName } from "../src/desktop/workspaces.ts";

test("a workspace name of exactly 80 characters is kept and one more is rejected", () => {
  assert.equal(MAX_WORKSPACE_NAME, 80);
  const whole = `${"a".repeat(MAX_WORKSPACE_NAME - 1)}☃`;
  assert.equal(whole.length, MAX_WORKSPACE_NAME);
  assert.equal(isWorkspaceName(whole), true);
  assert.equal(isWorkspaceName(`${whole}b`), false);
  const emoji = `${"a".repeat(MAX_WORKSPACE_NAME - 1)}😀`;
  assert.equal(emoji.length, MAX_WORKSPACE_NAME + 1);
  assert.equal(isWorkspaceName(emoji), false);
  assert.equal(isWorkspaceName(""), false);
});
