import assert from "node:assert/strict";
import { test } from "node:test";
import { LocalToolError } from "../src/tools/local-tool-error.ts";
import { cleanImageName, inspectImage } from "../src/tools/image-metadata.ts";
import { queryJsonPath } from "../src/tools/jsonpath.ts";
import { convertRadix } from "../src/tools/radix.ts";
import { transformLines } from "../src/tools/text-lines.ts";
import { formatToml } from "../src/tools/toml-format.ts";
import { inspectUnicode } from "../src/tools/unicode-inspect.ts";
import { parseUnixMode, unixModeFromBits } from "../src/tools/unix-mode.ts";

function code(error: unknown): string {
  assert.ok(error instanceof LocalToolError);
  return error.code;
}

test("radix converts bases, word width and two's complement", () => {
  const open = convertRadix("255", 10, 16, 0, false);
  assert.equal(open.decimal, "255");
  assert.equal(open.hex, "ff");
  assert.equal(open.target, "ff");

  const signed = convertRadix("FF", 16, 10, 8, true);
  assert.equal(signed.decimal, "-1");
  assert.equal(signed.binary, "11111111");
  assert.equal(signed.hex, "ff");

  const encoded = convertRadix("-1", 10, 16, 8, true);
  assert.equal(encoded.decimal, "-1");
  assert.equal(encoded.binary, "11111111");
  assert.equal(convertRadix("-128", 10, 2, 8, true).binary, "10000000");
  assert.equal(convertRadix("1_000", 10, 10, 0, false).decimal, "1000");
  assert.equal(convertRadix("0b1010", 2, 10, 0, false).decimal, "10");
  assert.equal(convertRadix("-5", 10, 10, 0, false).decimal, "-5");
  assert.equal(convertRadix("255", 10, 16, 16, false).hex, "00ff");

  assert.equal(code(catching(() => convertRadix("-1", 10, 10, 8, false))), "overflow");
  assert.equal(code(catching(() => convertRadix("256", 10, 10, 8, true))), "overflow");
  assert.equal(code(catching(() => convertRadix("-129", 10, 10, 8, true))), "overflow");
  assert.equal(code(catching(() => convertRadix("", 10, 16, 0, false))), "empty");
  assert.equal(code(catching(() => convertRadix("1g", 16, 10, 0, false))), "bad-digit");
  assert.equal(code(catching(() => convertRadix("1", 1, 10, 0, false))), "bad-base");
  assert.equal(code(catching(() => convertRadix("1".repeat(4097), 10, 10, 0, false))), "too-long");
});

test("unix mode reads octal and symbolic permissions", () => {
  assert.equal(parseUnixMode("755").symbolic, "rwxr-xr-x");
  assert.equal(parseUnixMode("755").octal, "0755");
  assert.equal(parseUnixMode("0755").bits, 0o755);
  assert.equal(parseUnixMode("0o755").symbolic, "rwxr-xr-x");
  assert.equal(parseUnixMode("4755").symbolic, "rwsr-xr-x");
  assert.equal(parseUnixMode("1755").symbolic, "rwxr-xr-t");
  assert.equal(parseUnixMode("4644").symbolic, "rwSr--r--");
  assert.equal(parseUnixMode("rwxr-xr-x").octal, "0755");
  assert.equal(parseUnixMode("rwsr-xr-x").setuid, true);
  assert.equal(unixModeFromBits(0o644).symbolic, "rw-r--r--");
  const toggled = unixModeFromBits(parseUnixMode("644").bits | 0o4000);
  assert.equal(toggled.symbolic, "rwSr--r--");
  assert.equal(unixModeFromBits(parseUnixMode("755").bits | 0o4000).symbolic, "rwsr-xr-x");
  assert.equal(code(catching(() => parseUnixMode("  "))), "empty");
  assert.equal(code(catching(() => parseUnixMode("888"))), "invalid");
  assert.equal(code(catching(() => parseUnixMode("rwxrwxrw"))), "invalid");
});

