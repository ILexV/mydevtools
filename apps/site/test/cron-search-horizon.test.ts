import { test } from "node:test";
import assert from "node:assert/strict";
import { CRON_SEARCH_YEARS, cronSearchLimit, cronSearchOpen } from "../src/tools/cron-core.ts";

test("a cron search stays open the day before a 30-year anniversary and closes on that day", () => {
  assert.equal(CRON_SEARCH_YEARS, 30);
  const from = new Date(2026, 0, 15, 12, 30, 0);
  const limit = cronSearchLimit(from);
  assert.equal(limit.getFullYear(), 2056);
  assert.equal(limit.getMonth(), 0);
  assert.equal(limit.getDate(), 15);
  assert.equal(cronSearchOpen(new Date(2056, 0, 14), limit), true);
  assert.equal(cronSearchOpen(new Date(2056, 0, 15), limit), false);
  assert.equal(cronSearchOpen(limit, limit), false);
});
