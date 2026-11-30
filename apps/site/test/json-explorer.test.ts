import { test } from "node:test";
import assert from "node:assert/strict";
import { fallbackExportTooLarge } from "../src/scripts/stream-save.ts";
import {
  addDiscoveredColumns,
  JSON_EXPLORER_LIMITS,
  JsonExplorerError,
  ORDINARY_JSON_MAX_BYTES,
  ORDINARY_JSON_MIN_BYTES,
  ordinaryJsonFileTooLarge,
  ordinaryJsonLimitOutOfRange,
  JSON_DEPTH_MIN,
  JSONL_RECORD_MAX_BYTES,
  JSONL_RECORD_MIN_BYTES,
  clampJsonRowCount,
  clampJsonRowStart,
  clampJsonTreeCount,
  clampJsonTreeStart,
  jsonColumnSampleIncludes,
  jsonColumnSampleTruncated,
  jsonDepthLimitOutOfRange,
  jsonlRecordLimitOutOfRange,
  JsonlLineDecoder,
  normalizePointers,
  parseJsonLossless,
  projectedCells,
  projectedJson,
  recordMatches,
  resolveJsonPointer,
  treeChildren,
} from "../src/tools/json-explorer-core.ts";

const utf8 = new TextEncoder();

test("a JSON export whose bytes sum to exactly 256 MiB is kept and one extra byte is refused", () => {
  const cap = JSON_EXPLORER_LIMITS.exportBytes;
  assert.equal(cap, 256 * 1024 * 1024);
  assert.equal(fallbackExportTooLarge(0, cap, cap), false);
  assert.equal(fallbackExportTooLarge(cap - 1, 1, cap), false);
  assert.equal(fallbackExportTooLarge(cap, 1, cap), true);
});

test("a JSON tree page of exactly 500 children is kept and one more is clamped", () => {
  assert.equal(JSON_EXPLORER_LIMITS.maxPageRows, 500);
  assert.equal(clampJsonTreeCount(JSON_EXPLORER_LIMITS.maxPageRows), JSON_EXPLORER_LIMITS.maxPageRows);
  assert.equal(clampJsonTreeCount(JSON_EXPLORER_LIMITS.maxPageRows + 1), JSON_EXPLORER_LIMITS.maxPageRows);
  assert.equal(clampJsonTreeCount(0), 0);
  assert.equal(clampJsonTreeCount(-1), 0);
  assert.equal(clampJsonTreeCount(10.9), 10.9);
});

test("a JSON tree start keeps a positive fraction and raises a negative start to zero", () => {
  assert.equal(clampJsonTreeStart(0), 0);
  assert.equal(clampJsonTreeStart(-1), 0);
  assert.equal(clampJsonTreeStart(-1.9), 0);
  assert.equal(clampJsonTreeStart(10.9), 10.9);
  assert.equal(clampJsonTreeStart(500), 500);
  assert.equal(clampJsonTreeStart(1_000_000), 1_000_000);
});

test("a JSON table page of exactly 500 rows is kept and one more row is clamped", () => {
  assert.equal(JSON_EXPLORER_LIMITS.maxPageRows, 500);
  assert.equal(clampJsonRowCount(JSON_EXPLORER_LIMITS.maxPageRows), JSON_EXPLORER_LIMITS.maxPageRows);
  assert.equal(clampJsonRowCount(JSON_EXPLORER_LIMITS.maxPageRows + 1), JSON_EXPLORER_LIMITS.maxPageRows);
  assert.equal(clampJsonRowCount(0), 0);
  assert.equal(clampJsonRowCount(-1), 0);
  assert.equal(clampJsonRowCount(10.9), 10);
});

test("a JSON table start drops the fraction and raises a negative start to zero", () => {
  assert.equal(clampJsonRowStart(0), 0);
  assert.equal(clampJsonRowStart(-1), 0);
  assert.equal(clampJsonRowStart(-1.9), 0);
  assert.equal(clampJsonRowStart(10.9), 10);
  assert.equal(clampJsonRowStart(500), 500);
  assert.equal(clampJsonRowStart(1_000_000), 1_000_000);
});

