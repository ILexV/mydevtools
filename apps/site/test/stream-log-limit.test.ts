import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_STREAM_ENTRIES, streamLogOverflow } from "../src/tools/http-streams.ts";

test("a live stream log keeps exactly 1000 entries and drops one more", () => {
  assert.equal(MAX_STREAM_ENTRIES, 1000);
  assert.equal(streamLogOverflow(1000), false);
  assert.equal(streamLogOverflow(1001), true);
  assert.equal(streamLogOverflow(0), false);
});
