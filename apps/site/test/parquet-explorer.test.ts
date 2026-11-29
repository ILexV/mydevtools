import assert from "node:assert/strict";
import { test } from "node:test";
import { brotliCompressSync, gzipSync } from "node:zlib";
import { parquetWriteBuffer } from "hyparquet-writer";
import type { AsyncBuffer } from "hyparquet";
import {
  assertExportableValue,
  formatParquetCell,
  hasParquetMagic,
  PARQUET_MAX_CELL_CHARS,
  PARQUET_INSPECT_CHARS,
  PARQUET_MAX_EXPORT_BYTES,
  PARQUET_MAX_COLUMNS,
  PARQUET_MAX_LISTED_ROW_GROUPS,
  PARQUET_MAX_READ_ROWS,
  PARQUET_MAX_METADATA_PAIRS,
  PARQUET_META_CHARS,
  PARQUET_PREVIEW_CHARS,
  ParquetExplorerError,
  clipParquetMeta,
  takeParquetMetadataPairs,
  parquetColumnCountTooLarge,
  parquetExportBytesTooLarge,
  parquetListedRowGroups,
  parquetReadWindowInvalid,
  parquetJsonValue,
  parquetTypeLabel,
  uniqueColumnLabels,
} from "../src/tools/parquet-explorer.ts";
import { exportParquet, openParquet, readParquetRows } from "../src/tools/parquet-explorer-io.ts";

const BIG_INT = 9007199254740993n;

function sampleColumns() {
  return [
    { name: "name", data: ["Ada", null, "=1+1"], type: "STRING" as const, nullable: true },
    { name: "id", data: [BIG_INT, 1n, 0n], type: "INT64" as const },
    { name: "ok", data: [true, false, true], type: "BOOLEAN" as const },
    { name: "amount", data: [1.5, null, 2], type: "DOUBLE" as const, nullable: true },
    { name: "when", data: [new Date("2020-01-02T03:04:05.000Z"), null, new Date("2024-05-06T07:08:09.000Z")], type: "TIMESTAMP" as const, nullable: true },
    { name: "raw", data: [new Uint8Array([0x0a, 0xff]), null, new Uint8Array([1])], type: "BYTE_ARRAY" as const, nullable: true },
  ];
}

function writeSample(codec: "UNCOMPRESSED" | "SNAPPY" | "GZIP" | "BROTLI") {
  return parquetWriteBuffer({
    columnData: sampleColumns(),
    codec,
    compressors: {
      GZIP: (input: Uint8Array) => gzipSync(input),
      BROTLI: (input: Uint8Array) => brotliCompressSync(input),
    },
    rowGroupSize: 2,
  });
}

test("parquet labels keep logical types and disambiguate duplicate names", () => {
  assert.equal(parquetTypeLabel({ physical: "BYTE_ARRAY", logical: "UTF8" }), "STRING");
  assert.equal(parquetTypeLabel({ physical: "INT64", logical: "TIMESTAMP_MILLIS" }), "TIMESTAMP_MILLIS");
  assert.equal(parquetTypeLabel({ logical: "DECIMAL", precision: 10, scale: 2 }), "DECIMAL(10,2)");
  assert.equal(parquetTypeLabel({ logical: "INTEGER", bitWidth: 64, signed: false }), "UINT64");
  const labels = uniqueColumnLabels(["id", "", "id"]);
  assert.deepEqual(labels.labels, ["id", "Column 2", "id (2)"]);
  assert.equal(labels.duplicateCount, 1);
});

test("parquet cell text keeps int64 spelling, timestamps, nulls and hex", () => {
  assert.equal(formatParquetCell(BIG_INT).text, "9007199254740993");
  assert.equal(formatParquetCell(null).text, "");
  assert.equal(formatParquetCell(false).text, "false");
  assert.equal(formatParquetCell(new Date("2020-01-02T03:04:05.000Z")).text, "2020-01-02T03:04:05.000Z");
  assert.equal(formatParquetCell(new Uint8Array([0x0a, 0xff])).text, "0aff");
  assert.equal(parquetJsonValue(BIG_INT), "9007199254740993");
  assert.equal(parquetJsonValue(null), null);
  const clipped = formatParquetCell("abcdef", 3);
  assert.equal(clipped.truncated, true);
  assert.equal(clipped.text, "abc…");
});