test("a JSON column sample of exactly 10000 records is kept and one more is left out", () => {
  const limit = JSON_EXPLORER_LIMITS.columnSampleRecords;
  assert.equal(limit, 10_000);
  assert.equal(jsonColumnSampleIncludes(limit - 1), true);
  assert.equal(jsonColumnSampleIncludes(limit), false);
  assert.equal(jsonColumnSampleTruncated(limit), false);
  assert.equal(jsonColumnSampleTruncated(limit + 1), true);
  assert.equal(jsonColumnSampleTruncated(0), false);
});

test("ordinary JSON accepts a file at the cap and rejects one extra byte", () => {
  assert.equal(ORDINARY_JSON_MIN_BYTES, 1024 * 1024);
  assert.equal(ORDINARY_JSON_MAX_BYTES, 64 * 1024 * 1024);
  assert.equal(JSON_EXPLORER_LIMITS.ordinaryJsonBytes, 32 * 1024 * 1024);
  for (const cap of [ORDINARY_JSON_MIN_BYTES, JSON_EXPLORER_LIMITS.ordinaryJsonBytes, ORDINARY_JSON_MAX_BYTES]) {
    assert.equal(ordinaryJsonLimitOutOfRange(cap), false);
    assert.equal(ordinaryJsonFileTooLarge(0, cap), false);
    assert.equal(ordinaryJsonFileTooLarge(cap, cap), false);
    assert.equal(ordinaryJsonFileTooLarge(cap + 1, cap), true);
  }
  assert.equal(ordinaryJsonLimitOutOfRange(ORDINARY_JSON_MIN_BYTES - 1), true);
  assert.equal(ordinaryJsonLimitOutOfRange(ORDINARY_JSON_MAX_BYTES + 1), true);
});

test("JSONL record cap accepts the default and keeps the setting inside 64 KiB through 8 MiB", () => {
  assert.equal(JSONL_RECORD_MIN_BYTES, 64 * 1024);
  assert.equal(JSONL_RECORD_MAX_BYTES, 8 * 1024 * 1024);
  assert.equal(JSON_EXPLORER_LIMITS.recordBytes, 4 * 1024 * 1024);
  for (const cap of [JSONL_RECORD_MIN_BYTES, JSON_EXPLORER_LIMITS.recordBytes, JSONL_RECORD_MAX_BYTES]) {
    assert.equal(jsonlRecordLimitOutOfRange(cap), false);
  }
  assert.equal(jsonlRecordLimitOutOfRange(JSONL_RECORD_MIN_BYTES - 1), true);
  assert.equal(jsonlRecordLimitOutOfRange(JSONL_RECORD_MAX_BYTES + 1), true);

  const cap = JSON_EXPLORER_LIMITS.recordBytes;
  const atLimit = new Uint8Array(cap + 1);
  atLimit.fill(0x61, 0, cap);
  atLimit[cap] = 0x0a;
  const line = new JsonlLineDecoder(cap).push(atLimit)[0];
  assert.equal(line.text.length, cap);
  assert.equal(line.nextOffset, cap + 1);
  const beyond = new Uint8Array(cap + 1);
  beyond.fill(0x61);
  assert.throws(
    () => new JsonlLineDecoder(cap).push(beyond),
    (error) => error instanceof JsonExplorerError && error.code === "record-limit",
  );
});

test("JSONL decoder preserves UTF-8 split boundaries, BOM, CRLF and final line", () => {
  const source = "\ufeff{\"name\":\"雪🦊\"}\r\n{\"id\":9007199254740993}\nnull";
  const bytes = utf8.encode(source);
  const fox = bytes.indexOf(0xf0);
  const decoder = new JsonlLineDecoder(1024);
  const lines = [
    ...decoder.push(bytes.subarray(0, fox + 1)),
    ...decoder.push(bytes.subarray(fox + 1, fox + 3)),
    ...decoder.push(bytes.subarray(fox + 3)),
    ...decoder.finish(bytes.length),
  ];
  assert.deepEqual(lines.map((line) => line.text), ['{"name":"雪🦊"}', '{"id":9007199254740993}', "null"]);
  assert.deepEqual(lines.map((line) => line.physicalLine), [1, 2, 3]);
  assert.equal(lines[0].byteOffset, 0);
  assert.equal(lines[2].nextOffset, bytes.length);
});

