import assert from "node:assert/strict";
import test from "node:test";
import { fallbackExportTooLarge } from "../src/scripts/stream-save.ts";
import { encodeCsvRow } from "../src/tools/explorer-delimited.ts";
import {
  CSV_CHUNK_BYTES,
  CSV_MAX_COLUMNS,
  CSV_MAX_EXPORT_BYTES,
  CSV_MAX_FIELD_BYTES,
  CSV_MAX_RANGE_ROWS,
  CSV_MAX_RECORDS,
  CSV_MAX_RECORD_BYTES,
  csvRangeOutOfRange,
  csvRecordLimitReached,
  CsvByteParser,
  CsvParserError,
  csvRecordMatches,
  compareCsvDecimals,
  detectCsvDelimiter,
  normalizeCsvHeaders,
  normalizeCsvDecimal,
  type CsvDelimiter,
  type CsvEncoding,
  type CsvParsedRecord,
} from "../src/tools/csv-explorer.ts";

test("a CSV export whose bytes sum to exactly 512 MiB is kept and one extra byte is refused", () => {
  const cap = CSV_MAX_EXPORT_BYTES;
  assert.equal(cap, 512 * 1024 * 1024);
  assert.equal(fallbackExportTooLarge(0, cap, cap), false);
  assert.equal(fallbackExportTooLarge(cap - 1, 1, cap), false);
  assert.equal(fallbackExportTooLarge(cap, 1, cap), true);
});

test("a CSV file of exactly 100 million records is kept and one more record is refused", () => {
  assert.equal(CSV_MAX_RECORDS, 100_000_000);
  assert.equal(csvRecordLimitReached(CSV_MAX_RECORDS - 1), false);
  assert.equal(csvRecordLimitReached(CSV_MAX_RECORDS), true);
  assert.equal(csvRecordLimitReached(0), false);
});

test("a CSV table page of exactly 250 rows is accepted and one more row is refused", () => {
  assert.equal(CSV_MAX_RANGE_ROWS, 250);
  assert.equal(csvRangeOutOfRange(0, CSV_MAX_RANGE_ROWS), false);
  assert.equal(csvRangeOutOfRange(0, 0), false);
  assert.equal(csvRangeOutOfRange(0, CSV_MAX_RANGE_ROWS + 1), true);
  assert.equal(csvRangeOutOfRange(-1, 1), true);
  assert.equal(csvRangeOutOfRange(1.5, 1), true);
});

function parseChunks(bytes: Uint8Array, encoding: CsvEncoding, delimiter: CsvDelimiter, chunkSizes: readonly number[]): CsvParsedRecord[] {
  const records: CsvParsedRecord[] = [];
  const parser = new CsvByteParser(encoding, delimiter, 0, (record) => { records.push(record); });
  let offset = 0;
  let chunk = 0;
  while (offset < bytes.length) {
    const size = chunkSizes[chunk++ % chunkSizes.length];
    const end = Math.min(bytes.length, offset + size);
    parser.push(bytes.subarray(offset, end), offset);
    offset = end;
  }
  parser.finish(bytes.length);
  return records;
}

function utf16Bytes(text: string, bigEndian: boolean): Uint8Array {
  const bytes = new Uint8Array(text.length * 2);
  for (let index = 0; index < text.length; index++) {
    const code = text.charCodeAt(index);
    bytes[index * 2 + (bigEndian ? 1 : 0)] = code & 0xff;
    bytes[index * 2 + (bigEndian ? 0 : 1)] = code >>> 8;
  }
  return bytes;
}

test("CSV parser preserves escaped quotes, multiline fields and UTF-8 across byte boundaries", () => {
  const input = 'id,text\r\n1,"snowman ☃\r\nand ""quotes"""\r\n2,done';
  const records = parseChunks(new TextEncoder().encode(input), "utf-8", ",", [1, 2, 5, 3]);
  assert.deepEqual(records.map((record) => record.fields), [
    ["id", "text"],
    ["1", 'snowman ☃\r\nand "quotes"'],
    ["2", "done"],
  ]);
  assert.equal(records[2].start, new TextEncoder().encode('id,text\r\n1,"snowman ☃\r\nand ""quotes"""\r\n').byteLength);
});

test("CSV parser accepts UTF-16 code units and CRLF split between odd chunks", () => {
  const input = 'α\t"β\r\nγ"\r\nδ\tε';
  for (const [encoding, bigEndian] of [["utf-16le", false], ["utf-16be", true]] as const) {
    const records = parseChunks(utf16Bytes(input, bigEndian), encoding, "\t", [3, 1, 7]);
    assert.deepEqual(records.map((record) => record.fields), [["α", "β\r\nγ"], ["δ", "ε"]]);
  }
});

test("CSV parser preserves embedded FEFF at UTF-8 and UTF-16 field starts", () => {
  const text = "left,\ufeffright";
  const utf8 = parseChunks(new TextEncoder().encode(text), "utf-8", ",", [2, 1, 4]);
  const utf16 = parseChunks(utf16Bytes(text, false), "utf-16le", ",", [3, 5, 1]);
  assert.deepEqual(utf8.map((record) => record.fields), [["left", "\ufeffright"]]);
  assert.deepEqual(utf16.map((record) => record.fields), [["left", "\ufeffright"]]);
});