test("parquet metadata of exactly 200 characters is shown and one more is cut", () => {
  assert.equal(PARQUET_META_CHARS, 200);
  const atCap = `${"x".repeat(PARQUET_META_CHARS - 1)}☃`;
  assert.equal(atCap.length, PARQUET_META_CHARS);
  assert.equal(clipParquetMeta(atCap), atCap);
  assert.equal(clipParquetMeta(""), "");
  assert.equal(clipParquetMeta(undefined), "");

  const over = `${"x".repeat(PARQUET_META_CHARS)}☃`;
  const cut = clipParquetMeta(over);
  assert.equal(cut.length, PARQUET_META_CHARS + 1);
  assert.equal(cut.endsWith("…"), true);
  assert.equal(cut.includes("☃"), false);

  const split = `${"x".repeat(PARQUET_META_CHARS - 1)}😀`;
  assert.equal(split.length, PARQUET_META_CHARS + 1);
  const splitCut = clipParquetMeta(split);
  assert.equal(splitCut.length, PARQUET_META_CHARS + 1);
  assert.equal(splitCut.charCodeAt(PARQUET_META_CHARS - 1), 0xd83d);
  assert.equal(splitCut.includes("\uDE00"), false);
  assert.equal(splitCut.endsWith("…"), true);
});

test("parquet metadata of exactly 12 pairs is kept and one more pair is left out", () => {
  assert.equal(PARQUET_MAX_METADATA_PAIRS, 12);
  const twelve = Array.from({ length: PARQUET_MAX_METADATA_PAIRS }, (_, index) => `k${index}`);
  const atCap = takeParquetMetadataPairs(twelve);
  assert.equal(atCap.pairs.length, PARQUET_MAX_METADATA_PAIRS);
  assert.equal(atCap.truncated, false);
  assert.equal(atCap.pairs[PARQUET_MAX_METADATA_PAIRS - 1], "k11");

  const over = takeParquetMetadataPairs([...twelve, "extra"]);
  assert.equal(over.pairs.length, PARQUET_MAX_METADATA_PAIRS);
  assert.equal(over.truncated, true);
  assert.equal(over.pairs.includes("extra"), false);

  const empty = takeParquetMetadataPairs([]);
  assert.equal(empty.pairs.length, 0);
  assert.equal(empty.truncated, false);
});

test("a parquet cell preview of exactly 512 characters is shown and one more is cut", () => {
  assert.equal(PARQUET_PREVIEW_CHARS, 512);
  const atCap = `${"x".repeat(PARQUET_PREVIEW_CHARS - 1)}☃`;
  assert.equal(atCap.length, PARQUET_PREVIEW_CHARS);
  const shown = formatParquetCell(atCap);
  assert.equal(shown.truncated, false);
  assert.equal(shown.text.length, PARQUET_PREVIEW_CHARS);
  assert.equal(shown.text.endsWith("☃"), true);

  const over = `${"x".repeat(PARQUET_PREVIEW_CHARS)}☃`;
  const cut = formatParquetCell(over);
  assert.equal(cut.truncated, true);
  assert.equal(cut.text.length, PARQUET_PREVIEW_CHARS + 1);
  assert.equal(cut.text.endsWith("…"), true);
  assert.equal(cut.text.includes("☃"), false);

  const split = `${"x".repeat(PARQUET_PREVIEW_CHARS - 1)}😀`;
  assert.equal(split.length, PARQUET_PREVIEW_CHARS + 1);
  const backed = formatParquetCell(split);
  assert.equal(backed.truncated, true);
  assert.equal(backed.text.includes("\uD83D"), false);
  assert.equal(backed.text.endsWith("…"), true);
  assert.equal(backed.text.length, PARQUET_PREVIEW_CHARS);
});

test("a parquet export of exactly 512 MiB is kept and one extra byte is refused", () => {
  assert.equal(PARQUET_MAX_EXPORT_BYTES, 512 * 1024 * 1024);
  assert.equal(parquetExportBytesTooLarge(0, PARQUET_MAX_EXPORT_BYTES, PARQUET_MAX_EXPORT_BYTES), false);
  assert.equal(parquetExportBytesTooLarge(0, PARQUET_MAX_EXPORT_BYTES + 1, PARQUET_MAX_EXPORT_BYTES), true);
  assert.equal(parquetExportBytesTooLarge(PARQUET_MAX_EXPORT_BYTES - 1, 1, PARQUET_MAX_EXPORT_BYTES), false);
  assert.equal(parquetExportBytesTooLarge(PARQUET_MAX_EXPORT_BYTES, 1, PARQUET_MAX_EXPORT_BYTES), true);
});