test("JSONL decoder keeps physical blank lines and enforces record bytes", () => {
  const decoder = new JsonlLineDecoder(4);
  const lines = decoder.push(utf8.encode("\n{}\n"));
  assert.deepEqual(lines.map((line) => [line.physicalLine, line.text]), [[1, ""], [2, "{}"]]);
  assert.throws(() => new JsonlLineDecoder(3).push(utf8.encode("1234")), (error) => error instanceof JsonExplorerError && error.code === "record-limit");
});

test("JSONL decoder treats a split CRLF terminator consistently with one chunk", () => {
  const split = new JsonlLineDecoder(4);
  assert.deepEqual(split.push(utf8.encode("1234\r")), []);
  assert.deepEqual(split.push(utf8.encode("\n")).map((line) => line.text), ["1234"]);
  const notTerminator = new JsonlLineDecoder(4);
  notTerminator.push(utf8.encode("1234\r"));
  assert.throws(() => notTerminator.push(utf8.encode("x")), (error) => error instanceof JsonExplorerError && error.code === "record-limit");
});

function decodeJsonl(bytes: Uint8Array, chunkSizes: readonly number[]): ReturnType<JsonlLineDecoder["push"]> {
  const decoder = new JsonlLineDecoder(JSON_EXPLORER_LIMITS.recordBytes);
  const lines = [];
  let offset = 0;
  let chunk = 0;
  while (offset < bytes.length) {
    const size = chunkSizes[chunk++ % chunkSizes.length];
    const end = Math.min(bytes.length, offset + size);
    lines.push(...decoder.push(bytes.subarray(offset, end)));
    offset = end;
  }
  lines.push(...decoder.finish(bytes.length));
  return lines;
}

function assertSameLine(actual: string, expected: string, label: string): void {
  if (actual === expected) return;
  let at = 0;
  const limit = Math.min(actual.length, expected.length);
  while (at < limit && actual[at] === expected[at]) at++;
  assert.fail(`${label} differs at ${at} (${actual.length} vs ${expected.length})`);
}

test("JSONL record that crosses a 1 MiB worker chunk matches one read", () => {
  const snowman = "☃";
  const chunk = JSON_EXPLORER_LIMITS.chunkBytes;
  const prefix = '{"pad":"';
  const pad = "x".repeat(chunk - prefix.length - 1);
  const line = `${prefix}${pad}${snowman}tail"}`;
  const source = `${line}\n{"n":1}`;
  const bytes = utf8.encode(source);
  const lineBytes = utf8.encode(line).byteLength;
  assert.equal(bytes[chunk - 1], 0xe2);
  assert.equal(bytes[chunk], 0x98);
  assert.equal(bytes[chunk + 1], 0x83);
  assert.ok(lineBytes > chunk && lineBytes <= JSON_EXPLORER_LIMITS.recordBytes);

  const split = decodeJsonl(bytes, [chunk]);
  const whole = decodeJsonl(bytes, [bytes.length]);
  assert.equal(split.length, 2);
  assert.equal(whole.length, 2);
  assertSameLine(split[0].text, whole[0].text, "first line");
  assertSameLine(split[1].text, whole[1].text, "second line");
  assert.equal(split[0].byteOffset, 0);
  assert.equal(split[0].nextOffset, lineBytes + 1);
  assert.equal(split[0].nextOffset, whole[0].nextOffset);
  assert.equal(split[1].nextOffset, bytes.length);
  assert.equal(split[0].text.startsWith(prefix), true);
  assert.equal(split[0].text.includes(snowman), true);
  assert.equal(split[0].text.endsWith('tail"}'), true);

  const root = parseJsonLossless(split[0].text);
  assert.equal(root.kind, "object");
  if (root.kind !== "object") return;
  const value = root.entries.find((entry) => entry.key === "pad")?.value;
  assert.equal(value?.kind, "string");
  if (value?.kind !== "string") return;
  assert.equal(value.value.slice(0, 8), "xxxxxxxx");
  assert.equal(value.value.slice(value.value.indexOf(snowman)), `${snowman}tail`);
  assert.equal(parseJsonLossless(split[1].text).kind, "object");
});

