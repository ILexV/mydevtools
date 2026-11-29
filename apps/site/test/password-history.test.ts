import { test } from "node:test";
import assert from "node:assert/strict";
import { PASSWORD_HISTORY_LIMIT, passwordHistoryOverflow } from "../src/tools/password-settings.ts";

test("password history keeps exactly 10 entries and drops one more", () => {
  assert.equal(PASSWORD_HISTORY_LIMIT, 10);
  assert.equal(passwordHistoryOverflow(10), false);
  assert.equal(passwordHistoryOverflow(11), true);
  assert.equal(passwordHistoryOverflow(0), false);
});
