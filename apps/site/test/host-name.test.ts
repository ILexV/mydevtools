import { test } from "node:test";
import assert from "node:assert/strict";
import { HOST_NAME_MAX_CHARS, hostNameTooLong } from "../src/tools/host-name.ts";

test("a host name of exactly 253 characters is kept and one more is refused", () => {
  assert.equal(HOST_NAME_MAX_CHARS, 253);
  assert.equal(hostNameTooLong("a".repeat(253)), false);
  assert.equal(hostNameTooLong("a".repeat(254)), true);
  assert.equal(hostNameTooLong(""), false);
  const snowman = `${"a".repeat(252)}☃`;
  assert.equal(snowman.length, 253);
  assert.equal(hostNameTooLong(snowman), false);
  const emoji = `${"a".repeat(251)}😀`;
  assert.equal(emoji.length, 253);
  assert.equal([...emoji].length, 252);
  assert.equal(hostNameTooLong(emoji), false);
  const over = `${"a".repeat(252)}😀`;
  assert.equal(over.length, 254);
  assert.equal(hostNameTooLong(over), true);
});