test("JSONL decoder strips only the file-leading BOM", () => {
  const bytes = utf8.encode("\ufeff1\n\ufeff2\n");
  const decoder = new JsonlLineDecoder(32);
  const lines = decoder.push(bytes);
  assert.deepEqual(lines.map((line) => line.text), ["1", "\ufeff2"]);
  assert.doesNotThrow(() => parseJsonLossless(lines[0].text));
  assert.throws(() => parseJsonLossless(lines[1].text), JsonExplorerError);
});

test("lossless parser and projection preserve numeric lexemes", () => {
  const source = '{"id":9007199254740993,"decimal":1.0,"exp":1e3,"nested":{"a/b":-0}}';
  const root = parseJsonLossless(source);
  assert.equal(projectedJson(root, source, ["/id", "/decimal", "/exp", "/nested/a~1b"]),
    '{"/id":9007199254740993,"/decimal":1.0,"/exp":1e3,"/nested/a~1b":-0}');
  assert.equal(resolveJsonPointer(root, "/nested/a~1b")?.kind, "number");
});

test("JSON Pointer projection is unambiguous and missing values are explicit", () => {
  const source = '{"a/b":{"~key":"value"},"empty":null}';
  const root = parseJsonLossless(source);
  assert.deepEqual(normalizePointers("/a~1b/~0key\n/empty\n/a~1b/~0key"), ["/a~1b/~0key", "/empty"]);
  assert.equal(projectedJson(root, source, ["/a~1b/~0key", "/missing"]), '{"/a~1b/~0key":"value","/missing":null}');
  assert.deepEqual(projectedCells(root, source, ["/a~1b/~0key", "/missing"]), ["value", ""]);
  assert.throws(() => normalizePointers("not/a/pointer"), JsonExplorerError);
});

test("JSON Pointer input preserves member-name whitespace", () => {
  const source = '{" name ":1,"other":2}';
  const root = parseJsonLossless(source);
  assert.deepEqual(normalizePointers("/ name \n/other"), ["/ name ", "/other"]);
  assert.equal(resolveJsonPointer(root, "/ name ")?.kind, "number");
});

test("a discovered JSON column name of exactly 255 characters is kept and one more is left out", () => {
  assert.equal(JSON_EXPLORER_LIMITS.detectedColumnNameChars, 256);
  const atCap = `${"x".repeat(JSON_EXPLORER_LIMITS.detectedColumnNameChars - 2)}☃`;
  assert.equal(atCap.length, JSON_EXPLORER_LIMITS.detectedColumnNameChars - 1);
  const found = new Set<string>();
  const state = { truncated: false, retainedChars: 0 };
  addDiscoveredColumns(parseJsonLossless(JSON.stringify({ [atCap]: 1 })), found, state);
  assert.equal(state.truncated, false);
  assert.equal(found.has(`/${atCap}`), true);
  assert.equal(state.retainedChars, JSON_EXPLORER_LIMITS.detectedColumnNameChars);

  const over = `${atCap}y`;
  const overFound = new Set<string>();
  const overState = { truncated: false, retainedChars: 0 };
  addDiscoveredColumns(parseJsonLossless(JSON.stringify({ [over]: 1 })), overFound, overState);
  assert.equal(overFound.size, 0);
  assert.equal(overState.truncated, true);
});