test("CSV quoted field that crosses a 1 MiB worker chunk matches one read", () => {
  const snowman = "☃";
  const pad = "x".repeat(CSV_CHUNK_BYTES - 4);
  const input = `a,"${pad}${snowman},\r\nmore"\r\n2,done`;
  const bytes = new TextEncoder().encode(input);
  const cut = CSV_CHUNK_BYTES;
  assert.equal(bytes[cut - 1], 0xe2);
  assert.equal(bytes[cut], 0x98);
  assert.equal(bytes[cut + 1], 0x83);

  const split = parseChunks(bytes, "utf-8", ",", [cut]);
  const whole = parseChunks(bytes, "utf-8", ",", [bytes.length]);
  assert.equal(split.length, 2);
  assert.equal(whole.length, split.length);
  for (let record = 0; record < split.length; record++) {
    assert.equal(split[record].start, whole[record].start, `start ${record}`);
    assert.equal(split[record].end, whole[record].end, `end ${record}`);
    assert.equal(split[record].fields.length, whole[record].fields.length, `fields ${record}`);
    for (let field = 0; field < split[record].fields.length; field++) {
      const actual = split[record].fields[field];
      const expected = whole[record].fields[field];
      if (actual === expected) continue;
      let at = 0;
      const limit = Math.min(actual.length, expected.length);
      while (at < limit && actual[at] === expected[at]) at++;
      assert.fail(`record ${record} field ${field} differs at ${at} (${actual.length} vs ${expected.length})`);
    }
  }

  const quoted = split[0].fields[1];
  const quotedBytes = new TextEncoder().encode(quoted).byteLength;
  assert.equal(split[0].fields[0], "a");
  assert.ok(quotedBytes > cut && quotedBytes <= CSV_MAX_FIELD_BYTES);
  assert.equal(quoted.includes(`${snowman},\r\n`), true);
  assert.deepEqual(split[1].fields, ["2", "done"]);
  assert.equal(split[1].start, bytes.length - new TextEncoder().encode("2,done").byteLength);
});

test("CSV field of exactly 2 MiB is kept and one extra byte is refused", () => {
  assert.equal(CSV_MAX_FIELD_BYTES, 2 * 1024 * 1024);
  const cap = CSV_MAX_FIELD_BYTES;
  const atCap = new Uint8Array(cap + 1);
  atCap.fill(0x78);
  atCap[cap - 3] = 0xe2;
  atCap[cap - 2] = 0x98;
  atCap[cap - 1] = 0x83;
  atCap[cap] = 0x0a;

  const records = parseChunks(atCap, "utf-8", ",", [atCap.length]);
  assert.equal(records.length, 1);
  assert.equal(records[0].fields.length, 1);
  const field = records[0].fields[0];
  assert.equal(new TextEncoder().encode(field).byteLength, cap);
  assert.equal(field.endsWith("☃"), true);
  assert.equal(field.startsWith("x"), true);
  assert.equal(records[0].start, 0);
  assert.equal(records[0].end, cap + 1);

  const over = new Uint8Array(cap + 2);
  over.fill(0x78);
  over[cap + 1] = 0x0a;
  assert.throws(
    () => parseChunks(over, "utf-8", ",", [over.length]),
    (error: unknown) => error instanceof CsvParserError && error.code === "field-too-large",
  );
});

test("a CSV record of exactly 512 fields is kept and one extra field is refused", () => {
  assert.equal(CSV_MAX_COLUMNS, 512);
  const atCap = new Uint8Array(CSV_MAX_COLUMNS);
  atCap.fill(0x2c);
  atCap[CSV_MAX_COLUMNS - 1] = 0x0a;
  const records = parseChunks(atCap, "utf-8", ",", [atCap.length]);
  assert.equal(records.length, 1);
  assert.equal(records[0].fields.length, CSV_MAX_COLUMNS);
  assert.equal(records[0].fields.every((field) => field === ""), true);

  const over = new Uint8Array(CSV_MAX_COLUMNS + 1);
  over.fill(0x2c);
  over[CSV_MAX_COLUMNS] = 0x0a;
  assert.throws(
    () => parseChunks(over, "utf-8", ",", [over.length]),
    (error: unknown) => error instanceof CsvParserError && error.code === "too-many-columns",
  );
});