test("text lines sort, unique, trim and choose a line ending", () => {
  const desc = transformLines("b\na\n", { trim: false, unique: false, sort: "desc", caseSensitive: true, dropEmpty: false, ending: "lf" });
  assert.equal(desc.text, "b\na\n");
  assert.equal(desc.before, 2);
  const numeric = transformLines("10\n2\nno\n", { trim: false, unique: false, sort: "numeric", caseSensitive: true, dropEmpty: false, ending: "lf" });
  assert.equal(numeric.text, "2\n10\nno\n");
  const numericDesc = transformLines("10\n2\nno\n", { trim: false, unique: false, sort: "numeric-desc", caseSensitive: true, dropEmpty: false, ending: "lf" });
  assert.equal(numericDesc.text, "10\n2\nno\n");
  const unique = transformLines("A\na\nA\n", { trim: false, unique: true, sort: "none", caseSensitive: false, dropEmpty: false, ending: "crlf" });
  assert.equal(unique.text, "A\r\n");
  assert.equal(unique.after, 1);
  const sensitive = transformLines("A\na\n", { trim: false, unique: true, sort: "none", caseSensitive: true, dropEmpty: false, ending: "lf" });
  assert.equal(sensitive.text, "A\na\n");
  const cleaned = transformLines(" a \n\nb \n", { trim: true, unique: false, sort: "none", caseSensitive: true, dropEmpty: true, ending: "lf" });
  assert.equal(cleaned.text, "a\nb\n");
  assert.equal(transformLines("a\n\nb\n", { trim: false, unique: false, sort: "none", caseSensitive: true, dropEmpty: false, ending: "lf" }).text, "a\n\nb\n");
  assert.equal(transformLines("", { trim: false, unique: false, sort: "none", caseSensitive: true, dropEmpty: false, ending: "lf" }).text, "");
  assert.equal(code(catching(() => transformLines("x".repeat(1_000_001), { trim: false, unique: false, sort: "none", caseSensitive: true, dropEmpty: false, ending: "lf" }))), "too-long");
});

test("unicode inspector reports code points, normal forms and hidden characters", () => {
  const letter = inspectUnicode("A");
  assert.equal(letter.rows[0]?.codePoint, "U+0041");
  assert.equal(letter.rows[0]?.utf8, "41");
  assert.equal(letter.rows[0]?.utf16, "0041");
  assert.equal(letter.graphemes, 1);

  const emoji = inspectUnicode("🎉");
  assert.equal(emoji.total, 1);
  assert.equal(emoji.rows[0]?.codePoint, "U+01F389");
  assert.equal(emoji.rows[0]?.utf16, "D83C DF89");

  const composed = inspectUnicode("e\u0301");
  assert.equal(composed.nfc, "\u00e9");
  assert.equal(composed.nfcChanged, true);
  assert.equal(composed.nfdChanged, false);

  const hidden = inspectUnicode("a\u200b");
  assert.deepEqual(hidden.rows[1]?.notes, ["zwsp"]);
  assert.equal(inspectUnicode("aа").rows[1]?.notes.includes("confusable"), true);
  assert.equal(inspectUnicode("а").rows[0]?.notes.includes("confusable"), false);
  assert.equal(inspectUnicode("A\n").escaped, "A\\n");

  const long = inspectUnicode("x".repeat(501));
  assert.equal(long.total, 501);
  assert.equal(long.rows.length, 500);
  assert.equal(long.truncated, true);
  assert.equal(long.escaped.length, 501);
  assert.equal(code(catching(() => inspectUnicode(""))), "empty");
});

