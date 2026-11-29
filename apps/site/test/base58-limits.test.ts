import { test } from "node:test";
import assert from "node:assert/strict";
import { BASE58_DECODE_LIMIT, BASE58_ENCODE_LIMIT, encodingInputTooLarge } from "../src/tools/encoding-ui.ts";

test("Base58 keeps an encode of exactly 1 MiB and a decode of exactly 2000000 and refuses one more", () => {
  assert.equal(BASE58_ENCODE_LIMIT, 1024 * 1024);
  assert.equal(encodingInputTooLarge(BASE58_ENCODE_LIMIT, BASE58_ENCODE_LIMIT), false);
  assert.equal(encodingInputTooLarge(BASE58_ENCODE_LIMIT + 1, BASE58_ENCODE_LIMIT), true);
  assert.equal(BASE58_DECODE_LIMIT, 2_000_000);
  assert.equal(encodingInputTooLarge(BASE58_DECODE_LIMIT, BASE58_DECODE_LIMIT), false);
  assert.equal(encodingInputTooLarge(BASE58_DECODE_LIMIT + 1, BASE58_DECODE_LIMIT), true);
  assert.equal(encodingInputTooLarge(1, undefined), false);
  assert.equal(encodingInputTooLarge(1, 0), false);
});
