import assert from "node:assert/strict";
import test from "node:test";
import init from "@sqlite.org/sqlite-wasm";
import {
  clearWalMode,
  csvSqliteCell,
  hasSqliteHeader,
  sqliteHeaderEncoding,
  jsonSqliteCell,
  leadingSqlKeyword,
  previewSqliteCell,
  quoteSqliteIdentifier,
  sqlLiteralSqliteCell,
  sqliteDatabaseTooLarge,
  sqliteSqlTooLarge,
  SqliteExplorerEngine,
  SqliteExplorerError,
  SQLITE_LIMITS,
} from "../src/tools/sqlite-explorer-engine.ts";

(globalThis as { sqlite3ApiConfig?: unknown }).sqlite3ApiConfig = { warn: () => {} };
const sqlite3 = await init();

function sampleDatabase(): Uint8Array {
  const db = new sqlite3.oo1.DB(":memory:");
  db.exec(`
    CREATE TABLE people(id INTEGER PRIMARY KEY, name TEXT NOT NULL, avatar BLOB, big INTEGER, team_id INTEGER REFERENCES teams(id));
    CREATE TABLE teams(id INTEGER PRIMARY KEY, title TEXT UNIQUE);
    CREATE INDEX people_name ON people(name);
    CREATE VIEW names AS SELECT name FROM people;
    CREATE TRIGGER people_touch AFTER INSERT ON people BEGIN SELECT 1; END;
    INSERT INTO teams VALUES (1, 'core');
    INSERT INTO people VALUES (1, 'Ann', x'00ff', 9007199254740993, 1), (2, 'Bo''b', NULL, 3, NULL);
    PRAGMA user_version = 7;
  `);
  const bytes = sqlite3.capi.sqlite3_js_db_export(db);
  db.close();
  return bytes;
}

test("header and WAL helpers", () => {
  const bytes = sampleDatabase();
  assert.equal(hasSqliteHeader(bytes), true);
  assert.equal(hasSqliteHeader(new Uint8Array(100)), false);
  const wal = new Uint8Array(bytes);
  wal[18] = 2;
  wal[19] = 2;
  assert.equal(clearWalMode(wal), true);
  assert.deepEqual([wal[18], wal[19]], [1, 1]);
  assert.equal(clearWalMode(wal), false);
  const utf16 = new Uint8Array(bytes);
  utf16[59] = 2;
  assert.equal(sqliteHeaderEncoding(utf16), "UTF-16le");
});

test("a SQLite blob preview of exactly 32 bytes is shown and one extra byte is cut", () => {
  assert.equal(SQLITE_LIMITS.blobPreviewBytes, 32);
  const atCap = new Uint8Array(SQLITE_LIMITS.blobPreviewBytes);
  atCap[atCap.length - 1] = 0xab;
  const shown = previewSqliteCell(atCap);
  assert.equal(shown.includes("…"), false);
  assert.equal(shown.endsWith("ab' (32 B)"), true);

  const over = new Uint8Array(SQLITE_LIMITS.blobPreviewBytes + 1);
  over[over.length - 1] = 0xcd;
  const cut = previewSqliteCell(over);
  assert.equal(cut.includes("…"), true);
  assert.equal(cut.endsWith("…' (33 B)"), true);
  assert.equal(cut.includes("cd"), false);
});

test("a SQLite cell preview of exactly 512 characters is shown and one more is cut", () => {
  assert.equal(SQLITE_LIMITS.cellPreviewChars, 512);
  const atCap = `${"x".repeat(SQLITE_LIMITS.cellPreviewChars - 1)}☃`;
  assert.equal(atCap.length, SQLITE_LIMITS.cellPreviewChars);
  const shown = previewSqliteCell(atCap);
  assert.equal(shown.length, SQLITE_LIMITS.cellPreviewChars);
  assert.equal(shown.endsWith("☃"), true);
  assert.equal(shown.includes("…"), false);

  const over = `${"x".repeat(SQLITE_LIMITS.cellPreviewChars - 1)}😀`;
  assert.equal(over.length, SQLITE_LIMITS.cellPreviewChars + 1);
  const cut = previewSqliteCell(over);
  assert.equal(cut.endsWith("…"), true);
  assert.equal(cut.includes("😀"), false);
  assert.equal(/[\uD800-\uDFFF]/.test(cut.slice(0, -1)), false);
});

