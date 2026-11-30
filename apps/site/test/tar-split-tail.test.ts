import assert from "node:assert/strict";
import test from "node:test";
import { TAR_NAME_FIELD_BYTES, tarHeader } from "../src/tools/archive-format.ts";

test("a TAR split tail of exactly 100 bytes stays in the header and one extra byte needs pax", () => {
  const exact = tarHeader(`dir/${"a".repeat(TAR_NAME_FIELD_BYTES)}`, 0, 0);
  assert.equal(exact.length, 512);
  assert.equal(exact[0], "a".charCodeAt(0));
  assert.equal(exact[345], "d".charCodeAt(0));

  const over = tarHeader(`dir/${"a".repeat(TAR_NAME_FIELD_BYTES + 1)}`, 0, 0);
  assert.ok(over.length > 512);
});
