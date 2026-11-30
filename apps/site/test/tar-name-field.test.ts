import assert from "node:assert/strict";
import test from "node:test";
import { TAR_NAME_FIELD_BYTES, tarHeader, tarNameFieldTooLong } from "../src/tools/archive-format.ts";

test("a TAR name of exactly 100 UTF-8 bytes stays in the header and one extra byte needs pax", () => {
  assert.equal(TAR_NAME_FIELD_BYTES, 100);
  assert.equal(tarNameFieldTooLong(TAR_NAME_FIELD_BYTES), false);
  assert.equal(tarNameFieldTooLong(TAR_NAME_FIELD_BYTES + 1), true);
  assert.equal(tarNameFieldTooLong(TAR_NAME_FIELD_BYTES + 0.5), true);
  assert.equal(tarNameFieldTooLong(0), false);
  assert.equal(tarNameFieldTooLong(-1), false);

  const encoder = new TextEncoder();
  const withSnowman = encoder.encode(`${"a".repeat(97)}☃`);
  const snowmanOver = encoder.encode(`${"a".repeat(98)}☃`);
  assert.equal(withSnowman.length, TAR_NAME_FIELD_BYTES);
  assert.equal(tarNameFieldTooLong(withSnowman.length), false);
  assert.equal(snowmanOver.length, TAR_NAME_FIELD_BYTES + 1);
  assert.equal(tarNameFieldTooLong(snowmanOver.length), true);

  assert.equal(tarHeader("a".repeat(TAR_NAME_FIELD_BYTES), 0, 0).length, 512);
  assert.ok(tarHeader("a".repeat(TAR_NAME_FIELD_BYTES + 1), 0, 0).length > 512);
});