test("cell formatting for preview, CSV, JSON and SQL", () => {
  const blob = new Uint8Array([0, 255]);
  assert.equal(previewSqliteCell(null), "NULL");
  assert.equal(previewSqliteCell(blob), "x'00ff' (2 B)");
  assert.equal(previewSqliteCell(new Uint8Array(40)).endsWith("…' (40 B)"), true);
  assert.equal(previewSqliteCell("x".repeat(600)).length, SQLITE_LIMITS.cellPreviewChars + 1);
  assert.equal(csvSqliteCell(null), "");
  assert.equal(csvSqliteCell(blob), "00ff");
  assert.equal(jsonSqliteCell(9007199254740993n), "9007199254740993");
  assert.equal(jsonSqliteCell(3n), 3);
  assert.equal(jsonSqliteCell(Number.POSITIVE_INFINITY), null);
  assert.equal(sqlLiteralSqliteCell("Bo'b"), "'Bo''b'");
  assert.equal(sqlLiteralSqliteCell(blob), "X'00ff'");
  assert.equal(sqlLiteralSqliteCell(Number.NEGATIVE_INFINITY), "-9e999");
  assert.equal(quoteSqliteIdentifier("a\"b"), "\"a\"\"b\"");
  assert.equal(leadingSqlKeyword("-- note\n/* x */ with t as (select 1) select * from t"), "WITH");
});

test("opens a read-only copy with schema, details and table paging", () => {
  const engine = new SqliteExplorerEngine(sqlite3);
  const bytes = sampleDatabase();
  const { info, objects } = engine.open(bytes, "sample.db", false);
  assert.equal(info.fileSize, bytes.length);
  assert.equal(info.userVersion, 7);
  assert.equal(info.encoding, "UTF-8");
  assert.equal(info.writable, false);
  assert.deepEqual(objects.map((item) => `${item.type}:${item.name}`), [
    "table:people", "table:teams", "view:names", "index:people_name", "trigger:people_touch",
  ]);
  const detail = engine.detail("people");
  assert.deepEqual(detail.columns.map((column) => column.name), ["id", "name", "avatar", "big", "team_id"]);
  assert.equal(detail.columns[1].notNull, true);
  assert.deepEqual(detail.indexes.map((index) => [index.name, index.columns]), [["people_name", ["name"]]]);
  assert.deepEqual(detail.foreignKeys, [{ table: "teams", from: "team_id", to: "id" }]);
  const summary = engine.browse("people");
  assert.equal(summary.rowCount, 2);
  assert.deepEqual(engine.readRows(0, 10), [
    ["1", "Ann", "x'00ff' (2 B)", "9007199254740993", "1"],
    ["2", "Bo'b", "NULL", "3", "NULL"],
  ]);
  assert.throws(() => engine.run("DELETE FROM people"), (error: unknown) => error instanceof SqliteExplorerError && error.code === "readonly");
  assert.throws(() => engine.browse("missing"), SqliteExplorerError);
});

test("runs scripts: queries materialize, pragmas are captured, errors are SQL errors", () => {
  const engine = new SqliteExplorerEngine(sqlite3);
  engine.open(sampleDatabase(), "sample.db", false);
  const query = engine.run("-- first\nSELECT 1;\nSELECT name, big FROM people ORDER BY id DESC;");
  assert.equal(query.source, "query");
  assert.equal(query.statements, 2);
  assert.deepEqual(query.columns, ["name", "big"]);
  assert.deepEqual(engine.readRows(0, 5), [["Bo'b", "3"], ["Ann", "9007199254740993"]]);
  assert.deepEqual([...engine.iterateRows()], [["Bo'b", 3], ["Ann", 9007199254740993n]]);
  const pragma = engine.run("PRAGMA table_info(teams)");
  assert.equal(pragma.rowCount, 2);
  assert.equal(engine.readRows(1, 1)[0][1], "title");
  const empty = engine.run("SELECT * FROM people WHERE 0 -- trailing comment");
  assert.equal(empty.rowCount, 0);
  assert.throws(() => engine.run("SELEC 1"), (error: unknown) => error instanceof SqliteExplorerError && error.code === "sql" && /syntax error/.test(error.message));
  assert.throws(() => new SqliteExplorerEngine(sqlite3).open(new Uint8Array(4096), "x.db", false), (error: unknown) => error instanceof SqliteExplorerError && error.code === "not-sqlite");
});

test("a writable copy accepts changes and exports a database with them", () => {
  const engine = new SqliteExplorerEngine(sqlite3);
  engine.open(sampleDatabase(), "sample.db", true);
  const changed = engine.run("CREATE TABLE notes(t TEXT); INSERT INTO notes VALUES ('a'), ('b'); UPDATE people SET name = 'Al' WHERE id = 1;");
  assert.equal(changed.source, "changes");
  assert.equal(changed.statements, 3);
  assert.equal(changed.changes, 3);
  const returning = engine.run("INSERT INTO notes VALUES ('c') RETURNING t");
  assert.equal(returning.source, "query");
  assert.deepEqual(engine.readRows(0, 5), [["c"]]);
  const reopened = new SqliteExplorerEngine(sqlite3);
  const { objects } = reopened.open(engine.exportDatabase(), "copy.db", false);
  assert.ok(objects.some((item) => item.name === "notes"));
  reopened.run("SELECT count(*) AS n FROM notes");
  assert.deepEqual(reopened.readRows(0, 1), [["3"]]);
  assert.equal(reopened.resultName(), "query_result");
});

