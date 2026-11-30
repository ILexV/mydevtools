import assert from "node:assert/strict";
import test from "node:test";
import { ZIP64_THRESHOLD, zip64SizeRequired, zipLocalHeader } from "../src/tools/archive-format.ts";

test("a ZIP entry of exactly 0xffff0000 bytes needs ZIP64 and one byte less stays classic", () => {
  assert.equal(ZIP64_THRESHOLD, 0xffff0000);
  assert.equal(zip64SizeRequired(ZIP64_THRESHOLD), true);
  assert.equal(zip64SizeRequired(ZIP64_THRESHOLD - 1), false);
  assert.equal(zip64SizeRequired(ZIP64_THRESHOLD - 0.5), false);
  assert.equal(zip64SizeRequired(ZIP64_THRESHOLD + 0.5), true);
  assert.equal(zip64SizeRequired(0), false);
  assert.equal(zip64SizeRequired(-1), false);

  const name = new TextEncoder().encode("a.txt");
  const classic = zipLocalHeader({ name, mtime: 0, method: 0, zip64: zip64SizeRequired(ZIP64_THRESHOLD - 1) });
  const zip64 = zipLocalHeader({ name, mtime: 0, method: 0, zip64: zip64SizeRequired(ZIP64_THRESHOLD) });
  assert.equal(zip64.length, classic.length + 20);
});
