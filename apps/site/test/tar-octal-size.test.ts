import assert from "node:assert/strict";
import test from "node:test";
import { TAR_OCTAL_SIZE_LIMIT, tarHeader, tarSizeLeavesOctal } from "../src/tools/archive-format.ts";

test("a TAR size of exactly 8 GiB minus 1 leaves the octal field and one byte less stays there", () => {
  assert.equal(TAR_OCTAL_SIZE_LIMIT, 8 * 1024 ** 3 - 1);
  assert.equal(tarSizeLeavesOctal(TAR_OCTAL_SIZE_LIMIT), true);
  assert.equal(tarSizeLeavesOctal(TAR_OCTAL_SIZE_LIMIT - 1), false);
  assert.equal(tarSizeLeavesOctal(TAR_OCTAL_SIZE_LIMIT - 0.5), false);
  assert.equal(tarSizeLeavesOctal(TAR_OCTAL_SIZE_LIMIT + 0.5), true);
  assert.equal(tarSizeLeavesOctal(0), false);
  assert.equal(tarSizeLeavesOctal(-1), false);

  const under = tarHeader("a.txt", TAR_OCTAL_SIZE_LIMIT - 1, 0);
  assert.equal(under.length, 512);
  assert.notEqual(under[124], 0x80);

  const atLimit = tarHeader("a.txt", TAR_OCTAL_SIZE_LIMIT, 0);
  assert.ok(atLimit.length > 512);
  assert.equal(atLimit[atLimit.length - 512 + 124], 0x80);
  const pax = new TextDecoder().decode(atLimit.subarray(512, atLimit.length - 512));
  assert.equal(pax.includes(`size=${TAR_OCTAL_SIZE_LIMIT}`), true);
});
