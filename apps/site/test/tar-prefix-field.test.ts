import assert from "node:assert/strict";
import test from "node:test";
import { TAR_PREFIX_FIELD_BYTES, tarHeader, tarPrefixFieldTooLong } from "../src/tools/archive-format.ts";

test("a TAR prefix of exactly 155 bytes stays in the header and one extra byte needs pax", () => {
  assert.equal(TAR_PREFIX_FIELD_BYTES, 155);
  assert.equal(tarPrefixFieldTooLong(TAR_PREFIX_FIELD_BYTES), false);
  assert.equal(tarPrefixFieldTooLong(TAR_PREFIX_FIELD_BYTES + 1), true);
  assert.equal(tarPrefixFieldTooLong(TAR_PREFIX_FIELD_BYTES - 0.5), false);
  assert.equal(tarPrefixFieldTooLong(TAR_PREFIX_FIELD_BYTES + 0.5), true);
  assert.equal(tarPrefixFieldTooLong(0), false);
  assert.equal(tarPrefixFieldTooLong(-1), false);

  const exact = tarHeader(`${"d".repeat(TAR_PREFIX_FIELD_BYTES)}/a.txt`, 0, 0);
  assert.equal(exact.length, 512);
  assert.equal(exact[345], "d".charCodeAt(0));
  assert.equal(exact[0], "a".charCodeAt(0));

  const over = tarHeader(`${"d".repeat(TAR_PREFIX_FIELD_BYTES + 1)}/a.txt`, 0, 0);
  assert.ok(over.length > 512);
});
