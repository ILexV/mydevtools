import assert from "node:assert/strict";
import test from "node:test";
import { ZIP32_FIELD_SENTINEL, zipClassicField, zipEnd } from "../src/tools/archive-format.ts";

function fieldAt(bytes: Uint8Array, offset: number): number {
  const at = bytes.length - 22 + offset;
  return (bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16) | (bytes[at + 3] << 24)) >>> 0;
}

test("a classic ZIP directory field of exactly 0xffffffff stays and one more is clamped", () => {
  assert.equal(zipClassicField(ZIP32_FIELD_SENTINEL), ZIP32_FIELD_SENTINEL);
  assert.equal(zipClassicField(ZIP32_FIELD_SENTINEL + 1), ZIP32_FIELD_SENTINEL);
  assert.equal(zipClassicField(ZIP32_FIELD_SENTINEL - 1), ZIP32_FIELD_SENTINEL - 1);
  assert.equal(zipClassicField(ZIP32_FIELD_SENTINEL - 0.5), ZIP32_FIELD_SENTINEL - 0.5);
  assert.equal(zipClassicField(ZIP32_FIELD_SENTINEL + 0.5), ZIP32_FIELD_SENTINEL);
  assert.equal(zipClassicField(0), 0);
  assert.equal(zipClassicField(-1), -1);

  assert.equal(fieldAt(zipEnd(1, 0, ZIP32_FIELD_SENTINEL - 1), 12), ZIP32_FIELD_SENTINEL - 1);
  assert.equal(fieldAt(zipEnd(1, 0, ZIP32_FIELD_SENTINEL), 12), ZIP32_FIELD_SENTINEL);
  assert.equal(fieldAt(zipEnd(1, 0, ZIP32_FIELD_SENTINEL + 1), 12), ZIP32_FIELD_SENTINEL);
  assert.equal(fieldAt(zipEnd(1, ZIP32_FIELD_SENTINEL, 0), 16), ZIP32_FIELD_SENTINEL);
  assert.equal(fieldAt(zipEnd(1, ZIP32_FIELD_SENTINEL + 1, 0), 16), ZIP32_FIELD_SENTINEL);
});
