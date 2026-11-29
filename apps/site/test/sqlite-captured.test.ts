import assert from "node:assert/strict";
import test from "node:test";
import { SQLITE_LIMITS, sqliteCapturedLimitReached } from "../src/tools/sqlite-explorer-engine.ts";

test("a SQLite capture of exactly 10000 rows is kept and one more is left out", () => {
  assert.equal(SQLITE_LIMITS.maxCapturedRows, 10_000);
  assert.equal(sqliteCapturedLimitReached(SQLITE_LIMITS.maxCapturedRows - 1), false);
  assert.equal(sqliteCapturedLimitReached(SQLITE_LIMITS.maxCapturedRows), true);
  assert.equal(sqliteCapturedLimitReached(0), false);
});