test("jsonpath lists matches for names, slices, descent and filters", () => {
  const doc = JSON.stringify({
    store: { book: [{ title: "A", price: 1 }, { title: "B", price: 12 }], bicycle: { price: 20 } },
    "a.b": 1,
  });
  assert.deepEqual(queryJsonPath(doc, "$.store.book[0].title"), [{ path: '$["store"]["book"][0]["title"]', value: "A" }]);
  assert.deepEqual(queryJsonPath(doc, "$['a.b']"), [{ path: '$["a.b"]', value: 1 }]);
  assert.deepEqual(queryJsonPath(doc, "$.store.book[0:1].title").map((match) => match.value), ["A"]);
  assert.deepEqual(queryJsonPath("[1,2,3]", "$[::-1]").map((match) => match.value), [3, 2, 1]);
  assert.deepEqual(queryJsonPath("[1,2,3]", "$[-1]").map((match) => match.value), [3]);
  assert.deepEqual(queryJsonPath(doc, "$.store.book[0,1].title").map((match) => match.value), ["A", "B"]);
  assert.deepEqual(queryJsonPath(doc, "$..price").map((match) => match.value), [1, 12, 20]);
  const all = queryJsonPath('{"a":[1,{"b":2}]}', "$..*").map((match) => match.path);
  assert.ok(all.includes('$["a"]'));
  assert.ok(all.includes('$["a"][0]'));
  assert.ok(all.includes('$["a"][1]["b"]'));
  assert.deepEqual(queryJsonPath(doc, "$.store.book[?(@.price < 10)]").map((match) => match.value), [{ title: "A", price: 1 }]);
  assert.deepEqual(queryJsonPath(doc, '$.store.book[?(@.price < 10 && @.title == "A")]').length, 1);
  assert.equal(queryJsonPath(doc, "$.store.book[?(@.title)]").length, 2);
  assert.deepEqual(queryJsonPath(doc, "$.store[?(@.price)]"), []);
  assert.equal(code(catching(() => queryJsonPath("[1]", "$[::0]"))), "invalid-path");
  assert.equal(code(catching(() => queryJsonPath("{", "$"))), "invalid-json");
  assert.equal(code(catching(() => queryJsonPath("{}", "  "))), "empty");
});

