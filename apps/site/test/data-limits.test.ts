import { test } from "node:test";
import assert from "node:assert/strict";
import { DATA_INPUT_MAX_BYTES, DATA_TRANSCODE_MAX_BYTES, dataFileTooLarge } from "../src/tools/data-limits.ts";

test("playground file caps accept the limit and reject one extra byte", () => {
  assert.equal(DATA_INPUT_MAX_BYTES, 1024 * 1024 * 1024);
  assert.equal(DATA_TRANSCODE_MAX_BYTES, 128 * 1024 * 1024);
  for (const cap of [DATA_INPUT_MAX_BYTES, DATA_TRANSCODE_MAX_BYTES, 8]) {
    assert.equal(dataFileTooLarge(0, cap), false);
    assert.equal(dataFileTooLarge(cap, cap), false);
    assert.equal(dataFileTooLarge(cap + 1, cap), true);
  }
});