test("exactly 100 discovered JSON columns are kept and one more name is left out", () => {
  assert.equal(JSON_EXPLORER_LIMITS.detectedColumns, 100);
  const columns: Record<string, number> = {};
  for (let index = 0; index < JSON_EXPLORER_LIMITS.detectedColumns; index++) columns[`c${index}`] = index;
  const found = new Set<string>();
  const state = { truncated: false, retainedChars: 0 };
  addDiscoveredColumns(parseJsonLossless(JSON.stringify(columns)), found, state);
  assert.equal(found.size, JSON_EXPLORER_LIMITS.detectedColumns);
  assert.equal(state.truncated, false);

  const overFound = new Set<string>();
  const overState = { truncated: false, retainedChars: 0 };
  addDiscoveredColumns(parseJsonLossless(JSON.stringify({ ...columns, extra: 1 })), overFound, overState);
  assert.equal(overFound.size, JSON_EXPLORER_LIMITS.detectedColumns);
  assert.equal(overFound.has("/extra"), false);
  assert.equal(overState.truncated, true);
});

test("discovered JSON column names of exactly 16 KiB are kept and one more name is left out", () => {
  assert.equal(JSON_EXPLORER_LIMITS.detectedColumnTotalChars, 16 * 1024);
  const names = JSON_EXPLORER_LIMITS.detectedColumnTotalChars / JSON_EXPLORER_LIMITS.detectedColumnNameChars;
  assert.equal(names, 64);
  const columns: Record<string, number> = {};
  for (let index = 0; index < names; index++) {
    const prefix = String(index).padStart(2, "0");
    const key: string = index === names - 1
      ? `${prefix}${"x".repeat(JSON_EXPLORER_LIMITS.detectedColumnNameChars - 4)}☃`
      : `${prefix}${"x".repeat(JSON_EXPLORER_LIMITS.detectedColumnNameChars - 3)}`;
    assert.equal(key.length, JSON_EXPLORER_LIMITS.detectedColumnNameChars - 1);
    columns[key] = index;
  }
  const found = new Set<string>();
  const state = { truncated: false, retainedChars: 0 };
  addDiscoveredColumns(parseJsonLossless(JSON.stringify(columns)), found, state);
  assert.equal(found.size, names);
  assert.equal(state.retainedChars, JSON_EXPLORER_LIMITS.detectedColumnTotalChars);
  assert.equal(state.truncated, false);
  const last = Object.keys(columns).at(-1);
  assert.equal(last?.endsWith("☃"), true);
  assert.equal(found.has(`/${last}`), true);

  const overFound = new Set<string>();
  const overState = { truncated: false, retainedChars: 0 };
  addDiscoveredColumns(parseJsonLossless(JSON.stringify({ ...columns, z: 1 })), overFound, overState);
  assert.equal(overFound.size, names);
  assert.equal(overFound.has("/z"), false);
  assert.equal(overState.retainedChars, JSON_EXPLORER_LIMITS.detectedColumnTotalChars);
  assert.equal(overState.truncated, true);
});

test("automatic column metadata bounds names and total retained characters", () => {
  const longKey = "x".repeat(JSON_EXPLORER_LIMITS.detectedColumnNameChars + 1);
  const longSource = JSON.stringify({ [longKey]: 1 });
  const longRoot = parseJsonLossless(longSource);
  const longFound = new Set<string>();
  const longState = { truncated: false, retainedChars: 0 };
  addDiscoveredColumns(longRoot, longFound, longState);
  assert.equal(longFound.size, 0);
  assert.equal(longState.truncated, true);
  assert.equal(resolveJsonPointer(longRoot, `/${longKey}`)?.kind, "number");

  const escapedKey = "/".repeat(Math.ceil(JSON_EXPLORER_LIMITS.detectedColumnNameChars / 2));
  const escapedRoot = parseJsonLossless(JSON.stringify({ [escapedKey]: 1 }));
  const escapedFound = new Set<string>();
  const escapedState = { truncated: false, retainedChars: 0 };
  addDiscoveredColumns(escapedRoot, escapedFound, escapedState);
  assert.equal(escapedFound.size, 0);
  assert.equal(escapedState.truncated, true);

  const many = Object.fromEntries(Array.from({ length: 100 }, (_, index) => [`${index}-${"k".repeat(200)}`, index]));
  const manyFound = new Set<string>();
  const manyState = { truncated: false, retainedChars: 0 };
  addDiscoveredColumns(parseJsonLossless(JSON.stringify(many)), manyFound, manyState);
  assert.ok(manyState.retainedChars <= JSON_EXPLORER_LIMITS.detectedColumnTotalChars);
  assert.equal(manyState.truncated, true);
});

