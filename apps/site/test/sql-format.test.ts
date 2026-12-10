/**
 * SQL formatting for the local data playground button. Quotes and comments
 * stay literal. Clauses break only at parenthesis depth 0.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LocalToolError } from "../src/tools/local-tool-error.ts";
import { formatSql } from "../src/tools/sql-format.ts";

test("major clauses break onto their own lines and keywords are uppercased", () => {
  assert.equal(formatSql("select a, b from t where id = 1"), "SELECT a, b\nFROM t\nWHERE id = 1");
  assert.equal(
    formatSql("select a from t where id = 1 and name = 'select'"),
    "SELECT a\nFROM t\nWHERE id = 1\nAND name = 'select'",
  );
  assert.equal(formatSql("select a from t\n"), "SELECT a\nFROM t\n");
  assert.equal(formatSql("select order from t"), "SELECT ORDER\nFROM t");
});

test("quotes, comments and nested queries are not rewritten as clauses", () => {
  assert.equal(formatSql("select 'select' from t"), "SELECT 'select'\nFROM t");
  assert.equal(formatSql('select "select" from t'), 'SELECT "select"\nFROM t');
  assert.equal(formatSql("select `select` from t"), "SELECT `select`\nFROM t");
  assert.equal(formatSql("select a -- from x\nfrom t"), "SELECT a -- from x\nFROM t");
  assert.equal(formatSql("select a /* from x */ from t"), "SELECT a /* from x */\nFROM t");
  assert.equal(formatSql("select count(a) from t where id in (select a from u)"), "SELECT COUNT(a)\nFROM t\nWHERE id IN (SELECT a FROM u)");
  assert.equal(formatSql("select a from t left outer join u on t.id = u.id"), "SELECT a\nFROM t\nLEFT OUTER JOIN u\nON t.id = u.id");
  assert.equal(formatSql("select ''"), "SELECT ''");
});

test("an unclosed quote is refused and the original is not a trailing newline we invented", () => {
  assert.throws(() => formatSql("select 'a"), (error: unknown) => error instanceof LocalToolError && error.code === "invalid");
  assert.throws(() => formatSql("select a /* from"), (error: unknown) => error instanceof LocalToolError && error.code === "invalid");
  assert.equal(formatSql("   "), "   ");
});