test("empty file, corrupt pages and the size caps are refused before work", () => {
  assert.equal(sqliteDatabaseTooLarge(0), false);
  assert.equal(sqliteDatabaseTooLarge(SQLITE_LIMITS.maxDatabaseBytes), false);
  assert.equal(sqliteDatabaseTooLarge(SQLITE_LIMITS.maxDatabaseBytes + 1), true);
  assert.equal(sqliteSqlTooLarge(SQLITE_LIMITS.maxSqlChars), false);
  assert.equal(sqliteSqlTooLarge(SQLITE_LIMITS.maxSqlChars + 1), true);

  assert.throws(
    () => new SqliteExplorerEngine(sqlite3).open(new Uint8Array(0), "empty.db", false),
    (error: unknown) => error instanceof SqliteExplorerError && error.code === "not-sqlite",
  );

  const corrupt = sampleDatabase();
  corrupt.fill(0x5a, 100);
  assert.equal(hasSqliteHeader(corrupt), true);
  assert.throws(
    () => new SqliteExplorerEngine(sqlite3).open(corrupt, "corrupt.db", false),
    (error: unknown) => error instanceof SqliteExplorerError && error.code === "corrupt",
  );

  const sample = sampleDatabase();
  const limits = SQLITE_LIMITS as { maxDatabaseBytes: number; maxSqlChars: number };
  const savedBytes = limits.maxDatabaseBytes;
  const savedSql = limits.maxSqlChars;
  try {
    limits.maxDatabaseBytes = sample.length;
    const atCap = new SqliteExplorerEngine(sqlite3);
    assert.equal(atCap.open(sample, "at-cap.db", false).info.fileSize, sample.length);
    atCap.close();
    limits.maxDatabaseBytes = sample.length - 1;
    assert.throws(
      () => new SqliteExplorerEngine(sqlite3).open(sample, "over-cap.db", false),
      (error: unknown) => error instanceof SqliteExplorerError && error.code === "file-too-large",
    );

    limits.maxDatabaseBytes = savedBytes;
    const sqlEngine = new SqliteExplorerEngine(sqlite3);
    sqlEngine.open(sampleDatabase(), "sql.db", false);
    limits.maxSqlChars = "SELECT 1".length;
    assert.equal(sqlEngine.run("SELECT 1").rowCount, 1);
    limits.maxSqlChars = "SELECT 1".length - 1;
    assert.throws(
      () => sqlEngine.run("SELECT 1"),
      (error: unknown) => error instanceof SqliteExplorerError && error.code === "sql-too-large",
    );
  } finally {
    limits.maxDatabaseBytes = savedBytes;
    limits.maxSqlChars = savedSql;
  }
});

test("a replacement open closes the previous database handle", () => {
  const firstBytes = sampleDatabase();
  const secondBytes = sampleDatabase();
  const corruptBytes = sampleDatabase();
  corruptBytes.fill(0x5a, 100);
  const thirdBytes = sampleDatabase();
  const probe = new sqlite3.oo1.DB();
  const prototype = Object.getPrototypeOf(probe) as { close?: (this: unknown) => unknown };
  probe.close();
  assert.equal(typeof prototype.close, "function");
  const original = prototype.close!;
  let closes = 0;
  prototype.close = function (this: unknown) {
    closes += 1;
    return original.call(this);
  };
  try {
    const engine = new SqliteExplorerEngine(sqlite3);
    engine.open(firstBytes, "first.db", true);
    engine.run("CREATE TABLE extra(id INTEGER); INSERT INTO extra VALUES (7);");
    const started = closes;
    engine.open(secondBytes, "second.db", false);
    assert.equal(closes - started, 1, "the first database is closed before the next copy is installed");
    assert.throws(
      () => engine.browse("extra"),
      (error: unknown) => error instanceof SqliteExplorerError && error.code === "unknown-object",
    );
    assert.equal(engine.browse("people").rowCount, 2);

    const beforeCorrupt = closes;
    assert.throws(
      () => engine.open(corruptBytes, "bad.db", false),
      (error: unknown) => error instanceof SqliteExplorerError && error.code === "corrupt",
    );
    assert.equal(closes - beforeCorrupt, 2, "the live database and the rejected copy are both closed");
    assert.throws(
      () => engine.browse("people"),
      (error: unknown) => error instanceof SqliteExplorerError && error.code === "no-database",
    );

    const beforeThird = closes;
    engine.open(thirdBytes, "third.db", false);
    assert.equal(closes - beforeThird, 0, "the rejected open left no handle to close");
    assert.equal(engine.browse("people").rowCount, 2);
    const beforeFinal = closes;
    engine.close();
    assert.equal(closes - beforeFinal, 1);
    assert.throws(
      () => engine.run("SELECT 1"),
      (error: unknown) => error instanceof SqliteExplorerError && error.code === "no-database",
    );
  } finally {
    prototype.close = original;
  }
});