test("a JSON cell preview of exactly 512 characters is shown and one more is cut", () => {
  assert.equal(JSON_EXPLORER_LIMITS.cellPreviewChars, 512);
  const atCap = `${"x".repeat(JSON_EXPLORER_LIMITS.cellPreviewChars - 1)}☃`;
  assert.equal(atCap.length, JSON_EXPLORER_LIMITS.cellPreviewChars);
  const source = JSON.stringify(atCap);
  const shown = projectedCells(parseJsonLossless(source), source, [])[0];
  assert.equal(shown.length, JSON_EXPLORER_LIMITS.cellPreviewChars);
  assert.equal(shown.endsWith("☃"), true);
  assert.equal(shown.includes("…"), false);

  const over = `${"x".repeat(JSON_EXPLORER_LIMITS.cellPreviewChars)}☃`;
  const overSource = JSON.stringify(over);
  const cut = projectedCells(parseJsonLossless(overSource), overSource, [])[0];
  assert.equal(cut.endsWith("…"), true);
  assert.equal(cut.includes("☃"), false);

  const splitSource = JSON.stringify(`${"x".repeat(JSON_EXPLORER_LIMITS.cellPreviewChars - 2)}😀y`);
  const split = projectedCells(parseJsonLossless(splitSource), splitSource, [])[0];
  assert.equal(split.endsWith("…"), true);
  assert.equal(split.includes("😀"), false);
  assert.equal(/[\uD800-\uDBFF]/.test(split), true);
});

test("a JSON tree label of exactly 160 characters is shown and one more is cut", () => {
  assert.equal(JSON_EXPLORER_LIMITS.treePreviewChars, 160);
  const atCap = `${"x".repeat(JSON_EXPLORER_LIMITS.treePreviewChars - 1)}☃`;
  assert.equal(atCap.length, JSON_EXPLORER_LIMITS.treePreviewChars);
  const source = JSON.stringify({ [atCap]: atCap });
  const page = treeChildren(parseJsonLossless(source), source, "", 0, 1);
  assert.equal(page.children.length, 1);
  assert.equal(page.children[0].label.length, JSON_EXPLORER_LIMITS.treePreviewChars);
  assert.equal(page.children[0].label.endsWith("☃"), true);
  assert.equal(page.children[0].label.includes("…"), false);
  assert.equal(page.children[0].preview.length, JSON_EXPLORER_LIMITS.treePreviewChars);
  assert.equal(page.children[0].preview.endsWith("☃"), true);
  assert.equal(page.children[0].preview.includes("…"), false);

  const over = `${atCap}y`;
  const overSource = JSON.stringify({ [over]: over });
  const cut = treeChildren(parseJsonLossless(overSource), overSource, "", 0, 1).children[0];
  assert.equal(cut.label.endsWith("…"), true);
  assert.equal(cut.label.includes("☃"), false);
  assert.equal(cut.preview.endsWith("…"), true);
  assert.equal(cut.preview.includes("☃"), false);

  const splitKey = `${"x".repeat(JSON_EXPLORER_LIMITS.treePreviewChars - 2)}😀y`;
  const splitSource = JSON.stringify({ [splitKey]: 1 });
  const split = treeChildren(parseJsonLossless(splitSource), splitSource, "", 0, 1).children[0];
  assert.equal(split.label.endsWith("…"), true);
  assert.equal(split.label.includes("😀"), false);
  assert.equal(/[\uD800-\uDBFF]/.test(split.label), true);
});

