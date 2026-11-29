import assert from "node:assert/strict";
import test from "node:test";
import { SQLITE_LIMITS, sqliteResultTruncated } from "../src/tools/sqlite-explorer-engine.ts";

test("a SQLite result of exactly 1000000 rows is kept and one more is truncated", () => {
  assert.equal(SQLITE_LIMITS.maxResultRows, 1_000_000);
  assert.equal(sqliteResultTruncated(SQLITE_LIMITS.maxResultRows), false);
  assert.equal(sqliteResultTruncated(SQLITE_LIMITS.maxResultRows + 1), true);
  assert.equal(sqliteResultTruncated(0), false);
});
