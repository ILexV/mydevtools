import { test } from "node:test";
import assert from "node:assert/strict";
import { detectPaste, paletteMatcher } from "../src/scripts/palette-search.ts";
import { parseInputColor } from "../src/tools/css-color.ts";
import ru from "../src/i18n/locales/ru/palette.json" with { type: "json" };

test("Russian task phrases resolve the action, not incidental matches in descriptions", () => {
  for (const [query, slug] of [
    ["Форматировать JSON", "json-beautifier"],
    ["убрать дубли", "text-lines"],
    ["время unix", "date-converter"],
    ["удалить GPS", "image-metadata"],
    [" JSON   в CSV ", "data-format-converter"],
  ]) {
    const match = paletteMatcher(ru, query);
    assert.ok(match(slug, ""), query);
    assert.equal(match("json-explorer", query), false, query);
  }
  assert.ok(paletteMatcher(ru, "unix преобразова")("date-converter", "Преобразование даты"));
});

test("recognition preserves multiline JSON, large integers and wrapped Base64", () => {
  const json = '{\n  "id": 9007199254740993,\n  "name": "Иван"\n}';
  assert.deepEqual(detectPaste(json), { kind: "JSON", payload: json });
  for (const value of ["SGVsbG8=", "SGVs\r\nbG8=", "YWJj", "dGVzdA"]) {
    assert.deepEqual(detectPaste(value), { kind: "Base64", payload: value });
  }
  for (const value of ["json", "format json", "форматировать json", "{bad}", "foo.bar.baz", "SGVsbG8==="]) {
    assert.equal(detectPaste(value), null, value);
  }
});

test("transparent CSS hex keeps its actual RGB channels and the pasted notation", () => {
  assert.deepEqual(detectPaste("#fa30"), { kind: "CSS", payload: "#fa30" });
  assert.deepEqual(parseInputColor("#fa30"), { rgb: { r: 255, g: 170, b: 51 }, alpha: 0 });
  assert.deepEqual(parseInputColor("#00112280"), { rgb: { r: 0, g: 17, b: 34 }, alpha: 128 / 255 });
});

test("specific formats take precedence over numeric JSON and Base64", () => {
  for (const value of ["1700000000", "1700000000000", "-1700000000.25"]) assert.equal(detectPaste(value)?.kind, "Unix");
  for (const value of ["#abc", "#00aaFF", "rgb(40 50 60 / 30%)", "hsl(90, 50%, 60%)"]) assert.equal(detectPaste(value)?.kind, "CSS");
  for (const value of ["{550e8400-e29b-41d4-a716-446655440000}", "urn:uuid:550E8400-E29B-41D4-A716-446655440000", "550e8400e29b41d4a716446655440000"]) {
    assert.equal(detectPaste(value)?.kind, "UUID");
  }
  const jwt = "eyJhbGciOiJub25lIn0.e30.";
  assert.deepEqual(detectPaste(`Bearer ${jwt}`), { kind: "JWT", payload: jwt });
  const url = "https://example.org/?q=a%2Bb#local";
  assert.deepEqual(detectPaste(url), { kind: "URL", payload: url });
});
