import { test } from "node:test";
import assert from "node:assert/strict";
import { LAUNCH_MAX_AGE_MS, launchHandlesStale } from "../src/desktop/launch-store.ts";

test("parked launch handles stay fresh at exactly 60 seconds and go stale one millisecond later", () => {
  assert.equal(LAUNCH_MAX_AGE_MS, 60_000);
  assert.equal(launchHandlesStale(60_000), false);
  assert.equal(launchHandlesStale(60_001), true);
  assert.equal(launchHandlesStale(0), false);
  assert.equal(launchHandlesStale(-1), false);
});
