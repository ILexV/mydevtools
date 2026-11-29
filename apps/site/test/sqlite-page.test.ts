import assert from "node:assert/strict";
import test from "node:test";
import { clampSqlitePageRows, SQLITE_LIMITS } from "../src/tools/sqlite-explorer-engine.ts";

test("a SQLite table page of exactly 500 rows is kept and one more is clamped", () => {
  assert.equal(SQLITE_LIMITS.maxPageRows, 500);
  assert.equal(clampSqlitePageRows(SQLITE_LIMITS.maxPageRows), SQLITE_LIMITS.maxPageRows);
  assert.equal(clampSqlitePageRows(SQLITE_LIMITS.maxPageRows + 1), SQLITE_LIMITS.maxPageRows);
  assert.equal(clampSqlitePageRows(0), 0);
  assert.equal(clampSqlitePageRows(-1), -1);
  assert.equal(clampSqlitePageRows(10.9), 10.9);
});