test("a CSV record of exactly 8 MiB is kept and one extra byte is refused", () => {
  assert.equal(CSV_MAX_RECORD_BYTES, 8 * 1024 * 1024);
  const cap = CSV_MAX_RECORD_BYTES;
  const fieldBytes = CSV_MAX_FIELD_BYTES - 1;
  assert.equal(fieldBytes * 4 + 4, cap);

  const plant = (bytes: Uint8Array, newlineAt: number) => {
    bytes.fill(0x78);
    bytes[fieldBytes] = 0x2c;
    bytes[2 * fieldBytes + 1] = 0x2c;
    bytes[3 * fieldBytes + 2] = 0x2c;
    bytes[newlineAt - 3] = 0xe2;
    bytes[newlineAt - 2] = 0x98;
    bytes[newlineAt - 1] = 0x83;
    bytes[newlineAt] = 0x0a;
  };

  const atCap = new Uint8Array(cap);
  plant(atCap, cap - 1);
  const records = parseChunks(atCap, "utf-8", ",", [atCap.length]);
  assert.equal(records.length, 1);
  assert.equal(records[0].fields.length, 4);
  assert.equal(records[0].start, 0);
  assert.equal(records[0].end, cap);
  const encoder = new TextEncoder();
  for (const field of records[0].fields) assert.equal(encoder.encode(field).byteLength, fieldBytes);
  assert.equal(records[0].fields[0].startsWith("x"), true);
  assert.equal(records[0].fields[3].endsWith("☃"), true);

  const over = new Uint8Array(cap + 1);
  plant(over, cap);
  assert.throws(
    () => parseChunks(over, "utf-8", ",", [over.length]),
    (error: unknown) => error instanceof CsvParserError && error.code === "record-too-large",
  );
});

test("CSV parser rejects malformed quotes instead of silently repairing them", () => {
  const bytes = new TextEncoder().encode('a,"unterminated');
  assert.throws(
    () => parseChunks(bytes, "utf-8", ",", [4]),
    (error: unknown) => error instanceof CsvParserError && error.code === "malformed-csv",
  );
  const trailing = new TextEncoder().encode('a,"closed"x');
  assert.throws(
    () => parseChunks(trailing, "utf-8", ",", [2]),
    (error: unknown) => error instanceof CsvParserError && error.code === "malformed-csv",
  );
});

test("delimiter detection ignores separators inside quotes and favors consistent records", () => {
  assert.equal(detectCsvDelimiter('a;b;c\r\n1;"x,y";3\r\n4;5;6'), ";");
  assert.equal(detectCsvDelimiter('a\tb\n1\t2\n3\t4'), "\t");
  assert.equal(detectCsvDelimiter('single column\nsecond row'), ",");
});

test("delimiter detection recognizes quoted non-first fields in headerless records", () => {
  const input = '1,"a;b;c;d"\r\n2,"e;f;g;h"\r\n';
  assert.equal(detectCsvDelimiter(input), ",");
});

test("delimiter detection ignores candidate separators across quoted multiline fields", () => {
  const input = 'id,note\r\n1,"a;b;c;d\nx;y;z;v\np;q;r;s"\r\n2,"e;f;g;h\nx;y;z;v\np;q;r;s"\r\n';
  assert.equal(detectCsvDelimiter(input), ",");
});

test("header normalization gives blank and duplicate names deterministic unique labels", () => {
  assert.deepEqual(normalizeCsvHeaders(["", "name", "name", "Column 1"], 5), {
    labels: ["Column 1", "name", "name (2)", "Column 1 (2)", "Column 5"],
    blankCount: 2,
    duplicateCount: 2,
  });
});

test("filters use selected columns and strict locale-independent numeric text", () => {
  const row = ["Alpha", "1.25e2", "1,25"];
  assert.equal(csvRecordMatches(row, { operator: "contains", query: "alp", columns: [0], caseSensitive: false }), true);
  assert.equal(csvRecordMatches(row, { operator: "gt", query: "100", columns: [1], caseSensitive: false }), true);
  assert.equal(csvRecordMatches(row, { operator: "gt", query: "1", columns: [2], caseSensitive: false }), false);
});

test("numeric filters compare arbitrary-precision decimal and exponent lexemes exactly", () => {
  assert.equal(csvRecordMatches(["9007199254740993"], {
    operator: "gt", query: "9007199254740992", columns: [0], caseSensitive: false,
  }), true);
  assert.equal(csvRecordMatches(["0.10000000000000000001"], {
    operator: "gt", query: "0.1", columns: [0], caseSensitive: false,
  }), true);
  assert.equal(csvRecordMatches(["-9007199254740993"], {
    operator: "lt", query: "-9007199254740992", columns: [0], caseSensitive: false,
  }), true);
  const exponent = normalizeCsvDecimal("1.2300e3");
  const expanded = normalizeCsvDecimal("123e1");
  assert.ok(exponent);
  assert.ok(expanded);
  assert.equal(compareCsvDecimals(exponent, expanded), 0);
  assert.equal(csvRecordMatches(["1e100000000000000000000"], {
    operator: "gt", query: "9e99999999999999999999", columns: [0], caseSensitive: false,
  }), true);
});

test("CSV export quoting and formula protection preserve Unicode and embedded newlines", () => {
  assert.equal(encodeCsvRow(["plain", 'a,"b"', "line\r\nbreak", "☃"]), 'plain,"a,""b""","line\r\nbreak",☃');
  assert.equal(encodeCsvRow(["=2+2", " \t@SUM(A1:A2)", "-7", "+cmd"]), "'=2+2,' \t@SUM(A1:A2),'-7,'+cmd");
  assert.equal(encodeCsvRow(["=2+2"], false), "=2+2");
});
