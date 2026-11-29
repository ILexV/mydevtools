import { test } from "node:test";
import assert from "node:assert/strict";
import { CRON_MAX_EXPLICIT_TIMES, explicitCronTimesFit } from "../src/tools/cron-core.ts";

test("exactly 6 explicit cron hours stay listed and one more switches the phrase", () => {
  assert.equal(CRON_MAX_EXPLICIT_TIMES, 6);
  assert.equal(explicitCronTimesFit(6), true);
  assert.equal(explicitCronTimesFit(7), false);
  assert.equal(explicitCronTimesFit(0), true);
  assert.equal(explicitCronTimesFit(1), true);
});