test("tree pages and previews stay bounded", () => {
  const longKey = "k".repeat(1_000);
  const source = JSON.stringify({ [longKey]: "v".repeat(1_000) });
  const objectPage = treeChildren(parseJsonLossless(source), source, "", 0, 100);
  assert.equal(objectPage.children.length, 1);
  assert.equal(objectPage.children[0].label.length, JSON_EXPLORER_LIMITS.treePreviewChars);
  assert.equal(objectPage.children[0].preview.length, JSON_EXPLORER_LIMITS.treePreviewChars);

  const arraySource = JSON.stringify(Array.from({ length: 1_000 }, (_, index) => index));
  const arrayPage = treeChildren(parseJsonLossless(arraySource), arraySource, "", 995, 100);
  assert.equal(arrayPage.total, 1_000);
  assert.deepEqual(arrayPage.children.map((child) => child.label), ["995", "996", "997", "998", "999"]);
});

test("key/value scopes and field filters inspect nested values", () => {
  const source = '{"service":"billing","event":{"message":"Timeout waiting","code":504}}';
  const root = parseJsonLossless(source);
  assert.equal(recordMatches(root, source, { query: "event", scope: "keys", fieldPath: "", fieldValue: "", caseSensitive: false }), true);
  assert.equal(recordMatches(root, source, { query: "timeout", scope: "values", fieldPath: "/service", fieldValue: "BILL", caseSensitive: false }), true);
  assert.equal(recordMatches(root, source, { query: "event", scope: "values", fieldPath: "", fieldValue: "", caseSensitive: false }), false);
});

test("JSON nested exactly 256 levels is kept and one more level is refused", () => {
  assert.equal(JSON_EXPLORER_LIMITS.maxDepth, 256);
  const depth = JSON_EXPLORER_LIMITS.maxDepth;
  const atCap = `${"[".repeat(depth)}0${"]".repeat(depth)}`;
  let node = parseJsonLossless(atCap);
  let levels = 0;
  while (node.kind === "array") {
    levels++;
    node = node.elements[0];
  }
  assert.equal(levels, depth);
  assert.equal(node.kind, "number");

  const over = `${"[".repeat(depth + 1)}0${"]".repeat(depth + 1)}`;
  assert.throws(
    () => parseJsonLossless(over),
    (error) => error instanceof JsonExplorerError && error.code === "depth-limit",
  );
});

test("JSON depth setting accepts exactly 8 and 256 and refuses one step outside", () => {
  assert.equal(JSON_DEPTH_MIN, 8);
  assert.equal(JSON_EXPLORER_LIMITS.maxDepth, 256);
  assert.equal(jsonDepthLimitOutOfRange(JSON_DEPTH_MIN), false);
  assert.equal(jsonDepthLimitOutOfRange(JSON_EXPLORER_LIMITS.maxDepth), false);
  assert.equal(jsonDepthLimitOutOfRange(JSON_DEPTH_MIN - 1), true);
  assert.equal(jsonDepthLimitOutOfRange(JSON_EXPLORER_LIMITS.maxDepth + 1), true);
});

test("depth limit and malformed JSON are deterministic", () => {
  assert.throws(() => parseJsonLossless("[[[0]]]", 1), (error) => error instanceof JsonExplorerError && error.code === "depth-limit");
  for (const invalid of ["", "{", "[1,]", '{"a":01}', '"bad\\x"', "true false"]) {
    assert.throws(() => parseJsonLossless(invalid), JsonExplorerError, invalid);
  }
});

test("blank JSON and a non-UTF-8 JSONL byte are explicit errors", () => {
  for (const blank of ["", " \n\t"]) {
    assert.throws(
      () => parseJsonLossless(blank),
      (error) => error instanceof JsonExplorerError && error.code === "empty-json",
      JSON.stringify(blank),
    );
  }
  assert.throws(
    () => new JsonlLineDecoder(64).push(new Uint8Array([0xff, 0x0a])),
    (error) => error instanceof JsonExplorerError && error.code === "invalid-utf8",
  );
});