test("a parquet inspector value of exactly 64 KiB is shown and one more character is cut", () => {
  assert.equal(PARQUET_INSPECT_CHARS, 64 * 1024);
  const atCap = `${"x".repeat(PARQUET_INSPECT_CHARS - 1)}☃`;
  assert.equal(atCap.length, PARQUET_INSPECT_CHARS);
  const shown = formatParquetCell(atCap, PARQUET_INSPECT_CHARS);
  assert.equal(shown.truncated, false);
  assert.equal(shown.text.length, PARQUET_INSPECT_CHARS);
  assert.equal(shown.text.endsWith("☃"), true);

  const over = `${"x".repeat(PARQUET_INSPECT_CHARS)}☃`;
  const cut = formatParquetCell(over, PARQUET_INSPECT_CHARS);
  assert.equal(cut.truncated, true);
  assert.equal(cut.text.length, PARQUET_INSPECT_CHARS + 1);
  assert.equal(cut.text.endsWith("…"), true);
  assert.equal(cut.text.includes("☃"), false);

  const split = `${"x".repeat(PARQUET_INSPECT_CHARS - 1)}😀`;
  assert.equal(split.length, PARQUET_INSPECT_CHARS + 1);
  const backed = formatParquetCell(split, PARQUET_INSPECT_CHARS);
  assert.equal(backed.truncated, true);
  assert.equal(backed.text.includes("\uD83D"), false);
  assert.equal(backed.text.endsWith("…"), true);
  assert.equal(backed.text.length, PARQUET_INSPECT_CHARS);
});

test("a parquet cell of exactly 1 MiB is exported and one extra character is refused", () => {
  assert.equal(PARQUET_MAX_CELL_CHARS, 1024 * 1024);
  const atCap = `${"x".repeat(PARQUET_MAX_CELL_CHARS - 1)}☃`;
  assert.equal(atCap.length, PARQUET_MAX_CELL_CHARS);
  assert.doesNotThrow(() => assertExportableValue(atCap));
  const shown = formatParquetCell(atCap, PARQUET_MAX_CELL_CHARS);
  assert.equal(shown.truncated, false);
  assert.equal(shown.text.length, PARQUET_MAX_CELL_CHARS);
  assert.equal(shown.text.endsWith("☃"), true);

  const over = `${"x".repeat(PARQUET_MAX_CELL_CHARS - 1)}😀`;
  assert.equal(over.length, PARQUET_MAX_CELL_CHARS + 1);
  assert.throws(
    () => assertExportableValue(over),
    (error) => error instanceof ParquetExplorerError && error.code === "cell-too-large",
  );
  const cut = formatParquetCell(over, PARQUET_MAX_CELL_CHARS);
  assert.equal(cut.truncated, true);
  assert.equal(cut.text.endsWith("…"), true);
  assert.equal(cut.text.includes("😀"), false);
  assert.equal(/[\uD800-\uDFFF]/.test(cut.text), false);

  assert.doesNotThrow(() => assertExportableValue(new Uint8Array(PARQUET_MAX_CELL_CHARS)));
  assert.throws(
    () => assertExportableValue(new Uint8Array(PARQUET_MAX_CELL_CHARS + 1)),
    (error) => error instanceof ParquetExplorerError && error.code === "cell-too-large",
  );
});

test("parquet magic accepts PAR1 at both ends and rejects other bytes", () => {
  const mark = new Uint8Array([0x50, 0x41, 0x52, 0x31]);
  assert.equal(hasParquetMagic(mark, mark), true);
  assert.equal(hasParquetMagic(new Uint8Array([1, 2, 3, 4]), mark), false);
});

for (const codec of ["UNCOMPRESSED", "SNAPPY", "GZIP", "BROTLI"] as const) {
  test(`parquet ${codec} footer exposes schema, row groups and a column window`, async () => {
    const file = writeSample(codec);
    const summary = await openParquet(file);
    assert.equal(summary.rows, 3);
    assert.equal(summary.rowGroupCount, 2);
    assert.equal(summary.rowGroups.length, 2);
    assert.ok(summary.rowGroupBytes > 0);
    assert.equal(summary.columns.map((column) => column.typeLabel).join(","), "STRING,INT64,BOOLEAN,DOUBLE,TIMESTAMP_MILLIS,BYTE_ARRAY");
    assert.equal(summary.columns[0].codecs[0], codec);
    const rows = await readParquetRows(file, summary, 0, 2, [0, 1], 80);
    assert.deepEqual(rows, [
      ["Ada", "9007199254740993"],
      ["", "1"],
    ]);
    const binary = await readParquetRows(file, summary, 0, 1, [5], 80);
    assert.deepEqual(binary, [["0aff"]]);
    const exported = await exportParquet(file, summary, {
      columns: [0, 1],
      format: "jsonl",
      includeHeader: false,
      protectFormulas: true,
      bom: false,
    });
    const first = JSON.parse(new TextDecoder().decode(exported.bytes).split("\n")[0]) as { name: string; id: string };
    assert.equal(first.name, "Ada");
    assert.equal(first.id, "9007199254740993");
    assert.equal(exported.rowCount, 3);
  });
}