test("toml format drops comments and keeps nested array tables", () => {
  assert.equal(formatToml("# hi\na = 1 # there\n"), "a = 1\n");
  assert.equal(formatToml("n = 0x10\n"), "n = 16\n");
  assert.equal(formatToml("a = +5\n"), "a = 5\n");
  assert.equal(formatToml("d = 2020-01-01 00:00:00Z\n"), "d = 2020-01-01T00:00:00Z\n");
  assert.equal(formatToml("a = [1,]\n"), "a = [1]\n");
  assert.equal(formatToml("t = { a = 1 }\n"), "t = { a = 1 }\n");
  assert.equal(code(catching(() => formatToml("t = { a = 1, }\n"))), "invalid");
  const nested = formatToml('[[products]]\nname = "Hammer"\n\n[products.extra]\ncolor = "red"\n');
  assert.match(nested, /\[\[products\]\]/);
  assert.match(nested, /name = "Hammer"/);
  assert.match(nested, /\[products\.extra\]/);
  assert.match(nested, /color = "red"/);
  assert.doesNotMatch(nested, /#/);
  const dotted = formatToml('[[products]]\nextra.color = "red"\n');
  assert.match(dotted, /\[\[products\]\]/);
  assert.match(dotted, /\[products\.extra\]/);
  assert.match(dotted, /color = "red"/);
  const error = catching(() => formatToml("a = 1\na = 2\n"));
  assert.equal(code(error), "invalid");
  assert.equal(error instanceof LocalToolError ? error.line : 0, 2);
  assert.equal(code(catching(() => formatToml("  \n"))), "empty");
});

test("image metadata shows EXIF and strips it without touching ICC", () => {
  const tiff = Uint8Array.from([
    0x49, 0x49, 0x2a, 0x00,
    0x08, 0x00, 0x00, 0x00,
    0x01, 0x00,
    0x0f, 0x01, 0x02, 0x00, 0x06, 0x00, 0x00, 0x00, 0x1a, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00,
    0x43, 0x61, 0x6e, 0x6f, 0x6e, 0x00,
  ]);
  const exifHeader = Uint8Array.from([0x45, 0x78, 0x69, 0x66, 0x00, 0x00]);
  const app1Length = 2 + exifHeader.length + tiff.length;
  const jpeg = concat([
    Uint8Array.from([0xff, 0xd8, 0xff, 0xe1, app1Length >> 8, app1Length & 0xff]),
    exifHeader,
    tiff,
    Uint8Array.from([0xff, 0xe2, 0x00, 0x04, 0x00, 0x01]),
    Uint8Array.from([0xff, 0xd9]),
  ]);
  const photo = inspectImage(jpeg);
  assert.equal(photo.format, "jpeg");
  assert.equal(photo.fields.find((field) => field.id === "make")?.value, "Canon");
  assert.equal(photo.changed, true);
  assert.deepEqual([...photo.stripped], [0xff, 0xd8, 0xff, 0xe2, 0x00, 0x04, 0x00, 0x01, 0xff, 0xd9]);

  const png = concat([
    Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", Uint8Array.from([0, 0, 0, 2, 0, 0, 0, 3, 8, 2, 0, 0, 0])),
    pngChunk("tEXt", text("Comment\0hello")),
    pngChunk("IEND", new Uint8Array()),
  ]);
  const picture = inspectImage(png);
  assert.equal(picture.width, 2);
  assert.equal(picture.height, 3);
  assert.equal(picture.notes[0]?.detail, "Comment: hello");
  assert.equal(picture.changed, true);
  assert.equal(latin1(picture.stripped).includes("IHDR"), true);
  assert.equal(latin1(picture.stripped).includes("hello"), false);

  const vp8x = new Uint8Array(10);
  vp8x[0] = 0x02 | 0x04 | 0x08 | 0x10;
  vp8x[4] = 1;
  vp8x[7] = 1;
  const exif = text("Exif\0\0junk!");
  const webp = buildWebp([
    { id: "VP8X", data: vp8x },
    { id: "EXIF", data: exif },
  ]);
  const still = inspectImage(webp);
  assert.equal(still.format, "webp");
  assert.equal(still.width, 2);
  assert.equal(still.height, 2);
  assert.equal(still.changed, true);
  assert.equal(latin1(still.stripped).includes("EXIF"), false);
  assert.equal(still.stripped[20], 0x02 | 0x04);
  assert.equal(u32le(still.stripped, 4), still.stripped.length - 8);

  assert.equal(cleanImageName("photo.jpg", "jpeg"), "photo-clean.jpg");
  assert.equal(cleanImageName("photo.jpeg", "jpeg"), "photo-clean.jpeg");
  assert.equal(cleanImageName("", "png"), "image-clean.png");
  assert.equal(code(catching(() => inspectImage(Uint8Array.from([0x47, 0x49, 0x46, 0x38])))), "unsupported");
  assert.equal(code(catching(() => inspectImage(new Uint8Array(32 * 1024 * 1024 + 1)))), "too-large");
});

function catching(run: () => unknown): unknown {
  try {
    run();
    return undefined;
  } catch (error) {
    return error;
  }
}

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function text(value: string): Uint8Array {
  return new TextEncoder().encode(value);
}

function latin1(bytes: Uint8Array): string {
  return [...bytes].map((byte) => String.fromCharCode(byte)).join("");
}

function u32le(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] ?? 0) | ((bytes[offset + 1] ?? 0) << 8) | ((bytes[offset + 2] ?? 0) << 16) | ((bytes[offset + 3] ?? 0) << 24);
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(text(type), 4);
  out.set(data, 8);
  view.setUint32(8 + data.length, 0);
  return out;
}

function buildWebp(chunks: { id: string; data: Uint8Array }[]): Uint8Array {
  let payload = 4;
  for (const chunk of chunks) payload += 8 + chunk.data.length + (chunk.data.length & 1);
  const out = new Uint8Array(8 + payload);
  out.set(text("RIFF"), 0);
  out[4] = payload & 0xff;
  out[5] = (payload >>> 8) & 0xff;
  out[6] = (payload >>> 16) & 0xff;
  out[7] = (payload >>> 24) & 0xff;
  out.set(text("WEBP"), 8);
  let offset = 12;
  for (const chunk of chunks) {
    out.set(text(chunk.id), offset);
    out[offset + 4] = chunk.data.length & 0xff;
    out[offset + 5] = (chunk.data.length >>> 8) & 0xff;
    out[offset + 6] = (chunk.data.length >>> 16) & 0xff;
    out[offset + 7] = (chunk.data.length >>> 24) & 0xff;
    out.set(chunk.data, offset + 8);
    offset += 8 + chunk.data.length + (chunk.data.length & 1);
  }
  return out;
}