test("parquet csv export protects formula cells and stops at the byte cap", async () => {
  const file = writeSample("UNCOMPRESSED");
  const summary = await openParquet(file);
  const exported = await exportParquet(file, summary, {
    columns: [0],
    format: "csv",
    includeHeader: true,
    protectFormulas: true,
    bom: true,
  });
  assert.deepEqual([...exported.bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
  const text = new TextDecoder().decode(exported.bytes);
  assert.ok(text.includes("'=1+1"));
  await assert.rejects(
    exportParquet(file, summary, {
      columns: [0, 1, 2, 3, 4, 5],
      format: "csv",
      includeHeader: true,
      protectFormulas: true,
      bom: false,
      maxBytes: 16,
    }),
    (error: unknown) => error instanceof Error && error.message.includes("512") || (error as { code?: string }).code === "export-too-large",
  );
});

test("a parquet table request of exactly 500 rows is accepted and one more row is refused", () => {
  assert.equal(PARQUET_MAX_READ_ROWS, 500);
  assert.equal(parquetReadWindowInvalid(0, PARQUET_MAX_READ_ROWS, PARQUET_MAX_READ_ROWS), false);
  assert.equal(parquetReadWindowInvalid(0, PARQUET_MAX_READ_ROWS + 1, PARQUET_MAX_READ_ROWS + 1), true);
  assert.equal(parquetReadWindowInvalid(0, 0, 0), false);
  assert.equal(parquetReadWindowInvalid(10, 1, 10), false);
  assert.equal(parquetReadWindowInvalid(11, 1, 10), true);
  assert.equal(parquetReadWindowInvalid(-1, 1, 10), true);
  assert.equal(parquetReadWindowInvalid(0, -1, 10), true);
});

test("a parquet summary lists exactly 500 row groups and leaves one more out", () => {
  assert.equal(PARQUET_MAX_LISTED_ROW_GROUPS, 500);
  const atCap = parquetListedRowGroups(PARQUET_MAX_LISTED_ROW_GROUPS);
  assert.equal(atCap.listed, PARQUET_MAX_LISTED_ROW_GROUPS);
  assert.equal(atCap.truncated, false);
  const over = parquetListedRowGroups(PARQUET_MAX_LISTED_ROW_GROUPS + 1);
  assert.equal(over.listed, PARQUET_MAX_LISTED_ROW_GROUPS);
  assert.equal(over.truncated, true);
  const empty = parquetListedRowGroups(0);
  assert.equal(empty.listed, 0);
  assert.equal(empty.truncated, false);
});

test("a parquet file of exactly 512 columns is accepted and one more column is refused", () => {
  assert.equal(PARQUET_MAX_COLUMNS, 512);
  assert.equal(parquetColumnCountTooLarge(PARQUET_MAX_COLUMNS), false);
  assert.equal(parquetColumnCountTooLarge(PARQUET_MAX_COLUMNS + 1), true);
  assert.equal(parquetColumnCountTooLarge(0), false);
});

test("parquet open rejects an empty buffer, a non-parquet file and too many columns", async () => {
  const empty: AsyncBuffer = { byteLength: 0, slice: () => new ArrayBuffer(0) };
  await assert.rejects(openParquet(empty), (error: { code?: string }) => error.code === "empty");
  await assert.rejects(openParquet(new Uint8Array([1, 2, 3, 4]).buffer), (error: { code?: string }) => error.code === "invalid");
  const wide = parquetWriteBuffer({
    columnData: Array.from({ length: PARQUET_MAX_COLUMNS + 1 }, (_, index) => ({
      name: `c${index}`,
      data: [index],
      type: "INT32" as const,
    })),
    codec: "UNCOMPRESSED",
  });
  await assert.rejects(openParquet(wide), (error: { code?: string }) => error.code === "too-many-columns");
});
