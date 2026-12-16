/**
 * Outside oracles for images, PDF, tables, QR, archives, YAML, and AEAD.
 * Pillow, fpdf2, and PyArrow bytes are committed in fixtures/external-oracle.json.
 * CPython's csv, json, and sqlite3 modules write the live text and database.
 * libvips (sharp), PDF.js, hyparquet, and DuckDB read those files next to our
 * own decoders. WebP, GIF, BMP, TIFF, TGA, ICO, an encrypted PDF, and a nested
 * Parquet value live in fixtures/external-oracle-formats.json. libvips does
 * not read BMP, TGA, or ICO. A Pillow ICO whose embedded PNG is not RGBA is
 * refused. A segno PNG lives in fixtures/external-oracle-qr.json. Python's
 * zipfile and tarfile write the live archives. eemeli/yaml reads YAML beside
 * yaml-rust. Node crypto seals AES-256-GCM and ChaCha20-Poly1305.
 * XChaCha20-Poly1305 is compared with libsodium and the
 * draft-irtf-cfrg-xchacha AEAD vector. An MDT3 chunk is the same AEAD
 * with nonce prefix‖u64be(counter) and AAD header‖final-flag; Node and
 * libsodium seal those bytes. An MDT2 chunk uses that nonce and an empty
 * AAD. MetroHash64 and HighwayHash64
 * are compared with the upstream C++ in wasm/hash. HTML specialchars
 * encoding matches html.escape. Decoding matches html.unescape on this
 * tool's named set and on numeric references that end with a semicolon.
 * XML text matches saxutils.escape. Attribute values match escape with
 * extra quote entities. quoteattr also wraps the value and escapes
 * tab, newline, and carriage return. formatJson matches json.dumps for
 * ordinary values. Number spelling, a lone surrogate, emoji key order,
 * and NaN / Infinity differ. HSL uses degrees and percentages.
 * colorsys uses HLS order and the range 0..1. Rounding can move a
 * half-step integer by one. Saturation and lightness outside 0..100
 * are clamped here. The line diff matches SequenceMatcher on short
 * scripts. Repeated lines make difflib follow the longest match, which
 * can be a longer edit than Myers. Temperature uses a Celsius pivot:
 * °F = °C × 9/5 + 32 and K = °C + 273.15. The same expressions in
 * CPython match. An unknown source returns the input. An unknown
 * target returns Celsius. 0 K in Fahrenheit is -459.66999999999996,
 * which sits above the rounded absolute-zero cutoff -459.67.
 * Length, weight, and volume use value × fromFactor / toFactor.
 * The same factors in CPython match. International length, the
 * avoirdupois pound, and the metric tonne match the exact definitions
 * as doubles. Ounce, stone, the US short ton, and the US volume
 * measures are rounded decimals. UUID bytes use the RFC 4122 variant
 * and a big-endian 48-bit Unix millisecond timestamp for version 7.
 * Python uuid.UUID reads that layout. uuid7 keeps a 42-bit counter;
 * this page keeps a 12-bit counter in rand_a. Cron next runs are a
 * local-time calendar scan. Both day fields restricted means OR.
 * A field that starts with * stays unrestricted for that rule.
 * L and ? are extensions a strict five-field parse rejects.
 * Base64 standard with padding matches b64encode. Url-safe with
 * padding matches urlsafe_b64encode. Padding none drops the trailing
 * equals signs. Optional still writes them. A line wrap inserts
 * newlines and leaves the last line bare. encodebytes adds one
 * trailing newline after a non-empty value. base64_decode of padded
 * standard text matches b64decode. Padded url-safe text matches
 * urlsafe_b64decode. Optional and none accept a missing pad.
 * Whitespace is its own flag. A non-zero leftover sextet is rejected.
 * validate=False drops characters outside the alphabet. Hex encode
 * matches bytes.hex, hexlify, and b2a_hex. Upper case matches
 * hex().upper(). A separator is a stdlib argument this function
 * does not take. Hex decode of a clean string matches fromhex and
 * unhexlify. ASCII whitespace between bytes matches fromhex.
 * A separator and a 0x prefix are flags. A space may sit inside a byte.
 * Base32 RFC 4648 with padding matches b32encode. Optional still
 * writes the pad. Padding none drops it. Crockford and z-base-32
 * follow a 5-bit grouping on their own alphabets. z-base-32 never
 * pads. b32hexencode is a different alphabet.
 * base32_decode of padded RFC 4648 text matches b32decode.
 * The decoder is case-insensitive. Optional and none accept a
 * missing pad. Crockford maps I, L, and O and ignores hyphens.
 * z-base-32 never requires padding.
 * Base58 matches an integer divmod over the Bitcoin, Flickr, and
 * Ripple alphabets. There is no checksum. A leading zero byte is
 * the alphabet's first character. base58_decode of those spellings
 * matches the same scan. A checksum stays in the bytes. The three
 * alphabets share a symbol set and assign different values.
 * IPv4 and IPv6 network, mask, and host range match ipaddress
 * with strict=False. is_private here is only RFC 1918. An IPv4-mapped
 * address stays eight hex groups. A split lists at most 256 rows.
 * Date unix seconds, the European form, and toUTCString match
 * datetime on this UTC host. toISOString always writes milliseconds
 * and Z. Auto treats at most 11 integer digits as seconds. Unix
 * milliseconds use Math.round, which rounds a half toward +∞.
 * CMYK percentages and WCAG contrast match the published formulas
 * transcribed independently. Math.round sends 76.5 to 77. Python
 * round sends that half to 76. Regex spans match re.finditer while
 * every character is in the BMP. An emoji is two UTF-16 units.
 * Backreferences and look-around are errors here. Python matches them.
 * Word counts of spaced text match a \S+ scan. A trailing break
 * adds a line that splitlines drops. CJK runs are segmented.
 * A grapheme cluster counts as one character.
 * Radix conversion of an open integer matches int() and a divmod
 * spelling. A single underscore between digits matches. A doubled,
 * leading, or trailing underscore is removed here and rejected by
 * int(). Base 0 is rejected here. A word width shows the bit pattern.
 * Python format writes a minus sign and does not pad. A value that
 * fits the word matches Python's modulo. Hex stays lowercase.
 * Unix permission tails match stat.filemode for every mode from 0
 * through 0o7777. Four octal digits match format(n, "04o"). The
 * first character is the file type: bare bits print '?', a regular
 * file prints '-'. A sign, one underscore, and a length other than
 * three or four octal digits are accepted by int() and rejected here.
 * filemode of a negative mode raises OverflowError.
 * Unicode normal forms match unicodedata on every scalar except
 * U+A7F1. Python 3.14 is Unicode 16, where that scalar is unassigned.
 * This engine is Unicode 17 and compatibility-folds it to S.
 * UTF-8 and UTF-16 of a well-formed character match encode.
 * A lone surrogate is U+FFFD in UTF-8 here. Names, categories,
 * and grapheme breaks are not what this page stores.
 * Line splits on LF, CR, and CRLF match str.splitlines, including a
 * trailing break. The page rewrites every break as LF or CRLF.
 * Vertical tab, form feed, U+001C through U+001E, NEL, and the
 * Unicode line and paragraph separators are breaks in Python only.
 * Text sort uses localeCompare. Trim and casefold differ on a few
 * characters.
 * TOML formatting matches tomllib on ordinary documents. Comments are
 * dropped, integers are rewritten in decimal, and a space before a
 * time becomes T. Signed hex, leading zeros, calendar checks, inline
 * newlines, and multiline quotes differ.
 * Image metadata matches Pillow on EXIF, GPS, and pixel size for JPEG,
 * PNG, and WebP. ICC stays and the coded pixels are not rewritten.
 * Comment text, PNG text bodies, IPTC captions, and the WebP XMP flag
 * differ. System python3 has no PIL module.
 * Python 3.14 has no JSONPath module. jsonpath, jsonpath_ng, and
 * jsonpath_rw do not import. json and tomllib do. Installed jmespath
 * and jsonpointer are different languages. queryJsonPath is not called.
 * TOTP matches Python hmac and hashlib on RFC 6238 appendix B for
 * SHA-1, SHA-256, and SHA-512. Steps 30 and 60 and digit counts 6, 7,
 * and 8 agree. Base32 padding, spaces, a negative remainder, and a
 * counter outside uint64 differ.
 * HMAC-SHA-256 and HMAC-SHA-512 match Python hmac on RFC 4231.
 * The page prints the full lowercase hex of a UTF-8 key and message.
 * It does not truncate to 128 bits and does not offer SHA-1, SHA-224,
 * or SHA-384. An empty key field is left blank.
 * Python 3.14 has no SQL formatter. sqlparse and sqlglot do not import.
 * sqlite3 imports and is a database engine. formatSql is not called.
 * Python 3.14 has no MessagePack module. msgpack and umsgpack do not
 * import. json does and is a different format. encodeMsgpack is not called.
 * Python 3.14 has no CBOR module. cbor and cbor2 do not import.
 * json does and is a different format. encodeCbor is not called.
 * Hash-page MD5 matches Python hashlib on non-empty UTF-8 and raw bytes.
 * The page feeds Hasher in 1 MiB chunks and prints lowercase hex.
 * A lone surrogate is EF BF BD here. Python strict encode rejects it.
 * Hash-page SHA-1 matches Python hashlib on non-empty UTF-8 and raw bytes,
 * including the FIPS 180-1 million-a vector. The same surrogate bytes differ.
 * Hash-page SHA-224 matches Python hashlib on non-empty UTF-8 and raw bytes,
 * including the FIPS 180-4 million-a vector. The same surrogate bytes differ.
 * Hash-page SHA-384 matches Python hashlib on non-empty UTF-8 and raw bytes.
 * Its block is 128 bytes. A lone surrogate is EF BF BD here.
 * Hash-page SHA-512 matches Python hashlib on non-empty UTF-8 and raw bytes.
 * Its block is 128 bytes. A lone surrogate is EF BF BD here.
 * Hash-page SHA-512/224 matches hashlib.new("sha512_224").
 * hashlib.sha512_224 is absent. The block is 128 bytes.
 * Hash-page SHA-512/256 matches hashlib.new("sha512_256").
 * hashlib.sha512_256 is absent. The block is 128 bytes.
 * Python 3.14 hashlib has no Streebog. hashlib.new raises ValueError.
 * sha3_224 exists and is not used. The page hasher is not called.
 * Hash-page SHA3-224 matches hashlib.sha3_224. The rate is 144 bytes.
 * This is FIPS 202 SHA-3, not the page's separate Keccak ids.
 * Hash-page SHA3-256 matches hashlib.sha3_256. The rate is 136 bytes.
 * Keccak ids are still not called.
 * Hash-page SHA3-384 matches hashlib.sha3_384. The rate is 104 bytes.
 * Keccak ids are still not called.
 * Hash-page SHA3-512 matches hashlib.sha3_512. The rate is 72 bytes.
 * Keccak ids are still not called.
 * Hash-page Keccak-256 matches hashlib.new("keccak-256").
 * hashlib.keccak_256 is absent. The digest differs from SHA3-256.
 * Hash-page Keccak-384 matches hashlib.new("keccak-384").
 * hashlib.keccak_384 is absent. The digest differs from SHA3-384.
 * Hash-page Keccak-512 matches hashlib.new("keccak-512").
 * hashlib.keccak_512 is absent. The digest differs from SHA3-512.
 * Hash-page SHAKE128-256 matches hashlib.shake_128().hexdigest(32).
 * The page reads 32 bytes. A longer XOF read is a different length.
 * Hash-page SHAKE256-256 matches hashlib.shake_256().hexdigest(32).
 * The page reads 32 bytes. The digest differs from SHAKE128.
 * Python 3.14 hashlib has no BLAKE3. hashlib.new raises ValueError.
 * blake2b and blake2s exist and are not called. The page hasher is not called.
 * Hash-page BLAKE2b-512 matches hashlib.blake2b. Unkeyed, 64 bytes.
 * The block is 128. The digest differs from BLAKE2s.
 * The page BLAKE2s id is not called.
 * Hash-page BLAKE2s-256 matches hashlib.blake2s. Unkeyed, 32 bytes.
 * The block is 64. The digest differs from BLAKE2b.
 * The page BLAKE2b id is not called.
 * Python 3.14 hashlib has no RIPEMD-128. hashlib.new raises ValueError.
 * hashlib.new("ripemd160") constructs and is not used to hash.
 * The page hasher is not called.
 * Hash-page RIPEMD-160 matches hashlib.new("ripemd160").
 * hashlib.ripemd160 is absent. The digest is 20 bytes and the block is 64.
 * RIPEMD-256 and RIPEMD-320 ids are not called.
 * Python 3.14 hashlib has no RIPEMD-256. hashlib.new raises ValueError.
 * ripemd160 constructs and is not used to hash. The page hasher is not called.
 * Python 3.14 hashlib has no RIPEMD-320. hashlib.new raises ValueError.
 * ripemd160 constructs and is not used to hash. The page hasher is not called.
 * Python 3.14 hashlib has no xxHash32. hashlib.new raises ValueError.
 * The page hasher is not called. xxHash64 is not called.
 * Python 3.14 hashlib has no xxHash64. hashlib.new raises ValueError.
 * The page hasher is not called. xxh3 is not called.
 * Python 3.14 hashlib has no xxh3. hashlib.new raises ValueError.
 * The page hasher is not called. FxHash is not called.
 * Python 3.14 hashlib has no FxHash. hashlib.new raises ValueError.
 * The page hasher is not called. FNV is not called.
 * Python 3.14 hashlib has no FNV-1a-64. hashlib.new raises ValueError.
 * The page hasher is not called. SeaHash is not called.
 * Python 3.14 hashlib has no SeaHash. hashlib.new raises ValueError.
 * The page hasher is not called. CRC-32 is not called.
 * Hash-page CRC-32 matches zlib.crc32. ISO-HDLC, 8 hex digits.
 * The digest differs from Adler-32. The page Adler-32 id is not called.
 * Hash-page Adler-32 matches zlib.adler32. The empty checksum is 00000001.
 * The digest differs from CRC-32. The page CRC-32 id is not called.
 * Python 3.14 hashlib has no SipHash-1-3. hashlib.new raises ValueError.
 * The page hasher is not called. SipHash-2-4 is not called.
 * Python 3.14 hashlib has no SipHash-2-4. hashlib.new raises ValueError.
 * The page hasher is not called. HighwayHash is not called.
 * Python 3.14 hashlib has no HighwayHash64. hashlib.new raises ValueError.
 * The page hasher is not called. MetroHash is not called.
 * Python 3.14 hashlib has no MetroHash64. hashlib.new raises ValueError.
 * The page hasher is not called. Keccak-224 is not called.
 * Hash-page Keccak-224 matches hashlib.new("keccak-224"). The rate is 144.
 * The digest differs from SHA3-224. hashlib.keccak_224 is absent.
 */
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { spawnSync } from "node:child_process";
import { createCipheriv } from "node:crypto";
import { inflateRawSync } from "node:zlib";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { CsvByteParser } from "../src/tools/csv-explorer.ts";
import { parseJsonLossless, rawJson, type JsonArrayNode, type JsonBooleanNode, type JsonNode, type JsonObjectNode, type JsonStringNode } from "../src/tools/json-explorer-core.ts";
import { formatParquetCell } from "../src/tools/parquet-explorer.ts";
import { crc32, readZipDirectory, TarReader, zipDataStart, zipMethodCodec } from "../src/tools/archive-format.ts";
import { decodeHtml, encodeHtml, namedEntities } from "../src/tools/entities.ts";
import { escapeXmlAttribute, escapeXmlText } from "../src/tools/xml-format.ts";
import { formatJson, type JsonFormatOptions } from "../src/tools/json-format.ts";
import { cmykToRgb, contrastRatio, formatRatio, hslToRgb, rgbToCmyk, rgbToHsl, wcag, type RGB } from "../src/tools/color.ts";
import { diffLineHashes, type LineHashes } from "../src/tools/large-file-diff.ts";
import { convertTemperature, convertValue, isBelowAbsoluteZero, unitData, type Category } from "../src/tools/units.ts";
import { generateUuid, randomUuidBytes, UUID_RE, v7Timestamp, type UuidCase, type UuidFormat, type UuidVersion } from "../src/tools/uuid.ts";
import { CRON_FIELDS, CronError, cronNextRuns, parseCron, type CronNameAliases } from "../src/tools/cron-core.ts";
import { format, parse, type InputType } from "../src/tools/dates.ts";
import { computeStats, countGraphemes, readingMinutes } from "../src/tools/word-stats.ts";
import { LocalToolError } from "../src/tools/local-tool-error.ts";
import { convertRadix, type RadixWidth } from "../src/tools/radix.ts";
import { parseUnixMode, unixModeFromBits } from "../src/tools/unix-mode.ts";
import { counterBytes, decodeBase32, hotpCode, totpAt, totpCounter, totpRemaining, type TotpHash } from "../src/tools/totp.ts";
import { inspectUnicode } from "../src/tools/unicode-inspect.ts";
import { transformLines, type LineEnding, type LineSort } from "../src/tools/text-lines.ts";
import { formatToml, validateToml } from "../src/tools/toml-format.ts";
import { inspectImage } from "../src/tools/image-metadata.ts";

const require = createRequire(import.meta.url);
const GENERATED = fileURLToPath(new URL("../src/generated/wasm/", import.meta.url));

/** Pillow JPEG of the same 4×2 picture. Decoders may disagree on lossy samples. */
const JPEG_MAX_CHANNEL_DELTA = 48;
const JPEG_MEAN_CHANNEL_DELTA = 10;
const PDF_TEXT = "Oracle Hi";
const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;

interface OracleFixture {
  png: string;
  jpeg: string;
  width: number;
  height: number;
  pixels: number[][];
  pdf: string;
  parquet: string;
}

interface WasmExports {
  memory: { buffer: ArrayBuffer };
}

interface Loaded {
  mod: Record<string, unknown>;
}

interface ProcessedImage {
  take_bytes(): Uint8Array;
  free(): void;
  source_width: number;
  source_height: number;
  width: number;
  height: number;
}

interface PageInfo {
  pageCount: number;
  pages: { width: number; height: number; rotate: number }[];
}

interface Rgba {
  pixels: Uint8Array;
  width: number;
  height: number;
}

const fixture = JSON.parse(readFileSync(new URL("./fixtures/external-oracle.json", import.meta.url), "utf8")) as OracleFixture;

interface FormatFixture {
  webp: string;
  gif: string;
  bmp: string;
  tiff: string;
  tga: string;
  ico: string;
  icoRgb: string;
  encryptedPdf: string;
  nestedParquet: string;
}

const formats = JSON.parse(readFileSync(new URL("./fixtures/external-oracle-formats.json", import.meta.url), "utf8")) as FormatFixture;

/**
 * image_tools, pdf, and cryptography each keep one wasm instance. Node runs
 * tests in this file together, so callers enter those instances one at a time.
 */
let wasmTurn: Promise<unknown> = Promise.resolve();

function afterWasm<T>(body: () => Promise<T>): Promise<T> {
  const run = wasmTurn.then(body, body);
  wasmTurn = run.then(() => undefined, () => undefined);
  return run;
}

/** Run CPython stdlib code. stdout is the oracle. A missing python3 fails the test. */
function pythonBytes(code: string): Buffer {
  const result = spawnSync("python3", ["-c", "import sys; exec(sys.stdin.read())"], {
    input: code,
    maxBuffer: 4 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(result.stderr?.toString("utf8") || `python3 exited ${result.status}`);
  }
  return result.stdout as Buffer;
}

function decode64(value: string): Uint8Array {
  return Uint8Array.from(Buffer.from(value, "base64"));
}

function copyBytes(bytes: Uint8Array): Uint8Array {
  return Uint8Array.from(bytes);
}

async function loadDomain(domain: string, moduleFile: string): Promise<Loaded | null> {
  const dir = path.join(GENERATED, domain);
  const wasmName = existsSync(dir) ? readdirSync(dir).find((name) => name.endsWith("_bg.wasm")) : undefined;
  if (!wasmName || !existsSync(path.join(dir, moduleFile))) return null;
  const mod = await import(pathToFileURL(path.join(dir, moduleFile)).href) as {
    default: (options: { module_or_path: Uint8Array }) => Promise<WasmExports>;
  };
  const bytes = readFileSync(path.join(dir, wasmName));
  await mod.default({ module_or_path: bytes });
  return { mod };
}

function expectedRgba(): Uint8Array {
  const out = new Uint8Array(fixture.pixels.length * 4);
  fixture.pixels.forEach((pixel, index) => {
    out[index * 4] = pixel[0];
    out[index * 4 + 1] = pixel[1];
    out[index * 4 + 2] = pixel[2];
    out[index * 4 + 3] = 255;
  });
  return out;
}

function assertSameBytes(actual: Uint8Array, expected: Uint8Array, label: string): void {
  assert.equal(actual.length, expected.length, label);
  for (let index = 0; index < actual.length; index++) {
    assert.equal(actual[index], expected[index], `${label} byte ${index}`);
  }
}

function channelGap(left: Uint8Array, right: Uint8Array): { max: number; mean: number } {
  assert.equal(left.length, right.length);
  let max = 0;
  let sum = 0;
  for (let index = 0; index < left.length; index++) {
    const delta = Math.abs(left[index] - right[index]);
    if (delta > max) max = delta;
    sum += delta;
  }
  return { max, mean: sum / left.length };
}

async function sharpRgba(bytes: Uint8Array): Promise<Rgba> {
  const sharp = (await import("sharp")).default;
  const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { pixels: Uint8Array.from(data), width: info.width, height: info.height };
}

function wasmRgba(image: Loaded, bytes: Uint8Array): Rgba {
  const processImage = image.mod.process_image as (
    data: Uint8Array,
    maxWidth: number,
    maxHeight: number,
    format: string,
    quality: number,
  ) => ProcessedImage;
  const processed = processImage(bytes, 0, 0, "rgba", 100);
  try {
    return {
      pixels: copyBytes(processed.take_bytes()),
      width: processed.width,
      height: processed.height,
    };
  } finally {
    processed.free();
  }
}

function assertPageBox(info: PageInfo, pageCount: number): void {
  assert.equal(info.pageCount, pageCount);
  assert.equal(info.pages.length, pageCount);
  for (const page of info.pages) {
    assert.equal(page.width, A4_WIDTH);
    assert.equal(page.height, A4_HEIGHT);
    assert.equal(page.rotate, 0);
  }
}

/** PDF.js text of each page. standardFontDataUrl is a directory path with a trailing slash. */
async function pdfjsPages(bytes: Uint8Array, standardFontDataUrl: string): Promise<string[]> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs") as {
    getDocument: (src: object) => { promise: Promise<{ numPages: number; getPage: (n: number) => Promise<{ getTextContent: () => Promise<{ items: { str?: string }[] }> }>; destroy: () => Promise<void> }> };
  };
  const doc = await pdfjs.getDocument({
    data: copyBytes(bytes),
    standardFontDataUrl,
    verbosity: 0,
  }).promise;
  try {
    const pages: string[] = [];
    for (let number = 1; number <= doc.numPages; number++) {
      const page = await doc.getPage(number);
      const content = await page.getTextContent();
      pages.push(content.items.map((item) => item.str ?? "").join(""));
    }
    return pages;
  } finally {
    await doc.destroy();
  }
}

function parseCsv(text: string): string[][] {
  const records: string[][] = [];
  const bytes = new TextEncoder().encode(text);
  const parser = new CsvByteParser("utf-8", ",", 0, (record) => {
    records.push([...record.fields]);
  });
  parser.push(bytes, 0);
  parser.finish(bytes.length);
  return records;
}

function objectNode(node: JsonNode): JsonObjectNode {
  assert.equal(node.kind, "object");
  return node as JsonObjectNode;
}

test("a Pillow PNG matches the image crate and libvips pixel for pixel", (t) => afterWasm(async () => {
  const image = await loadDomain("image_tools", "image_tools.js");
  if (!image) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  assert.equal(fixture.width, 4);
  assert.equal(fixture.height, 2);
  assert.equal(fixture.pixels.length, fixture.width * fixture.height);
  const png = decode64(fixture.png);
  assert.equal(png[0], 0x89);
  const expected = expectedRgba();

  const ours = wasmRgba(image, png);
  const vips = await sharpRgba(png);
  assert.equal(ours.width, fixture.width);
  assert.equal(ours.height, fixture.height);
  assert.equal(vips.width, fixture.width);
  assert.equal(vips.height, fixture.height);
  assertSameBytes(ours.pixels, expected, "image crate png");
  assertSameBytes(vips.pixels, expected, "libvips png");

  const compressImage = image.mod.compress_image as (data: Uint8Array, format: string, quality: number) => Uint8Array;
  const encoded = copyBytes(compressImage(png, "png", 100));
  assert.equal(encoded[0], 0x89);
  assertSameBytes(wasmRgba(image, encoded).pixels, expected, "image crate re-encoded png");
  assertSameBytes((await sharpRgba(encoded)).pixels, expected, "libvips re-encoded png");
}));

test("a Pillow JPEG stays inside the decoder channel bound", (t) => afterWasm(async () => {
  const image = await loadDomain("image_tools", "image_tools.js");
  if (!image) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const jpeg = decode64(fixture.jpeg);
  assert.equal(jpeg[0], 0xff);
  const ours = wasmRgba(image, jpeg);
  const vips = await sharpRgba(jpeg);
  assert.equal(ours.width, fixture.width);
  assert.equal(ours.height, fixture.height);
  assert.equal(vips.width, fixture.width);
  assert.equal(vips.height, fixture.height);
  const gap = channelGap(ours.pixels, vips.pixels);
  t.diagnostic(`jpeg channel delta max ${gap.max} mean ${gap.mean.toFixed(2)}`);
  assert.ok(gap.max <= JPEG_MAX_CHANNEL_DELTA, `jpeg max channel delta ${gap.max}`);
  assert.ok(gap.mean <= JPEG_MEAN_CHANNEL_DELTA, `jpeg mean channel delta ${gap.mean}`);
}));

test("an fpdf2 page matches lopdf and PDF.js, including compress and merge", (t) => afterWasm(async () => {
  const pdf = await loadDomain("pdf", "pdf.js");
  if (!pdf) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const bytes = decode64(fixture.pdf);
  assert.equal(bytes[0], 0x25);
  const pageInfo = pdf.mod.pdf_page_info as (data: Uint8Array) => string;
  const extractText = pdf.mod.extract_text as (data: Uint8Array) => string;
  const compressPdf = pdf.mod.compress_pdf as (data: Uint8Array) => Uint8Array;
  const mergePdfs = pdf.mod.merge_pdfs as (files: Uint8Array[]) => Uint8Array;
  const fontDir = path.join(path.dirname(require.resolve("pdfjs-dist/package.json")), "standard_fonts");
  const standardFontDataUrl = fontDir.endsWith(path.sep) ? fontDir : fontDir + path.sep;

  assertPageBox(JSON.parse(pageInfo(bytes)) as PageInfo, 1);
  assert.equal(extractText(bytes), PDF_TEXT);
  assert.deepEqual(await pdfjsPages(bytes, standardFontDataUrl), [PDF_TEXT]);

  const compressed = copyBytes(compressPdf(bytes));
  assert.equal(compressed[0], 0x25);
  assertPageBox(JSON.parse(pageInfo(compressed)) as PageInfo, 1);
  assert.equal(extractText(compressed), PDF_TEXT);
  assert.deepEqual(await pdfjsPages(compressed, standardFontDataUrl), [PDF_TEXT]);

  const merged = copyBytes(mergePdfs([bytes, bytes]));
  assert.equal(merged[0], 0x25);
  assertPageBox(JSON.parse(pageInfo(merged)) as PageInfo, 2);
  const mergedText = extractText(merged);
  assert.equal(mergedText.split(PDF_TEXT).length - 1, 2);
  assert.deepEqual(await pdfjsPages(merged, standardFontDataUrl), [PDF_TEXT, PDF_TEXT]);
}));

test("Python csv matches CsvByteParser, including a quoted comma and a newline", () => {
  const text = pythonBytes(`
import csv, io, sys
buf = io.StringIO()
writer = csv.writer(buf, lineterminator="\\n")
writer.writerows([["a,b", 'say "hi"', "line\\n2"], ["", "plain"]])
sys.stdout.write(buf.getvalue())
`).toString("utf8");
  assert.deepEqual(parseCsv(text), [
    ["a,b", 'say "hi"', "line\n2"],
    ["", "plain"],
  ]);
});

test("Python json keeps the integer 9007199254740993 for parseJsonLossless", () => {
  const text = pythonBytes(`
import json, sys
sys.stdout.write(json.dumps({
    "name": "oracle",
    "n": 9007199254740993,
    "ok": True,
    "z": None,
    "items": ["x\\n", 1],
}, ensure_ascii=False))
`).toString("utf8");
  const root = objectNode(parseJsonLossless(text));
  assert.deepEqual(root.entries.map((entry) => entry.key), ["name", "n", "ok", "z", "items"]);
  const byKey = new Map(root.entries.map((entry) => [entry.key, entry.value]));
  assert.equal((byKey.get("name") as JsonStringNode).value, "oracle");
  assert.equal(rawJson(byKey.get("n") as JsonNode, text), "9007199254740993");
  assert.equal((byKey.get("ok") as JsonBooleanNode).value, true);
  assert.equal(byKey.get("z")?.kind, "null");
  const items = byKey.get("items") as JsonArrayNode;
  assert.equal(items.kind, "array");
  assert.equal((items.elements[0] as JsonStringNode).value, "x\n");
  assert.equal(rawJson(items.elements[1], text), "1");
});

test("a CPython sqlite3 file matches sqlite-wasm", async () => {
  const file = pythonBytes(`
import sqlite3, sys
con = sqlite3.connect(":memory:")
con.execute("create table t(id integer primary key, name text)")
con.executemany("insert into t(id, name) values (?, ?)", [(1, "alpha"), (2, "b,c")])
sys.stdout.buffer.write(con.serialize())
`);
  assert.equal(file.subarray(0, 15).toString("utf8"), "SQLite format 3");
  const host = globalThis as { sqlite3ApiConfig?: unknown };
  const previousConfig = host.sqlite3ApiConfig;
  const sqlite3InitModule = (await import("@sqlite.org/sqlite-wasm")).default as (options?: object) => Promise<{
    oo1: { DB: new (filename?: string, mode?: string) => {
      pointer: number;
      exec(options: { sql: string; rowMode: "object"; resultRows: Record<string, unknown>[] }): void;
      checkRc(code: number): unknown;
      close(): void;
    } };
    capi: {
      sqlite3_deserialize: (db: unknown, schema: string, pointer: number, size: number, capacity: number, flags: number) => number;
      SQLITE_DESERIALIZE_FREEONCLOSE: number;
      SQLITE_DESERIALIZE_READONLY: number;
    };
    wasm: { allocFromTypedArray: (bytes: Uint8Array) => number };
  }>;
  host.sqlite3ApiConfig = {
    warn: () => {},
    disable: { vfs: { opfs: true, "opfs-vfs": true, "opfs-sahpool": true, "opfs-wl": true, kvvfs: true } },
  };
  try {
    const sqlite3 = await sqlite3InitModule({ print: () => {}, printErr: () => {} });
    const db = new sqlite3.oo1.DB();
    try {
      const bytes = Uint8Array.from(file);
      const pointer = sqlite3.wasm.allocFromTypedArray(bytes);
      const flags = sqlite3.capi.SQLITE_DESERIALIZE_FREEONCLOSE | sqlite3.capi.SQLITE_DESERIALIZE_READONLY;
      db.checkRc(sqlite3.capi.sqlite3_deserialize(db, "main", pointer, bytes.length, bytes.length, flags));
      const rows: Record<string, unknown>[] = [];
      db.exec({ sql: "SELECT id, name FROM t ORDER BY id", rowMode: "object", resultRows: rows });
      assert.deepEqual(rows.map((row) => [Number(row.id), String(row.name)]), [
        [1, "alpha"],
        [2, "b,c"],
      ]);
    } finally {
      db.close();
    }
  } finally {
    if (previousConfig === undefined) delete host.sqlite3ApiConfig;
    else host.sqlite3ApiConfig = previousConfig;
  }
});

/** hyparquet's DataView requires a dedicated ArrayBuffer, not a Node Buffer slice. */
function parquetFile(bytes: Uint8Array): { byteLength: number; slice(start: number, end?: number): ArrayBuffer } {
  return {
    byteLength: bytes.byteLength,
    slice(start: number, end = bytes.byteLength) {
      const copy = new ArrayBuffer(end - start);
      new Uint8Array(copy).set(bytes.subarray(start, end));
      return copy;
    },
  };
}

test("a PyArrow Snappy file matches hyparquet", async () => {
  const bytes = decode64(fixture.parquet);
  assert.equal(Buffer.from(bytes.subarray(0, 4)).toString("utf8"), "PAR1");
  const { parquetReadObjects } = await import("hyparquet") as {
    parquetReadObjects: (options: { file: ReturnType<typeof parquetFile> }) => Promise<Record<string, unknown>[]>;
  };
  const rows = await parquetReadObjects({ file: parquetFile(bytes) });
  assert.deepEqual(rows.map((row) => [Number(row.id), String(row.name)]), [
    [1, "alpha"],
    [2, "b,c"],
  ]);
});

test("DuckDB EH reads the same CSV cells as Python csv", async () => {
  const csv = pythonBytes(`
import csv, io, sys
buf = io.StringIO()
writer = csv.writer(buf, lineterminator="\\n")
writer.writerows([["a,b", 'say "hi"', "line\\n2"], ["", "plain"]])
sys.stdout.write(buf.getvalue())
`).toString("utf8");
  assert.deepEqual(parseCsv(csv), [
    ["a,b", 'say "hi"', "line\n2"],
    ["", "plain"],
  ]);

  const duckdb = require("@duckdb/duckdb-wasm/dist/duckdb-node-blocking") as {
    selectBundle: (bundles: unknown) => Promise<{ mainModule: string }>;
    createDuckDB: (bundles: unknown, logger: unknown, runtime: unknown) => Promise<{
      mod: { HEAPU8: { buffer: ArrayBuffer } };
      instantiate(): Promise<void>;
      open(config: { path: string; maximumThreads: number }): void;
      connect(): { query(sql: string): { numRows: number; getChild(name: string): { get(index: number): unknown } | null }; close(): void };
      registerFileText(name: string, text: string): void;
      dropFile(name: string): void;
    }>;
    VoidLogger: new () => unknown;
    NODE_RUNTIME: unknown;
  };
  const root = path.dirname(require.resolve("@duckdb/duckdb-wasm/dist/duckdb-eh.wasm"));
  const bundles = {
    mvp: {
      mainModule: path.join(root, "duckdb-mvp.wasm"),
      mainWorker: path.join(root, "duckdb-node-mvp.worker.cjs"),
    },
    eh: {
      mainModule: path.join(root, "duckdb-eh.wasm"),
      mainWorker: path.join(root, "duckdb-node-eh.worker.cjs"),
    },
  };
  const chosen = await duckdb.selectBundle(bundles);
  assert.equal(path.basename(chosen.mainModule), "duckdb-eh.wasm");
  const db = await duckdb.createDuckDB(bundles, new duckdb.VoidLogger(), duckdb.NODE_RUNTIME);
  await db.instantiate();
  db.open({ path: ":memory:", maximumThreads: 1 });
  const conn = db.connect();
  try {
    conn.query("SET allowed_directories=['/mdt-local']");
    conn.query("SET memory_limit='128MB'");
    conn.query("SET autoinstall_known_extensions=false");
    conn.query("SET autoload_known_extensions=false");
    conn.query("SET enable_external_access=false");
    db.registerFileText("/mdt-local/oracle.csv", csv);
    // DuckDB's default null string is empty, so an RFC 4180 empty field would become NULL.
    const table = conn.query(
      "SELECT c0, c1, c2 FROM read_csv('/mdt-local/oracle.csv', delim=',', header=false, quote='\"', escape='\"', auto_detect=false, ignore_errors=false, null_padding=true, nullstr='<null>', parallel=false, columns={'c0':'VARCHAR','c1':'VARCHAR','c2':'VARCHAR'})",
    );
    assert.equal(table.numRows, 2);
    const cell = (name: string, index: number): string | null => {
      const value = table.getChild(name)?.get(index);
      if (value === null || value === undefined) return null;
      return String(value);
    };
    assert.deepEqual([
      [cell("c0", 0), cell("c1", 0), cell("c2", 0)],
      [cell("c0", 1), cell("c1", 1), cell("c2", 1)],
    ], [
      ["a,b", 'say "hi"', "line\n2"],
      ["", "plain", null],
    ]);
  } finally {
    try {
      db.dropFile("/mdt-local/oracle.csv");
    } catch {
      // The file is registered only after the settings succeed.
    }
    conn.close();
  }
});

test("Pillow WebP, GIF, and TIFF match the image crate and libvips", (t) => afterWasm(async () => {
  const image = await loadDomain("image_tools", "image_tools.js");
  if (!image) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const expected = expectedRgba();
  for (const name of ["webp", "gif", "tiff"] as const) {
    const bytes = decode64(formats[name]);
    const ours = wasmRgba(image, bytes);
    const vips = await sharpRgba(bytes);
    assert.equal(ours.width, fixture.width, name);
    assert.equal(ours.height, fixture.height, name);
    assert.equal(vips.width, fixture.width, name);
    assert.equal(vips.height, fixture.height, name);
    assertSameBytes(ours.pixels, expected, `image crate ${name}`);
    assertSameBytes(vips.pixels, expected, `libvips ${name}`);
  }
}));

test("Pillow BMP and TGA match the image crate", (t) => afterWasm(async () => {
  const image = await loadDomain("image_tools", "image_tools.js");
  if (!image) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const expected = expectedRgba();
  for (const name of ["bmp", "tga"] as const) {
    const ours = wasmRgba(image, decode64(formats[name]));
    assert.equal(ours.width, fixture.width, name);
    assert.equal(ours.height, fixture.height, name);
    assertSameBytes(ours.pixels, expected, `image crate ${name}`);
  }
}));

/**
 * Pillow 13 writes a 16×16 ICO. Pixel (x, y) is
 * ((x * 17) & 255, (y * 29) & 255, (x * 3 + y * 5) & 255, 255).
 * The embedded PNG is RGBA only when the source image is RGBA. An RGB source
 * becomes a PNG that the ICO rule rejects.
 */
function icoRaster(): Uint8Array {
  const side = 16;
  const out = new Uint8Array(side * side * 4);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const index = (y * side + x) * 4;
      out[index] = (x * 17) & 255;
      out[index + 1] = (y * 29) & 255;
      out[index + 2] = (x * 3 + y * 5) & 255;
      out[index + 3] = 255;
    }
  }
  return out;
}

test("a Pillow RGBA ICO matches the image crate, and an RGB ICO is refused", (t) => afterWasm(async () => {
  const image = await loadDomain("image_tools", "image_tools.js");
  if (!image) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const rgba = decode64(formats.ico);
  assert.equal(rgba[0], 0);
  assert.equal(rgba[2], 1);
  const ours = wasmRgba(image, rgba);
  assert.equal(ours.width, 16);
  assert.equal(ours.height, 16);
  assertSameBytes(ours.pixels, icoRaster(), "image crate ico");
  assert.throws(() => wasmRgba(image, decode64(formats.icoRgb)), /not in RGBA format/);
}));

test("an fpdf2 encrypted PDF is refused by lopdf and PDF.js", (t) => afterWasm(async () => {
  const pdf = await loadDomain("pdf", "pdf.js");
  if (!pdf) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const bytes = decode64(formats.encryptedPdf);
  assert.equal(bytes[0], 0x25);
  const encrypted = /PDF is encrypted \(password protected\)/;
  const extractText = pdf.mod.extract_text as (data: Uint8Array) => string;
  const compressPdf = pdf.mod.compress_pdf as (data: Uint8Array) => Uint8Array;
  const pageInfo = pdf.mod.pdf_page_info as (data: Uint8Array) => string;
  const mergePdfs = pdf.mod.merge_pdfs as (files: Uint8Array[]) => Uint8Array;
  assert.throws(() => extractText(bytes), encrypted);
  assert.throws(() => compressPdf(bytes), encrypted);
  assert.throws(() => pageInfo(bytes), encrypted);
  assert.throws(() => mergePdfs([bytes]), /PDF 0: PDF is encrypted \(password protected\)/);

  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs") as {
    getDocument: (src: object) => { promise: Promise<unknown> };
  };
  await assert.rejects(
    () => pdfjs.getDocument({ data: copyBytes(bytes), verbosity: 0 }).promise,
    (error: unknown) => {
      assert.equal((error as { name?: string }).name, "PasswordException");
      assert.match(String((error as { message?: string }).message), /No password given/);
      return true;
    },
  );
}));

test("a nested PyArrow value matches hyparquet", async () => {
  const bytes = decode64(formats.nestedParquet);
  assert.equal(Buffer.from(bytes.subarray(0, 4)).toString("utf8"), "PAR1");
  const { parquetReadObjects } = await import("hyparquet") as {
    parquetReadObjects: (options: { file: ReturnType<typeof parquetFile> }) => Promise<Record<string, unknown>[]>;
  };
  const rows = await parquetReadObjects({ file: parquetFile(bytes) });
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map((row) => formatParquetCell(row.id).text), ["1", "2"]);
  assert.deepEqual(rows.map((row) => formatParquetCell(row.person).text), [
    '{"name":"alpha","tags":["a","b,c"]}',
    '{"name":"beta","tags":[]}',
  ]);
  assert.equal(rows.every((row) => !formatParquetCell(row.person).truncated), true);
});

interface QrFixture {
  text: string;
  png: string;
}

/** segno 1.6.6, error correction M, border 4, scale 4. The PNG is 132×132, one bit. */
const qrFixture = JSON.parse(readFileSync(new URL("./fixtures/external-oracle-qr.json", import.meta.url), "utf8")) as QrFixture;

test("a segno PNG decodes to the same text", async (t) => {
  const qr = await loadDomain("qrcode", "qrcode.js");
  if (!qr) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const png = decode64(qrFixture.png);
  assert.equal(png[0], 0x89);
  assert.equal(png[1], 0x50);
  const decodeQr = qr.mod.decode_qr as (image: Uint8Array) => string;
  assert.equal(decodeQr(png), qrFixture.text);
});

/**
 * Dark module at one sample of a 4×4 block. The segno fixture and a square
 * render at 132 px are aligned: version 2 is 25 modules, scale 4, quiet zone 16.
 */
function qrDark(pixels: Uint8Array, x: number, y: number): boolean {
  return pixels[(y * 132 + x) * 4] < 128;
}

/** ISO format information: 15 bits around the top-left finder, unmasked with 0x5412. */
function qrFormat(pixels: Uint8Array): { ec: string; mask: number } {
  const coords = [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]];
  let bits = 0;
  for (const [y, x] of coords) bits = (bits << 1) | (qrDark(pixels, 16 + x * 4, 16 + y * 4) ? 1 : 0);
  const data = ((bits ^ 0x5412) >> 10) & 0x1f;
  return { ec: ["M", "L", "H", "Q"][data >> 3], mask: data & 7 };
}

function qrModuleDiffs(left: Uint8Array, right: Uint8Array): { modules: number; quiet: number } {
  let modules = 0;
  let quiet = 0;
  for (let y = 0; y < 132; y++) {
    for (let x = 0; x < 132; x++) {
      const inside = x >= 16 && x < 116 && y >= 16 && y < 116;
      if (!inside) {
        if (qrDark(left, x, y) !== qrDark(right, x, y)) quiet += 1;
        continue;
      }
      if ((x - 16) % 4 !== 0 || (y - 16) % 4 !== 0) continue;
      if (qrDark(left, x, y) !== qrDark(right, x, y)) modules += 1;
    }
  }
  return { modules, quiet };
}

/**
 * segno 1.6.6 PNG of "Oracle Hi" plus a newline and "ёжик", border 4, scale 4.
 * Format bits on that PNG are level Q, mask 2 (the older note called it M).
 * generate_qr_png at 132 px, square, black on white, no logo, uses the same
 * 25×25 grid and a 16 px quiet zone. Level M picks mask 3 and 196 modules differ.
 * Level Q also picks mask 3 and 188 modules differ. Both PNGs decode to the
 * same text. The encoder was not retuned.
 */
test("generate_qr_png and segno share the grid and differ in the mask", async (t) => {
  const qr = await loadDomain("qrcode", "qrcode.js");
  if (!qr) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const generate = qr.mod.generate_qr_png as (
    data: string,
    size: number,
    fg: string,
    bg: string,
    ec: string,
    style: string,
    logo: null,
  ) => Uint8Array;
  const decodeQr = qr.mod.decode_qr as (image: Uint8Array) => string;
  const segnoPng = decode64(qrFixture.png);
  const segno = await sharpRgba(segnoPng);
  assert.equal(segno.width, 132);
  assert.equal(segno.height, 132);
  assert.deepEqual(qrFormat(segno.pixels), { ec: "Q", mask: 2 });
  assert.equal(decodeQr(segnoPng), qrFixture.text);

  const at = async (ec: string) => {
    const png = generate(qrFixture.text, 132, "#000000", "#FFFFFF", ec, "square", null);
    const image = await sharpRgba(png);
    assert.equal(image.width, 132);
    assert.equal(image.height, 132);
    assert.equal(decodeQr(png), qrFixture.text);
    return { format: qrFormat(image.pixels), diff: qrModuleDiffs(segno.pixels, image.pixels) };
  };

  const levelM = await at("M");
  assert.deepEqual(levelM.format, { ec: "M", mask: 3 });
  assert.deepEqual(levelM.diff, { modules: 196, quiet: 0 });
  const levelQ = await at("Q");
  assert.deepEqual(levelQ.format, { ec: "Q", mask: 3 });
  assert.deepEqual(levelQ.diff, { modules: 188, quiet: 0 });
});

interface PythonCase {
  upper: string;
  lower: string;
  title: string;
  swap: string;
  cap: string;
}

/** CPython 3 str.upper, str.lower, str.title, str.swapcase, and str.capitalize. */
function pythonCase(samples: string[]): PythonCase[] {
  const result = spawnSync("python3", ["-c", `
import json, sys
samples = json.loads(sys.stdin.read())
print(json.dumps([{
    "upper": s.upper(),
    "lower": s.lower(),
    "title": s.title(),
    "swap": s.swapcase(),
    "cap": s.capitalize(),
} for s in samples], ensure_ascii=False))
`], { input: JSON.stringify(samples), encoding: "utf8" });
  if (result.status !== 0) {
    throw new Error(result.stderr || `python3 exited ${result.status}`);
  }
  return JSON.parse(result.stdout) as PythonCase[];
}

/**
 * convert_case 0.6 upper and lower match Python on one word, including
 * Cyrillic, German ß, Turkish İ, Greek, and ligatures. A digit or a
 * "_" or "-" starts a new word, and the words are joined with spaces, so
 * those strings are not a plain case map. Title case is not str.title.
 * Inverse uses per-character case and keeps a medial sigma where Python
 * swapcase writes a final sigma. Sentence case starts again after . ! ?.
 */
test("text case matches Python upper and lower on one word", async (t) => {
  const text = await loadDomain("text_tools", "text_tools.js");
  if (!text) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const convert = text.mod.convert_text_case as (value: string, kind: string) => string;
  const words = [
    "",
    "hello",
    "Hello World",
    "it's a test",
    "ёжик",
    "ЁЖИК",
    "Straße",
    "ß",
    "İstanbul",
    "Σίσυφος",
    "ﬁle",
    "ﬃ",
    "Ångström",
    "café",
    "Иван иванович",
  ];
  const py = pythonCase(words);
  for (let i = 0; i < words.length; i++) {
    assert.equal(convert(words[i], "upper"), py[i].upper, `upper ${words[i]}`);
    assert.equal(convert(words[i], "lower"), py[i].lower, `lower ${words[i]}`);
    assert.equal(convert(words[i], "inverse"), py[i].swap, `swap ${words[i]}`);
  }

  const split = pythonCase(["123abc", "a_b-c d"]);
  assert.equal(convert("123abc", "upper"), "123 ABC");
  assert.equal(split[0].upper, "123ABC");
  assert.equal(convert("123abc", "lower"), "123 abc");
  assert.equal(split[0].lower, "123abc");
  assert.equal(convert("a_b-c d", "upper"), "A B C D");
  assert.equal(split[1].upper, "A_B-C D");
  assert.equal(convert("a_b-c d", "lower"), "a b c d");
  assert.equal(split[1].lower, "a_b-c d");

  const sigma = "ΟΣ";
  const sigmaPy = pythonCase([sigma])[0];
  assert.equal(convert(sigma, "lower"), sigmaPy.lower);
  assert.equal(sigmaPy.lower, "ος");
  assert.equal(convert(sigma, "inverse"), "οσ");
  assert.equal(sigmaPy.swap, "ος");

  const titled = pythonCase(["it's a test", "ß"]) ;
  assert.equal(convert("it's a test", "title"), "It's A Test");
  assert.equal(titled[0].title, "It'S A Test");
  assert.equal(convert("ß", "title"), "SS");
  assert.equal(titled[1].title, "Ss");

  const sentence = "hello world. how are you?";
  const sentencePy = pythonCase([sentence])[0];
  assert.equal(convert(sentence, "sentence"), "Hello world. How are you?");
  assert.equal(sentencePy.cap, "Hello world. how are you?");
});

interface CodecJob {
  op: "enc" | "dec";
  codec: string;
  text?: string;
  hex?: string;
}

interface CodecResult {
  ok: boolean;
  hex?: string;
  text?: string;
}

/** CPython 3 codecs. `utf-16-le` and `utf-16-be` do not add a BOM. */
function pythonCodec(jobs: CodecJob[]): CodecResult[] {
  const result = spawnSync("python3", ["-c", `
import json, sys
jobs = json.loads(sys.stdin.read())
out = []
for job in jobs:
    try:
        if job["op"] == "enc":
            data = job["text"].encode(job["codec"])
            out.append({"ok": True, "hex": data.hex()})
        else:
            text = bytes.fromhex(job["hex"]).decode(job["codec"])
            out.append({"ok": True, "text": text})
    except (UnicodeEncodeError, UnicodeDecodeError):
        out.append({"ok": False})
print(json.dumps(out, ensure_ascii=False))
`], { input: JSON.stringify(jobs), encoding: "utf8" });
  if (result.status !== 0) {
    throw new Error(result.stderr || `python3 exited ${result.status}`);
  }
  return JSON.parse(result.stdout) as CodecResult[];
}

function tryEncode(encode: (text: string, charset: string) => Uint8Array, text: string, charset: string): CodecResult {
  try {
    return { ok: true, hex: Buffer.from(encode(text, charset)).toString("hex") };
  } catch {
    return { ok: false };
  }
}

function tryDecode(decode: (bytes: Uint8Array, charset: string) => string, hex: string, charset: string): CodecResult {
  try {
    const bytes = Uint8Array.from(Buffer.from(hex, "hex"));
    return { ok: true, text: decode(bytes, charset) };
  } catch {
    return { ok: false };
  }
}

/**
 * Charset bytes against CPython. Names here are utf-8, utf-16le, utf-16be,
 * ascii, and latin1. Python's matching codecs are utf-8, utf-16-le,
 * utf-16-be, ascii, and latin-1. utf-16le is not the BOM form `utf-16`.
 * ASCII and Latin-1 refuse a code point they cannot store. UTF-8 and
 * UTF-16 refuse a truncated or unpaired sequence. Latin-1 maps every byte.
 */
test("charset bytes match Python codecs", async (t) => {
  const encoding = await loadDomain("encoding", "encoding.js");
  if (!encoding) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const encode = encoding.mod.encode_text_to_bytes as (text: string, charset: string) => Uint8Array;
  const decode = encoding.mod.decode_bytes_to_text as (bytes: Uint8Array, charset: string) => string;
  const pairs: [string, string][] = [
    ["utf-8", "utf-8"],
    ["utf-16le", "utf-16-le"],
    ["utf-16be", "utf-16-be"],
    ["ascii", "ascii"],
    ["latin1", "latin-1"],
  ];
  const texts = ["", "Hello", "ёжик", "Héllo", "🎉", "a\u0000b", "\uFEFF世界", "ÿ"];
  for (const [ours, codec] of pairs) {
    for (const text of texts) {
      const wasm = tryEncode(encode, text, ours);
      const py = pythonCodec([{ op: "enc", codec, text }])[0];
      assert.equal(wasm.ok, py.ok, `${ours} ${JSON.stringify(text)}`);
      if (wasm.ok && py.ok) {
        assert.equal(wasm.hex, py.hex, `${ours} ${JSON.stringify(text)}`);
        assert.equal(tryDecode(decode, wasm.hex!, ours).text, text);
        assert.equal(pythonCodec([{ op: "dec", codec, hex: py.hex }])[0].text, text);
      }
    }
  }

  const latin = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, "0")).join("");
  const latinText = tryDecode(decode, latin, "latin1");
  const latinPy = pythonCodec([{ op: "dec", codec: "latin-1", hex: latin }])[0];
  assert.equal(latinText.ok && latinPy.ok, true);
  assert.equal(latinText.text, latinPy.text);
  assert.equal(tryEncode(encode, latinText.text!, "latin1").hex, latin);

  const ascii = Array.from({ length: 128 }, (_, i) => i.toString(16).padStart(2, "0")).join("");
  const asciiText = tryDecode(decode, ascii, "ascii");
  assert.equal(asciiText.text, pythonCodec([{ op: "dec", codec: "ascii", hex: ascii }])[0].text);
  assert.equal(tryEncode(encode, asciiText.text!, "ascii").hex, ascii);

  const rejected: [string, string][] = [
    ["utf-8", "ff"],
    ["utf-8", "c080"],
    ["utf-8", "eda080"],
    ["utf-16le", "00d8"],
    ["utf-16le", "41"],
    ["utf-16be", "d800"],
    ["ascii", "80"],
  ];
  for (const [charset, hex] of rejected) {
    const codec = charset === "utf-16le" ? "utf-16-le" : charset === "utf-16be" ? "utf-16-be" : charset;
    assert.equal(tryDecode(decode, hex, charset).ok, false, charset + hex);
    assert.equal(pythonCodec([{ op: "dec", codec, hex }])[0].ok, false, codec + hex);
  }
  assert.equal(tryEncode(encode, "é", "ascii").ok, false);
  assert.equal(pythonCodec([{ op: "enc", codec: "ascii", text: "é" }])[0].ok, false);
  assert.equal(tryEncode(encode, "€", "latin1").ok, false);
  assert.equal(pythonCodec([{ op: "enc", codec: "latin-1", text: "€" }])[0].ok, false);

  const bom = pythonCodec([{ op: "enc", codec: "utf-16", text: "ёжик" }])[0];
  const le = tryEncode(encode, "ёжик", "utf-16le");
  assert.equal(bom.ok && le.ok, true);
  assert.equal(bom.hex!.startsWith("fffe"), true);
  assert.notEqual(le.hex, bom.hex);
});

interface UrlOracle {
  samples: { comp: string; uri: string; form: string; formPlus: string }[];
  allComp: string;
  allUri: string;
  allForm: string;
  plain: string[];
  plus: string[];
  kept: string[];
}

/**
 * urllib.parse.quote_from_bytes with the encodeURIComponent and encodeURI
 * safe sets, quote_plus for form (safe `-_.*`, which still leaves `~`),
 * and unquote_to_bytes. Invalid percent sequences are left in place.
 */
function pythonUrl(texts: string[], decodes: string[], bad: string[]): UrlOracle {
  const result = spawnSync("python3", ["-c", `
import json, sys
from urllib.parse import quote_from_bytes, quote_plus, unquote_to_bytes
texts, decodes, bad = json.loads(sys.stdin.read())
comp = "-_.!~*'()"
uri = ";,/?:@&=+\$#-_.!~*'()"
form = "-_.*"
def q(raw, safe):
    return quote_from_bytes(raw.encode(), safe=safe)
samples = []
for text in texts:
    samples.append({
        "comp": q(text, comp),
        "uri": q(text, uri),
        "form": q(text, form).replace("%20", "+"),
        "formPlus": quote_plus(text, safe=form),
    })
raw = bytes(range(256))
print(json.dumps({
    "samples": samples,
    "allComp": quote_from_bytes(raw, safe=comp),
    "allUri": quote_from_bytes(raw, safe=uri),
    "allForm": quote_from_bytes(raw, safe=form).replace("%20", "+"),
    "plain": [unquote_to_bytes(s).hex() for s in decodes],
    "plus": [unquote_to_bytes(s.replace("+", " ")).hex() for s in decodes],
    "kept": [unquote_to_bytes(s).decode("utf-8", "surrogateescape") for s in bad],
}, ensure_ascii=False))
`], { input: JSON.stringify([texts, decodes, bad]), encoding: "utf8" });
  if (result.status !== 0) {
    throw new Error(result.stderr || `python3 exited ${result.status}`);
  }
  return JSON.parse(result.stdout) as UrlOracle;
}

function formValue(value: string): string {
  const params = new URLSearchParams();
  params.set("k", value);
  return params.toString().slice(2);
}

/**
 * component matches encodeURIComponent and urllib quote. uri matches
 * encodeURI. form matches URLSearchParams: space is `+`, `*` stays, `~`
 * is `%7E`. Python quote_plus leaves `~` because it is always safe.
 * A bad percent sequence is rejected here; urllib keeps those characters.
 */
test("URL encode matches encodeURIComponent, encodeURI, and URLSearchParams", async (t) => {
  const encoding = await loadDomain("encoding", "encoding.js");
  if (!encoding) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const encode = encoding.mod.url_encode as (bytes: Uint8Array, mode: string) => string;
  const decode = encoding.mod.url_decode as (input: string, mode: string) => Uint8Array;
  const texts = ["", "Hello World!", "a b&c=d/é?#", "ёжик", "🎉", "it's (ok)", "*~'-._", "a+b", "100%", "€"];
  const decodes = ["Hello%20World%21", "a+b", "a%20b", "%e2%82%ac", "%E2%82%AC", "é", "100%25", "a%2Fb"];
  const bad = ["%zz", "%4", "%+1", "%", "%2"];
  const py = pythonUrl(texts, decodes, bad);
  for (let i = 0; i < texts.length; i++) {
    const bytes = Buffer.from(texts[i], "utf8");
    const component = encode(bytes, "component");
    const uri = encode(bytes, "uri");
    const form = encode(bytes, "form");
    assert.equal(component, encodeURIComponent(texts[i]), `js component ${texts[i]}`);
    assert.equal(component, py.samples[i].comp, `py component ${texts[i]}`);
    assert.equal(uri, encodeURI(texts[i]), `js uri ${texts[i]}`);
    assert.equal(uri, py.samples[i].uri, `py uri ${texts[i]}`);
    assert.equal(form, formValue(texts[i]), `form ${texts[i]}`);
    assert.equal(form, py.samples[i].form.replaceAll("~", "%7E"), `py form ${texts[i]}`);
  }
  assert.equal(encode(Buffer.from("*~'-._"), "form"), "*%7E%27-._");
  assert.equal(py.samples[texts.indexOf("*~'-._")].formPlus, "*~%27-._");

  const all = Uint8Array.from({ length: 256 }, (_, i) => i);
  assert.equal(encode(all, "component"), py.allComp);
  assert.equal(encode(all, "uri"), py.allUri);
  assert.equal(encode(all, "form"), py.allForm.replaceAll("~", "%7E"));

  for (let i = 0; i < decodes.length; i++) {
    const input = decodes[i];
    assert.equal(Buffer.from(decode(input, "component")).toString("hex"), py.plain[i], input);
    assert.equal(Buffer.from(decode(input, "uri")).toString("hex"), py.plain[i], input);
    assert.equal(Buffer.from(decode(input, "form")).toString("hex"), py.plus[i], input);
  }
  for (const input of bad) {
    for (const mode of ["component", "uri", "form"]) {
      assert.throws(() => decode(input, mode), `${mode} ${input}`);
    }
  }
  assert.deepEqual(py.kept, bad.map((input) => input === "%+1" ? "%+1" : input));
});

interface HtmlOracle {
  escape: string[];
  bare: string[];
  unescape: string[];
}

/** CPython html.escape, with quotes and without, and html.unescape. */
function pythonHtml(texts: string[], decodes: string[]): HtmlOracle {
  const result = spawnSync("python3", ["-c", `
import html, json, sys
texts, decodes = json.loads(sys.stdin.read())
print(json.dumps({
    "escape": [html.escape(s) for s in texts],
    "bare": [html.escape(s, quote=False) for s in texts],
    "unescape": [html.unescape(s) for s in decodes],
}, ensure_ascii=False))
`], { input: JSON.stringify([texts, decodes]), encoding: "utf8" });
  if (result.status !== 0) {
    throw new Error(result.stderr || `python3 exited ${result.status}`);
  }
  return JSON.parse(result.stdout) as HtmlOracle;
}

/**
 * specialchars named and hex match html.escape, including every ASCII
 * character. Decimal writes an apostrophe as &#39;. quote=False leaves
 * quotes. nonascii and all encode code points above 127; html.escape
 * leaves them. Shared names and semicolon numeric references match
 * html.unescape in one pass. A missing semicolon, an HTML5 name outside
 * this list, a Windows-1252 byte, a dropped control, an out-of-range
 * number, and a surrogate half do not.
 */
test("HTML entities match Python html.escape and html.unescape", () => {
  const ascii = String.fromCharCode(...Array.from({ length: 128 }, (_, i) => i));
  const texts = [
    "",
    "plain ascii 123",
    `<a href="x">Tom & Jerry's</a>`,
    "'",
    `"`,
    `&<>"'`,
    "© é 😀",
    "it's",
    "ёжик",
    "🎉",
    "`",
    "\u00a0",
    "<é>",
    ascii,
  ];
  const named = Object.keys(namedEntities).filter((key) => /^&[A-Za-z]/.test(key));
  const shared = [
    "&lt;p&gt;&amp;&quot;&#39;&apos;&#x27;",
    "&#169;&#xA9;&#XA9;&copy;",
    "&#128512;&#x1F600;",
    "&amp;lt;",
    "&#38;lt;",
    "&amp;amp;",
    "&unknown; & &;",
    "&#x60;",
    "&#x000A9;",
    "&#65;",
    "&#x41;",
    "&#10;",
    "&#x9;",
    "&#x20;",
    "&#xD;",
    "&lt;é&gt;",
    "&alpha",
    "&Amp;",
    ...named,
  ];
  const diffs: { input: string; ours: string; py: string }[] = [
    { input: "&alpha;", ours: "&alpha;", py: "α" },
    { input: "&lt", ours: "&lt", py: "<" },
    { input: "&amp", ours: "&amp", py: "&" },
    { input: "&nbsp", ours: "&nbsp", py: "\u00A0" },
    { input: "&copy", ours: "&copy", py: "\u00A9" },
    { input: "&notit;", ours: "&notit;", py: "\u00ACit;" },
    { input: "&fjlig;", ours: "&fjlig;", py: "fj" },
    { input: "&AMP;", ours: "&AMP;", py: "&" },
    { input: "&#x80;", ours: "\u0080", py: "€" },
    { input: "&#128;", ours: "\u0080", py: "€" },
    { input: "&#0;", ours: "\0", py: "\uFFFD" },
    { input: "&#x0;", ours: "\0", py: "\uFFFD" },
    { input: "&#1;", ours: "\u0001", py: "" },
    { input: "&#xB;", ours: "\u000B", py: "" },
    { input: "&#x7F;", ours: "\u007F", py: "" },
    { input: "&#x110000;", ours: "&#x110000;", py: "\uFFFD" },
    { input: "&#99999999999;", ours: "&#99999999999;", py: "\uFFFD" },
    { input: "&#xD800;", ours: String.fromCharCode(0xd800), py: "\uFFFD" },
    { input: "&#xD83D;&#xDE00;", ours: "😀", py: "\uFFFD\uFFFD" },
    { input: "&#55357;&#56832;", ours: "😀", py: "\uFFFD\uFFFD" },
    { input: "&#x1F600", ours: "&#x1F600", py: "😀" },
    { input: "&#128512", ours: "&#128512", py: "😀" },
  ];
  const py = pythonHtml(texts, [...shared, ...diffs.map((row) => row.input)]);

  for (let i = 0; i < texts.length; i++) {
    const text = texts[i];
    assert.equal(encodeHtml(text), py.escape[i], `named ${i}`);
    assert.equal(encodeHtml(text, "specialchars", "hex"), py.escape[i], `hex ${i}`);
    assert.equal(
      encodeHtml(text, "specialchars", "decimal"),
      py.escape[i].replaceAll("&#x27;", "&#39;"),
      `decimal ${i}`,
    );
  }
  assert.equal(py.bare[2], `&lt;a href="x"&gt;Tom &amp; Jerry's&lt;/a&gt;`);
  assert.equal(encodeHtml(texts[2]), `&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&#x27;s&lt;/a&gt;`);
  assert.equal(encodeHtml("© é 😀", "nonascii", "named"), "&copy; &#xE9; &#x1F600;");
  assert.equal(py.escape[texts.indexOf("© é 😀")], "© é 😀");
  assert.equal(encodeHtml("<é>", "all", "hex"), "&lt;&#xE9;&gt;");
  assert.equal(py.escape[texts.indexOf("<é>")], "&lt;é&gt;");
  assert.equal(encodeHtml("'", "all", "named"), "&#x27;");
  assert.equal(encodeHtml("©", "all", "named"), "&copy;");
  assert.equal(encodeHtml("`", "all", "named"), "`");

  for (let i = 0; i < shared.length; i++) {
    assert.equal(decodeHtml(shared[i]), py.unescape[i], shared[i]);
  }
  for (const key of named) {
    assert.equal(decodeHtml(key), namedEntities[key], key);
  }
  for (let i = 0; i < diffs.length; i++) {
    const row = diffs[i];
    assert.equal(decodeHtml(row.input), row.ours, row.input);
    assert.equal(py.unescape[shared.length + i], row.py, row.input);
  }
});

interface XmlOracle {
  text: string[];
  attr: string[];
  quoted: string[];
  literalSpace: string;
  numericSpace: string;
}

/** CPython saxutils.escape, the same escape with quote entities, and quoteattr. */
function pythonXml(texts: string[], literalXml: string, numericXml: string): XmlOracle {
  const result = spawnSync("python3", ["-c", `
import json, sys, xml.etree.ElementTree as ET
import xml.sax.saxutils as sx
texts, literal, numeric = json.loads(sys.stdin.read())
extra = {'"': "&quot;", "'": "&apos;"}
print(json.dumps({
    "text": [sx.escape(s) for s in texts],
    "attr": [sx.escape(s, extra) for s in texts],
    "quoted": [sx.quoteattr(s) for s in texts],
    "literalSpace": ET.fromstring(literal).get("a"),
    "numericSpace": ET.fromstring(numeric).get("a"),
}, ensure_ascii=False))
`], { input: JSON.stringify([texts, literalXml, numericXml]), encoding: "utf8" });
  if (result.status !== 0) {
    throw new Error(result.stderr || `python3 exited ${result.status}`);
  }
  return JSON.parse(result.stdout) as XmlOracle;
}

/**
 * escapeXmlText matches saxutils.escape. escapeXmlAttribute matches
 * escape with `"` and `'` added. quoteattr wraps the value, leaves one
 * of the two quote characters raw, and writes tab, newline, and CR as
 * numeric references. A parser turns those literal characters inside
 * a double-quoted attribute into spaces.
 */
test("XML escaping matches saxutils.escape", () => {
  const ascii = String.fromCharCode(...Array.from({ length: 128 }, (_, i) => i));
  const texts = [
    "",
    "plain",
    "a&b<c>d",
    `&<>"'`,
    "Tom & Jerry's",
    `say "hi"`,
    `say "it's"`,
    "it's",
    "a\nb\rc\td",
    "\n",
    "\r",
    "\t",
    `"\n'"`,
    "ёжик",
    "🎉",
    "©",
    "already &amp; &lt;",
    "100%",
    ascii,
  ];
  const quoteRows: { input: string; ours: string; quoteattr: string }[] = [
    { input: "it's", ours: "it&apos;s", quoteattr: `"it's"` },
    { input: `say "hi"`, ours: "say &quot;hi&quot;", quoteattr: `'say "hi"'` },
    { input: `say "it's"`, ours: "say &quot;it&apos;s&quot;", quoteattr: `"say &quot;it's&quot;"` },
    { input: "a\nb\rc\td", ours: "a\nb\rc\td", quoteattr: `"a&#10;b&#13;c&#9;d"` },
    { input: `"\n'"`, ours: "&quot;\n&apos;&quot;", quoteattr: `"&quot;&#10;'&quot;"` },
    { input: `&<>"'`, ours: "&amp;&lt;&gt;&quot;&apos;", quoteattr: `"&amp;&lt;&gt;&quot;'"` },
  ];
  const whitespace = "a\nb\tc\rd";
  const literalXml = `<r a="${escapeXmlAttribute(whitespace)}"/>`;
  const numericXml = `<r a="a&#10;b&#9;c&#13;d"/>`;
  const py = pythonXml(texts, literalXml, numericXml);

  for (let i = 0; i < texts.length; i++) {
    assert.equal(escapeXmlText(texts[i]), py.text[i], `text ${i}`);
    assert.equal(escapeXmlAttribute(texts[i]), py.attr[i], `attr ${i}`);
  }
  for (const row of quoteRows) {
    const i = texts.indexOf(row.input);
    assert.ok(i >= 0, row.input);
    assert.equal(escapeXmlAttribute(row.input), row.ours, row.input);
    assert.equal(py.quoted[i], row.quoteattr, row.input);
  }
  assert.equal(escapeXmlText(`&<>"'`), `&amp;&lt;&gt;"'`);
  assert.equal(py.literalSpace, "a b c d");
  assert.equal(py.numericSpace, "a\nb\tc\rd");
});

interface JsonOracle {
  compact: string[];
  indent2: string[];
  indent4: string[];
  tab: string[];
  sort: string[];
  spaced: string[];
  ascii: string[];
  surrogateAscii: string;
  surrogateUtf8: boolean;
  constants: string[];
  bad: string[];
}

/** CPython json.dumps. Compact form uses separators (`,`, `:`). */
function pythonJson(texts: string[], surrogate: string, constants: string[], bad: string[]): JsonOracle {
  const result = spawnSync("python3", ["-c", `
import json, sys
texts, surrogate, constants, bad = json.loads(sys.stdin.read())
sep = (",", ":")

def pack(value):
    return {
        "compact": json.dumps(value, ensure_ascii=False, separators=sep),
        "indent2": json.dumps(value, ensure_ascii=False, indent=2),
        "indent4": json.dumps(value, ensure_ascii=False, indent=4),
        "tab": json.dumps(value, ensure_ascii=False, indent="\t"),
        "sort": json.dumps(value, ensure_ascii=False, separators=sep, sort_keys=True),
        "spaced": json.dumps(value, ensure_ascii=False),
        "ascii": json.dumps(value, ensure_ascii=True, separators=sep),
    }

rows = [pack(json.loads(text)) for text in texts]
sur = json.loads(surrogate)
try:
    json.dumps(sur, ensure_ascii=False).encode("utf-8")
    surrogate_utf8 = True
except UnicodeEncodeError:
    surrogate_utf8 = False
errs = []
for text in bad:
    try:
        json.loads(text)
        errs.append("ok")
    except Exception as err:
        errs.append(type(err).__name__)
keys = rows[0].keys()
out = {key: [row[key] for row in rows] for key in keys}
out["surrogateAscii"] = json.dumps(sur, ensure_ascii=True, separators=sep)
out["surrogateUtf8"] = surrogate_utf8
out["constants"] = [json.dumps(json.loads(text), ensure_ascii=False) for text in constants]
out["bad"] = errs
print(json.dumps(out, ensure_ascii=False))
`], { input: JSON.stringify([texts, surrogate, constants, bad]), encoding: "utf8" });
  if (result.status !== 0) {
    throw new Error(result.stderr || `python3 exited ${result.status}`);
  }
  return JSON.parse(result.stdout) as JsonOracle;
}

const jsonOpts = (over: Partial<JsonFormatOptions> = {}): JsonFormatOptions => ({
  indent: "4",
  sortKeys: false,
  compact: false,
  ...over,
});

/**
 * Ordinary JSON matches json.dumps with ensure_ascii=False, including
 * indent 2, 4, and tab, and BMP key order. The source spelling of a
 * number is kept. A lone surrogate is ASCII-safe here. Emoji keys sort
 * by UTF-16 units. NaN and Infinity are rejected.
 */
test("JSON formatting matches json.dumps", () => {
  const stable = [
    "null",
    "true",
    "false",
    "0",
    "42",
    "1.0",
    "1e-07",
    "9007199254740993",
    "12345678901234567890",
    '"text"',
    '"ёжик"',
    '"🎉"',
    '"line\\nbreak \\"q\\" \\\\ \\u0007"',
    '"\\u2028\\u2029"',
    '"</script>"',
    "[]",
    "{}",
    "[1,2,3]",
    '{"a":1}',
    '{"a":1,"b":[true,null,"x"]}',
    '{ "a" : 1 ,\n "b" : [ ] }',
    '{"b":{"z":1,"a":2},"a":[{"y":1,"x":2},3,1]}',
    '{"z":1,"__proto__":{"polluted":true}}',
    '{"a":1,"b":2,"a":3}',
    '{"имя":"Ёжик 🦔","b":1,"a":2,"я":3,"é":4}',
    '"\\u0000\\u001f"',
    "  42  ",
  ];
  const emoji = '{"\\uD7FF":1,"🎉":2,"\\uE000":3}';
  const scalars = [
    { input: "-0", ours: "-0", py: "0" },
    { input: "1.50", ours: "1.50", py: "1.5" },
    { input: "1e3", ours: "1e3", py: "1000.0" },
    { input: "1e-7", ours: "1e-7", py: "1e-07" },
    { input: "1E+21", ours: "1E+21", py: "1e+21" },
  ];
  const big = '{"big":12345678901234567890,"f":1.0,"e":1e3,"neg":-0,"small":0.1,"id":9007199254740993}';
  const trailed = '{"b":[1.50,2],"a":123456789012345678901234567890}';
  const texts = [...stable, emoji, ...scalars.map((row) => row.input), big, trailed];
  const lone = '"\\ud83d"';
  const constants = ["NaN", "Infinity", "-Infinity"];
  const bad = ["", "{", '{"a":}', "{'a':1}", "[1,]", '{"a":1,}', "undefined", "// c\n{}", '{"a":1}}'];
  const py = pythonJson(texts, lone, constants, bad);
  const modes: { opt: JsonFormatOptions; key: keyof JsonOracle }[] = [
    { opt: jsonOpts({ compact: true }), key: "compact" },
    { opt: jsonOpts({ indent: "2" }), key: "indent2" },
    { opt: jsonOpts({ indent: "4" }), key: "indent4" },
    { opt: jsonOpts({ indent: "tab" }), key: "tab" },
    { opt: jsonOpts({ sortKeys: true, compact: true }), key: "sort" },
  ];

  for (let i = 0; i < stable.length; i++) {
    for (const mode of modes) {
      const column = py[mode.key];
      if (!Array.isArray(column)) throw new Error(mode.key);
      assert.equal(formatJson(stable[i], mode.opt), column[i], `${mode.key} ${stable[i]}`);
    }
  }
  const pair = texts.indexOf('{"a":1}');
  assert.equal(py.spaced[pair], '{"a": 1}');
  assert.equal(py.ascii[texts.indexOf('"ёжик"')], '"\\u0451\\u0436\\u0438\\u043a"');

  const emojiAt = texts.indexOf(emoji);
  for (const mode of modes) {
    if (mode.key === "sort") continue;
    const column = py[mode.key] as string[];
    assert.equal(formatJson(emoji, mode.opt), column[emojiAt], mode.key);
  }
  assert.equal(formatJson(emoji, jsonOpts({ sortKeys: true, compact: true })), "{\"\uD7FF\":1,\"🎉\":2,\"\uE000\":3}");
  assert.equal(py.sort[emojiAt], "{\"\uD7FF\":1,\"\uE000\":3,\"🎉\":2}");

  for (const row of scalars) {
    const at = texts.indexOf(row.input);
    for (const mode of modes) {
      const column = py[mode.key] as string[];
      assert.equal(formatJson(row.input, mode.opt), row.ours, `${mode.key} ${row.input}`);
      assert.equal(column[at], row.py, `${mode.key} ${row.input}`);
    }
  }

  const bigAt = texts.indexOf(big);
  assert.equal(formatJson(big, jsonOpts({ compact: true })), big);
  assert.equal(
    py.compact[bigAt],
    '{"big":12345678901234567890,"f":1.0,"e":1000.0,"neg":0,"small":0.1,"id":9007199254740993}',
  );
  assert.equal(
    formatJson(big, jsonOpts({ sortKeys: true, compact: true })),
    '{"big":12345678901234567890,"e":1e3,"f":1.0,"id":9007199254740993,"neg":-0,"small":0.1}',
  );
  assert.equal(
    py.sort[bigAt],
    '{"big":12345678901234567890,"e":1000.0,"f":1.0,"id":9007199254740993,"neg":0,"small":0.1}',
  );
  const restoreBig = (pretty: string) => pretty
    .replace("1000.0", "1e3")
    .replace('"neg": 0', '"neg": -0')
    .replace('"neg":0', '"neg":-0');
  for (const mode of modes) {
    const column = py[mode.key] as string[];
    assert.equal(formatJson(big, mode.opt), restoreBig(column[bigAt]), mode.key);
  }

  const trailedAt = texts.indexOf(trailed);
  const restoreTrail = (pretty: string) => pretty.replace("1.5", "1.50");
  for (const mode of modes) {
    const column = py[mode.key] as string[];
    assert.equal(formatJson(trailed, mode.opt), restoreTrail(column[trailedAt]), mode.key);
  }
  assert.equal(formatJson(trailed, jsonOpts({ compact: true })), trailed);
  assert.equal(py.compact[trailedAt], '{"b":[1.5,2],"a":123456789012345678901234567890}');

  for (const mode of modes) {
    assert.equal(formatJson(lone, mode.opt), lone, mode.key);
  }
  assert.equal(py.surrogateAscii, lone);
  assert.equal(py.surrogateUtf8, false);

  assert.deepEqual(py.constants, constants);
  for (const token of constants) {
    assert.throws(() => formatJson(token, jsonOpts()), SyntaxError, token);
  }
  for (let i = 0; i < bad.length; i++) {
    assert.throws(() => formatJson(bad[i], jsonOpts()), SyntaxError, bad[i]);
    assert.equal(py.bad[i], "JSONDecodeError", bad[i]);
  }
});

interface ColorOracle {
  hls: [number, number, number][];
  back: [number, number, number][];
  rawBack: [number, number, number][];
}

/** CPython colorsys. rgb_to_hls returns h, l, s in 0..1. hls_to_rgb takes that order. */
function pythonColor(rgbs: number[][], hsls: number[][], raw: number[][]): ColorOracle {
  const result = spawnSync("python3", ["-c", `
import colorsys, json, sys
rgbs, hsls, raw = json.loads(sys.stdin.read())
print(json.dumps({
    "hls": [colorsys.rgb_to_hls(r / 255, g / 255, b / 255) for r, g, b in rgbs],
    "back": [colorsys.hls_to_rgb(h, l, s) for h, s, l in hsls],
    "rawBack": [colorsys.hls_to_rgb(h, l, s) for h, s, l in raw],
}))
`], { input: JSON.stringify([rgbs, hsls, raw]), encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
  if (result.status !== 0) {
    throw new Error(result.stderr || `python3 exited ${result.status}`);
  }
  return JSON.parse(result.stdout) as ColorOracle;
}

function hueDelta(ours: number, degrees: number): number {
  const d = Math.abs(ours - degrees) % 360;
  return Math.min(d, 360 - d);
}

/**
 * rgbToHsl rounds degrees and percentages. The distance to colorsys
 * stays within half a unit. A value on a half-step can round one
 * integer the other way. hslToRgb matches hls_to_rgb inside the
 * 0..100 square, including a wrapped hue. Values outside that square
 * are clamped here.
 */
test("HSL conversion matches colorsys within half a unit", () => {
  const rgbs: number[][] = [];
  for (let r = 0; r < 256; r += 17) {
    for (let g = 0; g < 256; g += 17) {
      for (let b = 0; b < 256; b += 17) rgbs.push([r, g, b]);
    }
  }
  for (const rgb of [[187, 68, 51], [204, 85, 68], [180, 180, 250], [255, 255, 0], [0, 255, 255], [255, 0, 255]]) {
    rgbs.push(rgb);
  }
  const direct = [
    { h: 0, s: 0, l: 0 },
    { h: 180, s: 100, l: 25 },
    { h: 360, s: 100, l: 50 },
    { h: -30, s: 100, l: 50 },
    { h: 720, s: 0, l: 40 },
  ];
  const clamped = [
    { h: 30, s: 150, l: 50, ours: { r: 255, g: 127.5, b: 0 }, py: [318.75, 127.5, -63.75] },
    { h: 30, s: 50, l: -10, ours: { r: 0, g: 0, b: 0 }, py: [-38.25, -25.5, -12.75] },
    { h: 30, s: -5, l: 140, ours: { r: 255, g: 255, b: 255 }, py: [362.1, 357, 351.9] },
  ];
  const fromRgb = rgbs.map(([r, g, b]) => {
    const hsl = rgbToHsl({ r, g, b });
    return [hsl.h / 360, hsl.s / 100, hsl.l / 100];
  });
  const fromDirect = direct.map(({ h, s, l }) => [h / 360, s / 100, l / 100]);
  const py = pythonColor(
    rgbs,
    [...fromRgb, ...fromDirect],
    clamped.map(({ h, s, l }) => [h / 360, s / 100, l / 100]),
  );
  const limit = 0.5 + 1e-9;

  for (let i = 0; i < rgbs.length; i++) {
    const [r, g, b] = rgbs[i];
    const got = rgbToHsl({ r, g, b });
    const [hue, light, sat] = py.hls[i];
    let degrees = hue * 360;
    if (Math.abs(degrees) < 1e-9 || Math.abs(degrees - 360) < 1e-9) degrees = 0;
    assert.ok(hueDelta(got.h, degrees) <= limit, `h ${r},${g},${b}`);
    assert.ok(Math.abs(got.s - sat * 100) <= limit, `s ${r},${g},${b}`);
    assert.ok(Math.abs(got.l - light * 100) <= limit, `l ${r},${g},${b}`);
    assert.equal(got.l, Math.round(light * 100), `l round ${r},${g},${b}`);
    const back = py.back[i];
    const rev = hslToRgb(got);
    assert.ok(Math.abs(rev.r - back[0] * 255) <= 1e-9, `rev r ${r},${g},${b}`);
    assert.ok(Math.abs(rev.g - back[1] * 255) <= 1e-9, `rev g ${r},${g},${b}`);
    assert.ok(Math.abs(rev.b - back[2] * 255) <= 1e-9, `rev b ${r},${g},${b}`);
  }

  const at = (rgb: number[]) => rgbs.findIndex((item) => item.every((channel, i) => channel === rgb[i]));
  for (const row of [
    { rgb: [0, 0, 0], hsl: { h: 0, s: 0, l: 0 } },
    { rgb: [255, 255, 255], hsl: { h: 0, s: 0, l: 100 } },
    { rgb: [255, 0, 0], hsl: { h: 0, s: 100, l: 50 } },
    { rgb: [0, 255, 0], hsl: { h: 120, s: 100, l: 50 } },
    { rgb: [0, 0, 255], hsl: { h: 240, s: 100, l: 50 } },
  ]) {
    assert.deepEqual(rgbToHsl({ r: row.rgb[0], g: row.rgb[1], b: row.rgb[2] }), row.hsl);
    const [hue, light, sat] = py.hls[at(row.rgb)];
    assert.equal(row.hsl.h, Math.round(hue * 360));
    assert.equal(row.hsl.s, Math.round(sat * 100));
    assert.equal(row.hsl.l, Math.round(light * 100));
  }

  const hueEdges = [
    { rgb: [187, 68, 51], h: 8, pyRound: 7 },
    { rgb: [204, 85, 68], h: 7, pyRound: 8 },
  ];
  for (const edge of hueEdges) {
    const [r, g, b] = edge.rgb;
    assert.equal(rgbToHsl({ r, g, b }).h, edge.h);
    const degrees = py.hls[at(edge.rgb)][0] * 360;
    assert.equal(Math.round(degrees), edge.pyRound, `${r},${g},${b}`);
  }
  assert.equal(rgbToHsl({ r: 180, g: 180, b: 250 }).s, 87);
  assert.equal(Math.round(py.hls[at([180, 180, 250])][2] * 100), 88);

  for (let i = 0; i < direct.length; i++) {
    const got = hslToRgb(direct[i]);
    const back = py.back[fromRgb.length + i];
    assert.ok(Math.abs(got.r - back[0] * 255) <= 1e-9, `direct r ${direct[i].h}`);
    assert.ok(Math.abs(got.g - back[1] * 255) <= 1e-9, `direct g ${direct[i].h}`);
    assert.ok(Math.abs(got.b - back[2] * 255) <= 1e-9, `direct b ${direct[i].h}`);
  }
  for (let i = 0; i < clamped.length; i++) {
    const row = clamped[i];
    assert.deepEqual(hslToRgb(row), row.ours);
    const back = py.rawBack[i].map((channel) => channel * 255);
    for (let c = 0; c < 3; c++) {
      assert.ok(Math.abs(back[c] - row.py[c]) <= 1e-9, `clamp ${row.s} ${row.l}`);
    }
  }
});

type DiffOpcode = [string, number, number, number, number];

interface DiffOracle {
  plain: DiffOpcode[][];
  junk: DiffOpcode[][];
}

/** CPython difflib.SequenceMatcher opcodes, with autojunk off and on. */
function pythonDiff(pairs: [string[], string[]][]): DiffOracle {
  const result = spawnSync("python3", ["-c", `
import difflib, json, sys
pairs = json.loads(sys.stdin.read())
plain = []
junk = []
for a, b in pairs:
    plain.append(list(difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes()))
    junk.append(list(difflib.SequenceMatcher(None, a, b, autojunk=True).get_opcodes()))
print(json.dumps({"plain": plain, "junk": junk}))
`], { input: JSON.stringify(pairs), encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
  if (result.status !== 0) {
    throw new Error(result.stderr || `python3 exited ${result.status}`);
  }
  return JSON.parse(result.stdout) as DiffOracle;
}

/** One id space for both sides, so equal text is the only hash collision. */
function linePair(a: string[], b: string[]): [LineHashes, LineHashes] {
  const ids = new Map<string, number>();
  const idOf = (line: string) => {
    let id = ids.get(line);
    if (id === undefined) {
      id = ids.size + 1;
      ids.set(line, id);
    }
    return id;
  };
  const hash = (lines: string[]): LineHashes => {
    const h1 = new Int32Array(lines.length);
    const h2 = new Int32Array(lines.length);
    for (let i = 0; i < lines.length; i++) {
      const id = idOf(lines[i]);
      h1[i] = id;
      h2[i] = Math.imul(id, 0x9e3779b1);
    }
    return { lines: lines.length, h1, h2 };
  };
  return [hash(a), hash(b)];
}

function ourOpcodes(aLength: number, bLength: number, regions: ReturnType<typeof diffLineHashes>["regions"]): DiffOpcode[] {
  const out: DiffOpcode[] = [];
  let ai = 0;
  let bi = 0;
  for (let r = 0; r < regions.count; r++) {
    const a0 = regions.aStart[r];
    const a1 = regions.aEnd[r];
    const b0 = regions.bStart[r];
    const b1 = regions.bEnd[r];
    if (a0 > ai || b0 > bi) out.push(["equal", ai, a0, bi, b0]);
    const tag = a0 === a1 ? "insert" : b0 === b1 ? "delete" : "replace";
    out.push([tag, a0, a1, b0, b1]);
    ai = a1;
    bi = b1;
  }
  if (ai < aLength || bi < bLength) out.push(["equal", ai, aLength, bi, bLength]);
  return out;
}

function editLength(ops: DiffOpcode[]): number {
  let total = 0;
  for (const [tag, a0, a1, b0, b1] of ops) {
    if (tag !== "equal") total += (a1 - a0) + (b1 - b0);
  }
  return total;
}

/**
 * Short scripts match SequenceMatcher. Two minimal alignments can still
 * pick different blocks. A run of repeated lines makes the longest match
 * longer than a shortest edit. autojunk drops a line that is more than
 * 1% of a file of at least 200 lines. Distinct lines past the anchor
 * threshold match again.
 */
test("line diff matches difflib except on repeated lines", () => {
  const same: [string[], string[]][] = [
    [[], []],
    [[], ["x"]],
    [["x"], []],
    [["a", "b"], ["a", "b"]],
    [["a", "b", "c"], ["a", "B", "c"]],
    [["q", "a", "b", "x", "c", "d"], ["a", "b", "y", "c", "d", "f"]],
    [["a", "b", "c"], ["z", "a", "b", "c", "y"]],
    [["a", "x", "a"], ["a", "a"]],
  ];
  const move: [string[], string[]] = [["a", "b", "c", "d"], ["c", "d", "a", "b"]];
  const swap: [string[], string[]] = [["a", "b", "c", "a"], ["a", "c", "b", "a"]];
  const repeats: [string[], string[]] = [["x", "y", "x", "y", "z", "x"], ["y", "x", "y", "x", "z"]];
  const slides: [string[], string[]] = [["a", "b", "c", "a", "b", "b", "a"], ["c", "b", "a", "b", "a", "c"]];
  const popularLeft = Array.from({ length: 250 }, () => "x");
  const popularRight = popularLeft.slice();
  popularRight.splice(100, 0, "y");
  const popular: [string[], string[]] = [popularLeft, popularRight];
  const anchoredLeft = Array.from({ length: 3000 }, (_, i) => `row ${i}`);
  const anchoredRight = anchoredLeft.slice();
  anchoredRight.splice(100, 1, "changed 100");
  anchoredRight.splice(1500, 0, "inserted");
  anchoredRight.splice(2500, 3);
  const anchored: [string[], string[]] = [anchoredLeft, anchoredRight];
  const pairs = [...same, move, swap, repeats, slides, popular, anchored];
  const py = pythonDiff(pairs);

  for (let i = 0; i < same.length; i++) {
    const [a, b] = same[i];
    const [left, right] = linePair(a, b);
    const result = diffLineHashes(left, right);
    const ours = ourOpcodes(a.length, b.length, result.regions);
    assert.deepEqual(ours, py.plain[i], `plain ${i}`);
    assert.deepEqual(ours, py.junk[i], `junk ${i}`);
    assert.equal(result.approximate, false);
    assert.equal(result.removed + result.added, editLength(ours));
  }

  const differ: { pair: [string[], string[]]; ours: DiffOpcode[]; plain: DiffOpcode[]; junk: DiffOpcode[] }[] = [
    {
      pair: move,
      ours: [["delete", 0, 2, 0, 0], ["equal", 2, 4, 0, 2], ["insert", 4, 4, 2, 4]],
      plain: [["insert", 0, 0, 0, 2], ["equal", 0, 2, 2, 4], ["delete", 2, 4, 4, 4]],
      junk: [["insert", 0, 0, 0, 2], ["equal", 0, 2, 2, 4], ["delete", 2, 4, 4, 4]],
    },
    {
      pair: swap,
      ours: [["equal", 0, 1, 0, 1], ["delete", 1, 2, 1, 1], ["equal", 2, 3, 1, 2], ["insert", 3, 3, 2, 3], ["equal", 3, 4, 3, 4]],
      plain: [["equal", 0, 1, 0, 1], ["insert", 1, 1, 1, 2], ["equal", 1, 2, 2, 3], ["delete", 2, 3, 3, 3], ["equal", 3, 4, 3, 4]],
      junk: [["equal", 0, 1, 0, 1], ["insert", 1, 1, 1, 2], ["equal", 1, 2, 2, 3], ["delete", 2, 3, 3, 3], ["equal", 3, 4, 3, 4]],
    },
    {
      pair: repeats,
      ours: [["delete", 0, 1, 0, 0], ["equal", 1, 4, 0, 3], ["insert", 4, 4, 3, 4], ["equal", 4, 5, 4, 5], ["delete", 5, 6, 5, 5]],
      plain: [["insert", 0, 0, 0, 1], ["equal", 0, 3, 1, 4], ["delete", 3, 4, 4, 4], ["equal", 4, 5, 4, 5], ["delete", 5, 6, 5, 5]],
      junk: [["insert", 0, 0, 0, 1], ["equal", 0, 3, 1, 4], ["delete", 3, 4, 4, 4], ["equal", 4, 5, 4, 5], ["delete", 5, 6, 5, 5]],
    },
    {
      pair: slides,
      ours: [["replace", 0, 1, 0, 1], ["equal", 1, 2, 1, 2], ["delete", 2, 3, 2, 2], ["equal", 3, 5, 2, 4], ["delete", 5, 6, 4, 4], ["equal", 6, 7, 4, 5], ["insert", 7, 7, 5, 6]],
      plain: [["insert", 0, 0, 0, 2], ["equal", 0, 2, 2, 4], ["insert", 2, 2, 4, 5], ["equal", 2, 3, 5, 6], ["delete", 3, 7, 6, 6]],
      junk: [["insert", 0, 0, 0, 2], ["equal", 0, 2, 2, 4], ["insert", 2, 2, 4, 5], ["equal", 2, 3, 5, 6], ["delete", 3, 7, 6, 6]],
    },
    {
      pair: popular,
      ours: [["equal", 0, 100, 0, 100], ["insert", 100, 100, 100, 101], ["equal", 100, 250, 101, 251]],
      plain: [["insert", 0, 0, 0, 101], ["equal", 0, 150, 101, 251], ["delete", 150, 250, 251, 251]],
      junk: [["equal", 0, 100, 0, 100], ["replace", 100, 250, 100, 251]],
    },
  ];
  for (let i = 0; i < differ.length; i++) {
    const row = differ[i];
    const at = same.length + i;
    const [a, b] = row.pair;
    const [left, right] = linePair(a, b);
    const result = diffLineHashes(left, right);
    assert.deepEqual(ourOpcodes(a.length, b.length, result.regions), row.ours, `ours ${i}`);
    assert.deepEqual(py.plain[at], row.plain, `plain ${i}`);
    assert.deepEqual(py.junk[at], row.junk, `junk ${i}`);
    assert.equal(result.approximate, false);
    assert.equal(result.removed + result.added, editLength(row.ours));
  }
  assert.equal(editLength(differ[3].ours), 5);
  assert.equal(editLength(differ[3].plain), 7);
  assert.equal(editLength(differ[4].ours), 1);
  assert.equal(editLength(differ[4].plain), 201);
  assert.equal(editLength(differ[4].junk), 301);

  const anchorAt = pairs.length - 1;
  const [a, b] = anchored;
  const [left, right] = linePair(a, b);
  const result = diffLineHashes(left, right);
  const ours = ourOpcodes(a.length, b.length, result.regions);
  assert.deepEqual(ours, py.plain[anchorAt]);
  assert.deepEqual(ours, py.junk[anchorAt]);
  assert.equal(result.approximate, false);
  assert.equal(result.regions.count, 3);
  assert.equal(result.removed + result.added, 6);
});

type TempToken = number | string;

/**
 * Same IEEE expressions as convertTemperature, evaluated in CPython.
 * "-0", "inf", "-inf", and "nan" stay tokens so JSON keeps the sign of
 * zero and the non-finite values.
 */
function pythonTemperature(rows: TempToken[][]): TempToken[] {
  const result = spawnSync("python3", ["-c", `
import json, math, sys
rows = json.loads(sys.stdin.read())

def decode(value):
    if value == "-0":
        return -0.0
    if value == "inf":
        return math.inf
    if value == "-inf":
        return -math.inf
    if value == "nan":
        return math.nan
    return value

def convert(value, src, dst):
    if src == dst:
        return value
    if src == "c":
        c = value
    elif src == "f":
        c = ((value - 32) * 5) / 9
    elif src == "k":
        c = value - 273.15
    else:
        return value
    if dst == "c":
        return c
    if dst == "f":
        return (c * 9) / 5 + 32
    if dst == "k":
        return c + 273.15
    return c

def pack(n):
    if n != n:
        return "nan"
    if n == math.inf:
        return "inf"
    if n == -math.inf:
        return "-inf"
    if n == 0 and math.copysign(1.0, n) < 0:
        return "-0"
    return n

print(json.dumps([pack(convert(decode(v), src, dst)) for v, src, dst in rows]))
`], { input: JSON.stringify(rows), encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
  if (result.status !== 0) {
    throw new Error(result.stderr || `python3 exited ${result.status}`);
  }
  return JSON.parse(result.stdout) as TempToken[];
}

function decodeTemp(value: TempToken): number {
  if (value === "-0") return -0;
  if (value === "inf") return Infinity;
  if (value === "-inf") return -Infinity;
  if (value === "nan") return NaN;
  return value as number;
}

function packTemp(n: number): TempToken {
  if (Number.isNaN(n)) return "nan";
  if (n === Infinity) return "inf";
  if (n === -Infinity) return "-inf";
  if (Object.is(n, -0)) return "-0";
  return n;
}

/**
 * Celsius pivot against the same formulas in CPython. An unknown source
 * returns the input. An unknown target returns Celsius. Identity keeps
 * negative zero. 0 K in Fahrenheit is above the rounded cutoff -459.67.
 */
test("temperature conversion matches the Celsius pivot", () => {
  const scales = ["c", "f", "k", "x", "C", ""];
  const values: TempToken[] = [
    0, "-0", 1, -1, 32, 100, -40, -273.15, 273.15, 98.6, 212, -459.67,
    0.1, 1e-10, 1e20, -1e20, Number.MIN_VALUE, Number.MAX_VALUE,
    36.6, 37, 255.3722222222222, "inf", "-inf", "nan",
  ];
  const rows: TempToken[][] = [];
  for (const value of values) {
    for (const from of scales) {
      for (const to of scales) rows.push([value, from, to]);
    }
  }
  const py = pythonTemperature(rows);
  for (let i = 0; i < rows.length; i++) {
    const [value, from, to] = rows[i];
    const ours = packTemp(convertTemperature(decodeTemp(value), from as string, to as string));
    assert.deepEqual(ours, py[i], JSON.stringify(rows[i]));
  }

  assert.equal(convertTemperature(0, "c", "f"), 32);
  assert.equal(convertTemperature(100, "c", "f"), 212);
  assert.equal(convertTemperature(-40, "c", "f"), -40);
  assert.equal(convertTemperature(-40, "f", "c"), -40);
  assert.equal(convertTemperature(98.6, "f", "c"), 37);
  assert.equal(convertTemperature(0, "k", "c"), -273.15);
  const zeroKelvinF = convertTemperature(0, "k", "f");
  assert.equal(zeroKelvinF, -459.66999999999996);
  assert.equal(isBelowAbsoluteZero(zeroKelvinF, "f"), false);
  assert.equal(isBelowAbsoluteZero(-459.67, "f"), false);
  assert.equal(isBelowAbsoluteZero(-459.6700000001, "f"), true);
  assert.equal(isBelowAbsoluteZero(-273.15, "c"), false);
  assert.equal(isBelowAbsoluteZero(-273.1500000001, "c"), true);
  assert.equal(isBelowAbsoluteZero(0, "k"), false);
  assert.equal(isBelowAbsoluteZero(-0, "k"), false);
  assert.equal(convertTemperature(32, "x", "f"), 32);
  assert.equal(convertTemperature(32, "C", "f"), 32);
  assert.equal(convertTemperature(32, "", "f"), 32);
  assert.equal(convertTemperature(32, "r", "f"), 32);
  assert.equal(convertTemperature(32, "f", "x"), 0);
  assert.equal(convertTemperature(32, "f", "C"), 0);
  assert.equal(convertTemperature(100, "c", "x"), 100);
  assert.equal(Object.is(convertTemperature(-0, "c", "c"), -0), true);
  assert.equal(Object.is(convertTemperature(-0, "c", "x"), -0), true);
  assert.equal(Object.is(convertTemperature(-0, "f", "f"), -0), true);
});

interface FactorOracle {
  exact: Record<string, Record<string, number>>;
  arith: TempToken[];
  rational: Record<string, number>;
}

/**
 * Exact SI and US customary factors as doubles, plus the page formula
 * value × fromFactor / toFactor on the factors this page stores.
 * A missing unit returns the input.
 */
function pythonFactors(
  factors: Record<string, Record<string, number>>,
  rows: [TempToken, string, string, string][],
): FactorOracle {
  const result = spawnSync("python3", ["-c", `
import json, math, struct, sys
from fractions import Fraction
payload = json.loads(sys.stdin.read())
factors = payload["factors"]
rows = payload["rows"]
inch = Fraction(254, 10000)
foot = 12 * inch
yard = 3 * foot
mile = 1760 * yard
lb = Fraction(45359237, 100000000)
gal = 231 * inch**3 * 1000
exact = {
    "length": {
        "m": Fraction(1), "km": Fraction(1000), "cm": Fraction(1, 100),
        "mm": Fraction(1, 1000), "mi": mile, "yd": yard, "ft": foot, "in": inch,
        "nm": Fraction(1, 10**9), "um": Fraction(1, 10**6),
    },
    "weight": {
        "kg": Fraction(1), "g": Fraction(1, 1000), "mg": Fraction(1, 10**6),
        "lb": lb, "oz": lb / 16, "st": 14 * lb, "t": Fraction(1000), "ton": 2000 * lb,
    },
    "volume": {
        "l": Fraction(1), "ml": Fraction(1, 1000), "m3": Fraction(1000),
        "gal": gal, "qt": gal / 4, "pt": gal / 8, "cup": gal / 16,
        "floz": gal / 128, "tbsp": gal / 256, "tsp": gal / 768,
    },
}

def decode(value):
    if value == "-0":
        return -0.0
    if value == "inf":
        return math.inf
    if value == "-inf":
        return -math.inf
    if value == "nan":
        return math.nan
    return float(value)

def convert(value, cat, src, dst):
    table = factors[cat]
    left = table.get(src)
    right = table.get(dst)
    if left is None or right is None:
        return value
    return (value * float(left)) / float(right)

def pack(n):
    if n != n:
        return "nan"
    return struct.pack(">d", n).hex()

exact_out = {
    cat: {unit: float(frac) for unit, frac in table.items()}
    for cat, table in exact.items()
}
arith = [pack(convert(decode(v), cat, src, dst)) for v, cat, src, dst in rows]
rational = {
    "ft3_yd": float(3 * foot / yard),
    "in12_ft": float(12 * inch / foot),
    "lb_oz": float(lb / (lb / 16)),
    "st_lb": float((14 * lb) / lb),
    "ton_kg": float(2000 * lb),
    "gal_l": float(gal),
    "tbsp_tsp": float((gal / 256) / (gal / 768)),
}
print(json.dumps({"exact": exact_out, "arith": arith, "rational": rational}))
`], {
    input: JSON.stringify({ factors, rows }),
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Error(result.stderr || `python3 exited ${result.status}`);
  }
  return JSON.parse(result.stdout) as FactorOracle;
}

/** Big-endian IEEE-754 bits. JSON numbers collapse 1e20 km→km onto 1e20. */
function packFactor(n: number): string {
  if (Number.isNaN(n)) return "nan";
  const bytes = new Uint8Array(8);
  new DataView(bytes.buffer).setFloat64(0, n);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Factor categories against the same ratio in CPython and against the
 * exact definitions. Rounded ounce, stone, short ton, and US volume
 * factors stay as stored. Identical units still multiply.
 */
test("factor unit conversion matches value times factor ratio", () => {
  const categories: Category[] = ["length", "weight", "volume"];
  const factors: Record<string, Record<string, number>> = {};
  for (const category of categories) {
    factors[category] = {};
    for (const [id, unit] of Object.entries(unitData[category].units)) {
      factors[category][id] = unit.factor as number;
    }
  }
  const rounded: Record<string, [number, number]> = {
    "weight/oz": [0.02834952, 0.028349523125],
    "weight/st": [6.350293, 6.35029318],
    "weight/ton": [907.185, 907.18474],
    "volume/gal": [3.78541, 3.785411784],
    "volume/qt": [0.946353, 0.946352946],
    "volume/pt": [0.473176, 0.473176473],
    "volume/cup": [0.236588, 0.2365882365],
    "volume/floz": [0.0295735, 0.0295735295625],
    "volume/tbsp": [0.0147868, 0.01478676478125],
    "volume/tsp": [0.00492892, 0.00492892159375],
  };
  const values: TempToken[] = [
    0, "-0", 1, -1, 3, 12, 16, 1000, 123.456, 1e-10, 1e20,
    Number.MIN_VALUE, Number.MAX_VALUE, "inf", "-inf", "nan",
  ];
  const rows: [TempToken, string, string, string][] = [];
  for (const category of categories) {
    const ids = [...Object.keys(unitData[category].units), "zz", ""];
    for (const value of values) {
      for (const from of ids) {
        for (const to of ids) rows.push([value, category, from, to]);
      }
    }
  }
  const py = pythonFactors(factors, rows);
  const seen = new Set<string>();
  for (const category of categories) {
    for (const [id, unit] of Object.entries(unitData[category].units)) {
      const key = `${category}/${id}`;
      const precise = py.exact[category][id];
      const locked = rounded[key];
      if (locked) {
        assert.equal(unit.factor, locked[0], key);
        assert.equal(precise, locked[1], key);
        seen.add(key);
      } else {
        assert.equal(unit.factor, precise, key);
      }
    }
  }
  assert.deepEqual([...seen].sort(), Object.keys(rounded).sort());

  for (let i = 0; i < rows.length; i++) {
    const [value, category, from, to] = rows[i];
    const ours = packFactor(convertValue(decodeTemp(value), from, to, category as Category));
    assert.equal(ours, py.arith[i], JSON.stringify(rows[i]));
  }

  assert.equal(py.rational.ft3_yd, 1);
  assert.equal(py.rational.in12_ft, 1);
  assert.equal(py.rational.lb_oz, 16);
  assert.equal(py.rational.st_lb, 14);
  assert.equal(py.rational.ton_kg, 907.18474);
  assert.equal(py.rational.gal_l, 3.785411784);
  assert.equal(py.rational.tbsp_tsp, 3);
  assert.equal(convertValue(1, "in", "cm", "length"), 2.54);
  assert.equal(convertValue(1, "mi", "km", "length"), 1.609344);
  assert.equal(convertValue(1, "mi", "m", "length"), 1609.344);
  assert.equal(convertValue(3, "ft", "yd", "length"), 1.0000000000000002);
  assert.equal(convertValue(12, "in", "ft", "length"), 0.9999999999999998);
  assert.equal(convertValue(1, "lb", "kg", "weight"), 0.45359237);
  assert.equal(convertValue(1, "lb", "oz", "weight"), 16.000001763698293);
  assert.equal(convertValue(1, "st", "lb", "weight"), 13.999999603167927);
  assert.equal(convertValue(1, "t", "kg", "weight"), 1000);
  assert.equal(convertValue(1, "ton", "kg", "weight"), 907.185);
  assert.equal(convertValue(1, "gal", "l", "volume"), 3.78541);
  assert.equal(convertValue(1, "tbsp", "tsp", "volume"), 3.0000081153680727);
  assert.equal(convertValue(Number.MAX_VALUE, "km", "km", "length"), Infinity);
  assert.equal(convertValue(Number.MAX_VALUE, "m", "m", "length"), Number.MAX_VALUE);
  const bigKm = convertValue(1e20, "km", "km", "length");
  assert.equal(Object.is(bigKm, 1e20), false);
  assert.equal(bigKm, (1e20 * 1000) / 1000);
  assert.equal(Object.is(convertValue(-0, "km", "km", "length"), -0), true);
  assert.equal(convertValue(5, "zz", "m", "length"), 5);
  assert.equal(convertValue(5, "m", "zz", "length"), 5);
  assert.equal(Object.is(convertValue(-0, "zz", "m", "length"), -0), true);
});

interface UuidView {
  hex: string;
  str: string;
  urn: string;
  version: number | null;
  variant: string;
  bytes: string;
  le: string;
  ts48: number;
  error?: string;
}

interface UuidOracle {
  parsed: UuidView[];
  samples: UuidView[];
  v4: UuidView[];
  same: { delta: number; tailDiffer: boolean; version: number; variant: string };
  rollback: { base: number; rolled: number; counter: number };
}

/**
 * CPython uuid.UUID field order, plus uuid4 and uuid7. The same-ms pair
 * shows the 42-bit counter. Rollback moves CPython's private v7 clock
 * ahead of the wall clock and reads the next uuid7.
 */
function pythonUuid(samples: string[], texts: string[]): UuidOracle {
  const result = spawnSync("python3", ["-c", `
import json, uuid
payload = json.loads(__import__("sys").stdin.read())

def view(u):
    return {
        "hex": u.hex,
        "str": str(u),
        "urn": u.urn,
        "version": u.version,
        "variant": u.variant,
        "bytes": u.bytes.hex(),
        "le": u.bytes_le.hex(),
        "ts48": int.from_bytes(u.bytes[:6], "big"),
    }

def parse_text(text):
    try:
        return view(uuid.UUID(text))
    except ValueError:
        return {"error": "ValueError"}

def counter42(u):
    raw = u.bytes
    hi = ((raw[6] & 0x0F) << 8) | raw[7]
    lo = ((raw[8] & 0x3F) << 24) | (raw[9] << 16) | (raw[10] << 8) | raw[11]
    return (hi << 30) | lo

same = None
for _ in range(1000):
    left = uuid.uuid7()
    right = uuid.uuid7()
    if left.bytes[:6] == right.bytes[:6]:
        same = (left, right)
        break
if same is None:
    raise SystemExit("no same-ms uuid7 pair")

base = uuid.uuid7()
base_ts = int.from_bytes(base.bytes[:6], "big")
uuid._last_timestamp_v7 = base_ts + 5000
uuid._last_counter_v7 = 0
rolled = uuid.uuid7()

print(json.dumps({
    "parsed": [parse_text(text) for text in payload["texts"]],
    "samples": [view(uuid.UUID(bytes=bytes.fromhex(h))) for h in payload["samples"]],
    "v4": [view(uuid.uuid4()) for _ in range(2)],
    "same": {
        "delta": counter42(same[1]) - counter42(same[0]),
        "tailDiffer": same[0].bytes[12:] != same[1].bytes[12:],
        "version": same[0].version,
        "variant": same[0].variant,
    },
    "rollback": {
        "base": base_ts,
        "rolled": int.from_bytes(rolled.bytes[:6], "big"),
        "counter": counter42(rolled),
    },
}))
`], {
    input: JSON.stringify({ samples, texts }),
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Error(result.stderr || `python3 exited ${result.status}`);
  }
  return JSON.parse(result.stdout) as UuidOracle;
}

function hexUuid(bytes: Uint8Array): string {
  return Array.from(bytes, (x) => x.toString(16).padStart(2, "0")).join("");
}

function hyphenUuid(bytes: Uint8Array): string {
  const h = hexUuid(bytes);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** 12-bit rand_a. This page's whole v7 counter lives here. */
function counter12(bytes: Uint8Array): number {
  return ((bytes[6] & 0x0f) << 8) | bytes[7];
}

/** 42-bit counter Python uuid7 stores in rand_a and the following 30 bits. */
function counter42(bytes: Uint8Array): bigint {
  const hi = BigInt(counter12(bytes));
  const lo = BigInt(((bytes[8] & 0x3f) << 24) | (bytes[9] << 16) | (bytes[10] << 8) | bytes[11]);
  return (hi << 30n) | lo;
}

/**
 * RFC 4122 variant and version nibble match uuid.UUID. Version 7 stores
 * Unix milliseconds in the first 48 bits. The page counter is 12 bits;
 * CPython uuid7's counter is 42 bits. A backward clock keeps our
 * millisecond and advances CPython's by 1 ms.
 */
test("UUID layout matches Python uuid version, variant, and timestamp", () => {
  const formats = ["hyphenated", "plain", "braces", "urn"] as const;
  const casings = ["lower", "upper"] as const;
  const versions = ["v4", "v7"] as const;
  const before = Date.now();
  const made: { version: UuidVersion; format: UuidFormat; casing: UuidCase; text: string }[] = [];
  for (const version of versions) {
    for (const format of formats) {
      for (const casing of casings) {
        made.push({ version, format, casing, text: generateUuid(version, format, casing) });
      }
    }
  }
  const after = Date.now();
  const fixedMs = 0x0fedcba98765;
  const first = randomUuidBytes("v7", fixedMs);
  const second = randomUuidBytes("v7", fixedMs);
  const rolled = randomUuidBytes("v7", fixedMs - 5000);
  const v4a = randomUuidBytes("v4");
  const v4b = randomUuidBytes("v4");
  const fixed = "0189f7e2-3c4a-7000-8000-000000000000";
  const fixedUpper = "{0189F7E2-3C4A-7000-8000-000000000000}";
  const fixedUrn = "urn:uuid:0189F7E2-3C4A-7000-8000-000000000000";
  const leText = "e2f78901-4a3c-0070-8000-000000000000";
  const texts = [...made.map((row) => row.text), fixed, fixedUpper, fixedUrn, leText, "not-a-uuid"];
  const samples = [first, second, rolled, v4a, v4b].map(hexUuid);
  const py = pythonUuid(samples, texts);

  for (let i = 0; i < made.length; i++) {
    const row = made[i];
    const view = py.parsed[i];
    const version = row.version === "v4" ? 4 : 7;
    assert.equal(view.version, version, row.text);
    assert.equal(view.variant, "specified in RFC 4122", row.text);
    assert.match(view.str, UUID_RE);
    const body = row.casing === "upper" ? view.str.toUpperCase() : view.str;
    if (row.format === "hyphenated") assert.equal(row.text, body);
    if (row.format === "plain") assert.equal(row.text, row.casing === "upper" ? view.hex.toUpperCase() : view.hex);
    if (row.format === "braces") assert.equal(row.text, `{${body}}`);
    if (row.format === "urn") assert.equal(row.text, `urn:uuid:${body}`);
    assert.equal(view.urn, `urn:uuid:${view.str}`);
    assert.equal(view.hex, view.str.replaceAll("-", ""));
    if (row.version === "v7") {
      assert.equal(v7Timestamp(row.text), view.ts48);
      assert.ok(view.ts48 >= before && view.ts48 <= after + 1, String(view.ts48));
    } else {
      assert.equal(v7Timestamp(row.text), null);
    }
  }

  const parsedFixed = py.parsed[made.length];
  const parsedBraces = py.parsed[made.length + 1];
  const parsedUrn = py.parsed[made.length + 2];
  const parsedLe = py.parsed[made.length + 3];
  const parsedBad = py.parsed[made.length + 4];
  assert.equal(parsedFixed.ts48, 0x0189f7e23c4a);
  assert.equal(parsedFixed.ts48, 1692080946250);
  assert.equal(parsedFixed.version, 7);
  assert.equal(v7Timestamp(fixed), parsedFixed.ts48);
  assert.equal(parsedBraces.hex, parsedFixed.hex);
  assert.equal(v7Timestamp(fixedUpper), parsedFixed.ts48);
  assert.equal(parsedUrn.urn, `urn:uuid:${parsedFixed.str}`);
  assert.equal(v7Timestamp(fixedUrn), parsedFixed.ts48);
  assert.equal(parsedLe.bytes, "e2f789014a3c00708000000000000000");
  assert.notEqual(parsedLe.ts48, parsedFixed.ts48);
  assert.notEqual(parsedLe.version, 7);
  assert.equal(v7Timestamp(leText), null);
  assert.equal(parsedBad.error, "ValueError");
  assert.equal(v7Timestamp("not-a-uuid"), null);

  const pageBytes = [first, second, rolled, v4a, v4b];
  for (let i = 0; i < pageBytes.length; i++) {
    const bytes = pageBytes[i];
    const view = py.samples[i];
    assert.equal(view.bytes, hexUuid(bytes));
    assert.equal(view.str, hyphenUuid(bytes));
    assert.equal(view.variant, "specified in RFC 4122");
    assert.equal(bytes[8] >> 6, 0b10);
  }
  for (const view of py.samples.slice(0, 3)) {
    assert.equal(view.version, 7);
    assert.equal(view.ts48, fixedMs);
    assert.notEqual(view.le, view.bytes);
  }
  assert.equal(py.samples[3].version, 4);
  assert.equal(py.samples[4].version, 4);
  assert.equal(v7Timestamp(hyphenUuid(v4a)), null);
  assert.equal(counter12(first) <= 0x7ff, true);
  assert.equal(counter12(second), counter12(first) + 1);
  assert.equal(counter12(rolled), counter12(first) + 2);
  assert.notEqual(counter42(second) - counter42(first), 1n);
  assert.notEqual(hexUuid(first).slice(18), hexUuid(second).slice(18));

  for (const view of py.v4) {
    assert.equal(view.version, 4);
    assert.equal(view.variant, "specified in RFC 4122");
    assert.equal(v7Timestamp(view.str), null);
    assert.match(view.str, UUID_RE);
  }
  assert.equal(py.same.delta, 1);
  assert.equal(py.same.tailDiffer, true);
  assert.equal(py.same.version, 7);
  assert.equal(py.same.variant, "specified in RFC 4122");
  assert.equal(py.rollback.rolled, py.rollback.base + 5001);
  assert.equal(py.rollback.counter, 1);
});

interface CronFieldView {
  values: number[];
  last: boolean;
  wildcard: boolean;
}

interface CronView {
  reboot?: boolean;
  error?: string;
  fields?: CronFieldView[];
}

interface CronRun {
  expr: string;
  from: number[];
  count: number;
  ext: boolean;
}

interface CronOracle {
  classic: CronView[];
  bad: CronView[];
  ext: { strict: CronView; loose: CronView }[];
  runs: string[][];
  alias: CronView;
  and13: string;
}

/**
 * Independent five-field parse and datetime scan. Sunday is 0.
 * extensions enable Quartz ? and day-of-month L. Without them those
 * tokens are invalid. N/step runs through the field maximum, so
 * weekday 7/1 is an empty set.
 */
function pythonCron(payload: {
  classic: string[];
  bad: string[];
  ext: string[];
  runs: CronRun[];
  alias: string;
}): CronOracle {
  const result = spawnSync("python3", ["-c", `
import calendar, json, sys
from datetime import datetime, timedelta
payload = json.loads(sys.stdin.read())
RANGES = {"minute": (0, 59), "hour": (0, 23), "day": (1, 31), "month": (1, 12), "weekday": (0, 6)}
FIELDS = ["minute", "hour", "day", "month", "weekday"]
MONTHS = ["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"]
DAYS = ["SUN","MON","TUE","WED","THU","FRI","SAT"]
PRESETS = {
    "@yearly": "0 0 1 1 *", "@annually": "0 0 1 1 *", "@monthly": "0 0 1 * *",
    "@weekly": "0 0 * * 0", "@daily": "0 0 * * *", "@midnight": "0 0 * * *",
    "@hourly": "0 * * * *", "@reboot": None,
}

def fail(code):
    raise ValueError(code)

def parse_field(raw, field, extensions):
    lo, hi = RANGES[field]
    text = raw.strip()
    if not text:
        fail("invalidField")
    if extensions and field == "day" and text.upper() == "L":
        return {"values": [], "last": True, "wildcard": False}
    if text == "?":
        if not extensions or field not in ("day", "weekday"):
            fail("invalidField")
        return {"values": list(range(lo, hi + 1)), "last": False, "wildcard": True}
    names = MONTHS if field == "month" else DAYS if field == "weekday" else None
    upper = 7 if field == "weekday" else hi
    def atom(tok):
        if tok.isdigit():
            n = int(tok)
            if n < lo or n > upper:
                fail("invalidField")
            return n
        if names is None:
            fail("invalidField")
        key = tok.upper()
        if key not in names:
            fail("invalidField")
        idx = names.index(key)
        return idx + 1 if field == "month" else idx
    out = set()
    for part in text.split(","):
        if not part:
            fail("invalidField")
        bits = part.split("/")
        if len(bits) > 2:
            fail("invalidField")
        range_part = bits[0]
        step = 1
        if len(bits) == 2:
            if not bits[1].isdigit() or int(bits[1]) < 1:
                fail("invalidField")
            step = int(bits[1])
        if range_part == "*":
            start, end = lo, hi
        elif "-" in range_part:
            bounds = range_part.split("-")
            if len(bounds) != 2:
                fail("invalidField")
            start, end = atom(bounds[0]), atom(bounds[1])
            if start > end:
                fail("invalidField")
        else:
            start = atom(range_part)
            end = hi if len(bits) == 2 else start
        v = start
        while v <= end:
            out.add(0 if field == "weekday" and v == 7 else v)
            v += step
    return {"values": sorted(out), "last": False, "wildcard": text.startswith("*")}

def parse(expr, extensions=False):
    text = expr.strip()
    if text.startswith("@"):
        key = text.lower()
        if key not in PRESETS:
            fail("unknownPreset")
        text = PRESETS[key]
        if text is None:
            return {"reboot": True}
    parts = text.split()
    if len(parts) != 5:
        fail("fieldCount")
    return {"fields": [parse_field(part, field, extensions) for part, field in zip(parts, FIELDS)]}

def pack(expr, extensions=False):
    try:
        return parse(expr, extensions)
    except ValueError as err:
        return {"error": str(err)}

def cron_dow(day):
    return (day.weekday() + 1) % 7

def next_runs(expr, from_parts, count, extensions):
    parsed = parse(expr, extensions)
    if parsed.get("reboot"):
        return None
    sched = {name: parsed["fields"][i] for i, name in enumerate(FIELDS)}
    y, mo, d, h, mi, sec = from_parts
    start = datetime(y, mo, d, h, mi, sec)
    day = datetime(y, mo, d)
    limit = datetime(y + 30, mo, d)
    last = start
    out = []
    while len(out) < count and day < limit:
        if day.month in sched["month"]["values"] and day_matches(sched, day):
            for hh in sched["hour"]["values"]:
                for mm in sched["minute"]["values"]:
                    run = datetime(day.year, day.month, day.day, hh, mm)
                    if run > last:
                        out.append(run.strftime("%Y-%m-%dT%H:%M"))
                        last = run
                        if len(out) >= count:
                            return out
        day += timedelta(days=1)
    return out

def day_matches(sched, day):
    last_dom = calendar.monthrange(day.year, day.month)[1]
    dom_ok = day.day == last_dom if sched["day"]["last"] else day.day in sched["day"]["values"]
    dow_ok = cron_dow(day) in sched["weekday"]["values"]
    if not sched["day"]["wildcard"] and not sched["weekday"]["wildcard"]:
        return dom_ok or dow_ok
    return dom_ok and dow_ok

and13 = None
day = datetime(2026, 10, 6)
while and13 is None and day.year < 2028:
    if day.day == 13 and cron_dow(day) == 5:
        and13 = day.strftime("%Y-%m-%d")
    day += timedelta(days=1)

print(json.dumps({
    "classic": [pack(expr) for expr in payload["classic"]],
    "bad": [pack(expr) for expr in payload["bad"]],
    "ext": [{"strict": pack(expr), "loose": pack(expr, True)} for expr in payload["ext"]],
    "runs": [next_runs(row["expr"], row["from"], row["count"], row["ext"]) for row in payload["runs"]],
    "alias": pack(payload["alias"]),
    "and13": and13,
}))
`], {
    input: JSON.stringify(payload),
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Error(result.stderr || `python3 exited ${result.status}`);
  }
  return JSON.parse(result.stdout) as CronOracle;
}

function cronView(expr: string, aliases?: CronNameAliases): CronView {
  try {
    const schedule = parseCron(expr, aliases);
    if (schedule === null) return { reboot: true };
    return {
      fields: CRON_FIELDS.map((name) => ({
        values: schedule[name].values,
        last: schedule[name].last,
        wildcard: schedule[name].wildcard,
      })),
    };
  } catch (err) {
    if (!(err instanceof CronError)) throw err;
    return { error: err.code };
  }
}

function civilStamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function cronStamps(expr: string, from: number[], count: number): string[] {
  const schedule = parseCron(expr);
  if (schedule === null) return [];
  const [year, month, day, hour, minute, second] = from;
  return cronNextRuns(schedule, new Date(year, month - 1, day, hour, minute, second), count).map(civilStamp);
}

/**
 * Five-field cron against an independent calendar scan. Both restricted
 * day fields use OR. A field that starts with * does not. L and ? are
 * extensions. Weekday 7/1 is empty because the step stops at 6.
 */
test("cron next runs match a Python calendar scan", () => {
  const classic = [
    "* * * * *", "*/15 * * * *", "5 0 1 1 0", "0 1-3 * * *", "0 3,1,3 * * *",
    "10-20/5 * * * *", "50/5 * * * *", "0 0 * jan-mar *", "0 0 * * MON-FRI",
    "0 0 * * sun,sat", "0 0 * * 7", "0 0 * * 5-7", "0 9 * * 1-5",
    "0 12 * JAN,JUL SUN", " 0\t9  *  * 1-5 ", "@daily", "@DAILY", "@weekly",
    "@hourly", "@monthly", "@yearly", "@annually", "@midnight", "@reboot",
    "0 0 */2 * MON", "0 0 1-31/2 * MON", "* * * * 7/1",
  ];
  const bad = [
    "* * * *", "0 * * * * *", "60 * * * *", "0 24 * * *", "0 0 0 * *", "0 0 32 * *",
    "0 0 * 13 *", "0 0 * * 8", "abc * * * *", "5-1 * * * *", "*/0 * * * *",
    "*/x * * * *", "1/2/3 * * * *", "1,,2 * * * *", "0 1-2-3 * * *", "-1 * * * *",
    "1.5 * * * *", "0 0 * FOO *", "0 0 * MON *", "@sometimes", "? * * * *", "L * * * *",
  ];
  const ext = ["0 0 L * *", "0 0 L 2 *", "0 0 ? * *", "0 0 * * ?", "0 0 ? * FRI", "0 0 L * FRI"];
  const runs: CronRun[] = [
    { expr: "*/15 * * * *", from: [2026, 10, 6, 10, 30, 15], count: 3, ext: false },
    { expr: "* * * * *", from: [2026, 10, 6, 10, 30, 15], count: 1, ext: false },
    { expr: "0 9 * * 1-5", from: [2026, 10, 6, 10, 30, 15], count: 3, ext: false },
    { expr: "@monthly", from: [2026, 10, 6, 10, 30, 15], count: 2, ext: false },
    { expr: "0 12 * JAN,JUL SUN", from: [2026, 10, 6, 10, 30, 15], count: 1, ext: false },
    { expr: "0 0 13 * FRI", from: [2026, 10, 6, 10, 30, 0], count: 3, ext: false },
    { expr: "0 0 */2 * MON", from: [2026, 10, 6, 10, 30, 0], count: 2, ext: false },
    { expr: "0 0 1-31/2 * MON", from: [2026, 10, 6, 10, 30, 0], count: 4, ext: false },
    { expr: "0 0 29 2 *", from: [2026, 10, 6, 0, 0, 0], count: 9, ext: false },
    { expr: "0 0 30 2 *", from: [2026, 10, 6, 0, 0, 0], count: 5, ext: false },
    { expr: "0 0 31 4,6,9,11 *", from: [2026, 10, 6, 0, 0, 0], count: 5, ext: false },
    { expr: "30 10 * * *", from: [2026, 10, 6, 10, 30, 0], count: 1, ext: false },
    { expr: "30 10 * * *", from: [2026, 10, 6, 10, 30, 15], count: 1, ext: false },
    { expr: "30 10 * * *", from: [2026, 10, 6, 10, 29, 59], count: 1, ext: false },
    { expr: "0 0 13 * *", from: [2026, 10, 6, 10, 30, 0], count: 3, ext: false },
    { expr: "0 0 * * 1", from: [2026, 10, 6, 10, 30, 0], count: 2, ext: false },
    { expr: "0 */6 * * *", from: [2026, 10, 6, 10, 30, 15], count: 3, ext: false },
    { expr: "0 0 6 10 *", from: [2026, 10, 5, 12, 0, 0], count: 40, ext: false },
    { expr: "* * * * 7/1", from: [2026, 10, 6, 0, 0, 0], count: 3, ext: false },
    { expr: "0 0 L * *", from: [2026, 10, 6, 10, 30, 15], count: 3, ext: true },
    { expr: "0 0 L 2 *", from: [2026, 10, 6, 0, 0, 0], count: 2, ext: true },
    { expr: "0 0 ? * FRI", from: [2026, 10, 6, 10, 30, 0], count: 3, ext: true },
    { expr: "0 0 L * FRI", from: [2026, 10, 6, 10, 30, 0], count: 5, ext: true },
  ];
  const ru = JSON.parse(readFileSync(new URL("../src/i18n/locales/ru/tools/cron-parser.json", import.meta.url), "utf8")) as {
    MonthNames: string;
    WeekdayNames: string;
  };
  const aliasExpr = "0 0 * май ПН-ПТ";
  const py = pythonCron({ classic, bad, ext, runs, alias: aliasExpr });

  for (let i = 0; i < classic.length; i++) {
    assert.deepEqual(cronView(classic[i]), py.classic[i], classic[i]);
  }
  for (let i = 0; i < bad.length; i++) {
    assert.deepEqual(cronView(bad[i]), py.bad[i], bad[i]);
    assert.equal(py.bad[i].error, cronView(bad[i]).error);
  }
  for (let i = 0; i < ext.length; i++) {
    assert.equal(py.ext[i].strict.error, "invalidField", ext[i]);
    assert.deepEqual(cronView(ext[i]), py.ext[i].loose, ext[i]);
  }
  for (let i = 0; i < runs.length; i++) {
    const row = runs[i];
    assert.deepEqual(cronStamps(row.expr, row.from, row.count), py.runs[i], `${row.expr} ${row.from.join(",")}`);
  }

  assert.deepEqual(cronStamps("*/15 * * * *", [2026, 10, 6, 10, 30, 15], 3), [
    "2026-10-06T10:45", "2026-10-06T11:00", "2026-10-06T11:15",
  ]);
  assert.deepEqual(cronStamps("* * * * *", [2026, 10, 6, 10, 30, 15], 1), ["2026-10-06T10:31"]);
  assert.deepEqual(cronStamps("30 10 * * *", [2026, 10, 6, 10, 30, 0], 1), ["2026-10-07T10:30"]);
  assert.deepEqual(cronStamps("30 10 * * *", [2026, 10, 6, 10, 29, 59], 1), ["2026-10-06T10:30"]);
  assert.deepEqual(cronStamps("0 0 13 * FRI", [2026, 10, 6, 10, 30, 0], 3), [
    "2026-10-09T00:00", "2026-10-13T00:00", "2026-10-16T00:00",
  ]);
  assert.equal(py.and13, "2026-11-13");
  assert.deepEqual(cronStamps("0 0 */2 * MON", [2026, 10, 6, 10, 30, 0], 2), [
    "2026-10-19T00:00", "2026-11-09T00:00",
  ]);
  assert.equal(cronStamps("0 0 1-31/2 * MON", [2026, 10, 6, 10, 30, 0], 1)[0], "2026-10-07T00:00");
  assert.deepEqual(parseCron("* * * * 7/1")!.weekday.values, []);
  assert.deepEqual(cronStamps("* * * * 7/1", [2026, 10, 6, 0, 0, 0], 3), []);
  const leaps = cronStamps("0 0 29 2 *", [2026, 10, 6, 0, 0, 0], 9);
  assert.deepEqual(leaps, [
    "2028-02-29T00:00", "2032-02-29T00:00", "2036-02-29T00:00", "2040-02-29T00:00",
    "2044-02-29T00:00", "2048-02-29T00:00", "2052-02-29T00:00", "2056-02-29T00:00",
  ]);
  assert.deepEqual(cronStamps("0 0 30 2 *", [2026, 10, 6, 0, 0, 0], 5), []);
  assert.deepEqual(cronStamps("0 0 31 4,6,9,11 *", [2026, 10, 6, 0, 0, 0], 5), []);
  const horizon = cronStamps("0 0 6 10 *", [2026, 10, 5, 12, 0, 0], 40);
  assert.equal(horizon.length, 30);
  assert.equal(horizon[0], "2026-10-06T00:00");
  assert.equal(horizon[horizon.length - 1], "2055-10-06T00:00");
  assert.deepEqual(cronStamps("0 0 L * *", [2026, 10, 6, 10, 30, 15], 3), [
    "2026-10-31T00:00", "2026-11-30T00:00", "2026-12-31T00:00",
  ]);
  assert.deepEqual(cronStamps("0 0 L 2 *", [2026, 10, 6, 0, 0, 0], 2), [
    "2027-02-28T00:00", "2028-02-29T00:00",
  ]);
  assert.deepEqual(cronStamps("0 0 ? * FRI", [2026, 10, 6, 10, 30, 0], 3), [
    "2026-10-09T00:00", "2026-10-16T00:00", "2026-10-23T00:00",
  ]);
  assert.deepEqual(cronStamps("0 0 L * FRI", [2026, 10, 6, 10, 30, 0], 5), [
    "2026-10-09T00:00", "2026-10-16T00:00", "2026-10-23T00:00", "2026-10-30T00:00", "2026-10-31T00:00",
  ]);
  const aliasView = cronView(aliasExpr, {
    months: ru.MonthNames.split(","),
    weekdays: ru.WeekdayNames.split(","),
  });
  assert.deepEqual(aliasView.fields?.[3].values, [5]);
  assert.deepEqual(aliasView.fields?.[4].values, [1, 2, 3, 4, 5]);
  assert.equal(py.alias.error, "invalidField");
});

interface B64Row {
  b64: string;
  url: string;
  mime: string;
  b2aNl: string;
}

/** b64encode, urlsafe_b64encode, MIME encodebytes, and b2a_base64 with its one newline. */
function pythonBase64(hexs: string[]): B64Row[] {
  const result = spawnSync("python3", ["-c", `
import base64, binascii, json, sys
rows = []
for hexstr in json.loads(sys.stdin.read()):
    raw = bytes.fromhex(hexstr)
    rows.append({
        "b64": base64.b64encode(raw).decode("ascii"),
        "url": base64.urlsafe_b64encode(raw).decode("ascii"),
        "mime": base64.encodebytes(raw).decode("ascii"),
        "b2aNl": binascii.b2a_base64(raw, newline=True).decode("ascii"),
    })
print(json.dumps(rows))
`], {
    input: JSON.stringify(hexs),
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Error(result.stderr || `python3 exited ${result.status}`);
  }
  return JSON.parse(result.stdout) as B64Row[];
}

/** Split an encoded string every `width` characters. Width 0 leaves it on one line. No trailing newline. */
function chunkBase64(text: string, width: number): string {
  if (width <= 0) return text;
  const parts: string[] = [];
  for (let i = 0; i < text.length; i += width) parts.push(text.slice(i, i + width));
  return parts.join("\n");
}

/**
 * Standard padded output matches b64encode. Url-safe padded output
 * matches urlsafe_b64encode. Padding none strips trailing '='.
 * Optional still writes the padding. Line wrap is a bare join.
 * encodebytes adds a trailing newline when the output is not empty.
 * b2a_base64 adds one newline and does not wrap at 76.
 */
test("base64 encode matches Python b64encode", async (t) => {
  const encoding = await loadDomain("encoding", "encoding.js");
  if (!encoding) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const encode = encoding.mod.base64_encode as (
    bytes: Uint8Array,
    alphabet: string,
    padding: string,
    lineWrap?: number | null,
  ) => string;
  const inputs: Uint8Array[] = [
    ...["", "f", "fo", "foo", "foob", "fooba", "foobar", "Hello, World!", "ёжик", "🎉", "a\0b"].map((text) => Buffer.from(text)),
    Uint8Array.from([0xfb, 0xff, 0xbf]),
    Uint8Array.from([0xff, 0xfe]),
    Uint8Array.from({ length: 256 }, (_, i) => i),
    new Uint8Array(57).fill(0x61),
    new Uint8Array(58).fill(0x61),
    new Uint8Array(100),
    new Uint8Array(200),
  ];
  for (let n = 1; n <= 8; n++) inputs.push(new Uint8Array(n).fill(0x61));
  const rows = pythonBase64(inputs.map((bytes) => Buffer.from(bytes).toString("hex")));

  for (let i = 0; i < inputs.length; i++) {
    const bytes = inputs[i];
    const row = rows[i];
    const label = `${i}:${row.b64.slice(0, 16)}`;
    assert.equal(encode(bytes, "standard", "required", null), row.b64, label);
    assert.equal(encode(bytes, "standard", "optional", undefined), row.b64, label);
    assert.equal(encode(bytes, "standard", "none", null), row.b64.replace(/=+$/, ""), label);
    assert.equal(encode(bytes, "urlsafe", "required", null), row.url, label);
    assert.equal(encode(bytes, "urlsafe", "optional", null), row.url, label);
    assert.equal(encode(bytes, "urlsafe", "none", null), row.url.replace(/=+$/, ""), label);
    for (const width of [0, 1, 4, 64, 76]) {
      assert.equal(encode(bytes, "standard", "required", width), chunkBase64(row.b64, width), `${label} wrap ${width}`);
    }
    const wrapped = encode(bytes, "standard", "required", 76);
    assert.equal(row.mime, row.b64 === "" ? "" : `${wrapped}\n`, `${label} mime`);
    assert.equal(row.b2aNl, `${row.b64}\n`, `${label} b2a`);
  }

  assert.equal(encode(Buffer.from("foobar"), "standard", "required", null), "Zm9vYmFy");
  assert.equal(encode(Buffer.from("fo"), "standard", "required", null), "Zm8=");
  assert.equal(encode(Buffer.from("fo"), "standard", "optional", null), "Zm8=");
  assert.equal(encode(Buffer.from("fo"), "standard", "none", null), "Zm8");
  assert.equal(encode(Uint8Array.from([0xfb, 0xff, 0xbf]), "standard", "required", null), "+/+/");
  assert.equal(encode(Uint8Array.from([0xfb, 0xff, 0xbf]), "urlsafe", "required", null), "-_-_");
  assert.equal(encode(Uint8Array.from([0xfb, 0xff, 0xbf]), "urlsafe", "none", null), "-_-_");
  assert.equal(encode(Buffer.from("f"), "standard", "required", 3), "Zg=\n=");
  const exact = encode(new Uint8Array(57).fill(0x61), "standard", "required", null);
  assert.equal(exact.length, 76);
  assert.equal(encode(new Uint8Array(57).fill(0x61), "standard", "required", 76), exact);
  const long = encode(new Uint8Array(200), "standard", "required", 76);
  assert.equal(long.endsWith("\n"), false);
  assert.equal(long.split("\n")[0].length, 76);
  assert.equal(encode(new Uint8Array(), "standard", "required", 76), "");

  const badAlphabet = (): string => {
    try {
      return encode(Uint8Array.of(1), "url", "required", null);
    } catch (err) {
      return err instanceof Error ? err.message : String(err);
    }
  };
  const badPadding = (): string => {
    try {
      return encode(Uint8Array.of(1), "standard", "Required", null);
    } catch (err) {
      return err instanceof Error ? err.message : String(err);
    }
  };
  assert.equal(badAlphabet(), "Invalid alphabet");
  assert.equal(badPadding(), "Invalid padding mode");
});

interface PyB64Dec {
  ok: boolean;
  hex: string;
  err: string;
}

/** b64decode with both validate flags. Url-safe rows use urlsafe_b64decode for both. */
function pythonB64Decode(rows: { text: string; kind: "std" | "url" }[]): { loose: PyB64Dec; strict: PyB64Dec }[] {
  const result = spawnSync("python3", ["-c", `
import base64, json, sys
def one(text, kind, validate):
    try:
        if kind == "url":
            raw = base64.urlsafe_b64decode(text)
        else:
            raw = base64.b64decode(text, validate=validate)
        return {"ok": True, "hex": raw.hex(), "err": ""}
    except Exception as e:
        return {"ok": False, "hex": "", "err": type(e).__name__ + ": " + str(e)}
out = []
for row in json.loads(sys.stdin.read()):
    out.append({
        "loose": one(row["text"], row["kind"], False),
        "strict": one(row["text"], row["kind"], True),
    })
print(json.dumps(out))
`], {
    input: JSON.stringify(rows),
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Error(result.stderr || `python3 exited ${result.status}`);
  }
  return JSON.parse(result.stdout) as { loose: PyB64Dec; strict: PyB64Dec }[];
}

/**
 * Padded standard text matches b64decode. Padded url-safe text matches
 * urlsafe_b64decode. Optional and none read a string with the pad
 * removed. Python still requires the pad. Leftover sextet bits are
 * rejected here. validate=False drops other characters, and a string
 * of only those characters becomes empty. U+00A0 is whitespace here.
 */
test("base64 decode matches Python b64decode", async (t) => {
  const encoding = await loadDomain("encoding", "encoding.js");
  if (!encoding) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const encode = encoding.mod.base64_encode as (
    bytes: Uint8Array,
    alphabet: string,
    padding: string,
    lineWrap?: number | null,
  ) => string;
  const decode = encoding.mod.base64_decode as (
    input: string,
    alphabet: string,
    padding: string,
    allowWhitespace: boolean,
  ) => Uint8Array;
  const hexOf = (bytes: Uint8Array) => Buffer.from(bytes).toString("hex");
  const decoded = (text: string, alphabet: string, padding: string, ws: boolean) => hexOf(decode(text, alphabet, padding, ws));
  const refused = (text: string, alphabet: string, padding: string, ws: boolean) => {
    try {
      decode(text, alphabet, padding, ws);
      return "";
    } catch (err) {
      return err instanceof Error ? err.message : String(err);
    }
  };
  const inputs: Uint8Array[] = [
    ...["", "f", "fo", "foo", "foob", "fooba", "foobar", "Hello, World!", "ёжик", "🎉", "a\0b"].map((text) => Buffer.from(text)),
    Uint8Array.from([0xfb, 0xff, 0xbf]),
    Uint8Array.from([0xff, 0xfe]),
    Uint8Array.from({ length: 256 }, (_, i) => i),
    new Uint8Array(57).fill(0x61),
    new Uint8Array(200),
  ];
  for (let n = 1; n <= 8; n++) inputs.push(new Uint8Array(n).fill(0x61));
  const corpus = inputs.map((bytes) => {
    const std = encode(bytes, "standard", "required", null);
    const url = encode(bytes, "urlsafe", "required", null);
    return {
      hex: hexOf(bytes),
      std,
      url,
      bare: encode(bytes, "standard", "none", null),
      urlBare: encode(bytes, "urlsafe", "none", null),
      wrapped: encode(bytes, "standard", "required", 76),
    };
  });
  const literals: { text: string; alphabet: string; padding: string; ws: boolean; kind: "std" | "url"; ours: string }[] = [
    { text: "YR==", alphabet: "standard", padding: "required", ws: false, kind: "std", ours: "Base64 decode error: Invalid last symbol 82, offset 1." },
    { text: "YR==", alphabet: "standard", padding: "optional", ws: false, kind: "std", ours: "Base64 decode error: Invalid last symbol 82, offset 1." },
    { text: "Zm8=", alphabet: "standard", padding: "none", ws: false, kind: "std", ours: "Padding '=' is not allowed" },
    { text: "Zm9vYmFy!", alphabet: "standard", padding: "required", ws: false, kind: "std", ours: "Invalid Base64 character '!' at position 8" },
    { text: "Zm9v!mFy", alphabet: "standard", padding: "required", ws: false, kind: "std", ours: "Invalid Base64 character '!' at position 4" },
    { text: "Zm 9v!mFy", alphabet: "standard", padding: "required", ws: true, kind: "std", ours: "Invalid Base64 character '!' at position 5" },
    { text: "-_-_", alphabet: "standard", padding: "required", ws: false, kind: "std", ours: "Invalid Base64 character '-' at position 0" },
    { text: "+/+/", alphabet: "urlsafe", padding: "required", ws: false, kind: "url", ours: "Invalid Base64 character '+' at position 0" },
    { text: "====", alphabet: "standard", padding: "required", ws: false, kind: "std", ours: "Base64 decode error: Invalid symbol 61, offset 0." },
    { text: "Zm9v====", alphabet: "standard", padding: "required", ws: false, kind: "std", ours: "Base64 decode error: Invalid symbol 61, offset 4." },
    { text: "Zm9v====", alphabet: "standard", padding: "optional", ws: false, kind: "std", ours: "666f6f" },
    { text: "Zm=9", alphabet: "standard", padding: "required", ws: false, kind: "std", ours: "Base64 decode error: Invalid symbol 61, offset 2." },
    { text: "Zg==\u00a0", alphabet: "standard", padding: "required", ws: true, kind: "std", ours: "66" },
    { text: "Zg==\u00a0", alphabet: "standard", padding: "required", ws: false, kind: "std", ours: "Whitespace not allowed" },
    { text: "€Zm9", alphabet: "standard", padding: "required", ws: false, kind: "std", ours: "Invalid Base64 character '€' at position 0" },
    { text: "@@@ not base64 !!!", alphabet: "standard", padding: "optional", ws: true, kind: "std", ours: "Invalid Base64 character '@' at position 0" },
    { text: "Z", alphabet: "standard", padding: "required", ws: false, kind: "std", ours: "Invalid Base64 length (padding required)" },
    { text: "Z", alphabet: "standard", padding: "optional", ws: false, kind: "std", ours: "Invalid Base64 length" },
    { text: "Zm8", alphabet: "standard", padding: "required", ws: false, kind: "std", ours: "Invalid Base64 length (padding required)" },
    { text: "Zm8", alphabet: "standard", padding: "optional", ws: false, kind: "std", ours: "666f" },
    { text: "Zm8", alphabet: "urlsafe", padding: "optional", ws: false, kind: "url", ours: "666f" },
  ];
  const jobs = corpus.flatMap((row) => [
    { text: row.std, kind: "std" as const },
    { text: row.url, kind: "url" as const },
    { text: row.bare, kind: "std" as const },
    { text: row.urlBare, kind: "url" as const },
    { text: row.wrapped, kind: "std" as const },
  ]);
  const py = pythonB64Decode([...jobs, ...literals.map((row) => ({ text: row.text, kind: row.kind }))]);
  const corpusPy = py.slice(0, jobs.length);
  const literalPy = py.slice(jobs.length);

  corpus.forEach((row, index) => {
    const block = corpusPy.slice(index * 5, index * 5 + 5);
    const [stdPy, urlPy, barePy, urlBarePy, wrapPy] = block;
    assert.equal(decoded(row.std, "standard", "required", false), row.hex, row.std);
    assert.equal(decoded(row.std, "standard", "optional", false), row.hex, row.std);
    assert.equal(stdPy.loose.ok && stdPy.strict.ok, true, row.std);
    assert.equal(stdPy.loose.hex, row.hex, row.std);
    assert.equal(stdPy.strict.hex, row.hex, row.std);
    assert.equal(decoded(row.url, "urlsafe", "required", false), row.hex, row.url);
    assert.equal(decoded(row.url, "urlsafe", "optional", false), row.hex, row.url);
    assert.equal(urlPy.loose.hex, row.hex, row.url);
    assert.equal(decoded(row.bare, "standard", "none", false), row.hex, row.bare);
    assert.equal(decoded(row.bare, "standard", "optional", false), row.hex, row.bare);
    assert.equal(decoded(row.urlBare, "urlsafe", "none", false), row.hex, row.urlBare);
    assert.equal(decoded(row.urlBare, "urlsafe", "optional", false), row.hex, row.urlBare);
    if (row.bare.length % 4 === 0) {
      assert.equal(barePy.loose.hex, row.hex, row.bare);
      assert.equal(barePy.strict.hex, row.hex, row.bare);
    } else {
      assert.equal(refused(row.bare, "standard", "required", false), "Invalid Base64 length (padding required)", row.bare);
      assert.equal(barePy.loose.err, "Error: Incorrect padding", row.bare);
      assert.equal(barePy.strict.err, "Error: Incorrect padding", row.bare);
    }
    if (row.urlBare.length % 4 === 0) {
      assert.equal(urlBarePy.loose.hex, row.hex, row.urlBare);
    } else {
      assert.equal(urlBarePy.loose.err, "Error: Incorrect padding", row.urlBare);
    }
    assert.equal(decoded(row.wrapped, "standard", "required", true), row.hex, row.wrapped);
    if (row.wrapped.includes("\n")) {
      assert.equal(refused(row.wrapped, "standard", "required", false), "Whitespace not allowed", row.wrapped);
      assert.equal(wrapPy.loose.hex, row.hex, row.wrapped);
      assert.equal(wrapPy.strict.err, "Error: Only base64 data is allowed", row.wrapped);
    } else {
      assert.equal(decoded(row.wrapped, "standard", "required", false), row.hex, row.wrapped);
      assert.equal(wrapPy.strict.hex, row.hex, row.wrapped);
    }
  });

  const pyText = (row: PyB64Dec) => (row.ok ? row.hex : row.err);
  literals.forEach((row, index) => {
    const got = row.ours.startsWith("Invalid") || row.ours.startsWith("Base64") || row.ours.startsWith("Padding") || row.ours.startsWith("Whitespace")
      ? refused(row.text, row.alphabet, row.padding, row.ws)
      : decoded(row.text, row.alphabet, row.padding, row.ws);
    assert.equal(got, row.ours, row.text);
    assert.equal(pyText(literalPy[index].loose), literalExpectLoose(row.text, row.alphabet, row.padding), `${row.text} ${row.padding}`);
    assert.equal(pyText(literalPy[index].strict), literalExpectStrict(row.text, row.alphabet, row.padding), `${row.text} ${row.padding} strict`);
  });

  assert.equal(decoded("Zm9vYmFy", "standard", "required", false), "666f6f626172");
  assert.equal(decoded("YQ==", "standard", "required", false), "61");
  assert.equal(decoded("-_-_", "urlsafe", "required", false), "fbffbf");
  assert.equal(decoded("+/+/", "standard", "required", false), "fbffbf");
  assert.equal(decoded("", "standard", "required", false), "");
  assert.equal(decoded("Zm9v\nYmFy", "standard", "required", true), "666f6f626172");
  assert.equal(decoded("Zm9v\tYmFy", "standard", "required", true), "666f6f626172");
  assert.equal(decoded("Zm9v\r\nYmFy", "standard", "required", true), "666f6f626172");
  assert.equal(refused("Zm9v\nYmFy", "standard", "required", false), "Whitespace not allowed");
  assert.equal(refused("Zg==", "nope", "required", false), "Invalid alphabet");
  assert.equal(refused("Zg==", "standard", "PAD", false), "Invalid padding mode");
});

function literalExpectLoose(text: string, alphabet: string, padding: string): string {
  if (text === "YR==") return "61";
  if (text === "Zm8=" && padding === "none") return "666f";
  if (text === "Zm9vYmFy!") return "666f6f626172";
  if (text === "Zm9v!mFy" || text === "Zm 9v!mFy" || text === "Zm=9") return "Error: Incorrect padding";
  if (text === "-_-_" && alphabet === "standard") return "";
  if (text === "+/+/") return "fbffbf";
  if (text === "====") return "";
  if (text === "Zm9v====") return "666f6f";
  if (text === "Zg==\u00a0" || text === "€Zm9") return "ValueError: string argument should contain only ASCII characters";
  if (text === "@@@ not base64 !!!") return "Error: Invalid base64-encoded string: number of data characters (9) cannot be 1 more than a multiple of 4";
  if (text === "Z") return "Error: Invalid base64-encoded string: number of data characters (1) cannot be 1 more than a multiple of 4";
  if (text === "Zm8") return "Error: Incorrect padding";
  return "";
}

function literalExpectStrict(text: string, alphabet: string, padding: string): string {
  if (text === "YR==") return "61";
  if (text === "Zm8=" && padding === "none") return "666f";
  if (text === "Zm9vYmFy!" || text === "Zm9v!mFy" || text === "Zm 9v!mFy" || text === "-_-_") return "Error: Only base64 data is allowed";
  if (text === "+/+/") return "fbffbf";
  if (text === "====") return "Error: Leading padding not allowed";
  if (text === "Zm9v====") return "Error: Excess padding not allowed";
  if (text === "Zm=9") return "Error: Discontinuous padding not allowed";
  if (text === "Zg==\u00a0" || text === "€Zm9") return "ValueError: string argument should contain only ASCII characters";
  if (text === "@@@ not base64 !!!") return "Error: Only base64 data is allowed";
  if (text === "Z") return "Error: Invalid base64-encoded string: number of data characters (1) cannot be 1 more than a multiple of 4";
  if (text === "Zm8") return "Error: Incorrect padding";
  return "";
}

interface HexRow {
  hex: string;
  upper: string;
  hexlify: string;
  b2a: string;
  colon: string;
  colon2: string;
  colonLeft: string;
  hexlifyColon: string;
}

/** bytes.hex, hexlify, and b2a_hex, plus the separator forms those calls can write. */
function pythonHex(hexs: string[]): { rows: HexRow[]; ints: Record<string, string> } {
  const result = spawnSync("python3", ["-c", `
import binascii, json, sys
rows = []
for hexstr in json.loads(sys.stdin.read()):
    raw = bytes.fromhex(hexstr)
    rows.append({
        "hex": raw.hex(),
        "upper": raw.hex().upper(),
        "hexlify": binascii.hexlify(raw).decode("ascii"),
        "b2a": binascii.b2a_hex(raw).decode("ascii"),
        "colon": raw.hex(":"),
        "colon2": raw.hex(":", 2),
        "colonLeft": raw.hex(":", -2),
        "hexlifyColon": binascii.hexlify(raw, ":").decode("ascii"),
    })
print(json.dumps({"rows": rows, "ints": {str(n): hex(n) for n in (0, 10, 255)}}))
`], {
    input: JSON.stringify(hexs),
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Error(result.stderr || `python3 exited ${result.status}`);
  }
  return JSON.parse(result.stdout) as { rows: HexRow[]; ints: Record<string, string> };
}

/**
 * Lower case matches bytes.hex, hexlify, and b2a_hex. Upper case
 * matches hex().upper(). Each byte is two digits. hex(":") and
 * hexlify(sep) insert a separator this function does not take.
 * The builtin hex() of an integer writes a 0x prefix.
 */
test("hex encode matches Python bytes.hex and hexlify", async (t) => {
  const encoding = await loadDomain("encoding", "encoding.js");
  if (!encoding) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const encode = encoding.mod.hex_encode as (bytes: Uint8Array, upper: boolean) => string;
  const inputs: Uint8Array[] = [
    ...["", "Hello", "Hello, World!", "ёжик", "🎉", "a\0b", "café ☕ #42"].map((text) => Buffer.from(text)),
    Uint8Array.of(0x00),
    Uint8Array.of(0x0a),
    Uint8Array.of(0xff),
    Uint8Array.of(0x0a, 0xff),
    Uint8Array.from({ length: 256 }, (_, i) => i),
    new Uint8Array(200).fill(0x61),
  ];
  const py = pythonHex(inputs.map((bytes) => Buffer.from(bytes).toString("hex")));

  inputs.forEach((bytes, index) => {
    const row = py.rows[index];
    const lower = encode(bytes, false);
    const upper = encode(bytes, true);
    const pairs = row.hex.match(/.{2}/g) ?? [];
    assert.equal(lower, row.hex, row.hex.slice(0, 16));
    assert.equal(lower, row.hexlify);
    assert.equal(lower, row.b2a);
    assert.equal(upper, row.upper);
    assert.equal(upper, lower.toUpperCase());
    assert.equal(lower.length, bytes.length * 2);
    assert.equal(row.colon, pairs.join(":"));
    assert.equal(row.hexlifyColon, row.colon);
    if (bytes.length <= 1) assert.equal(row.colon, row.hex);
    else assert.notEqual(lower, row.colon);
  });

  assert.equal(encode(Buffer.from("Hello"), false), "48656c6c6f");
  assert.equal(encode(Buffer.from("Hello"), true), "48656C6C6F");
  const hello = py.rows.find((row) => row.hex === "48656c6c6f");
  assert.equal(hello?.colon, "48:65:6c:6c:6f");
  assert.equal(hello?.colon2, "48:656c:6c6f");
  assert.equal(hello?.colonLeft, "4865:6c6c:6f");
  assert.equal(encode(new Uint8Array(), false), "");
  assert.equal(encode(Uint8Array.of(0x00), false), "00");
  assert.equal(encode(Uint8Array.of(0x0a), false), "0a");
  assert.equal(encode(Uint8Array.of(0x0a), true), "0A");
  assert.equal(encode(Uint8Array.of(0xff), false), "ff");
  assert.equal(encode(Uint8Array.of(0xff), true), "FF");
  const all = encode(Uint8Array.from({ length: 256 }, (_, i) => i), false);
  assert.equal(all.length, 512);
  assert.equal(all.slice(0, 6), "000102");
  assert.equal(all.slice(-6), "fdfeff");
  assert.equal(encode(Uint8Array.from({ length: 256 }, (_, i) => i), true).slice(-6), "FDFEFF");
  assert.equal(py.ints["0"], "0x0");
  assert.equal(py.ints["10"], "0xa");
  assert.equal(py.ints["255"], "0xff");
  assert.equal(encode(Uint8Array.of(0), false), "00");
  assert.equal(encode(Uint8Array.of(10), false), "0a");
  assert.equal(encode(Uint8Array.of(10), true), "0A");
  assert.equal(encode(Uint8Array.of(255), false), "ff");
});

interface PyHexDec {
  ok: boolean;
  hex: string;
  err: string;
}

/** bytes.fromhex and binascii.unhexlify of the same text. */
function pythonHexDecode(texts: string[]): { fromhex: PyHexDec; unhex: PyHexDec }[] {
  const result = spawnSync("python3", ["-c", `
import binascii, json, sys
def one(fn, text):
    try:
        return {"ok": True, "hex": fn(text).hex(), "err": ""}
    except Exception as e:
        return {"ok": False, "hex": "", "err": type(e).__name__ + ": " + str(e)}
out = []
for text in json.loads(sys.stdin.read()):
    out.append({"fromhex": one(bytes.fromhex, text), "unhex": one(binascii.unhexlify, text)})
print(json.dumps(out))
`], {
    input: JSON.stringify(texts),
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Error(result.stderr || `python3 exited ${result.status}`);
  }
  return JSON.parse(result.stdout) as { fromhex: PyHexDec; unhex: PyHexDec }[];
}

/**
 * A clean hex string matches fromhex and unhexlify. ASCII whitespace
 * between bytes matches fromhex. unhexlify keeps those characters.
 * fromhex requires the two digits of a byte to stay adjacent.
 * `:` and `-` and a token-start `0x` are accepted only with their flags.
 */
test("hex decode matches Python fromhex and unhexlify", async (t) => {
  const encoding = await loadDomain("encoding", "encoding.js");
  if (!encoding) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const encode = encoding.mod.hex_encode as (bytes: Uint8Array, upper: boolean) => string;
  const decode = encoding.mod.hex_decode as (
    input: string,
    ignoreWhitespace: boolean,
    allowSeparators: boolean,
    allow0x: boolean,
  ) => Uint8Array;
  const read = (text: string, ws: boolean, sep: boolean, prefix: boolean) => {
    try {
      return Buffer.from(decode(text, ws, sep, prefix)).toString("hex");
    } catch (err) {
      return err instanceof Error ? err.message : String(err);
    }
  };
  const inputs: Uint8Array[] = [
    ...["", "Hello", "ёжик", "🎉", "a\0b", "café ☕ #42"].map((text) => Buffer.from(text)),
    Uint8Array.of(0x00),
    Uint8Array.of(0x0a),
    Uint8Array.of(0xff),
    Uint8Array.from({ length: 256 }, (_, i) => i),
  ];
  const corpus = inputs.map((bytes) => ({
    hex: Buffer.from(bytes).toString("hex"),
    lower: encode(bytes, false),
    upper: encode(bytes, true),
  }));
  const literals: { text: string; ws: boolean; sep: boolean; prefix: boolean; ours: string; from: string; un: string }[] = [
    { text: "48 65 6c 6c 6f", ws: true, sep: false, prefix: false, ours: "48656c6c6f", from: "48656c6c6f", un: "Error: Non-hexadecimal digit found" },
    { text: "48 65 6c 6c 6f", ws: false, sep: false, prefix: false, ours: "Invalid hex character ' ' at position 2", from: "48656c6c6f", un: "Error: Non-hexadecimal digit found" },
    { text: "48\t65", ws: true, sep: false, prefix: false, ours: "4865", from: "4865", un: "Error: Odd-length string" },
    { text: "48\n65", ws: true, sep: false, prefix: false, ours: "4865", from: "4865", un: "Error: Odd-length string" },
    { text: "48\r\n65", ws: true, sep: false, prefix: false, ours: "4865", from: "4865", un: "Error: Non-hexadecimal digit found" },
    { text: "48\f65", ws: true, sep: false, prefix: false, ours: "4865", from: "4865", un: "Error: Odd-length string" },
    { text: "48\v65", ws: true, sep: false, prefix: false, ours: "4865", from: "4865", un: "Error: Odd-length string" },
    { text: "4 865", ws: true, sep: false, prefix: false, ours: "4865", from: "ValueError: non-hexadecimal number found in fromhex() arg at position 1", un: "Error: Odd-length string" },
    { text: "4\t865", ws: true, sep: false, prefix: false, ours: "4865", from: "ValueError: non-hexadecimal number found in fromhex() arg at position 1", un: "Error: Odd-length string" },
    { text: "486 5", ws: true, sep: false, prefix: false, ours: "4865", from: "ValueError: non-hexadecimal number found in fromhex() arg at position 3", un: "Error: Odd-length string" },
    { text: "48:65:6c:6c:6f", ws: false, sep: true, prefix: false, ours: "48656c6c6f", from: "ValueError: non-hexadecimal number found in fromhex() arg at position 2", un: "Error: Non-hexadecimal digit found" },
    { text: "48:65", ws: true, sep: false, prefix: false, ours: "Invalid hex character ':' at position 2", from: "ValueError: non-hexadecimal number found in fromhex() arg at position 2", un: "Error: Odd-length string" },
    { text: "de-ad-BE-EF", ws: false, sep: true, prefix: false, ours: "deadbeef", from: "ValueError: non-hexadecimal number found in fromhex() arg at position 2", un: "Error: Odd-length string" },
    { text: "4:865", ws: false, sep: true, prefix: false, ours: "4865", from: "ValueError: non-hexadecimal number found in fromhex() arg at position 1", un: "Error: Odd-length string" },
    { text: "0x48656c6c6f", ws: false, sep: false, prefix: true, ours: "48656c6c6f", from: "ValueError: non-hexadecimal number found in fromhex() arg at position 1", un: "Error: Non-hexadecimal digit found" },
    { text: "0X4865", ws: false, sep: false, prefix: true, ours: "4865", from: "ValueError: non-hexadecimal number found in fromhex() arg at position 1", un: "Error: Non-hexadecimal digit found" },
    { text: "0x48", ws: false, sep: false, prefix: false, ours: "Invalid hex character 'x' at position 1", from: "ValueError: non-hexadecimal number found in fromhex() arg at position 1", un: "Error: Non-hexadecimal digit found" },
    { text: "480x65", ws: false, sep: false, prefix: true, ours: "Invalid hex character 'x' at position 3", from: "ValueError: non-hexadecimal number found in fromhex() arg at position 3", un: "Error: Non-hexadecimal digit found" },
    { text: "0x48 0x65", ws: true, sep: false, prefix: true, ours: "4865", from: "ValueError: non-hexadecimal number found in fromhex() arg at position 1", un: "Error: Odd-length string" },
    { text: "0x48:0x65", ws: false, sep: true, prefix: true, ours: "4865", from: "ValueError: non-hexadecimal number found in fromhex() arg at position 1", un: "Error: Odd-length string" },
    { text: "0x", ws: false, sep: false, prefix: true, ours: "", from: "ValueError: non-hexadecimal number found in fromhex() arg at position 1", un: "Error: Non-hexadecimal digit found" },
    { text: "0x0", ws: false, sep: false, prefix: true, ours: "Invalid hex length (must be even)", from: "ValueError: non-hexadecimal number found in fromhex() arg at position 1", un: "Error: Odd-length string" },
    { text: "486", ws: false, sep: false, prefix: false, ours: "Invalid hex length (must be even)", from: "ValueError: fromhex() arg must contain an even number of hexadecimal digits", un: "Error: Odd-length string" },
    { text: "48g5", ws: false, sep: false, prefix: false, ours: "Invalid hex character 'g' at position 2", from: "ValueError: non-hexadecimal number found in fromhex() arg at position 2", un: "Error: Non-hexadecimal digit found" },
    { text: "48 65 zz", ws: true, sep: false, prefix: false, ours: "Invalid hex character 'z' at position 6", from: "ValueError: non-hexadecimal number found in fromhex() arg at position 6", un: "Error: Non-hexadecimal digit found" },
    { text: "48\u00a065", ws: true, sep: false, prefix: false, ours: "4865", from: "ValueError: non-hexadecimal number found in fromhex() arg at position 2", un: "ValueError: string argument should contain only ASCII characters" },
    { text: "48\u00a065", ws: false, sep: false, prefix: false, ours: "Invalid hex character '\u00a0' at position 2", from: "ValueError: non-hexadecimal number found in fromhex() arg at position 2", un: "ValueError: string argument should contain only ASCII characters" },
    { text: "€48", ws: false, sep: false, prefix: false, ours: "Invalid hex character '€' at position 0", from: "ValueError: non-hexadecimal number found in fromhex() arg at position 0", un: "ValueError: string argument should contain only ASCII characters" },
    { text: "gg", ws: false, sep: false, prefix: false, ours: "Invalid hex character 'g' at position 0", from: "ValueError: non-hexadecimal number found in fromhex() arg at position 0", un: "Error: Non-hexadecimal digit found" },
    { text: "0x48:65 6c-6c:6f", ws: true, sep: true, prefix: true, ours: "48656c6c6f", from: "ValueError: non-hexadecimal number found in fromhex() arg at position 1", un: "Error: Non-hexadecimal digit found" },
  ];
  const texts = [...corpus.flatMap((row) => [row.lower, row.upper]), ...literals.map((row) => row.text)];
  const py = pythonHexDecode(texts);
  const shown = (row: PyHexDec) => (row.ok ? row.hex : row.err);

  corpus.forEach((row, index) => {
    const lower = py[index * 2];
    const upper = py[index * 2 + 1];
    assert.equal(read(row.lower, false, false, false), row.hex, row.lower);
    assert.equal(read(row.upper, false, false, false), row.hex, row.upper);
    assert.equal(lower.fromhex.hex, row.hex);
    assert.equal(lower.unhex.hex, row.hex);
    assert.equal(upper.fromhex.hex, row.hex);
    assert.equal(upper.unhex.hex, row.hex);
  });
  literals.forEach((row, index) => {
    const got = py[corpus.length * 2 + index];
    assert.equal(read(row.text, row.ws, row.sep, row.prefix), row.ours, row.text);
    assert.equal(shown(got.fromhex), row.from, `${row.text} fromhex`);
    assert.equal(shown(got.unhex), row.un, `${row.text} unhexlify`);
  });
  assert.equal(read("48656C6C6F", false, false, false), "48656c6c6f");
  assert.equal(read("", true, true, true), "");
});

interface PyB32 {
  std: string;
  hexalp: string;
  crock: string;
  crockPad: string;
  z: string;
}

/** b32encode plus a 5-bit grouping on the Crockford and z-base-32 alphabets. */
function pythonBase32(hexes: string[]): PyB32[] {
  const result = spawnSync("python3", ["-c", `
import base64, json, sys
RFC = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
CROCK = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"
ZBASE = "ybndrfg8ejkmcpqxot1uwisza345h769"
def groups(data, alphabet, pad):
    bits = nbits = 0
    out = []
    for b in data:
        bits = (bits << 8) | b
        nbits += 8
        while nbits >= 5:
            nbits -= 5
            out.append(alphabet[(bits >> nbits) & 31])
    if nbits:
        out.append(alphabet[(bits << (5 - nbits)) & 31])
    if pad:
        while len(out) % 8:
            out.append("=")
    return "".join(out)
out = []
for text in json.loads(sys.stdin.read()):
    data = bytes.fromhex(text)
    out.append({
        "std": base64.b32encode(data).decode(),
        "hexalp": base64.b32hexencode(data).decode(),
        "crock": groups(data, CROCK, False),
        "crockPad": groups(data, CROCK, True),
        "z": groups(data, ZBASE, False),
    })
print(json.dumps(out))
`], {
    input: JSON.stringify(hexes),
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Error(result.stderr || `python3 exited ${result.status}`);
  }
  return JSON.parse(result.stdout) as PyB32[];
}

/**
 * RFC 4648 with required or optional padding matches b32encode.
 * Padding none strips the trailing equals signs. Crockford and
 * z-base-32 match a 5-bit grouping. z-base-32 never writes a pad.
 * b32hexencode uses the 0-9A-V alphabet.
 */
test("base32 encode matches Python b32encode", async (t) => {
  const encoding = await loadDomain("encoding", "encoding.js");
  if (!encoding) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const encode = encoding.mod.base32_encode as (
    bytes: Uint8Array,
    alphabet: string,
    padding: string,
    letter?: string | null,
  ) => string;
  const call = (bytes: Uint8Array, alphabet: string, padding: string, letter?: string | null) => {
    try {
      return encode(bytes, alphabet, padding, letter);
    } catch (err) {
      return err instanceof Error ? err.message : String(err);
    }
  };
  const inputs: Uint8Array[] = [
    ...["", "f", "fo", "foo", "foob", "fooba", "foobar", "Hello, World!", "ёжик", "🎉", "a\0b", "ada@example.com:2026"].map((text) => Buffer.from(text)),
    Uint8Array.of(0x00),
    Uint8Array.of(0xff),
    Uint8Array.from({ length: 256 }, (_, i) => i),
  ];
  const py = pythonBase32(inputs.map((bytes) => Buffer.from(bytes).toString("hex")));

  inputs.forEach((bytes, index) => {
    const row = py[index];
    const bare = row.std.replace(/=+$/, "");
    assert.equal(call(bytes, "rfc4648", "required", null), row.std, row.std.slice(0, 16));
    assert.equal(call(bytes, "rfc4648", "optional", null), row.std);
    assert.equal(call(bytes, "rfc4648", "none", null), bare);
    assert.equal(call(bytes, "rfc4648", "required", "upper"), row.std);
    assert.equal(call(bytes, "rfc4648", "required", "lower"), row.std.toLowerCase());
    assert.equal(call(bytes, "crockford", "none", null), row.crock);
    assert.equal(call(bytes, "crockford", "required", null), row.crockPad);
    assert.equal(call(bytes, "crockford", "optional", null), row.crockPad);
    assert.equal(call(bytes, "zbase32", "required", null), row.z);
    assert.equal(call(bytes, "zbase32", "optional", null), row.z);
    assert.equal(call(bytes, "zbase32", "none", null), row.z);
    assert.equal(call(bytes, "zbase32", "required", "upper"), row.z.toUpperCase());
    assert.equal(call(bytes, "zbase32", "required", "lower"), row.z);
    if (bytes.length === 0) assert.equal(row.hexalp, "");
    else assert.notEqual(row.hexalp, row.std);
    if (row.crock.length % 8 === 0) assert.equal(row.crock, row.crockPad);
    else assert.notEqual(row.crock, row.crockPad);
  });

  assert.equal(call(Buffer.from("f"), "rfc4648", "required", null), "MY======");
  assert.equal(call(Buffer.from("fo"), "rfc4648", "required", null), "MZXQ====");
  assert.equal(call(Buffer.from("foo"), "rfc4648", "required", null), "MZXW6===");
  assert.equal(call(Buffer.from("foob"), "rfc4648", "required", null), "MZXW6YQ=");
  assert.equal(call(Buffer.from("fooba"), "rfc4648", "required", null), "MZXW6YTB");
  assert.equal(call(Buffer.from("foobar"), "rfc4648", "required", null), "MZXW6YTBOI======");
  assert.equal(call(Buffer.from("f"), "rfc4648", "none", null), "MY");
  assert.equal(call(Buffer.from("f"), "rfc4648", "required", "lower"), "my======");
  assert.equal(call(Buffer.from("ada@example.com:2026"), "rfc4648", "required", null), "MFSGCQDFPBQW24DMMUXGG33NHIZDAMRW");
  assert.equal(call(Buffer.from("f"), "crockford", "none", null), "CR");
  assert.equal(call(Buffer.from("f"), "crockford", "required", null), "CR======");
  assert.equal(call(Buffer.from("foobar"), "crockford", "none", null), "CSQPYRK1E8");
  assert.equal(call(Buffer.from("f"), "zbase32", "required", null), "ca");
  assert.equal(call(Buffer.from("foobar"), "zbase32", "required", null), "c3zs6aubqe");
  assert.equal(py.find((row) => row.std === "MY======")?.hexalp, "CO======");
  assert.equal(call(Buffer.from("a"), "url", "required", null), "Invalid alphabet");
  assert.equal(call(Buffer.from("a"), "rfc4648", "pad", null), "Invalid padding mode");
  assert.equal(call(Buffer.from("f"), "rfc4648", "required", "mixed"), "MY======");
  assert.equal(call(new Uint8Array(), "rfc4648", "required", null), "");
  assert.equal(call(new Uint8Array(), "zbase32", "required", null), "");
});

interface PyB32DecRow {
  std: string;
  strict: string;
  foldLower: string;
  strictLower: string;
  bareStrict: string;
  crock: string;
  z: string;
}

interface PyB32DecLit {
  strict: string;
  fold: string;
  map: string;
}

/** b32decode of padded text, plus Crockford and z-base-32 spellings of the same bytes. */
function pythonBase32Decode(hexes: string[], texts: string[]): { rows: PyB32DecRow[]; literals: PyB32DecLit[] } {
  const result = spawnSync("python3", ["-c", `
import base64, json, sys
CROCK = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"
ZBASE = "ybndrfg8ejkmcpqxot1uwisza345h769"
def groups(data, alphabet, pad):
    bits = nbits = 0
    out = []
    for b in data:
        bits = (bits << 8) | b
        nbits += 8
        while nbits >= 5:
            nbits -= 5
            out.append(alphabet[(bits >> nbits) & 31])
    if nbits:
        out.append(alphabet[(bits << (5 - nbits)) & 31])
    if pad:
        while len(out) % 8:
            out.append("=")
    return "".join(out)
def show(text, **kw):
    try:
        return base64.b32decode(text, **kw).hex()
    except Exception as e:
        return type(e).__name__ + ": " + str(e)
payload = json.loads(sys.stdin.read())
rows = []
for text in payload["hexes"]:
    data = bytes.fromhex(text)
    std = base64.b32encode(data).decode()
    lower = std.lower()
    bare = std.rstrip("=")
    rows.append({
        "std": std,
        "strict": show(std),
        "foldLower": show(lower, casefold=True),
        "strictLower": show(lower),
        "bareStrict": show(bare),
        "crock": groups(data, CROCK, False),
        "z": groups(data, ZBASE, False),
    })
literals = []
for text in payload["texts"]:
    literals.append({
        "strict": show(text),
        "fold": show(text, casefold=True),
        "map": show(text, casefold=True, map01=b"L"),
    })
print(json.dumps({"rows": rows, "literals": literals}))
`], {
    input: JSON.stringify({ hexes, texts }),
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Error(result.stderr || `python3 exited ${result.status}`);
  }
  return JSON.parse(result.stdout) as { rows: PyB32DecRow[]; literals: PyB32DecLit[] };
}

/**
 * Padded RFC 4648 text matches b32decode. Case is folded here and
 * rejected by b32decode unless casefold is set. A missing pad is
 * accepted in optional and none. Crockford reads I and L as 1 and
 * O as 0, and a hyphen is not whitespace. z-base-32 ignores padding
 * mode required. map01 accepts 0 and 1 in the RFC alphabet.
 */
test("base32 decode matches Python b32decode", async (t) => {
  const encoding = await loadDomain("encoding", "encoding.js");
  if (!encoding) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const decode = encoding.mod.base32_decode as (
    input: string,
    alphabet: string,
    padding: string,
    allowWhitespace: boolean,
  ) => Uint8Array;
  const read = (text: string, alphabet: string, padding: string, ws: boolean) => {
    try {
      return Buffer.from(decode(text, alphabet, padding, ws)).toString("hex");
    } catch (err) {
      return err instanceof Error ? err.message : String(err);
    }
  };
  const inputs: Uint8Array[] = [
    ...["", "f", "fo", "foo", "foob", "fooba", "foobar", "Hello, World!", "ёжик", "🎉", "a\0b", "ada@example.com:2026"].map((text) => Buffer.from(text)),
    Uint8Array.of(0x00),
    Uint8Array.of(0xff),
    Uint8Array.from({ length: 256 }, (_, i) => i),
  ];
  const literals: { text: string; alphabet: string; padding: string; ws: boolean; ours: string; fold: string; map: string }[] = [
    { text: "my======", alphabet: "rfc4648", padding: "required", ws: false, ours: "66", fold: "66", map: "66" },
    { text: "MY", alphabet: "rfc4648", padding: "optional", ws: false, ours: "66", fold: "Error: Incorrect padding", map: "Error: Incorrect padding" },
    { text: "MY", alphabet: "rfc4648", padding: "none", ws: false, ours: "66", fold: "Error: Incorrect padding", map: "Error: Incorrect padding" },
    { text: "MY", alphabet: "rfc4648", padding: "required", ws: false, ours: "Base32 decode error: invalid length at 0", fold: "Error: Incorrect padding", map: "Error: Incorrect padding" },
    { text: "MY======", alphabet: "rfc4648", padding: "none", ws: false, ours: "Padding '=' is not allowed", fold: "66", map: "66" },
    { text: "M", alphabet: "rfc4648", padding: "optional", ws: false, ours: "Base32 decode error: invalid length at 0", fold: "Error: Incorrect padding", map: "Error: Incorrect padding" },
    { text: "MY=A====", alphabet: "rfc4648", padding: "required", ws: false, ours: "Base32 decode error: invalid symbol at 2", fold: "Error: Non-base32 digit found", map: "Error: Non-base32 digit found" },
    { text: "MY=====", alphabet: "rfc4648", padding: "required", ws: false, ours: "Base32 decode error: invalid length at 0", fold: "Error: Incorrect padding", map: "Error: Incorrect padding" },
    { text: "MY=======", alphabet: "rfc4648", padding: "required", ws: false, ours: "Base32 decode error: invalid length at 8", fold: "Error: Incorrect padding", map: "Error: Incorrect padding" },
    { text: "M Y======", alphabet: "rfc4648", padding: "required", ws: true, ours: "66", fold: "Error: Incorrect padding", map: "Error: Incorrect padding" },
    { text: "M Y======", alphabet: "rfc4648", padding: "required", ws: false, ours: "Whitespace not allowed", fold: "Error: Incorrect padding", map: "Error: Incorrect padding" },
    { text: "MY======\u00a0", alphabet: "rfc4648", padding: "required", ws: true, ours: "66", fold: "ValueError: string argument should contain only ASCII characters", map: "ValueError: string argument should contain only ASCII characters" },
    { text: "MY======\u00a0", alphabet: "rfc4648", padding: "required", ws: false, ours: "Whitespace not allowed", fold: "ValueError: string argument should contain only ASCII characters", map: "ValueError: string argument should contain only ASCII characters" },
    { text: "€MY", alphabet: "rfc4648", padding: "optional", ws: false, ours: "Invalid Base32 character '€' at position 0", fold: "ValueError: string argument should contain only ASCII characters", map: "ValueError: string argument should contain only ASCII characters" },
    { text: "M0======", alphabet: "rfc4648", padding: "required", ws: false, ours: "Invalid Base32 character '0' at position 1", fold: "Error: Non-base32 digit found", map: "63" },
    { text: "M1======", alphabet: "rfc4648", padding: "required", ws: false, ours: "Invalid Base32 character '1' at position 1", fold: "Error: Non-base32 digit found", map: "62" },
    { text: "CR", alphabet: "crockford", padding: "none", ws: false, ours: "66", fold: "Error: Incorrect padding", map: "Error: Incorrect padding" },
    { text: "CR======", alphabet: "crockford", padding: "required", ws: false, ours: "66", fold: "14", map: "14" },
    { text: "CR======", alphabet: "rfc4648", padding: "required", ws: false, ours: "Base32 decode error: non-zero trailing bits at 1", fold: "14", map: "14" },
    { text: "CSQPYRK1E8", alphabet: "crockford", padding: "none", ws: false, ours: "666f6f626172", fold: "Error: Incorrect padding", map: "Error: Incorrect padding" },
    { text: "CSQPYRKIE8", alphabet: "crockford", padding: "none", ws: false, ours: "666f6f626172", fold: "Error: Incorrect padding", map: "Error: Incorrect padding" },
    { text: "CSQPYRKLE8", alphabet: "crockford", padding: "none", ws: false, ours: "666f6f626172", fold: "Error: Incorrect padding", map: "Error: Incorrect padding" },
    { text: "CSQP-YRK1E8", alphabet: "crockford", padding: "none", ws: false, ours: "666f6f626172", fold: "Error: Incorrect padding", map: "Error: Incorrect padding" },
    { text: "U", alphabet: "crockford", padding: "none", ws: false, ours: "Invalid Base32 character 'U' at position 0", fold: "Error: Incorrect padding", map: "Error: Incorrect padding" },
    { text: "ca", alphabet: "zbase32", padding: "none", ws: false, ours: "66", fold: "Error: Incorrect padding", map: "Error: Incorrect padding" },
    { text: "CA", alphabet: "zbase32", padding: "none", ws: false, ours: "66", fold: "Error: Incorrect padding", map: "Error: Incorrect padding" },
    { text: "ca", alphabet: "rfc4648", padding: "optional", ws: false, ours: "10", fold: "Error: Incorrect padding", map: "Error: Incorrect padding" },
    { text: "ca====", alphabet: "zbase32", padding: "required", ws: false, ours: "66", fold: "Error: Incorrect padding", map: "Error: Incorrect padding" },
    { text: "ca====", alphabet: "zbase32", padding: "none", ws: false, ours: "Padding '=' is not allowed", fold: "Error: Incorrect padding", map: "Error: Incorrect padding" },
    { text: "====", alphabet: "rfc4648", padding: "required", ws: false, ours: "Base32 decode error: invalid length at 0", fold: "Error: Incorrect padding", map: "Error: Incorrect padding" },
    { text: "c3zs6aubqe", alphabet: "zbase32", padding: "required", ws: false, ours: "666f6f626172", fold: "Error: Incorrect padding", map: "Error: Incorrect padding" },
  ];
  const py = pythonBase32Decode(
    inputs.map((bytes) => Buffer.from(bytes).toString("hex")),
    literals.map((row) => row.text),
  );

  inputs.forEach((bytes, index) => {
    const row = py.rows[index];
    const hex = Buffer.from(bytes).toString("hex");
    const bare = row.std.replace(/=+$/, "");
    assert.equal(read(row.std, "rfc4648", "required", false), hex, row.std.slice(0, 16));
    assert.equal(read(row.std, "rfc4648", "optional", false), hex);
    assert.equal(row.strict, hex);
    assert.equal(read(row.std.toLowerCase(), "rfc4648", "required", false), hex);
    assert.equal(row.foldLower, hex);
    const hasLetter = [...row.std].some((ch) => ch >= "A" && ch <= "Z");
    assert.equal(row.strictLower, hasLetter ? "Error: Non-base32 digit found" : hex);
    assert.equal(read(bare, "rfc4648", "optional", false), hex);
    assert.equal(read(bare, "rfc4648", "none", false), hex);
    assert.equal(row.bareStrict, hex === "" || bare === row.std ? hex : "Error: Incorrect padding");
    if (row.std.includes("=")) assert.equal(read(row.std, "rfc4648", "none", false), "Padding '=' is not allowed");
    assert.equal(read(row.crock, "crockford", "none", false), hex);
    assert.equal(read(row.z, "zbase32", "none", false), hex);
    assert.equal(read(row.z, "zbase32", "required", false), hex);
  });

  literals.forEach((row, index) => {
    const got = py.literals[index];
    assert.equal(read(row.text, row.alphabet, row.padding, row.ws), row.ours, row.text);
    assert.equal(got.fold, row.fold, `${row.text} fold`);
    assert.equal(got.map, row.map, `${row.text} map01`);
    if (row.text === row.text.toUpperCase() && /^[A-Z2-7=]+$/.test(row.text)) {
      assert.equal(got.strict, row.fold, `${row.text} strict`);
    }
  });

  assert.equal(read("MY======", "nope", "required", false), "Invalid alphabet");
  assert.equal(read("MY======", "rfc4648", "PAD", false), "Invalid padding mode");
  assert.equal(read("", "rfc4648", "required", true), "");
  assert.equal(read("M Y======", "rfc4648", "required", true), "66");
});

interface PyB58 {
  bitcoin: string;
  flickr: string;
  ripple: string;
  check: string;
}

/** Base58 by repeated division by 58. The check field appends a double-SHA256 checksum. */
function pythonBase58(hexes: string[]): PyB58[] {
  const result = spawnSync("python3", ["-c", `
import hashlib, json, sys
ALPH = {
    "bitcoin": "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz",
    "flickr": "123456789abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ",
    "ripple": "rpshnaf39wBUDNEGHJKLM4PQRST7VWXYZ2bcdeCg65jkm8oFqi1tuvAxyz",
}
def b58(data, alphabet):
    n = int.from_bytes(data, "big")
    chars = []
    while n:
        n, r = divmod(n, 58)
        chars.append(alphabet[r])
    pad = 0
    for byte in data:
        if byte == 0:
            pad += 1
        else:
            break
    return alphabet[0] * pad + "".join(reversed(chars))
out = []
for text in json.loads(sys.stdin.read()):
    data = bytes.fromhex(text)
    digest = hashlib.sha256(hashlib.sha256(data).digest()).digest()[:4]
    out.append({
        "bitcoin": b58(data, ALPH["bitcoin"]),
        "flickr": b58(data, ALPH["flickr"]),
        "ripple": b58(data, ALPH["ripple"]),
        "check": b58(data + digest, ALPH["bitcoin"]),
    })
print(json.dumps(out))
`], {
    input: JSON.stringify(hexes),
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Error(result.stderr || `python3 exited ${result.status}`);
  }
  return JSON.parse(result.stdout) as PyB58[];
}

/**
 * Bitcoin, Flickr, and Ripple spellings match a divmod scan.
 * A leading zero byte repeats the first alphabet character.
 * Base58Check appends a 4-byte double SHA-256 and is a different string.
 */
test("base58 encode matches a Python divmod scan", async (t) => {
  const encoding = await loadDomain("encoding", "encoding.js");
  if (!encoding) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const encode = encoding.mod.base58_encode as (bytes: Uint8Array, alphabet: string) => string;
  const call = (bytes: Uint8Array, alphabet: string) => {
    try {
      return encode(bytes, alphabet);
    } catch (err) {
      return err instanceof Error ? err.message : String(err);
    }
  };
  const inputs: Uint8Array[] = [
    ...["", "Hello", "Hello, World!", "ёжик", "🎉", "a\0b"].map((text) => Buffer.from(text)),
    Uint8Array.of(0x00),
    Uint8Array.of(0x00, 0x00),
    Uint8Array.of(0x00, 0x01),
    Uint8Array.of(0xff),
    Uint8Array.from({ length: 32 }, (_, i) => i),
    Uint8Array.from({ length: 256 }, (_, i) => i),
  ];
  const py = pythonBase58(inputs.map((bytes) => Buffer.from(bytes).toString("hex")));

  inputs.forEach((bytes, index) => {
    const row = py[index];
    assert.equal(call(bytes, "bitcoin"), row.bitcoin, row.bitcoin.slice(0, 16));
    assert.equal(call(bytes, "flickr"), row.flickr);
    assert.equal(call(bytes, "ripple"), row.ripple);
    assert.notEqual(row.check, row.bitcoin);
  });

  assert.equal(call(new Uint8Array(), "bitcoin"), "");
  assert.equal(call(Uint8Array.of(0x00), "bitcoin"), "1");
  assert.equal(call(Uint8Array.of(0x00, 0x00), "bitcoin"), "11");
  assert.equal(call(Uint8Array.of(0x00), "flickr"), "1");
  assert.equal(call(Uint8Array.of(0x00), "ripple"), "r");
  assert.equal(call(Uint8Array.of(0x00, 0x00), "ripple"), "rr");
  assert.equal(call(Buffer.from("Hello"), "bitcoin"), "9Ajdvzr");
  assert.equal(call(Buffer.from("Hello"), "flickr"), "9aJCVZR");
  assert.equal(call(Buffer.from("Hello"), "ripple"), "9wjdvzi");
  assert.equal(py.find((row) => row.bitcoin === "9Ajdvzr")?.check, "vSxRbq6XzDhP");
  assert.equal(py.find((row) => row.bitcoin === "")?.check, "3QJmnh");
  assert.equal(call(Buffer.from("a"), "nope"), "Invalid alphabet");
});

interface PyB58Dec {
  bitcoin: string;
  flickr: string;
  ripple: string;
}

/** Spellings from the divmod encoder, and a decode of arbitrary text on each alphabet. */
function pythonBase58RoundTrip(hexes: string[], texts: string[]): { rows: PyB58Dec[]; literals: PyB58Dec[] } {
  const result = spawnSync("python3", ["-c", `
import json, sys
ALPH = {
    "bitcoin": "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz",
    "flickr": "123456789abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ",
    "ripple": "rpshnaf39wBUDNEGHJKLM4PQRST7VWXYZ2bcdeCg65jkm8oFqi1tuvAxyz",
}
def b58(data, alphabet):
    n = int.from_bytes(data, "big")
    chars = []
    while n:
        n, r = divmod(n, 58)
        chars.append(alphabet[r])
    pad = 0
    for byte in data:
        if byte == 0:
            pad += 1
        else:
            break
    return alphabet[0] * pad + "".join(reversed(chars))
def b58dec(text, alphabet):
    try:
        n = 0
        for ch in text:
            n = n * 58 + alphabet.index(ch)
        raw = b"" if n == 0 else n.to_bytes((n.bit_length() + 7) // 8, "big")
        pad = 0
        for ch in text:
            if ch == alphabet[0]:
                pad += 1
            else:
                break
        return (b"\\x00" * pad + raw).hex()
    except Exception as e:
        return type(e).__name__ + ": " + str(e)
payload = json.loads(sys.stdin.read())
rows = []
for text in payload["hexes"]:
    data = bytes.fromhex(text)
    rows.append({name: b58(data, alphabet) for name, alphabet in ALPH.items()})
literals = []
for text in payload["texts"]:
    literals.append({name: b58dec(text, alphabet) for name, alphabet in ALPH.items()})
print(json.dumps({"rows": rows, "literals": literals}))
`], {
    input: JSON.stringify({ hexes, texts }),
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Error(result.stderr || `python3 exited ${result.status}`);
  }
  return JSON.parse(result.stdout) as { rows: PyB58Dec[]; literals: PyB58Dec[] };
}

/**
 * A divmod spelling decodes back to the same bytes on its own alphabet.
 * The checksum bytes stay in the result. Bitcoin text read as Flickr or
 * Ripple is a different integer. 0, O, I, and l are not symbols.
 */
test("base58 decode matches a Python divmod scan", async (t) => {
  const encoding = await loadDomain("encoding", "encoding.js");
  if (!encoding) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const decode = encoding.mod.base58_decode as (
    input: string,
    alphabet: string,
    allowWhitespace: boolean,
  ) => Uint8Array;
  const read = (text: string, alphabet: string, ws: boolean) => {
    try {
      return Buffer.from(decode(text, alphabet, ws)).toString("hex");
    } catch (err) {
      return err instanceof Error ? err.message : String(err);
    }
  };
  const inputs: Uint8Array[] = [
    ...["", "Hello", "Hello, World!", "ёжик", "🎉", "a\0b"].map((text) => Buffer.from(text)),
    Uint8Array.of(0x00),
    Uint8Array.of(0x00, 0x00),
    Uint8Array.of(0x00, 0x01),
    Uint8Array.of(0xff),
    Uint8Array.from({ length: 32 }, (_, i) => i),
  ];
  const literals: { text: string; alphabet: string; ws: boolean; ours: string; bitcoin: string }[] = [
    { text: "9Ajdvzr", alphabet: "flickr", ws: false, ours: "4c26ffbae7", bitcoin: "48656c6c6f" },
    { text: "9Ajdvzr", alphabet: "ripple", ws: false, ours: "4f45e8d95e", bitcoin: "48656c6c6f" },
    { text: "1", alphabet: "ripple", ws: false, ours: "32", bitcoin: "00" },
    { text: "9 Ajdvzr", alphabet: "bitcoin", ws: true, ours: "48656c6c6f", bitcoin: "ValueError: substring not found" },
    { text: "9 Ajdvzr", alphabet: "bitcoin", ws: false, ours: "Whitespace not allowed", bitcoin: "ValueError: substring not found" },
    { text: "9Ajdvzr\n", alphabet: "bitcoin", ws: true, ours: "48656c6c6f", bitcoin: "ValueError: substring not found" },
    { text: "0", alphabet: "bitcoin", ws: false, ours: "Invalid Base58 character '0' at position 0", bitcoin: "ValueError: substring not found" },
    { text: "O", alphabet: "bitcoin", ws: false, ours: "Invalid Base58 character 'O' at position 0", bitcoin: "ValueError: substring not found" },
    { text: "I", alphabet: "bitcoin", ws: false, ours: "Invalid Base58 character 'I' at position 0", bitcoin: "ValueError: substring not found" },
    { text: "l", alphabet: "bitcoin", ws: false, ours: "Invalid Base58 character 'l' at position 0", bitcoin: "ValueError: substring not found" },
    { text: "9Ajdvzr!", alphabet: "bitcoin", ws: false, ours: "Invalid Base58 character '!' at position 7", bitcoin: "ValueError: substring not found" },
    { text: "9A jdvzr!", alphabet: "bitcoin", ws: true, ours: "Invalid Base58 character '!' at position 8", bitcoin: "ValueError: substring not found" },
    { text: "9Ajdvzr\u00a0", alphabet: "bitcoin", ws: true, ours: "48656c6c6f", bitcoin: "ValueError: substring not found" },
    { text: "9Ajdvzr\u00a0", alphabet: "bitcoin", ws: false, ours: "Whitespace not allowed", bitcoin: "ValueError: substring not found" },
    { text: "€9", alphabet: "bitcoin", ws: false, ours: "Invalid Base58 character '€' at position 0", bitcoin: "ValueError: substring not found" },
    { text: "3QJmnh", alphabet: "bitcoin", ws: false, ours: "5df6e0e2", bitcoin: "5df6e0e2" },
    { text: "vSxRbq6XzDhP", alphabet: "bitcoin", ws: false, ours: "48656c6c6f70bc18be", bitcoin: "48656c6c6f70bc18be" },
  ];
  const py = pythonBase58RoundTrip(
    inputs.map((bytes) => Buffer.from(bytes).toString("hex")),
    literals.map((row) => row.text),
  );

  inputs.forEach((bytes, index) => {
    const row = py.rows[index];
    const hex = Buffer.from(bytes).toString("hex");
    assert.equal(read(row.bitcoin, "bitcoin", false), hex, row.bitcoin.slice(0, 16));
    assert.equal(read(row.flickr, "flickr", false), hex);
    assert.equal(read(row.ripple, "ripple", false), hex);
  });
  literals.forEach((row, index) => {
    const got = py.literals[index];
    assert.equal(read(row.text, row.alphabet, row.ws), row.ours, `${row.alphabet} ${row.text}`);
    assert.equal(got.bitcoin, row.bitcoin, row.text);
    if (row.alphabet !== "bitcoin") assert.notEqual(row.ours, row.bitcoin);
  });
  assert.equal(read("9Ajdvzr", "nope", false), "Invalid alphabet");
  assert.equal(read("", "bitcoin", true), "");
  assert.equal(read("1", "bitcoin", false), "00");
  assert.equal(read("11", "bitcoin", false), "0000");
  assert.equal(read("r", "ripple", false), "00");
  assert.equal(read("9 Ajdvzr", "bitcoin", true), "48656c6c6f");
  assert.notEqual(read("vSxRbq6XzDhP", "bitcoin", false), "48656c6c6f");
});

interface PyIp {
  ok: boolean;
  err: string;
  ip: string;
  prefix: number;
  netmask: string;
  wildcard: string;
  network: string;
  broadcast: string;
  hostMin: string;
  hostMax: string;
  total: string;
  usable: string;
  exploded: string;
  networkExploded: string;
  priv: boolean;
  loop: boolean;
  link: boolean;
  multi: boolean;
  reserved: boolean;
  global: boolean;
  strictErr: string;
}

/** ipaddress with strict=False. Host ends are arithmetic, not a full hosts() list. */
function pythonIp(v4: string[], v6: string[]): { v4: PyIp[]; v6: PyIp[] } {
  const result = spawnSync("python3", ["-c", `
import ipaddress, json, sys
def ends(net):
    if net.version == 6:
        return str(net.network_address), str(net.broadcast_address), str(net.num_addresses)
    if net.prefixlen == 32:
        return str(net.network_address), str(net.network_address), "1"
    if net.prefixlen == 31:
        return str(net.network_address), str(net.broadcast_address), "2"
    return str(net.network_address + 1), str(net.broadcast_address - 1), str(net.num_addresses - 2)
def parse4(text):
    raw = text.strip()
    try:
        if " " in raw and "/" not in raw:
            ip, mask = raw.split()
            addr = ipaddress.IPv4Address(ip)
            net = ipaddress.IPv4Network((ip, mask), strict=False)
        elif "/" in raw:
            ip = raw.split("/", 1)[0]
            addr = ipaddress.IPv4Address(ip.strip())
            net = ipaddress.ip_network(raw.replace(" ", ""), strict=False)
        else:
            addr = ipaddress.IPv4Address(raw)
            net = ipaddress.ip_network(raw + "/32", strict=False)
        host_min, host_max, usable = ends(net)
        strict = ""
        try:
            ipaddress.ip_network(f"{addr}/{net.prefixlen}", strict=True)
        except Exception as e:
            strict = type(e).__name__ + ": " + str(e)
        return {"ok": True, "err": "", "ip": str(addr), "prefix": net.prefixlen, "netmask": str(net.netmask), "wildcard": str(net.hostmask), "network": str(net.network_address), "broadcast": str(net.broadcast_address), "hostMin": host_min, "hostMax": host_max, "total": str(net.num_addresses), "usable": usable, "exploded": "", "networkExploded": "", "priv": addr.is_private, "loop": addr.is_loopback, "link": addr.is_link_local, "multi": addr.is_multicast, "reserved": addr.is_reserved, "global": addr.is_global, "strictErr": strict}
    except Exception as e:
        return {"ok": False, "err": type(e).__name__ + ": " + str(e)}
def parse6(text):
    raw = text.strip()
    try:
        if "/" in raw:
            ip = raw.split("/", 1)[0]
            addr = ipaddress.IPv6Address(ip.strip())
            net = ipaddress.ip_network(raw.replace(" ", ""), strict=False)
        else:
            addr = ipaddress.IPv6Address(raw)
            net = ipaddress.ip_network(raw + "/128", strict=False)
        return {"ok": True, "err": "", "ip": str(addr), "prefix": net.prefixlen, "netmask": str(net.netmask), "wildcard": "", "network": str(net.network_address), "broadcast": str(net.broadcast_address), "hostMin": str(net.network_address), "hostMax": str(net.broadcast_address), "total": str(net.num_addresses), "usable": str(net.num_addresses), "exploded": addr.exploded, "networkExploded": net.network_address.exploded, "priv": addr.is_private, "loop": addr.is_loopback, "link": addr.is_link_local, "multi": addr.is_multicast, "reserved": addr.is_reserved, "global": addr.is_global, "strictErr": ""}
    except Exception as e:
        return {"ok": False, "err": type(e).__name__ + ": " + str(e)}
payload = json.loads(sys.stdin.read())
print(json.dumps({"v4": [parse4(s) for s in payload["v4"]], "v6": [parse6(s) for s in payload["v6"]]}))
`], {
    input: JSON.stringify({ v4, v6 }),
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Error(result.stderr || `python3 exited ${result.status}`);
  }
  return JSON.parse(result.stdout) as { v4: PyIp[]; v6: PyIp[] };
}

/**
 * Network, mask, wildcard, broadcast, and host range match
 * ipaddress.IPv4Network(..., strict=False). is_private here is RFC 1918
 * only. IPv6 counts match num_addresses, including 2^128 as a decimal
 * string. The exploded form of an IPv4-mapped address stays in hex.
 */
test("IP calculator matches Python ipaddress", async (t) => {
  const ipcalc = await loadDomain("ipcalc", "ipcalc.js");
  if (!ipcalc) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const calc4 = ipcalc.mod.calc_ipv4 as (input: string) => {
    ip: string; prefix: number; netmask: string; wildcard: string; network: string;
    broadcast: string; host_min: string; host_max: string; total_hosts: number;
    usable_hosts: number; class: string; is_private: boolean; scope: string;
  };
  const calc6 = ipcalc.mod.calc_ipv6 as (input: string) => {
    ip: string; ip_expanded: string; prefix: number; netmask: string; network: string;
    network_expanded: string; first: string; last: string; address_count: string; scope: string;
  };
  const split4 = ipcalc.mod.split_ipv4 as (input: string, prefix: number) => {
    parent: string; count: string; addresses_per_subnet: string; usable_per_subnet: string;
    truncated: boolean; subnets: { cidr: string; first: string; last: string; broadcast: string }[];
  };
  const split6 = ipcalc.mod.split_ipv6 as (input: string, prefix: number) => {
    parent: string; count: string; addresses_per_subnet: string; truncated: boolean;
    subnets: { cidr: string; first: string; last: string }[];
  };
  const fail = (fn: (input: string) => unknown, input: string) => {
    try {
      fn(input);
      return "";
    } catch (err) {
      return err instanceof Error ? err.message : String(err);
    }
  };
  const v4 = [
    "192.168.1.10/24", "10.0.0.1/8", "10.10.10.0/31", "10.10.10.1/32", "1.2.3.4/0",
    "172.16.5.5/12", "100.64.1.1/10", "127.0.0.1/8", "169.254.1.1/16", "192.0.2.1/24",
    "224.0.0.1/4", "240.0.0.1/4", "8.8.8.8/32", "192.168.1.1 255.255.255.0", "10.0.0.1 / 8",
    "192.168.1.1", "0.0.0.0/8",
  ];
  const v6 = [
    "2001:db8:abcd:12::1/64", "::/0", "fe80::1/10", "::1/128",
    "2001:0DB8:0000:0000:0000:0000:0000:0001/128", "ff02::1/16", "fc00::1/7",
    "::ffff:192.0.2.1/96", "2606:4700::1111", "2001:db8::1", " fe80::1 / 64 ",
  ];
  const py = pythonIp(v4, v6);
  v4.forEach((input, index) => {
    const row = py.v4[index];
    const got = calc4(input);
    assert.equal(row.ok, true, row.err);
    assert.equal(got.ip, row.ip, input);
    assert.equal(got.prefix, row.prefix);
    assert.equal(got.netmask, row.netmask);
    assert.equal(got.wildcard, row.wildcard);
    assert.equal(got.network, row.network);
    assert.equal(got.broadcast, row.broadcast);
    assert.equal(got.host_min, row.hostMin);
    assert.equal(got.host_max, row.hostMax);
    assert.equal(String(got.total_hosts), row.total);
    assert.equal(String(got.usable_hosts), row.usable);
  });
  v6.forEach((input, index) => {
    const row = py.v6[index];
    const got = calc6(input);
    assert.equal(row.ok, true, row.err);
    assert.equal(got.ip, row.ip, input);
    assert.equal(got.prefix, row.prefix);
    assert.equal(got.netmask, row.netmask);
    assert.equal(got.network, row.network);
    assert.equal(got.first, row.hostMin);
    assert.equal(got.last, row.broadcast);
    assert.equal(got.address_count, row.total);
    if (!input.includes("ffff:192")) {
      assert.equal(got.ip_expanded, row.exploded, input);
      assert.equal(got.network_expanded, row.networkExploded);
    }
  });

  const slash24 = calc4("192.168.1.10/24");
  assert.equal(slash24.network, "192.168.1.0");
  assert.equal(slash24.broadcast, "192.168.1.255");
  assert.equal(slash24.host_min, "192.168.1.1");
  assert.equal(slash24.host_max, "192.168.1.254");
  assert.equal(slash24.usable_hosts, 254);
  assert.equal(slash24.class, "C");
  assert.equal(slash24.is_private, true);
  assert.equal(slash24.scope, "private");
  assert.equal(py.v4[0].priv, true);
  assert.equal(py.v4[0].strictErr, "ValueError: 192.168.1.10/24 has host bits set");
  assert.equal(calc4("10.10.10.0/31").usable_hosts, 2);
  assert.equal(calc4("10.10.10.1/32").usable_hosts, 1);
  assert.equal(String(calc4("1.2.3.4/0").total_hosts), "4294967296");
  assert.equal(calc4("100.64.1.1/10").scope, "shared");
  assert.equal(calc4("100.64.1.1/10").is_private, false);
  assert.equal(py.v4[v4.indexOf("100.64.1.1/10")].priv, false);
  assert.equal(py.v4[v4.indexOf("100.64.1.1/10")].global, false);
  assert.equal(calc4("127.0.0.1/8").is_private, false);
  assert.equal(calc4("127.0.0.1/8").scope, "loopback");
  assert.equal(py.v4[v4.indexOf("127.0.0.1/8")].priv, true);
  assert.equal(py.v4[v4.indexOf("127.0.0.1/8")].loop, true);
  assert.equal(calc4("169.254.1.1/16").scope, "link-local");
  assert.equal(py.v4[v4.indexOf("169.254.1.1/16")].priv, true);
  assert.equal(calc4("192.0.2.1/24").scope, "documentation");
  assert.equal(py.v4[v4.indexOf("192.0.2.1/24")].priv, true);
  assert.equal(calc4("224.0.0.1/4").class, "D (Multicast)");
  assert.equal(calc4("224.0.0.1/4").scope, "multicast");
  assert.equal(py.v4[v4.indexOf("224.0.0.1/4")].multi, true);
  assert.equal(py.v4[v4.indexOf("224.0.0.1/4")].global, true);
  assert.equal(calc4("240.0.0.1/4").class, "E (Reserved)");
  assert.equal(calc4("240.0.0.1/4").scope, "reserved");
  assert.equal(calc4("0.0.0.0/8").scope, "reserved");
  assert.equal(calc4("0.0.0.0/8").is_private, false);
  assert.equal(py.v4[v4.indexOf("0.0.0.0/8")].priv, true);
  assert.equal(calc4("8.8.8.8/32").scope, "public");
  assert.equal(calc4("8.8.8.8/32").class, "A");

  const mapped = calc6("::ffff:192.0.2.1/96");
  assert.equal(mapped.ip, "::ffff:192.0.2.1");
  assert.equal(mapped.ip_expanded, "0000:0000:0000:0000:0000:ffff:c000:0201");
  assert.equal(py.v6[v6.indexOf("::ffff:192.0.2.1/96")].exploded, "0000:0000:0000:0000:0000:ffff:192.0.2.1");
  assert.equal(mapped.network_expanded, "0000:0000:0000:0000:0000:ffff:0000:0000");
  assert.equal(mapped.scope, "ipv4-mapped");
  assert.equal(mapped.address_count, "4294967296");
  assert.equal(calc6("::/0").address_count, "340282366920938463463374607431768211456");
  assert.equal(calc6("::/0").scope, "unspecified");
  assert.equal(calc6("::1/128").scope, "loopback");
  assert.equal(py.v6[v6.indexOf("::1/128")].loop, true);
  assert.equal(py.v6[v6.indexOf("::1/128")].reserved, true);
  assert.equal(calc6("2001:db8::1").ip, "2001:db8::1");
  assert.equal(calc6("2001:0DB8:0000:0000:0000:0000:0000:0001/128").ip, "2001:db8::1");
  assert.equal(calc6("2606:4700::1111").scope, "global");
  assert.equal(calc6("fec0::1").scope, "reserved");

  const parts = split4("192.168.1.10/24", 28);
  assert.equal(parts.parent, "192.168.1.0/24");
  assert.equal(parts.count, "16");
  assert.equal(parts.addresses_per_subnet, "16");
  assert.equal(parts.usable_per_subnet, "14");
  assert.equal(parts.truncated, false);
  assert.equal(parts.subnets.length, 16);
  assert.equal(parts.subnets[0].cidr, "192.168.1.0/28");
  assert.equal(parts.subnets[0].first, "192.168.1.1");
  assert.equal(parts.subnets[0].last, "192.168.1.14");
  assert.equal(parts.subnets[0].broadcast, "192.168.1.15");
  assert.equal(parts.subnets[15].cidr, "192.168.1.240/28");
  const full = split4("10.0.0.0/16", 24);
  assert.equal(full.count, "256");
  assert.equal(full.truncated, false);
  assert.equal(full.subnets.length, 256);
  const cut = split6("2001:db8::/48", 64);
  assert.equal(cut.count, "65536");
  assert.equal(cut.truncated, true);
  assert.equal(cut.subnets.length, 256);
  assert.equal(cut.subnets[0].cidr, "2001:db8::/64");
  assert.equal(cut.addresses_per_subnet, "18446744073709551616");
  assert.equal(split6("::/0", 8).count, "256");
  assert.equal(split6("::/0", 8).truncated, false);
  assert.equal(fail((input) => split4(input, 16), "10.0.0.0/24"), "Invalid split prefix");
  assert.equal(fail((input) => split4(input, 33), "10.0.0.0/24"), "Invalid split prefix");
  assert.equal(fail((input) => split6(input, 48), "2001:db8::/64"), "Invalid split prefix");
  assert.equal(fail(calc4, "10.0.0.1/33"), "Invalid prefix length (0-32)");
  assert.equal(fail(calc4, "999.0.0.1/8"), "Invalid IPv4 address");
  assert.equal(fail(calc4, "10.0.0.1 255.0.0.1"), "Invalid netmask");
  assert.equal(fail(calc4, ""), "Invalid format (expected IP/Prefix or IP Mask)");
  assert.equal(fail(calc6, "2001:db8::1/129"), "Invalid prefix length (0-128)");
  assert.equal(fail(calc6, "fe80::1%eth0"), "Invalid IPv6 address");
  assert.equal(py.v4.length, v4.length);
  assert.match(py.v4[0].strictErr, /host bits set/);
});

interface PyDate {
  s: number;
  iso: string;
  euro: string;
  utc: string;
  unix: string;
  ms: string;
}

interface PyDates {
  rows: PyDate[];
  round: Record<string, number>;
  overflow: Record<string, string>;
}

/**
 * datetime.fromtimestamp in UTC, C-locale English weekday names.
 * Milliseconds come from the timedelta, not from a binary float.
 * round() is banker's round. Years outside 1..9999 are the error text.
 */
function pythonDates(secs: number[], overflow: number[], halves: number[]): PyDates {
  const result = spawnSync("python3", ["-c", `
import json, sys
from datetime import datetime, timezone
payload = json.loads(sys.stdin.read())
epoch = datetime(1970, 1, 1, tzinfo=timezone.utc)

def epoch_ms(dt):
    delta = dt - epoch
    return delta.days * 86400000 + delta.seconds * 1000 + delta.microseconds // 1000

rows = []
for s in payload["secs"]:
    dt = datetime.fromtimestamp(s, timezone.utc)
    rows.append({
        "s": s,
        "iso": dt.isoformat(),
        "euro": dt.strftime("%d.%m.%Y %H:%M:%S"),
        "utc": dt.strftime("%a, %d %b %Y %H:%M:%S GMT"),
        "unix": str(int(dt.timestamp())),
        "ms": str(epoch_ms(dt)),
    })
overflow = {}
for s in payload["overflow"]:
    try:
        datetime.fromtimestamp(s, timezone.utc)
        overflow[str(s)] = "ok"
    except Exception as e:
        overflow[str(s)] = f"{type(e).__name__}: {e}"
print(json.dumps({
    "rows": rows,
    "round": {str(x): round(x) for x in payload["halves"]},
    "overflow": overflow,
}))
`], {
    input: JSON.stringify({ secs, overflow, halves }),
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Error(result.stderr || `python3 exited ${result.status}`);
  }
  return JSON.parse(result.stdout) as PyDates;
}

function dateStamp(value: string, type: InputType): string | null {
  const date = parse(value, type);
  if (date === null) return null;
  if (Number.isNaN(date.getTime())) return "invalid";
  return date.toISOString();
}

/**
 * Unix seconds, European dates, and toUTCString match datetime.
 * toISOString keeps milliseconds and Z. Auto uses seconds through
 * 11 digits. Math.round half-up differs from banker's round.
 * This host's zone offset is zero, so local components are UTC.
 */
test("date parse and format match Python datetime", () => {
  assert.equal(new Date().getTimezoneOffset(), 0);
  const secs = [0, 1, -1, 0.5, 1.5, 2.5, -1.5, 1700000000, 1700000000.5, 1577836800, 99999999999, 100000000000];
  const py = pythonDates(secs, [1700000000000, 999999999999], [0.5, 1.5, 2.5, -1.5, 1700000000.5]);
  for (const row of py.rows) {
    const date = parse(String(row.s), "unix-sec");
    assert.ok(date);
    assert.equal(date.getTime(), Number(row.ms), String(row.s));
    assert.equal(Date.parse(row.iso), date.getTime());
    assert.notEqual(format(date, "iso"), row.iso);
    assert.match(format(date, "iso")!, /(?:\.000|\.\d{3})Z$/);
    assert.match(row.iso, /\+00:00$/);
    assert.equal(format(date, "euro"), row.euro);
    assert.equal(format(date, "utc"), row.utc);
    assert.equal(format(date, "rfc"), row.utc.replace(/GMT$/, "+0000"));
    assert.equal(format(date, "unix-ms"), row.ms);
    if (row.s >= 0) assert.equal(format(date, "unix-sec"), row.unix, String(row.s));
  }

  const neg = parse("-1.5", "unix-sec");
  assert.ok(neg);
  assert.equal(format(neg, "unix-sec"), "-2");
  assert.equal(py.rows.find((row) => row.s === -1.5)?.unix, "-1");

  assert.equal(dateStamp("", "auto"), null);
  assert.equal(dateStamp("   ", "unix-ms"), null);
  assert.equal(dateStamp("  1700000000  ", "auto"), "2023-11-14T22:13:20.000Z");
  assert.equal(dateStamp("+1", "auto"), "1970-01-01T00:00:01.000Z");
  assert.equal(dateStamp("-0", "unix-sec"), "1970-01-01T00:00:00.000Z");
  assert.equal(dateStamp("99999999999", "auto"), dateStamp("99999999999", "unix-sec"));
  assert.equal(dateStamp("100000000000", "auto"), dateStamp("100000000000", "unix-ms"));
  assert.equal(dateStamp("100000000000", "auto"), "1973-03-03T09:46:40.000Z");
  assert.equal(dateStamp("1700000000000", "auto"), "2023-11-14T22:13:20.000Z");
  assert.equal(dateStamp("1700000000000", "unix-sec"), "+055840-11-08T22:13:20.000Z");
  assert.equal(dateStamp("999999999999", "unix-sec"), "+033658-09-27T01:46:39.000Z");
  assert.equal(py.overflow["1700000000000"], "ValueError: year must be in 1..9999, not 55840");
  assert.equal(py.overflow["999999999999"], "ValueError: year must be in 1..9999, not 33658");

  assert.equal(parse("0.5", "unix-ms")!.getTime(), 1);
  assert.equal(parse("1.5", "unix-ms")!.getTime(), 2);
  assert.equal(parse("2.5", "unix-ms")!.getTime(), 3);
  assert.equal(parse("-1.5", "unix-ms")!.getTime(), -1);
  assert.equal(parse("1700000000.5", "unix-ms")!.getTime(), 1700000001);
  assert.deepEqual(py.round, { "0.5": 0, "1.5": 2, "2.5": 2, "-1.5": -2, "1700000000.5": 1700000000 });

  assert.equal(dateStamp("0", "iso"), "2000-01-01T00:00:00.000Z");
  assert.equal(dateStamp("1", "iso"), "2001-01-01T00:00:00.000Z");
  assert.equal(dateStamp("-1", "iso"), "2001-01-01T00:00:00.000Z");
  assert.equal(dateStamp("0.5", "iso"), "2000-05-01T00:00:00.000Z");
  assert.equal(dateStamp("2020-01-01", "iso"), "2020-01-01T00:00:00.000Z");
  assert.equal(dateStamp("2020-01-01T00:00:00Z", "auto"), "2020-01-01T00:00:00.000Z");
  assert.equal(dateStamp("2020-01-01 00:00:00", "iso"), "2020-01-01T00:00:00.000Z");
  assert.equal(dateStamp("01.01.2020", "auto"), "2020-01-01T00:00:00.000Z");
  assert.equal(dateStamp("02.03.2020", "auto"), "2020-02-03T00:00:00.000Z");
  assert.equal(dateStamp("13.01.2020", "auto"), "invalid");
  assert.equal(dateStamp("2020-13-01", "iso"), "invalid");
  assert.equal(dateStamp("1e3", "auto"), "invalid");
  assert.equal(dateStamp("not a date", "iso"), "invalid");
  assert.equal(format(new Date(NaN), "euro"), null);

  const anchor = parse("1577836800", "unix-sec");
  assert.ok(anchor);
  assert.equal(format(anchor, "custom", "yyyy-MM-dd HH:mm:ss"), "2020-01-01 00:00:00");
  assert.equal(format(anchor, "custom"), "01.01.2020");
  assert.equal(format(anchor, "local"), "Wed Jan 01 2020 00:00:00 GMT+0000 (Всемирное координированное время)");
  assert.equal(format(anchor, "local", undefined, "ru"), "среда, 1 января 2020 г. в 00:00:00 UTC");
  assert.equal(format(anchor, "local", undefined, "en"), "Wednesday, January 1, 2020 at 12:00:00 AM UTC");
});

interface PyCmyk {
  cmyk: number[][];
  rgb: number[][];
  bank: number[][];
  raw: string[];
  contrast: string[];
  fmt: string[];
}

/**
 * CMYK from max-channel black, then the other inks over the remainder.
 * WCAG 2 relative luminance uses the 0.03928 sRGB split and the
 * coefficients 0.2126 / 0.7152 / 0.0722. Contrast is (L+0.05) / (L+0.05).
 * half_up matches Math.round. round() is banker's round.
 */
function pythonCmyk(
  rgbs: number[][],
  cmyks: number[][],
  pairs: number[][],
  ratios: number[],
): PyCmyk {
  const result = spawnSync("python3", ["-c", `
import json, math, struct, sys
payload = json.loads(sys.stdin.read())

def pack(n):
    return struct.pack(">d", float(n)).hex()

def half_up(x):
    return math.floor(x + 0.5)

def clamp(v, lo, hi):
    return min(hi, max(lo, v))

def clamp_byte(v):
    return clamp(half_up(v), 0, 255)

def bankers_byte(v):
    return clamp(round(v), 0, 255)

def rgb_to_cmyk(r, g, b):
    rn, gn, bn = clamp_byte(r) / 255, clamp_byte(g) / 255, clamp_byte(b) / 255
    k = 1 - max(rn, gn, bn)
    if k == 1:
        return [0, 0, 0, 100]
    return [half_up(((1 - rn - k) / (1 - k)) * 100), half_up(((1 - gn - k) / (1 - k)) * 100), half_up(((1 - bn - k) / (1 - k)) * 100), half_up(k * 100)]

def cmyk_channels(c, m, y, k, byte):
    def f(v):
        return 1 - clamp(v, 0, 100) / 100
    kk = f(k)
    raw = [255 * f(c) * kk, 255 * f(m) * kk, 255 * f(y) * kk]
    return [byte(v) for v in raw], [pack(v) for v in raw]

def channel(n):
    c = clamp_byte(n) / 255
    return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4

def contrast(fg, bg):
    a = 0.2126 * channel(fg[0]) + 0.7152 * channel(fg[1]) + 0.0722 * channel(fg[2])
    b = 0.2126 * channel(bg[0]) + 0.7152 * channel(bg[1]) + 0.0722 * channel(bg[2])
    lighter, darker = max(a, b), min(a, b)
    return (lighter + 0.05) / (darker + 0.05)

def format_ratio(ratio):
    text = f"{ratio:.2f}"
    shown = float(text)
    if any(ratio < t and shown >= t for t in (3, 4.5, 7)):
        return f"{math.floor(ratio * 100) / 100:.2f}"
    return text

rgb_rows = []
raw_rows = []
bank_rows = []
for c, m, y, k in payload["cmyks"]:
    rgb, raw = cmyk_channels(c, m, y, k, clamp_byte)
    bank, _ = cmyk_channels(c, m, y, k, bankers_byte)
    rgb_rows.append(rgb)
    bank_rows.append(bank)
    raw_rows.append(raw)
contrasts = [contrast(pair[:3], pair[3:]) for pair in payload["pairs"]]
print(json.dumps({
    "cmyk": [rgb_to_cmyk(*rgb) for rgb in payload["rgbs"]],
    "rgb": rgb_rows,
    "bank": bank_rows,
    "raw": raw_rows,
    "contrast": [pack(v) for v in contrasts],
    "fmt": [format_ratio(v) for v in contrasts] + [format_ratio(v) for v in payload["ratios"]],
}))
`], {
    input: JSON.stringify({ rgbs, cmyks, pairs, ratios }),
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Error(result.stderr || `python3 exited ${result.status}`);
  }
  return JSON.parse(result.stdout) as PyCmyk;
}

/**
 * CMYK percentages and WCAG contrast match an independent transcription
 * of the published formulas. 76.5 rounds to 77 here and to 76 in
 * Python's banker's round. 178.5 rounds to 179 here and to 178 there.
 * 25.5 rounds to 26 on both sides.
 */
test("CMYK and WCAG match the published formulas", () => {
  const rgbs: number[][] = [];
  for (let r = 0; r < 256; r += 17) {
    for (let g = 0; g < 256; g += 17) {
      for (let b = 0; b < 256; b += 17) rgbs.push([r, g, b]);
    }
  }
  for (const extra of [[0, 0, 0], [255, 255, 255], [255, 0, 0], [0, 255, 0], [0, 0, 255], [128, 128, 128], [0.4, 0, 0], [0.6, 0, 0], [10, 10, 10], [11, 11, 11]]) {
    rgbs.push(extra);
  }
  const cmyks = [
    [0, 0, 0, 0],
    [0, 100, 100, 0],
    [0, 0, 0, 100],
    [0, 0, 0, 30],
    [30, 0, 0, 0],
    [25, 0, 0, 60],
    [40, 0, 0, 50],
    [60, 0, 0, 75],
    [0, 0, 0, 10],
    [90, 0, 0, 0],
    [150, -10, 200, -20],
    [33.3, 0.5, 1, 25.5],
  ];
  const colors: RGB[] = [];
  for (let r = 0; r < 256; r += 85) {
    for (let g = 0; g < 256; g += 85) {
      for (let b = 0; b < 256; b += 85) colors.push({ r, g, b });
    }
  }
  for (const hex of ["#777777", "#767676", "#ffffff", "#000000"]) {
    const n = parseInt(hex.slice(1), 16);
    colors.push({ r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 });
  }
  const pairs: number[][] = [];
  for (const fg of colors) {
    for (const bg of colors) pairs.push([fg.r, fg.g, fg.b, bg.r, bg.g, bg.b]);
  }
  const ratios = [21, 1, 4.5, 4.4996, 2.9999, 6.996, 3, 7, 1.234, 1.005];
  const py = pythonCmyk(rgbs, cmyks, pairs, ratios);

  for (let i = 0; i < rgbs.length; i++) {
    const [r, g, b] = rgbs[i];
    const got = rgbToCmyk({ r, g, b });
    assert.deepEqual([got.c, got.m, got.y, got.k], py.cmyk[i], `${r},${g},${b}`);
  }
  assert.deepEqual(rgbToCmyk({ r: 0, g: 0, b: 0 }), { c: 0, m: 0, y: 0, k: 100 });
  assert.deepEqual(rgbToCmyk({ r: 255, g: 0, b: 0 }), { c: 0, m: 100, y: 100, k: 0 });
  assert.deepEqual(rgbToCmyk({ r: 0.4, g: 0, b: 0 }), { c: 0, m: 0, y: 0, k: 100 });

  for (let i = 0; i < cmyks.length; i++) {
    const [c, m, y, k] = cmyks[i];
    const got = cmykToRgb({ c, m, y, k });
    assert.deepEqual([got.r, got.g, got.b], py.rgb[i], `${c},${m},${y},${k}`);
  }
  const half = cmyks.findIndex((row) => row[0] === 25 && row[3] === 60);
  assert.equal(cmykToRgb({ c: 25, m: 0, y: 0, k: 60 }).r, 77);
  assert.equal(py.bank[half][0], 76);
  assert.equal(py.rgb[half][0], 77);
  assert.equal(py.raw[half][0], packFactor(76.5));
  const broad = cmyks.findIndex((row) => row[0] === 0 && row[3] === 30);
  assert.deepEqual(cmykToRgb({ c: 0, m: 0, y: 0, k: 30 }), { r: 179, g: 179, b: 179 });
  assert.deepEqual(py.bank[broad], [178, 178, 178]);
  assert.equal(py.raw[broad][0], packFactor(178.5));
  const quarter = cmyks.findIndex((row) => row[0] === 60 && row[3] === 75);
  assert.equal(cmykToRgb({ c: 60, m: 0, y: 0, k: 75 }).r, 26);
  assert.equal(py.bank[quarter][0], 26);
  assert.equal(py.raw[quarter][0], packFactor(25.5));
  assert.deepEqual(cmykToRgb({ c: 150, m: -10, y: 200, k: -20 }), { r: 0, g: 255, b: 0 });
  assert.deepEqual(cmykToRgb({ c: 0, m: 0, y: 0, k: 100 }), { r: 0, g: 0, b: 0 });

  for (let i = 0; i < pairs.length; i++) {
    const [r1, g1, b1, r2, g2, b2] = pairs[i];
    const fg = { r: r1, g: g1, b: b1 };
    const bg = { r: r2, g: g2, b: b2 };
    const ratio = contrastRatio(fg, bg);
    assert.equal(packFactor(ratio), py.contrast[i], `${r1},${g1},${b1} on ${r2},${g2},${b2}`);
    const flags = wcag(fg, bg);
    assert.equal(flags.ratio, ratio);
    assert.equal(flags.aaNormal, ratio >= 4.5);
    assert.equal(flags.aaLarge, ratio >= 3);
    assert.equal(flags.aaaNormal, ratio >= 7);
    assert.equal(flags.aaaLarge, ratio >= 4.5);
    assert.equal(formatRatio(ratio), py.fmt[i]);
  }
  assert.equal(contrastRatio({ r: 0, g: 0, b: 0 }, { r: 255, g: 255, b: 255 }), 21);
  assert.equal(contrastRatio({ r: 255, g: 255, b: 255 }, { r: 255, g: 255, b: 255 }), 1);
  const gray = contrastRatio({ r: 0x77, g: 0x77, b: 0x77 }, { r: 255, g: 255, b: 255 });
  assert.equal(formatRatio(gray), "4.48");
  assert.equal(wcag({ r: 0x77, g: 0x77, b: 0x77 }, { r: 255, g: 255, b: 255 }).aaNormal, false);
  assert.equal(wcag({ r: 0x77, g: 0x77, b: 0x77 }, { r: 255, g: 255, b: 255 }).aaLarge, true);
  for (let i = 0; i < ratios.length; i++) {
    assert.equal(formatRatio(ratios[i]), py.fmt[pairs.length + i], String(ratios[i]));
  }
  assert.equal(formatRatio(4.4996), "4.49");
  assert.equal(formatRatio(4.5), "4.50");
  assert.equal(formatRatio(7), "7.00");
});

interface RegexCapture {
  index: number;
  name?: string | null;
  matched: boolean;
  text?: string | null;
  start?: number | null;
  end?: number | null;
}

interface RegexRun {
  matches: { text: string; start: number; end: number; captures: RegexCapture[] }[];
  error?: string | null;
  truncated: boolean;
  groups: (string | null)[];
}

interface PyRegexMatch {
  text: string;
  start: number;
  end: number;
  caps: { text: string | null; start: number | null; end: number | null }[];
}

interface PyRegex {
  rows: { ok: boolean; matches?: PyRegexMatch[]; groups?: Record<string, number>; n?: number; error?: string }[];
  cap: number;
}

/**
 * re.finditer spans are Unicode code points. A missing group is None.
 * Patterns Python rejects come back as PatternError text.
 * cap is the match count of "a" over 10005 a's.
 */
function pythonRegex(cases: [string, string][]): PyRegex {
  const result = spawnSync("python3", ["-c", `
import json, re, sys
payload = json.loads(sys.stdin.read())
rows = []
for pattern, text in payload["cases"]:
    try:
        cre = re.compile(pattern)
        matches = []
        for m in cre.finditer(text):
            caps = []
            for i in range(1, cre.groups + 1):
                g = m.group(i)
                span = m.span(i)
                caps.append({"text": g, "start": None if g is None else span[0], "end": None if g is None else span[1]})
            matches.append({"text": m.group(0), "start": m.start(), "end": m.end(), "caps": caps})
        rows.append({"ok": True, "matches": matches, "groups": dict(cre.groupindex), "n": cre.groups})
    except re.error as e:
        rows.append({"ok": False, "error": f"{type(e).__name__}: {e}"})
cap = sum(1 for _ in re.finditer("a", "a" * 10005))
print(json.dumps({"rows": rows, "cap": cap}))
`], {
    input: JSON.stringify({ cases }),
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Error(result.stderr || `python3 exited ${result.status}`);
  }
  return JSON.parse(result.stdout) as PyRegex;
}

/**
 * BMP spans match re.finditer. Emoji offsets are UTF-16 units.
 * Backreferences and look-around are errors here and matches there.
 * (?<name>) is accepted here and rejected by re. A 10_000 match cap
 * stops a longer run. ^(a+)+$ finishes with no match.
 */
test("regex matches Python re on patterns both accept", async (t) => {
  const regex = await loadDomain("regex_tool", "regex_tool.js");
  if (!regex) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const testRegex = regex.mod.test_regex as (pattern: string, text: string) => RegexRun;
  const emoji = "Привет мир 😀 日本 ok";
  const cases: [string, string][] = [
    ["\\d+", "a1 b22 c333"],
    ["(?P<year>\\d{4})-(\\d{2})", "до 2024-05"],
    ["(?i)HELLO", "hello"],
    ["(?m)^x", "x\nx"],
    ["^x", "x\nx"],
    ["(?s)a.b", "a\nb"],
    ["a.b", "a\nb"],
    ["a(b)?(c*)", "a"],
    ["a(b)?(c*)", "ac"],
    ["a(b)?(c*)", "ab"],
    ["x*", "ab"],
    ["", "ab"],
    ["a", ""],
    ["^(a+)+$", `${"a".repeat(12)}!`],
    ["ok|мир|日本|😀", emoji],
    ["(a)\\1", "aa"],
    ["(?=a)", "a"],
    ["(?<n>y)", "y"],
    ["(unclosed", "text"],
  ];
  const shared = 14;
  const py = pythonRegex(cases);
  for (let i = 0; i < shared; i++) {
    const [pattern, text] = cases[i];
    const ours = testRegex(pattern, text);
    const row = py.rows[i];
    assert.equal(row.ok, true, pattern);
    assert.equal(ours.error ?? null, null, pattern);
    assert.equal(ours.truncated, false, pattern);
    assert.equal(ours.matches.length, row.matches!.length, pattern);
    for (let m = 0; m < ours.matches.length; m++) {
      const got = ours.matches[m];
      const exp = row.matches![m];
      assert.equal(got.text, exp.text, pattern);
      assert.equal(got.start, exp.start, pattern);
      assert.equal(got.end, exp.end, pattern);
      assert.equal(got.captures.length, exp.caps.length, pattern);
      for (let c = 0; c < got.captures.length; c++) {
        const cap = got.captures[c];
        const other = exp.caps[c];
        const textOf = cap.matched ? (cap.text ?? "") : null;
        assert.equal(textOf, other.text, `${pattern} group ${c}`);
        if (other.text === null) {
          assert.equal(cap.matched, false);
          assert.equal(cap.start ?? null, null);
          assert.equal(cap.end ?? null, null);
        } else {
          assert.equal(cap.start, other.start);
          assert.equal(cap.end, other.end);
        }
      }
    }
  }

  const dated = testRegex("(?P<year>\\d{4})-(\\d{2})", "до 2024-05");
  assert.equal(dated.matches[0].captures[0].name, "year");
  assert.equal(dated.matches[0].captures[1].name ?? null, null);
  assert.equal(dated.groups.length, 2);
  assert.equal(dated.groups[0], "year");
  assert.equal(dated.groups[1] ?? null, null);
  assert.equal(py.rows[1].groups?.year, 1);
  assert.equal(py.rows[1].n, 2);
  const emptyGroup = testRegex("a(b)?(c*)", "a");
  assert.equal(emptyGroup.matches[0].captures[0].matched, false);
  assert.equal(emptyGroup.matches[0].captures[1].text, "");

  const found = testRegex("ok|мир|日本|😀", emoji);
  assert.deepEqual(found.matches.map((m) => [m.start, m.end, m.text]), [
    [7, 10, "мир"], [11, 13, "😀"], [14, 16, "日本"], [17, 19, "ok"],
  ]);
  assert.deepEqual(py.rows[shared].matches!.map((m) => [m.start, m.end, m.text]), [
    [7, 10, "мир"], [11, 12, "😀"], [13, 15, "日本"], [16, 18, "ok"],
  ]);

  const backref = testRegex("(a)\\1", "aa");
  assert.equal(backref.matches.length, 0);
  assert.equal(backref.error, "regex parse error:\n    (a)\\1\n       ^^\nerror: backreferences are not supported");
  const pyBack = py.rows[shared + 1];
  assert.equal(pyBack.matches![0].text, "aa");
  assert.deepEqual([pyBack.matches![0].start, pyBack.matches![0].end], [0, 2]);

  const ahead = testRegex("(?=a)", "a");
  assert.equal(ahead.error, "regex parse error:\n    (?=a)\n    ^^^\nerror: look-around, including look-ahead and look-behind, is not supported");
  const pyAhead = py.rows[shared + 2];
  assert.equal(pyAhead.matches![0].text, "");
  assert.deepEqual([pyAhead.matches![0].start, pyAhead.matches![0].end], [0, 0]);

  const named = testRegex("(?<n>y)", "y");
  assert.equal(named.error ?? null, null);
  assert.equal(named.matches[0].captures[0].name, "n");
  assert.deepEqual(named.groups, ["n"]);
  assert.equal(py.rows[shared + 3].ok, false);
  assert.equal(py.rows[shared + 3].error, "PatternError: unknown extension ?<n at position 1");

  const unclosed = testRegex("(unclosed", "text");
  assert.equal(unclosed.matches.length, 0);
  assert.equal(unclosed.groups.length, 0);
  assert.match(unclosed.error ?? "", /unclosed group/);
  assert.equal(py.rows[shared + 4].error, "PatternError: missing ), unterminated subpattern at position 0");

  const capped = testRegex("a", "a".repeat(10005));
  assert.equal(capped.matches.length, 10000);
  assert.equal(capped.truncated, true);
  assert.equal(capped.matches[0].start, 0);
  assert.equal(capped.matches[9999].end, 10000);
  assert.equal(py.cap, 10005);

  const linear = testRegex("^(a+)+$", `${"a".repeat(200)}!`);
  assert.equal(linear.error ?? null, null);
  assert.equal(linear.matches.length, 0);
  assert.equal(linear.truncated, false);
  assert.equal(linear.groups.length, 1);
  assert.equal(linear.groups[0] ?? null, null);
});

interface PyWords {
  rows: {
    words: number;
    cps: number;
    cpsNospace: number;
    splitlines: number;
    keep: number;
    paragraphs: number;
    sentences: number;
  }[];
  bank: Record<string, number>;
}

/**
 * \S+ tokens, splitlines, and the same line-break split this page uses.
 * Paragraphs split on a blank line. Sentences use the same terminator
 * set, and a letter or number is a Unicode category L or N.
 * bank applies round() then the one-minute floor.
 */
function pythonWords(texts: string[], minutes: [number, number][]): PyWords {
  const code = String.raw`
import json, re, sys, unicodedata
payload = json.loads(sys.stdin.read())
term = set(".!?。！？…")

def sentences(text):
    parts = re.findall(r"[^.!?。！？…]+[.!?。！？…]+", text)
    n = 0
    for part in parts:
        if any(unicodedata.category(ch)[0] in "LN" for ch in part):
            n += 1
    trimmed = text.strip()
    if trimmed and trimmed[-1] not in term:
        n += 1
    return n

def bank(words, wpm):
    if words == 0:
        return 0
    return max(1, round(words / wpm))

rows = []
for text in payload["texts"]:
    rows.append({
        "words": len(re.findall(r"\S+", text)),
        "cps": len(text),
        "cpsNospace": len(re.sub(r"\s", "", text)),
        "splitlines": 0 if text == "" else len(text.splitlines()),
        "keep": 0 if text == "" else len(re.split(r"\r\n|\r|\n", text)),
        "paragraphs": len([p for p in re.split(r"\r?\n\s*\r?\n", text) if p.strip()]),
        "sentences": sentences(text),
    })
print(json.dumps({
    "rows": rows,
    "bank": {f"{w}/{p}": bank(w, p) for w, p in payload["minutes"]},
}, ensure_ascii=False))
`;
  const result = spawnSync("python3", ["-c", code], {
    input: JSON.stringify({ texts, minutes }),
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Error(result.stderr || `python3 exited ${result.status}`);
  }
  return JSON.parse(result.stdout) as PyWords;
}

/**
 * Spaced words, paragraphs, and sentences match the Python scan.
 * splitlines drops one trailing break. Han, Hiragana, and Katakana
 * are segmented into words. A grapheme cluster is one character.
 * 2.5 minutes rounds to 3 here and to 2 with banker's round.
 * describeCron is not part of this comparison.
 */
test("word stats match Python split except graphemes, CJK, and a trailing newline", () => {
  const crlf = "a\r\nb\r\n\r\nc";
  const family = "👨‍👩‍👧‍👦";
  const acute = "e\u0301";
  const wave = "hi 👋🏽";
  const texts = [
    "",
    "  \n\t ",
    "Hello world. How are you?\n\nSecond paragraph here!\nNo terminator",
    crlf,
    "a\n",
    "a\n\n",
    "\n",
    "\n\n",
    "a\nb",
    "Wait... what?!",
    "...",
    "Hi. ... Bye.",
    "👍",
    family,
    acute,
    "Привет",
    wave,
    "Привет, как дела?",
    "مرحبا بالعالم",
    "안녕하세요 세계",
    "私は学生です",
    "我爱北京天安门",
    "hello 世界",
    "你好。世界！再见",
    "hello  world",
    "a\u00A0b",
    "a\u200Bb",
    "end.",
    "no end",
  ];
  const minutes: [number, number][] = [[0, 200], [1, 200], [500, 200], [260, 130], [5, 2], [1, 2], [3, 2]];
  const py = pythonWords(texts, minutes);
  const cjkWords: Record<string, number> = {
    "私は学生です": 4,
    "我爱北京天安门": 4,
    "你好。世界！再见": 3,
  };
  const graphemes: Record<string, [number, number, number, number]> = {
    [crlf]: [6, 9, 3, 3],
    [family]: [1, 7, 1, 7],
    [acute]: [1, 2, 1, 2],
    [wave]: [4, 5, 3, 4],
  };

  for (let i = 0; i < texts.length; i++) {
    const text = texts[i];
    const stats = computeStats(text);
    const row = py.rows[i];
    assert.equal(stats.lines, row.keep, JSON.stringify(text));
    const trailing = text.endsWith("\n") || text.endsWith("\r");
    assert.equal(stats.lines, row.splitlines + (trailing ? 1 : 0), JSON.stringify(text));
    assert.equal(stats.paragraphs, row.paragraphs, JSON.stringify(text));
    assert.equal(stats.sentences, row.sentences, JSON.stringify(text));
    if (text in cjkWords) {
      assert.equal(stats.words, cjkWords[text], text);
      assert.equal(row.words, 1, text);
    } else {
      assert.equal(stats.words, row.words, JSON.stringify(text));
    }
    const cluster = graphemes[text];
    if (cluster) {
      assert.equal(stats.charsSpaces, cluster[0], JSON.stringify(text));
      assert.equal(row.cps, cluster[1], JSON.stringify(text));
      assert.equal(stats.charsNoSpaces, cluster[2], JSON.stringify(text));
      assert.equal(row.cpsNospace, cluster[3], JSON.stringify(text));
    } else {
      assert.equal(stats.charsSpaces, row.cps, JSON.stringify(text));
      assert.equal(stats.charsNoSpaces, row.cpsNospace, JSON.stringify(text));
    }
  }

  assert.equal(countGraphemes(family), 1);
  assert.equal(countGraphemes(acute), 1);
  assert.equal(countGraphemes("Привет"), 6);
  assert.equal(computeStats("hello 世界").words, 2);
  assert.equal(readingMinutes(0, 200), 0);
  assert.equal(readingMinutes(1, 200), 1);
  assert.equal(readingMinutes(500, 200), 3);
  assert.equal(readingMinutes(260, 130), 2);
  assert.equal(readingMinutes(5, 2), 3);
  assert.equal(readingMinutes(1, 2), 1);
  assert.equal(readingMinutes(3, 2), 2);
  assert.equal(py.bank["500/200"], 2);
  assert.equal(py.bank["5/2"], 2);
  assert.equal(py.bank["1/2"], 1);
  assert.equal(py.bank["3/2"], 2);
  assert.equal(py.bank["260/130"], 2);
  assert.equal(py.bank["0/200"], 0);
});

function rangeOf(bytes: Uint8Array): (offset: number, length: number) => Promise<Uint8Array> {
  return async (offset, length) => bytes.subarray(offset, offset + length);
}

interface RawDecoder {
  write(chunk: Uint8Array): void;
  read(max: number): Uint8Array;
  end(): void;
  is_finished(): boolean;
  output_crc32(): number;
  free(): void;
}

/** Raw deflate through the compression wasm Decoder. Output views are copied before the next read. */
function inflateRawWasm(compression: Loaded, compressed: Uint8Array): { bytes: Buffer; crc: number } {
  const Decoder = compression.mod.Decoder as new (codec: string) => RawDecoder;
  const decoder = new Decoder("deflate");
  try {
    const parts: Buffer[] = [];
    const drain = () => {
      for (;;) {
        const out = decoder.read(1 << 20);
        if (out.length === 0) return;
        parts.push(Buffer.from(out));
      }
    };
    decoder.write(compressed);
    drain();
    if (!decoder.is_finished()) {
      decoder.end();
      drain();
    }
    return { bytes: Buffer.concat(parts), crc: decoder.output_crc32() >>> 0 };
  } finally {
    decoder.free();
  }
}

test("Python zipfile matches the archive reader and raw deflate", async (t) => {
  const compression = await loadDomain("compression", "compression.js");
  if (!compression) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const zip = pythonBytes(`
import io, sys, zipfile
buf = io.BytesIO()
with zipfile.ZipFile(buf, "w") as archive:
    archive.writestr("plain.txt", b"hello", compress_type=zipfile.ZIP_STORED)
    archive.writestr("notes/a,b.txt", "строка\\n2".encode("utf-8"), compress_type=zipfile.ZIP_DEFLATED)
    archive.writestr("ёжик.txt", "ё".encode("utf-8"), compress_type=zipfile.ZIP_DEFLATED)
sys.stdout.buffer.write(buf.getvalue())
`);
  const bytes = new Uint8Array(zip.buffer, zip.byteOffset, zip.byteLength);
  const directory = await readZipDirectory(bytes.length, rangeOf(bytes));
  const expected = new Map<string, Buffer>([
    ["plain.txt", Buffer.from("hello")],
    ["notes/a,b.txt", Buffer.from("строка\n2", "utf8")],
    ["ёжик.txt", Buffer.from("ё", "utf8")],
  ]);
  assert.deepEqual(directory.entries.map((item) => item.name), [...expected.keys()]);
  for (const item of directory.entries) {
    assert.equal(item.encrypted, false, item.name);
    const start = await zipDataStart(item, rangeOf(bytes));
    const packed = bytes.subarray(start, start + item.packed);
    const want = expected.get(item.name)!;
    const codec = zipMethodCodec(item.method);
    let body: Buffer;
    if (codec === "") {
      assert.equal(item.method, 0, item.name);
      body = Buffer.from(packed);
    } else {
      assert.equal(codec, "deflate", item.name);
      const nodeBody = inflateRawSync(packed);
      const wasmBody = inflateRawWasm(compression, packed);
      assertSameBytes(wasmBody.bytes, nodeBody, `deflate ${item.name}`);
      assert.equal(wasmBody.crc, item.crc >>> 0, item.name);
      body = nodeBody;
    }
    assertSameBytes(body, want, item.name);
    assert.equal(crc32(body) >>> 0, item.crc >>> 0, item.name);
    assert.equal(item.size, want.length, item.name);
  }
});

test("a Python pax tar matches the archive reader", async () => {
  const longName = `d/${"n".repeat(120)}.txt`;
  assert.ok(Buffer.byteLength(longName) > 100);
  const tar = pythonBytes(`
import io, sys, tarfile
buf = io.BytesIO()
long_name = "d/" + ("n" * 120) + ".txt"
with tarfile.open(fileobj=buf, mode="w", format=tarfile.PAX_FORMAT) as archive:
    def add(name, data):
        info = tarfile.TarInfo(name)
        raw = data.encode("utf-8") if isinstance(data, str) else data
        info.size = len(raw)
        archive.addfile(info, io.BytesIO(raw))
    add("plain.txt", b"hello")
    add("notes/a,b.txt", "строка\\n2")
    add("ёжик.txt", "ё")
    add(long_name, b"long")
sys.stdout.buffer.write(buf.getvalue())
`);
  const bytes = new Uint8Array(tar.buffer, tar.byteOffset, tar.byteLength);
  const found: { name: string; size: number; parts: Buffer[] }[] = [];
  const reader = new TarReader({
    entry(item) {
      found.push({ name: item.name, size: item.size, parts: [] });
      return true;
    },
    data(chunk, index) {
      found[index].parts.push(Buffer.from(chunk));
    },
  });
  await reader.push(bytes);
  reader.finish();
  assert.deepEqual(found.map((item) => [item.name, Buffer.concat(item.parts).toString("utf8"), item.size]), [
    ["plain.txt", "hello", 5],
    ["notes/a,b.txt", "строка\n2", 14],
    ["ёжик.txt", "ё", 2],
    [longName, "long", 4],
  ]);
});

interface YamlDocuments {
  parseAllDocuments: (input: string) => { toJS: () => unknown }[];
}

/** eemeli/yaml default schema is YAML 1.2. yaml-rust is 1.1 and quotes bool-like words. */
function yamlValues(source: string): unknown[] {
  const yaml = require("yaml") as YamlDocuments;
  return yaml.parseAllDocuments(source).map((doc) => doc.toJS());
}

const YAML_DOCUMENT = [
  "name: \"Oracle\"",
  "ok: true",
  "flag: false",
  "empty: null",
  "count: 2",
  "note: \"say: hi\"",
  "list:",
  "  - alpha",
  "  - \"b,c\"",
  "nested:",
  "  a: 1",
  "  b:",
  "    - x",
  "    - z",
  "имя: Ёжик",
  "",
].join("\n");

test("eemeli/yaml reads yaml-rust output as the same values", async (t) => {
  const structured = await loadDomain("structured_data", "structured_data.js");
  if (!structured) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const formatYaml = structured.mod.yaml_format as (input: string) => string;
  const formatted = formatYaml(YAML_DOCUMENT);
  assert.deepEqual(yamlValues(formatted), yamlValues(YAML_DOCUMENT));
  assert.deepEqual(yamlValues(formatted), [{
    name: "Oracle",
    ok: true,
    flag: false,
    empty: null,
    count: 2,
    note: "say: hi",
    list: ["alpha", "b,c"],
    nested: { a: 1, b: ["x", "z"] },
    имя: "Ёжик",
  }]);

  const multi = formatYaml("a: 1\n---\nb: 2\n");
  assert.equal(multi, "---\na: 1\n---\nb: 2");
  assert.deepEqual(yamlValues(multi), yamlValues("a: 1\n---\nb: 2\n"));

  // yaml-rust keeps these digits. eemeli's JavaScript number rounds both sides the same way.
  const big = "big: 9007199254740993\n";
  const bigFormatted = formatYaml(big);
  assert.match(bigFormatted, /9007199254740993/);
  assert.deepEqual(yamlValues(bigFormatted), yamlValues(big));
});

test("OpenSSL matches AES-256-GCM and ChaCha20-Poly1305", (t) => afterWasm(async () => {
  const crypto = await loadDomain("cryptography", "cryptography.js");
  if (!crypto) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const key = Buffer.from("0123456789abcdef0123456789abcdef");
  const nonce = Buffer.from("0123456789ab");
  const salt = Buffer.from("salt-oracle!!!!");
  const aad = Buffer.from("oracle-aad");
  const plain = Buffer.from("Oracle Hi\nёжик", "utf8");
  assert.equal(key.length, 32);
  assert.equal(nonce.length, 12);
  const encrypt = crypto.mod.aead_encrypt_with_header as (
    algorithm: number,
    key: Uint8Array,
    salt: Uint8Array,
    nonce: Uint8Array,
    plaintext: Uint8Array,
    aad: Uint8Array,
  ) => Uint8Array;
  const extract = crypto.mod.aead_extract_ciphertext as (data: Uint8Array) => Uint8Array;
  const decrypt = crypto.mod.aead_decrypt_with_header as (data: Uint8Array, key: Uint8Array, aad: Uint8Array) => Uint8Array;
  const cases: [number, string][] = [[1, "aes-256-gcm"], [2, "chacha20-poly1305"]];
  for (const [algorithm, nodeName] of cases) {
    const packed = encrypt(algorithm, key, salt, nonce, plain, aad);
    const extracted = Buffer.from(extract(packed));
    const cipher = createCipheriv(nodeName as "aes-256-gcm", key, nonce, { authTagLength: 16 });
    cipher.setAAD(aad);
    const sealed = Buffer.concat([cipher.update(plain), cipher.final(), cipher.getAuthTag()]);
    assertSameBytes(extracted, sealed, nodeName);
    assertSameBytes(Buffer.from(decrypt(packed, key, aad)), plain, `${nodeName} decrypt`);
    const headerLen = packed.length - extracted.length;
    const foreign = new Uint8Array(headerLen + sealed.length);
    foreign.set(packed.subarray(0, headerLen), 0);
    foreign.set(sealed, headerLen);
    assertSameBytes(Buffer.from(decrypt(foreign, key, aad)), plain, `${nodeName} foreign`);
  }
}));

/**
 * libsodium IETF XChaCha20-Poly1305. stdout is ciphertext with the 16-byte tag.
 * The draft vector and this call must agree; a missing libsodium.so.23 fails the test.
 */
function libsodiumSeal(key: Buffer, nonce: Buffer, aad: Buffer, plain: Buffer): Buffer {
  const result = spawnSync("python3", ["-c", `
import ctypes, ctypes.util, json, sys
name = ctypes.util.find_library("sodium") or "libsodium.so.23"
lib = ctypes.CDLL(name)
req = json.loads(sys.stdin.read())
key = bytes.fromhex(req["key"])
nonce = bytes.fromhex(req["nonce"])
aad = bytes.fromhex(req["aad"])
plain = bytes.fromhex(req["plain"])
out = ctypes.create_string_buffer(len(plain) + 16)
clen = ctypes.c_ulonglong()
rc = lib.crypto_aead_xchacha20poly1305_ietf_encrypt(
    out, ctypes.byref(clen), plain, len(plain), aad, len(aad), None, nonce, key)
if rc != 0:
    raise SystemExit(f"libsodium encrypt failed: {rc}")
sys.stdout.buffer.write(bytes(out[:clen.value]))
`], {
    input: JSON.stringify({
      key: key.toString("hex"),
      nonce: nonce.toString("hex"),
      aad: aad.toString("hex"),
      plain: plain.toString("hex"),
    }),
    maxBuffer: 1024 * 1024,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(result.stderr?.toString("utf8") || `python3 exited ${result.status}`);
  }
  return result.stdout as Buffer;
}

test("libsodium matches the XChaCha20-Poly1305 draft vector", (t) => afterWasm(async () => {
  const crypto = await loadDomain("cryptography", "cryptography.js");
  if (!crypto) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  // draft-irtf-cfrg-xchacha AEAD_XCHACHA20_POLY1305. The plaintext is the
  // RFC 8439 "Ladies and Gentlemen" message. Ciphertext and tag are one buffer.
  const key = Buffer.from("808182838485868788898a8b8c8d8e8f909192939495969798999a9b9c9d9e9f", "hex");
  const nonce = Buffer.from("404142434445464748494a4b4c4d4e4f5051525354555657", "hex");
  const aad = Buffer.from("50515253c0c1c2c3c4c5c6c7", "hex");
  const plain = Buffer.from("4c616469657320616e642047656e746c656d656e206f662074686520636c617373206f66202739393a204966204920636f756c64206f6666657220796f75206f6e6c79206f6e652074697020666f7220746865206675747572652c2073756e73637265656e20776f756c642062652069742e", "hex");
  const draft = Buffer.from("bd6d179d3e83d43b9576579493c0e939572a1700252bfaccbed2902c21396cbb731c7f1b0b4aa6440bf3a82f4eda7e39ae64c6708c54c216cb96b72e1213b4522f8c9ba40db5d945b11b69b982c1bb9e3f3fac2bc369488f76b2383565d3fff921f9664c97637da9768812f615c68b13b52ec0875924c1c7987947deafd8780acf49", "hex");
  assert.equal(key.length, 32);
  assert.equal(nonce.length, 24);
  assert.equal(plain.toString("utf8").startsWith("Ladies and Gentlemen"), true);
  const encryptRaw = crypto.mod.xchacha20_poly1305_encrypt as (
    key: Uint8Array,
    nonce: Uint8Array,
    plaintext: Uint8Array,
    aad: Uint8Array,
  ) => Uint8Array;
  const ours = Buffer.from(encryptRaw(key, nonce, plain, aad));
  const sodium = libsodiumSeal(key, nonce, aad, plain);
  assertSameBytes(ours, draft, "xchacha draft");
  assertSameBytes(sodium, draft, "libsodium draft");

  const salt = Buffer.from("salt-oracle!!!!");
  const encrypt = crypto.mod.aead_encrypt_with_header as (
    algorithm: number,
    key: Uint8Array,
    salt: Uint8Array,
    nonce: Uint8Array,
    plaintext: Uint8Array,
    aad: Uint8Array,
  ) => Uint8Array;
  const extract = crypto.mod.aead_extract_ciphertext as (data: Uint8Array) => Uint8Array;
  const decrypt = crypto.mod.aead_decrypt_with_header as (data: Uint8Array, key: Uint8Array, aad: Uint8Array) => Uint8Array;
  const packed = encrypt(3, key, salt, nonce, plain, aad);
  const extracted = Buffer.from(extract(packed));
  assertSameBytes(extracted, draft, "header ciphertext");
  assertSameBytes(Buffer.from(decrypt(packed, key, aad)), plain, "header decrypt");
  const headerLen = packed.length - extracted.length;
  const foreign = new Uint8Array(headerLen + sodium.length);
  foreign.set(packed.subarray(0, headerLen), 0);
  foreign.set(sodium, headerLen);
  assertSameBytes(Buffer.from(decrypt(foreign, key, aad)), plain, "libsodium in our header");
}));

/**
 * MDT3 is this site's container. No second writer exists. A chunk is still
 * standard AEAD: nonce is the header prefix plus a big-endian counter, and
 * the AAD is the whole header plus 0x00 or 0x01 for the final chunk. Node
 * crypto (OpenSSL) seals AES-256-GCM and ChaCha20-Poly1305. libsodium seals
 * XChaCha20-Poly1305. Version 2 stores Argon2id cost in the header, so those
 * bytes are in the AAD too. The key is supplied; Argon2 is not run here.
 */
test("MDT3 container chunks match Node and libsodium", (t) => afterWasm(async () => {
  const crypto = await loadDomain("cryptography", "cryptography.js");
  if (!crypto) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const key = Buffer.from("0123456789abcdef0123456789abcdef");
  const salt = Buffer.from("salt-oracle!!!!!");
  const plain = Buffer.from("0123456789XY");
  const chunkSize = 8;
  assert.equal(key.length, 32);
  assert.equal(salt.length, 16);
  assert.equal(plain.length, 12);

  const pack = crypto.mod.aead_stream3_header_pack as (
    algorithm: number,
    kdfId: number,
    salt: Uint8Array,
    prefix: Uint8Array,
    chunkSize: number,
  ) => Uint8Array;
  const packKdf = crypto.mod.aead_stream3_header_pack_kdf as (
    algorithm: number,
    salt: Uint8Array,
    prefix: Uint8Array,
    chunkSize: number,
    memKib: number,
    iterations: number,
    lanes: number,
  ) => Uint8Array;
  const encryptChunk = crypto.mod.aead_stream3_encrypt_chunk as (
    header: Uint8Array,
    key: Uint8Array,
    counter: bigint,
    isFinal: boolean,
    plaintext: Uint8Array,
  ) => Uint8Array;
  const decryptChunk = crypto.mod.aead_stream3_decrypt_chunk as (
    header: Uint8Array,
    key: Uint8Array,
    counter: bigint,
    isFinal: boolean,
    ciphertext: Uint8Array,
  ) => Uint8Array;

  function headerBytes(
    algorithm: number,
    prefix: Buffer,
    params?: { memKib: number; iterations: number; lanes: number },
  ): Buffer {
    const fixed = params ? 24 : 15;
    const out = Buffer.alloc(fixed + salt.length + prefix.length);
    out.write("MDT3", 0, "ascii");
    out[4] = params ? 2 : 1;
    out[5] = algorithm;
    out[6] = 1;
    out.writeUInt16LE(salt.length, 7);
    out.writeUInt16LE(prefix.length, 9);
    out.writeUInt32LE(chunkSize, 11);
    let offset = 15;
    if (params) {
      out.writeUInt32LE(params.memKib, 15);
      out.writeUInt32LE(params.iterations, 19);
      out[23] = params.lanes;
      offset = 24;
    }
    salt.copy(out, offset);
    prefix.copy(out, offset + salt.length);
    return out;
  }

  function chunkNonce(prefix: Buffer, counter: number): Buffer {
    const nonce = Buffer.alloc(prefix.length + 8);
    prefix.copy(nonce, 0);
    nonce.writeBigUInt64BE(BigInt(counter), prefix.length);
    return nonce;
  }

  function chunkAad(header: Buffer, isFinal: boolean): Buffer {
    return Buffer.concat([header, Buffer.from([isFinal ? 1 : 0])]);
  }

  function nodeSeal(name: string, nonce: Buffer, aad: Buffer, part: Buffer): Buffer {
    const cipher = createCipheriv(name as "aes-256-gcm", key, nonce, { authTagLength: 16 });
    cipher.setAAD(aad);
    return Buffer.concat([cipher.update(part), cipher.final(), cipher.getAuthTag()]);
  }

  function outsideSeal(algorithm: number, nodeName: string | null, prefix: Buffer, header: Buffer, counter: number, isFinal: boolean, part: Buffer): Buffer {
    const nonce = chunkNonce(prefix, counter);
    const aad = chunkAad(header, isFinal);
    if (nodeName) return nodeSeal(nodeName, nonce, aad, part);
    return libsodiumSeal(key, nonce, aad, part);
  }

  const parts: [Buffer, boolean, number][] = [
    [plain.subarray(0, chunkSize), false, 0],
    [plain.subarray(chunkSize), true, 1],
  ];
  const algorithms: [number, string | null, Buffer, number][] = [
    [1, "aes-256-gcm", Buffer.from("pre1"), 35],
    [2, "chacha20-poly1305", Buffer.from("pre2"), 35],
    [3, null, Buffer.from("prefix-16-bytes!"), 47],
  ];
  for (const [algorithm, nodeName, prefix, headerLen] of algorithms) {
    assert.equal(prefix.length + 8, algorithm === 3 ? 24 : 12);
    const expected = headerBytes(algorithm, prefix);
    assert.equal(expected.length, headerLen, `header ${algorithm}`);
    const packed = Buffer.from(pack(algorithm, 1, salt, prefix, chunkSize));
    assertSameBytes(packed, expected, `pack ${algorithm}`);
    for (const [part, isFinal, counter] of parts) {
      const foreign = outsideSeal(algorithm, nodeName, prefix, expected, counter, isFinal, part);
      const ours = Buffer.from(encryptChunk(copyBytes(packed), key, BigInt(counter), isFinal, part));
      assertSameBytes(ours, foreign, `chunk ${algorithm} ${counter}`);
      const opened = Buffer.from(decryptChunk(copyBytes(packed), key, BigInt(counter), isFinal, foreign));
      assertSameBytes(opened, part, `open ${algorithm} ${counter}`);
    }
    const emptyForeign = outsideSeal(algorithm, nodeName, prefix, expected, 0, true, Buffer.alloc(0));
    const emptyOurs = Buffer.from(encryptChunk(copyBytes(packed), key, 0n, true, Buffer.alloc(0)));
    assert.equal(emptyOurs.length, 16, `empty tag ${algorithm}`);
    assertSameBytes(emptyOurs, emptyForeign, `empty ${algorithm}`);
    const emptyOpened = Buffer.from(decryptChunk(copyBytes(packed), key, 0n, true, emptyForeign));
    assert.equal(emptyOpened.length, 0);
  }

  const prefix = Buffer.from("pre1");
  const params = { memKib: 19 * 1024, iterations: 2, lanes: 4 };
  const expectedV2 = headerBytes(1, prefix, params);
  assert.equal(expectedV2.length, 44);
  assert.equal(expectedV2[4], 2);
  const packedV2 = Buffer.from(packKdf(1, salt, prefix, chunkSize, params.memKib, params.iterations, params.lanes));
  assertSameBytes(packedV2, expectedV2, "pack v2");
  for (const [part, isFinal, counter] of parts) {
    const foreign = outsideSeal(1, "aes-256-gcm", prefix, expectedV2, counter, isFinal, part);
    const ours = Buffer.from(encryptChunk(copyBytes(packedV2), key, BigInt(counter), isFinal, part));
    assertSameBytes(ours, foreign, `v2 chunk ${counter}`);
    const opened = Buffer.from(decryptChunk(copyBytes(packedV2), key, BigInt(counter), isFinal, foreign));
    assertSameBytes(opened, part, `v2 open ${counter}`);
  }
}));

/**
 * MDT2 is the legacy container. The chunk nonce is still the prefix plus a
 * big-endian counter. The AAD is empty, so the header is not authenticated.
 * Node crypto seals AES-256-GCM and ChaCha20-Poly1305. libsodium seals
 * XChaCha20-Poly1305. A version-2 header with the MDT2 magic is refused.
 * The key is supplied; Argon2 is not run here.
 */
test("MDT2 container chunks match Node and libsodium with an empty AAD", (t) => afterWasm(async () => {
  const crypto = await loadDomain("cryptography", "cryptography.js");
  if (!crypto) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const key = Buffer.from("0123456789abcdef0123456789abcdef");
  const salt = Buffer.from("salt-oracle!!!!!");
  const plain = Buffer.from("0123456789XY");
  const chunkSize = 8;
  const emptyAad = Buffer.alloc(0);
  assert.equal(key.length, 32);
  assert.equal(salt.length, 16);

  const pack = crypto.mod.aead_stream_header_pack as (
    algorithm: number,
    kdfId: number,
    salt: Uint8Array,
    prefix: Uint8Array,
    chunkSize: number,
  ) => Uint8Array;
  const info = crypto.mod.aead_stream_header_info as (data: Uint8Array) => Uint32Array;
  const encryptChunk = crypto.mod.aead_stream_encrypt_chunk as (
    algorithm: number,
    key: Uint8Array,
    prefix: Uint8Array,
    counter: bigint,
    plaintext: Uint8Array,
    aad: Uint8Array,
  ) => Uint8Array;
  const decryptChunk = crypto.mod.aead_stream_decrypt_chunk as (
    algorithm: number,
    key: Uint8Array,
    prefix: Uint8Array,
    counter: bigint,
    ciphertext: Uint8Array,
    aad: Uint8Array,
  ) => Uint8Array;

  function headerBytes(algorithm: number, prefix: Buffer): Buffer {
    const out = Buffer.alloc(15 + salt.length + prefix.length);
    out.write("MDT2", 0, "ascii");
    out[4] = 1;
    out[5] = algorithm;
    out[6] = 1;
    out.writeUInt16LE(salt.length, 7);
    out.writeUInt16LE(prefix.length, 9);
    out.writeUInt32LE(chunkSize, 11);
    salt.copy(out, 15);
    prefix.copy(out, 15 + salt.length);
    return out;
  }

  function chunkNonce(prefix: Buffer, counter: number): Buffer {
    const nonce = Buffer.alloc(prefix.length + 8);
    prefix.copy(nonce, 0);
    nonce.writeBigUInt64BE(BigInt(counter), prefix.length);
    return nonce;
  }

  function nodeSeal(name: string, nonce: Buffer, aad: Buffer, part: Buffer): Buffer {
    const cipher = createCipheriv(name as "aes-256-gcm", key, nonce, { authTagLength: 16 });
    cipher.setAAD(aad);
    return Buffer.concat([cipher.update(part), cipher.final(), cipher.getAuthTag()]);
  }

  function outsideSeal(nodeName: string | null, prefix: Buffer, counter: number, part: Buffer): Buffer {
    const nonce = chunkNonce(prefix, counter);
    if (nodeName) return nodeSeal(nodeName, nonce, emptyAad, part);
    return libsodiumSeal(key, nonce, emptyAad, part);
  }

  const parts: [Buffer, number][] = [
    [plain.subarray(0, chunkSize), 0],
    [plain.subarray(chunkSize), 1],
  ];
  const algorithms: [number, string | null, Buffer, number][] = [
    [1, "aes-256-gcm", Buffer.from("pre1"), 35],
    [2, "chacha20-poly1305", Buffer.from("pre2"), 35],
    [3, null, Buffer.from("prefix-16-bytes!"), 47],
  ];
  for (const [algorithm, nodeName, prefix, headerLen] of algorithms) {
    const expected = headerBytes(algorithm, prefix);
    assert.equal(expected.length, headerLen, `header ${algorithm}`);
    const packed = Buffer.from(pack(algorithm, 1, salt, prefix, chunkSize));
    assertSameBytes(packed, expected, `pack ${algorithm}`);
    const fields = info(packed);
    assert.equal(fields[4], chunkSize, `chunk ${algorithm}`);
    assert.equal(fields[5], headerLen, `length ${algorithm}`);
    assert.equal(fields[6], 2, `format ${algorithm}`);
    assert.equal(fields[7], 0);
    assert.equal(fields[8], 0);
    assert.equal(fields[9], 0);
    for (const [part, counter] of parts) {
      const foreign = outsideSeal(nodeName, prefix, counter, part);
      const ours = Buffer.from(encryptChunk(algorithm, key, prefix, BigInt(counter), part, emptyAad));
      assertSameBytes(ours, foreign, `chunk ${algorithm} ${counter}`);
      const opened = Buffer.from(decryptChunk(algorithm, key, prefix, BigInt(counter), foreign, emptyAad));
      assertSameBytes(opened, part, `open ${algorithm} ${counter}`);
      const authenticated = Buffer.concat([expected, Buffer.from([counter === 1 ? 1 : 0])]);
      const bound = nodeName
        ? nodeSeal(nodeName, chunkNonce(prefix, counter), authenticated, part)
        : libsodiumSeal(key, chunkNonce(prefix, counter), authenticated, part);
      assert.equal(foreign.equals(bound), false, `empty AAD differs ${algorithm} ${counter}`);
      assert.throws(
        () => decryptChunk(algorithm, key, prefix, BigInt(counter), foreign, authenticated),
        `header AAD must not open ${algorithm} ${counter}`,
      );
    }
    const emptyForeign = outsideSeal(nodeName, prefix, 0, Buffer.alloc(0));
    const emptyOurs = Buffer.from(encryptChunk(algorithm, key, prefix, 0n, Buffer.alloc(0), emptyAad));
    assert.equal(emptyOurs.length, 16, `empty tag ${algorithm}`);
    assertSameBytes(emptyOurs, emptyForeign, `empty ${algorithm}`);
  }

  const packKdf = crypto.mod.aead_stream3_header_pack_kdf as (
    algorithm: number,
    salt: Uint8Array,
    prefix: Uint8Array,
    chunkSize: number,
    memKib: number,
    iterations: number,
    lanes: number,
  ) => Uint8Array;
  const v2 = Buffer.from(packKdf(1, salt, Buffer.from("pre1"), chunkSize, 19 * 1024, 2, 4));
  v2[0] = 0x4d;
  v2[1] = 0x44;
  v2[2] = 0x54;
  v2[3] = 0x32;
  assert.equal(v2.subarray(0, 4).toString("ascii"), "MDT2");
  assert.throws(() => info(v2), /unsupported version/);
}));

interface RadixOpen {
  text: string;
  base: number;
  to: number;
}

interface RadixLoose extends RadixOpen {
  /** A spelling int() accepts for the same integer. */
  plain: string;
}

interface RadixReject {
  text: string;
  base: number;
  code: string;
}

interface RadixWidthJob {
  text: string;
  base: number;
  to: number;
  width: RadixWidth;
  signed: boolean;
}

interface PyRadixSpell {
  ok: true;
  value: string;
  spells: Record<string, string>;
  b: string;
  o: string;
  x: string;
  X: string;
}

interface PyRadixFail {
  ok: false;
  error: string;
}

interface PyRadixWidth extends PyRadixSpell {
  fits: boolean;
  pattern: string;
  decimal: string;
  valueB: string;
  valueX: string;
}

interface PyRadix {
  open: (PyRadixSpell | PyRadixFail)[];
  loose: (PyRadixFail | PyRadixSpell)[];
  plain: PyRadixSpell[];
  reject: PyRadixFail[];
  bases: (PyRadixSpell | PyRadixFail)[];
  widths: (PyRadixWidth | PyRadixFail)[];
  negpad: string;
  ones4097: PyRadixSpell;
}

function pythonRadix(payload: {
  open: { text: string; base: number }[];
  loose: { text: string; base: number }[];
  plain: { text: string; base: number }[];
  reject: { text: string; base: number }[];
  bases: { text: string; base: number }[];
  widths: { text: string; base: number; width: number; signed: boolean }[];
  ones4097: string;
}): PyRadix {
  const result = spawnSync("python3", ["-c", `
import json, sys
payload = json.loads(sys.stdin.read())
digits = "0123456789abcdefghijklmnopqrstuvwxyz"
bases = (2, 3, 8, 10, 12, 16, 36)

def spell(value, base):
    if value < 0:
        return "-" + spell(-value, base)
    if value == 0:
        return "0"
    chars = []
    while value:
        value, rem = divmod(value, base)
        chars.append(digits[rem])
    return "".join(reversed(chars))

def pack(text, base):
    try:
        n = int(text, base)
    except ValueError as exc:
        return {"ok": False, "error": str(exc)}
    return {
        "ok": True,
        "value": str(n),
        "spells": {str(b): spell(n, b) for b in bases},
        "b": format(n, "b"),
        "o": format(n, "o"),
        "x": format(n, "x"),
        "X": format(n, "X"),
    }

def pack_width(text, base, width, signed):
    try:
        n = int(text, base)
    except ValueError as exc:
        return {"ok": False, "error": str(exc)}
    mod = 1 << width
    half = mod >> 1
    if n < 0:
        fits = bool(signed) and n >= -half
        pattern = n % mod
    else:
        fits = n < mod
        pattern = n
    decimal = str(pattern - mod) if signed and pattern >= half else str(pattern)
    body = pack(str(pattern), 10)
    body.update({
        "fits": fits,
        "pattern": str(pattern),
        "decimal": decimal,
        "value": str(n),
        "valueB": format(n, "b"),
        "valueX": format(n, "x"),
    })
    return body

print(json.dumps({
    "open": [pack(row["text"], row["base"]) for row in payload["open"]],
    "loose": [pack(row["text"], row["base"]) for row in payload["loose"]],
    "plain": [pack(row["text"], row["base"]) for row in payload["plain"]],
    "reject": [pack(row["text"], row["base"]) for row in payload["reject"]],
    "bases": [pack(row["text"], row["base"]) for row in payload["bases"]],
    "widths": [pack_width(row["text"], row["base"], row["width"], row["signed"]) for row in payload["widths"]],
    "negpad": format(-1, "08b"),
    "ones4097": pack(payload["ones4097"], 10),
}, ensure_ascii=False))
`], {
    input: JSON.stringify(payload),
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Error(result.stderr || `python3 exited ${result.status}`);
  }
  return JSON.parse(result.stdout) as PyRadix;
}

function radixCode(error: unknown): string {
  assert.ok(error instanceof LocalToolError);
  return error.code;
}

/**
 * An open integer matches int() and a divmod spelling in bases 2–36.
 * One underscore between digits matches. A doubled, leading, or trailing
 * underscore is removed here. Base 0 is rejected here. A word width shows
 * the bit pattern; format() of a negative value writes a minus sign.
 * Signed mode reinterprets the high bit. Hex stays lowercase.
 */
test("radix conversion matches Python int except stray underscores and a word width", () => {
  const open: RadixOpen[] = [
    { text: "0", base: 10, to: 16 },
    { text: "-0", base: 10, to: 2 },
    { text: "+0", base: 10, to: 8 },
    { text: "255", base: 10, to: 16 },
    { text: "-255", base: 10, to: 16 },
    { text: "ff", base: 16, to: 10 },
    { text: "FF", base: 16, to: 36 },
    { text: "0xff", base: 16, to: 2 },
    { text: "0XFF", base: 16, to: 8 },
    { text: "-0xff", base: 16, to: 10 },
    { text: "+0xff", base: 16, to: 36 },
    { text: "0b1010", base: 2, to: 10 },
    { text: "0B1010", base: 2, to: 16 },
    { text: "0o755", base: 8, to: 10 },
    { text: "0O755", base: 8, to: 16 },
    { text: "0b10", base: 16, to: 10 },
    { text: "0B_10", base: 16, to: 10 },
    { text: "1_000", base: 10, to: 16 },
    { text: "1_0_0", base: 10, to: 2 },
    { text: "ff_ff", base: 16, to: 10 },
    { text: "f_f_f_f", base: 16, to: 10 },
    { text: "0x_ff", base: 16, to: 10 },
    { text: "0b_1010", base: 2, to: 16 },
    { text: "0o_755", base: 8, to: 10 },
    { text: "+1_0", base: 10, to: 16 },
    { text: "-1_0", base: 16, to: 10 },
    { text: "0_0", base: 10, to: 2 },
    { text: "10_0", base: 16, to: 10 },
    { text: "0x0_ff", base: 16, to: 10 },
    { text: "00_ff", base: 16, to: 10 },
    { text: "zz", base: 36, to: 16 },
    { text: "ZZ", base: 36, to: 10 },
    { text: "10", base: 36, to: 10 },
    { text: "10", base: 2, to: 10 },
    { text: "  255  ", base: 10, to: 16 },
    { text: "\t255\n", base: 10, to: 2 },
    { text: "\u00a0255", base: 10, to: 16 },
    { text: "000ff", base: 16, to: 10 },
    { text: "00", base: 10, to: 16 },
    { text: "9".repeat(40), base: 10, to: 16 },
    { text: `1${"0".repeat(20)}`, base: 16, to: 10 },
    { text: "1".repeat(4096), base: 10, to: 16 },
  ];
  const loose: RadixLoose[] = [
    { text: "1__000", base: 10, to: 16, plain: "1000" },
    { text: "ff__ff", base: 16, to: 10, plain: "ffff" },
    { text: "0x__ff", base: 16, to: 10, plain: "ff" },
    { text: "_10", base: 10, to: 2, plain: "10" },
    { text: "10_", base: 10, to: 16, plain: "10" },
    { text: "ff_", base: 16, to: 10, plain: "ff" },
    { text: "_ff", base: 16, to: 10, plain: "ff" },
    { text: "1_", base: 10, to: 10, plain: "1" },
    { text: "0xFF_", base: 16, to: 10, plain: "ff" },
    { text: "-_1", base: 10, to: 16, plain: "-1" },
    { text: "+_10", base: 10, to: 2, plain: "10" },
    { text: "0_xff", base: 16, to: 10, plain: "ff" },
    { text: "1_".repeat(2048), base: 10, to: 16, plain: "1".repeat(2048) },
  ];
  const reject: RadixReject[] = [
    { text: "", base: 10, code: "empty" },
    { text: " ", base: 10, code: "empty" },
    { text: "_", base: 10, code: "empty" },
    { text: "__", base: 16, code: "empty" },
    { text: "+", base: 10, code: "bad-digit" },
    { text: "-", base: 10, code: "bad-digit" },
    { text: "1g", base: 16, code: "bad-digit" },
    { text: "2", base: 2, code: "bad-digit" },
    { text: "0x", base: 16, code: "bad-digit" },
    { text: "0x-ff", base: 16, code: "bad-digit" },
    { text: "--1", base: 10, code: "bad-digit" },
    { text: "0o10", base: 16, code: "bad-digit" },
    { text: "0x10", base: 10, code: "bad-digit" },
    { text: "1 0", base: 10, code: "bad-digit" },
  ];
  const bases = [
    { text: "10", base: 0 },
    { text: "0xff", base: 0 },
    { text: "0b10", base: 0 },
    { text: "10", base: 1 },
    { text: "10", base: 37 },
  ];
  const widths: RadixWidthJob[] = [
    { text: "255", base: 10, to: 16, width: 8, signed: false },
    { text: "255", base: 10, to: 2, width: 16, signed: false },
    { text: "255", base: 10, to: 16, width: 8, signed: true },
    { text: "1", base: 10, to: 2, width: 8, signed: false },
    { text: "0", base: 10, to: 16, width: 8, signed: false },
    { text: "0", base: 10, to: 16, width: 16, signed: true },
    { text: "0", base: 10, to: 16, width: 32, signed: false },
    { text: "0", base: 10, to: 16, width: 64, signed: true },
    { text: "-1", base: 10, to: 10, width: 8, signed: true },
    { text: "-1", base: 10, to: 16, width: 16, signed: true },
    { text: "-1", base: 10, to: 16, width: 32, signed: true },
    { text: "-1", base: 10, to: 16, width: 64, signed: true },
    { text: "-128", base: 10, to: 2, width: 8, signed: true },
    { text: "127", base: 10, to: 2, width: 8, signed: true },
    { text: "128", base: 10, to: 10, width: 8, signed: true },
    { text: "80", base: 16, to: 2, width: 8, signed: true },
    { text: "256", base: 10, to: 10, width: 8, signed: true },
    { text: "256", base: 10, to: 10, width: 8, signed: false },
    { text: "-1", base: 10, to: 10, width: 8, signed: false },
    { text: "-129", base: 10, to: 10, width: 8, signed: true },
    { text: "7fffffffffffffff", base: 16, to: 10, width: 64, signed: true },
    { text: "8000000000000000", base: 16, to: 16, width: 64, signed: true },
    { text: "10000000000000000", base: 16, to: 10, width: 64, signed: false },
    { text: "-9223372036854775808", base: 10, to: 16, width: 64, signed: true },
    { text: "-9223372036854775809", base: 10, to: 10, width: 64, signed: true },
  ];
  const py = pythonRadix({
    open,
    loose,
    plain: loose.map((row) => ({ text: row.plain, base: row.base })),
    reject,
    bases,
    widths,
    ones4097: "1".repeat(4097),
  });

  assert.equal(py.negpad, "-0000001");
  for (let i = 0; i < open.length; i++) {
    const job = open[i];
    const row = py.open[i];
    assert.equal(row.ok, true, job.text);
    if (!row.ok) continue;
    const got = convertRadix(job.text, job.base, job.to, 0, false);
    assert.equal(got.decimal, row.value, job.text);
    assert.equal(got.binary, row.spells["2"], job.text);
    assert.equal(got.octal, row.spells["8"], job.text);
    assert.equal(got.hex, row.spells["16"], job.text);
    assert.equal(got.target, row.spells[String(job.to)], job.text);
    assert.equal(row.spells["2"], row.b, job.text);
    assert.equal(row.spells["8"], row.o, job.text);
    assert.equal(row.spells["16"], row.x, job.text);
    assert.equal(row.X, row.x.toUpperCase(), job.text);
    assert.equal(got.hex, row.x, job.text);
  }
  assert.equal(convertRadix("FF", 16, 16, 0, false).hex, "ff");
  assert.equal(convertRadix("255", 10, 16, 0, false).hex, "ff");

  for (let i = 0; i < loose.length; i++) {
    const job = loose[i];
    const rejected = py.loose[i];
    const accepted = py.plain[i];
    assert.equal(rejected.ok, false, job.text);
    if (rejected.ok) continue;
    assert.match(rejected.error, /^invalid literal for int\(\)/, job.text);
    assert.equal(accepted.ok, true, job.plain);
    if (!accepted.ok) continue;
    const got = convertRadix(job.text, job.base, job.to, 0, false);
    const plain = convertRadix(job.plain, job.base, job.to, 0, false);
    assert.deepEqual(got, plain, job.text);
    assert.equal(got.decimal, accepted.value, job.text);
    assert.equal(got.hex, accepted.x, job.text);
  }

  for (let i = 0; i < reject.length; i++) {
    const job = reject[i];
    const row = py.reject[i];
    assert.equal(row.ok, false, JSON.stringify(job.text));
    if (!row.ok) assert.match(row.error, /^invalid literal for int\(\)/, JSON.stringify(job.text));
    assert.equal(radixCode(catchRadix(() => convertRadix(job.text, job.base, 10, 0, false))), job.code, JSON.stringify(job.text));
  }

  for (let i = 0; i < bases.length; i++) {
    const job = bases[i];
    const row = py.bases[i];
    assert.equal(radixCode(catchRadix(() => convertRadix(job.text, job.base, 10, 0, false))), "bad-base", `${job.text} base ${job.base}`);
    if (job.base === 0) {
      assert.equal(row.ok, true, job.text);
      if (row.ok) {
        assert.equal(row.value, job.text === "10" ? "10" : job.text === "0xff" ? "255" : "2");
      }
    } else {
      assert.equal(row.ok, false, String(job.base));
      if (!row.ok) assert.equal(row.error, "int() base must be >= 2 and <= 36, or 0");
    }
  }

  assert.equal(radixCode(catchRadix(() => convertRadix("1".repeat(4097), 10, 10, 0, false))), "too-long");
  assert.equal(py.ones4097.ok, true);
  if (py.ones4097.ok) assert.equal(py.ones4097.value, "1".repeat(4097));

  for (let i = 0; i < widths.length; i++) {
    const job = widths[i];
    const row = py.widths[i];
    assert.equal(row.ok, true, job.text);
    if (!row.ok) continue;
    const label = `${job.text} w${job.width} signed=${job.signed}`;
    if (!row.fits) {
      assert.equal(radixCode(catchRadix(() => convertRadix(job.text, job.base, job.to, job.width, job.signed))), "overflow", label);
      continue;
    }
    const got = convertRadix(job.text, job.base, job.to, job.width, job.signed);
    const half = 1n << BigInt(job.width - 1);
    assert.equal(got.decimal, row.decimal, label);
    assert.equal(got.binary, row.spells["2"].padStart(job.width, "0"), label);
    assert.equal(got.octal, row.spells["8"].padStart(Math.ceil(job.width / 3), "0"), label);
    assert.equal(got.hex, row.spells["16"].padStart(job.width / 4, "0"), label);
    assert.equal(got.target, row.spells[String(job.to)], label);
    assert.equal(row.spells["2"], row.b, label);
    assert.equal(row.spells["16"], row.x, label);
    if (BigInt(row.value) < 0n) {
      assert.equal(row.valueB.startsWith("-"), true, label);
      assert.equal(got.binary.startsWith("-"), false, label);
      assert.notEqual(got.binary, row.valueB, label);
      assert.equal(got.decimal, row.value, label);
    } else if (job.signed && BigInt(row.value) >= half) {
      assert.notEqual(got.decimal, row.value, label);
      assert.equal(got.decimal, String(BigInt(row.value) - (1n << BigInt(job.width))), label);
    } else {
      assert.equal(got.decimal, row.value, label);
    }
  }

  const minusOne = convertRadix("-1", 10, 10, 8, true);
  assert.equal(minusOne.binary, "11111111");
  assert.equal(minusOne.decimal, "-1");
  assert.equal(minusOne.target, "255");
  const narrow = convertRadix("1", 10, 2, 8, false);
  assert.equal(narrow.binary, "00000001");
  assert.equal(narrow.octal, "001");
  assert.equal(narrow.hex, "01");
  assert.equal(narrow.target, "1");
  assert.equal(convertRadix("255", 10, 16, 16, false).hex, "00ff");
  assert.equal(convertRadix("128", 10, 2, 8, true).decimal, "-128");
  assert.equal(convertRadix("128", 10, 2, 8, true).binary, "10000000");
});

function catchRadix(run: () => unknown): unknown {
  try {
    run();
    return undefined;
  } catch (error) {
    return error;
  }
}

interface PyUnixSweep {
  tail: string;
  octal: string;
  bare: string;
  head: string;
  reg: string;
  imode: number;
}

interface PyUnixIntOk {
  ok: true;
  value: number;
  mode?: string;
  imode?: number;
  modeError?: string;
}

interface PyUnixIntFail {
  ok: false;
  error: string;
}

interface PyUnixType {
  name: string;
  perm: number;
  mode: string;
  imode: number;
}

interface PyUnixSpecial {
  label: string;
  ok: boolean;
  mode?: string;
  imode?: number;
  error?: string;
}

interface PyUnix {
  sweep: PyUnixSweep[];
  shared: (PyUnixIntOk | PyUnixIntFail)[];
  wide: (PyUnixIntOk | PyUnixIntFail)[];
  reject: (PyUnixIntOk | PyUnixIntFail)[];
  empty: (PyUnixIntOk | PyUnixIntFail)[];
  symbolic: (PyUnixIntOk | PyUnixIntFail)[];
  types: PyUnixType[];
  specials: PyUnixSpecial[];
}

/** Python 3 stat.filemode, S_IMODE, and int(text, 8) for the Unix mode page. */
function pythonUnix(payload: {
  shared: string[];
  wide: string[];
  reject: string[];
  empty: string[];
  symbolic: string[];
}): PyUnix {
  const result = spawnSync("python3", ["-c", `
import json, stat, sys
payload = json.loads(sys.stdin.read())

def pack(text):
    try:
        n = int(text, 8)
    except ValueError as exc:
        return {"ok": False, "error": str(exc)}
    body = {"ok": True, "value": n}
    try:
        body["mode"] = stat.filemode(n)
        body["imode"] = stat.S_IMODE(n)
    except OverflowError as exc:
        body["modeError"] = str(exc)
    return body

def special(label, n):
    try:
        return {"label": label, "ok": True, "mode": stat.filemode(n), "imode": stat.S_IMODE(n)}
    except OverflowError as exc:
        return {"label": label, "ok": False, "error": str(exc)}

sweep = []
for i in range(4096):
    bare = stat.filemode(i)
    reg = stat.filemode(stat.S_IFREG | i)
    sweep.append({
        "tail": bare[1:],
        "octal": format(i, "04o"),
        "bare": format(i, "o"),
        "head": bare[0],
        "reg": reg,
        "imode": stat.S_IMODE(stat.S_IFREG | i),
    })

types = []
for name, bits in (
    ("reg", stat.S_IFREG),
    ("dir", stat.S_IFDIR),
    ("lnk", stat.S_IFLNK),
    ("sock", stat.S_IFSOCK),
    ("blk", stat.S_IFBLK),
    ("chr", stat.S_IFCHR),
    ("fifo", stat.S_IFIFO),
):
    for perm in (0, 0o755, 0o4644):
        types.append({
            "name": name,
            "perm": perm,
            "mode": stat.filemode(bits | perm),
            "imode": stat.S_IMODE(bits | perm),
        })

print(json.dumps({
    "sweep": sweep,
    "shared": [pack(text) for text in payload["shared"]],
    "wide": [pack(text) for text in payload["wide"]],
    "reject": [pack(text) for text in payload["reject"]],
    "empty": [pack(text) for text in payload["empty"]],
    "symbolic": [pack(text) for text in payload["symbolic"]],
    "types": types,
    "specials": [
        special("neg", -1),
        special("bit32", (1 << 32) | 0o755),
        special("bit64", (1 << 64) | 0o755),
        special("fifo", 0o10000),
        special("unknown", 0o170000),
        special("unknownPerm", 0o170000 | 0o755),
    ],
}, ensure_ascii=False))
`], {
    input: JSON.stringify(payload),
    encoding: "utf8",
    maxBuffer: 8 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Error(result.stderr || `python3 exited ${result.status}`);
  }
  return JSON.parse(result.stdout) as PyUnix;
}

function unixCode(error: unknown): string {
  assert.ok(error instanceof LocalToolError);
  return error.code;
}

function catchUnix(run: () => unknown): unknown {
  try {
    run();
    return undefined;
  } catch (error) {
    return error;
  }
}

/**
 * The nine permission characters match stat.filemode for modes 0..0o7777.
 * Four octal digits match format(n, "04o"). The file-type column is not
 * parsed here. A sign, one underscore, and a length other than three or
 * four octal digits are rejected here. filemode of a negative mode raises
 * OverflowError.
 */
test("unix mode matches Python stat.filemode except the file type and loose octal", () => {
  const typeLetter: Record<string, string> = {
    reg: "-",
    dir: "d",
    lnk: "l",
    sock: "s",
    blk: "b",
    chr: "c",
    fifo: "p",
  };
  const shared = [
    "755", "0755", "0o755", "0O755", "0o0755", "0O0755",
    "  0o755\n", "\u00a0755", "755\n", "\t0755", "0o755 ",
    "4755", "2755", "1755", "4644", "7644", "7777", "1000", "1001",
    "001", "0001", "0007", "0111", "0000", "0644",
  ];
  const wide = [
    "+755", "+0755", "+0o755", "+0o0755",
    "-755", "-0o755", "-0755",
    "7_55", "7_5_5", "0o_755",
    "0", "1", "7", "07", "01", "10", "77",
    "00755", "000755", "00000", "01000",
    "10000", "0o10000", "010000",
  ];
  const reject = [
    "0o755_", "75__5", "_755", "755_", "0o", "888", "7 55", "0o 755",
    "8", "88", "0008", "0o8", "0o888",
    "-rwxr-xr-x", "drwxr-xr-x", "rwxrwxrw", "rwt------", "rwxr-xr-s",
    "RWXR-XR-X", "u+x",
  ];
  const empty = ["", " ", "\n", "\t", "\u00a0"];
  const symbolic = [
    "rwxr-xr-x", "  rwxr-xr-x", "\trwxr-xr-x\n",
    "rwSr--r--", "rwSr-Sr-T", "rwsrwsrwt", "--------T", "--------t",
    "rw-r--r--", "--x--x--x",
  ];
  const py = pythonUnix({ shared, wide, reject, empty, symbolic });
  assert.equal(py.sweep.length, 4096);

  for (let i = 0; i < py.sweep.length; i++) {
    const row = py.sweep[i];
    const got = unixModeFromBits(i);
    assert.equal(row.head, "?", String(i));
    assert.equal(row.reg[0], "-", String(i));
    assert.equal(row.reg.slice(1), row.tail, String(i));
    assert.equal(row.imode, i, String(i));
    assert.equal(got.symbolic, row.tail, String(i));
    assert.equal(got.symbolic.length, 9, String(i));
    assert.equal(got.octal, row.octal, String(i));
    assert.equal(parseUnixMode(got.symbolic).bits, i, String(i));
    assert.equal(parseUnixMode(got.octal).bits, i, String(i));
    assert.equal(parseUnixMode(`0o${got.octal}`).bits, i, String(i));
    assert.equal(parseUnixMode(`0O${got.octal}`).bits, i, String(i));
    if (i < 0o1000) assert.equal(parseUnixMode(got.octal.slice(1)).bits, i, String(i));
    if (row.bare.length >= 3) assert.equal(parseUnixMode(row.bare).bits, i, row.bare);
    else assert.equal(unixCode(catchUnix(() => parseUnixMode(row.bare))), "invalid", row.bare);
  }

  assert.equal(py.sweep[0].tail, "---------");
  assert.equal(py.sweep[0].reg, "----------");
  assert.equal(py.sweep[0o755].tail, "rwxr-xr-x");
  assert.equal(py.sweep[0o755].octal, "0755");
  assert.equal(py.sweep[0o644].tail, "rw-r--r--");
  assert.equal(py.sweep[0o4755].tail, "rwsr-xr-x");
  assert.equal(py.sweep[0o2755].tail, "rwxr-sr-x");
  assert.equal(py.sweep[0o1755].tail, "rwxr-xr-t");
  assert.equal(py.sweep[0o4644].tail, "rwSr--r--");
  assert.equal(py.sweep[0o7777].tail, "rwsrwsrwt");
  assert.equal(py.sweep[0o1000].tail, "--------T");
  assert.equal(py.sweep[0o1001].tail, "--------t");
  assert.equal(py.sweep[0o7644].tail, "rwSr-Sr-T");
  assert.equal(py.sweep[0o111].tail, "--x--x--x");
  assert.equal(py.sweep[1].tail, "--------x");

  assert.equal(py.types.length, 21);
  for (const row of py.types) {
    assert.equal(row.mode[0], typeLetter[row.name], `${row.name} ${row.perm}`);
    assert.equal(row.mode.slice(1), py.sweep[row.perm].tail, row.mode);
    assert.equal(row.imode, row.perm, row.mode);
    assert.equal(unixCode(catchUnix(() => parseUnixMode(row.mode))), "invalid", row.mode);
  }
  const sock = py.types.find((row) => row.name === "sock" && row.perm === 0o755);
  assert.ok(sock);
  assert.equal(sock.mode, "srwxr-xr-x");
  const fifo = py.types.find((row) => row.name === "fifo" && row.perm === 0);
  assert.ok(fifo);
  assert.equal(fifo.mode, "p---------");
  assert.equal(fifo.imode, 0);

  for (let i = 0; i < shared.length; i++) {
    const text = shared[i];
    const row = py.shared[i];
    assert.equal(row.ok, true, JSON.stringify(text));
    if (!row.ok) continue;
    assert.equal(typeof row.mode, "string", JSON.stringify(text));
    if (typeof row.mode !== "string") continue;
    const got = parseUnixMode(text);
    assert.equal(got.bits, row.value, JSON.stringify(text));
    assert.equal(got.symbolic, row.mode.slice(1), JSON.stringify(text));
    assert.equal(got.octal, py.sweep[row.value].octal, JSON.stringify(text));
    assert.equal(row.imode, row.value, JSON.stringify(text));
    assert.equal(row.mode[0], "?", JSON.stringify(text));
  }

  function wideAt(text: string): PyUnixIntOk {
    const row = py.wide[wide.indexOf(text)];
    assert.equal(row.ok, true, text);
    if (!row.ok) throw new Error(text);
    return row;
  }
  for (let i = 0; i < wide.length; i++) {
    const text = wide[i];
    const row = py.wide[i];
    assert.equal(row.ok, true, JSON.stringify(text));
    if (!row.ok) continue;
    assert.equal(unixCode(catchUnix(() => parseUnixMode(text))), "invalid", JSON.stringify(text));
    if (row.value < 0) {
      assert.match(row.modeError ?? "", /can't convert negative value to unsigned int/, JSON.stringify(text));
      continue;
    }
    if (row.value > 0o7777) {
      assert.equal(unixCode(catchUnix(() => unixModeFromBits(row.value))), "invalid", JSON.stringify(text));
      assert.equal(typeof row.mode, "string", JSON.stringify(text));
      continue;
    }
    assert.equal(typeof row.mode, "string", JSON.stringify(text));
    if (typeof row.mode !== "string") continue;
    const got = unixModeFromBits(row.value);
    assert.equal(got.symbolic, row.mode.slice(1), JSON.stringify(text));
    assert.equal(got.octal, py.sweep[row.value].octal, JSON.stringify(text));
    assert.equal(row.imode, row.value, JSON.stringify(text));
  }
  assert.equal(wideAt("+755").value, 0o755);
  assert.equal(wideAt("+755").mode, "?rwxr-xr-x");
  assert.equal(wideAt("+0o755").value, 0o755);
  assert.equal(wideAt("-755").value, -0o755);
  assert.match(wideAt("-755").modeError ?? "", /can't convert negative value to unsigned int/);
  assert.equal(wideAt("7_55").value, 0o755);
  assert.equal(wideAt("7_5_5").value, 0o755);
  assert.equal(wideAt("0o_755").value, 0o755);
  assert.equal(wideAt("0").value, 0);
  assert.equal(wideAt("0").mode, "?---------");
  assert.equal(wideAt("00755").value, 0o755);
  assert.equal(wideAt("000755").value, 0o755);
  assert.equal(wideAt("00000").value, 0);
  assert.equal(wideAt("01000").value, 0o1000);
  assert.equal(wideAt("01000").mode, "?--------T");
  assert.equal(wideAt("10000").value, 4096);
  assert.equal(wideAt("10000").mode, "p---------");
  assert.equal(wideAt("10000").imode, 0);
  assert.equal(wideAt("0o10000").mode, "p---------");
  assert.equal(wideAt("010000").value, 4096);

  for (let i = 0; i < reject.length; i++) {
    const text = reject[i];
    const row = py.reject[i];
    assert.equal(row.ok, false, JSON.stringify(text));
    if (!row.ok) assert.match(row.error, /^invalid literal for int\(\)/, JSON.stringify(text));
    assert.equal(unixCode(catchUnix(() => parseUnixMode(text))), "invalid", JSON.stringify(text));
  }

  for (let i = 0; i < empty.length; i++) {
    const text = empty[i];
    const row = py.empty[i];
    assert.equal(row.ok, false, JSON.stringify(text));
    if (!row.ok) assert.match(row.error, /^invalid literal for int\(\)/, JSON.stringify(text));
    assert.equal(unixCode(catchUnix(() => parseUnixMode(text))), "empty", JSON.stringify(text));
  }

  for (let i = 0; i < symbolic.length; i++) {
    const text = symbolic[i];
    const row = py.symbolic[i];
    assert.equal(row.ok, false, JSON.stringify(text));
    if (!row.ok) assert.match(row.error, /^invalid literal for int\(\)/, JSON.stringify(text));
    const got = parseUnixMode(text);
    assert.equal(got.symbolic, py.sweep[got.bits].tail, JSON.stringify(text));
    assert.equal(got.octal, py.sweep[got.bits].octal, JSON.stringify(text));
  }
  assert.equal(parseUnixMode("rwxr-xr-x").bits, 0o755);
  assert.equal(parseUnixMode("  rwxr-xr-x").bits, 0o755);
  assert.equal(parseUnixMode("rwSr--r--").bits, 0o4644);
  assert.equal(parseUnixMode("rwSr-Sr-T").bits, 0o7644);
  assert.equal(parseUnixMode("rwsrwsrwt").bits, 0o7777);

  const specials = new Map(py.specials.map((row) => [row.label, row]));
  const neg = specials.get("neg");
  const bit32 = specials.get("bit32");
  const bit64 = specials.get("bit64");
  const fifoBits = specials.get("fifo");
  const unknown = specials.get("unknown");
  const unknownPerm = specials.get("unknownPerm");
  assert.ok(neg && bit32 && bit64 && fifoBits && unknown && unknownPerm);
  assert.equal(neg.ok, false);
  assert.match(neg.error ?? "", /can't convert negative value to unsigned int/);
  assert.equal(bit32.ok, false);
  assert.match(bit32.error ?? "", /mode out of range/);
  assert.equal(bit64.ok, false);
  assert.match(bit64.error ?? "", /Python int too large to convert to C unsigned long/);
  assert.equal(fifoBits.ok, true);
  assert.equal(fifoBits.mode, "p---------");
  assert.equal(fifoBits.imode, 0);
  assert.equal(unknown.ok, true);
  assert.equal(unknown.mode, "?---------");
  assert.equal(unknown.imode, 0);
  assert.equal(unknownPerm.ok, true);
  assert.equal(unknownPerm.mode, "?rwxr-xr-x");
  assert.equal(unknownPerm.imode, 0o755);
  assert.equal(unixCode(catchUnix(() => parseUnixMode(unknownPerm.mode ?? ""))), "invalid");
  assert.equal(unixCode(catchUnix(() => unixModeFromBits(-1))), "invalid");
  assert.equal(unixCode(catchUnix(() => unixModeFromBits(0o10000))), "invalid");
  assert.equal(unixCode(catchUnix(() => unixModeFromBits(0o170000))), "invalid");
  assert.equal(unixCode(catchUnix(() => unixModeFromBits(1.5))), "invalid");
  assert.equal(unixCode(catchUnix(() => unixModeFromBits(Number.NaN))), "invalid");
});

interface PyUnicodePoint {
  cp: number;
  utf8: string;
  utf8ok: boolean;
  surrogatepass?: string;
  utf8error?: string;
  utf16: string;
  utf16error?: string;
  cat: string;
  name: string;
  combining: number;
}

interface PyUnicodeSample {
  len: number;
  forms: Record<string, number[]>;
  changed: Record<string, boolean>;
  escape: string;
  points: PyUnicodePoint[];
}

interface PyUnicodeMeta {
  cp: number;
  cat: string;
  name: string;
  combining: number;
}

interface PyUnicode {
  python: string;
  version: string;
  rows: [number, number[][]][];
  samples: PyUnicodeSample[];
  a7f1: PyUnicodeSample;
  a7f1Acute: PyUnicodeSample;
  surrogate: PyUnicodeSample;
  asciiEscape: string[];
  cf: PyUnicodeMeta[];
  zs: PyUnicodeMeta[];
  cc: number[];
  confusable: PyUnicodeMeta[];
  marks: PyUnicodeMeta[];
  hasConfusable: boolean;
  hasGrapheme: boolean;
  emptyLen: number;
  tooLong: { len: number; nfcSame: boolean };
}

/** Python unicodedata.normalize, encode, category, and name for one inspection. */
function pythonUnicode(texts: string[]): PyUnicode {
  const result = spawnSync("python3", ["-c", `
import json, sys, unicodedata
payload = json.loads(sys.stdin.read())
forms = ("NFC", "NFD", "NFKC", "NFKD")

def meta(cp):
    ch = chr(cp)
    try:
        name = unicodedata.name(ch)
    except ValueError:
        name = ""
    return {"cp": cp, "cat": unicodedata.category(ch), "name": name, "combining": unicodedata.combining(ch)}

def pack(text):
    points = []
    for ch in text:
        cp = ord(ch)
        try:
            raw = ch.encode("utf-16-be")
            utf16_error = ""
        except UnicodeEncodeError as exc:
            utf16_error = str(exc)
            raw = ch.encode("utf-16-be", "surrogatepass")
        utf16 = " ".join(raw[i:i + 2].hex().upper() for i in range(0, len(raw), 2))
        try:
            utf8 = ch.encode("utf-8").hex(" ").upper()
            point = {"cp": cp, "utf8": utf8, "utf8ok": True, "utf16": utf16}
        except UnicodeEncodeError as exc:
            point = {
                "cp": cp,
                "utf8": "",
                "utf8ok": False,
                "surrogatepass": ch.encode("utf-8", "surrogatepass").hex(" ").upper(),
                "utf8error": str(exc),
                "utf16": utf16,
            }
        if utf16_error:
            point["utf16error"] = utf16_error
        point.update(meta(cp))
        points.append(point)
    out_forms = {}
    changed = {}
    for form in forms:
        out = unicodedata.normalize(form, text)
        out_forms[form] = [ord(ch) for ch in out]
        changed[form] = out != text
    return {
        "len": len(text),
        "forms": out_forms,
        "changed": changed,
        "escape": text.encode("unicode_escape").decode("ascii"),
        "points": points,
    }

rows = []
for cp in range(0x110000):
    if 0xD800 <= cp <= 0xDFFF:
        continue
    ch = chr(cp)
    outs = []
    changed = False
    for form in forms:
        out = [ord(item) for item in unicodedata.normalize(form, ch)]
        outs.append(out)
        if out != [cp]:
            changed = True
    if changed:
        rows.append([cp, outs])

cf = []
zs = []
cc = []
for cp in range(0x110000):
    if 0xD800 <= cp <= 0xDFFF:
        continue
    cat = unicodedata.category(chr(cp))
    if cat == "Cf":
        cf.append(meta(cp))
    elif cat == "Zs":
        zs.append(meta(cp))
    elif cat == "Cc":
        cc.append(cp)

big = "x" * 100001
print(json.dumps({
    "python": sys.version.split()[0],
    "version": unicodedata.unidata_version,
    "rows": rows,
    "samples": [pack(text) for text in payload["texts"]],
    "a7f1": pack(chr(0xA7F1)),
    "a7f1Acute": pack(chr(0xA7F1) + chr(0x0301)),
    "surrogate": pack(chr(0xD800)),
    "asciiEscape": [chr(cp).encode("unicode_escape").decode("ascii") for cp in range(128)],
    "cf": cf,
    "zs": zs,
    "cc": cc,
    "confusable": [meta(cp) for cp in payload["confusable"]],
    "marks": [meta(cp) for cp in payload["marks"]],
    "hasConfusable": any("confus" in name.lower() for name in dir(unicodedata)),
    "hasGrapheme": hasattr(unicodedata, "grapheme"),
    "emptyLen": len(unicodedata.normalize("NFC", "")),
    "tooLong": {"len": len(big), "nfcSame": unicodedata.normalize("NFC", big) == big},
}, ensure_ascii=True))
`], {
    input: JSON.stringify({
      texts,
      confusable: [0x0430, 0x0410, 0x03BF, 0x0431],
      marks: [0xFE0F, 0x034F],
    }),
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Error(result.stderr || `python3 exited ${result.status}`);
  }
  return JSON.parse(result.stdout) as PyUnicode;
}

function unicodeCode(error: unknown): string {
  assert.ok(error instanceof LocalToolError);
  return error.code;
}

function catchUnicode(run: () => unknown): unknown {
  try {
    run();
    return undefined;
  } catch (error) {
    return error;
  }
}

function unicodeLabel(cp: number): string {
  const width = cp > 0xFFFF ? 6 : 4;
  return `U+${cp.toString(16).toUpperCase().padStart(width, "0")}`;
}

function unicodeText(codes: number[]): string {
  return String.fromCodePoint(...codes);
}

/** ICU 78 names a scalar the Python 16 database still leaves unassigned. */
function icuName(cp: number): string {
  const result = spawnSync("uconv", ["-f", "utf-8", "-x", "Any-Name"], {
    input: Buffer.from(String.fromCodePoint(cp), "utf8"),
  });
  if (result.status !== 0) {
    throw new Error(result.stderr.toString() || `uconv exited ${result.status}`);
  }
  const match = /^\\N\{(.*)\}$/.exec(result.stdout.toString("utf8").trim());
  assert.ok(match, result.stdout.toString("utf8"));
  return match[1];
}

/**
 * Normal forms match unicodedata except U+A7F1, which Unicode 17
 * compatibility-folds to S. UTF-8 and UTF-16 match encode for a
 * well-formed character. Names and grapheme breaks are not stored here.
 */
test("unicode inspector matches Python unicodedata except one Unicode 17 fold", () => {
  const texts = [
    "A",
    "é",
    "e\u0301",
    "\uFB01",
    "\u2126",
    "\u212B",
    "\uFF21",
    "\u2163",
    "\u00A0",
    "\uAC00",
    "\u1100\u1161",
    "\u0130",
    "\uFB01\u0301",
    "\u037E",
    "\u00B5",
    "\u33D6",
    "\u30AC",
    "\u{1F389}",
    "\u{1F468}\u200D\u{1F469}\u200D\u{1F467}\u200D\u{1F466}",
    "\u{10000}",
    "\u{10FFFF}",
    "\uFFFF",
    "A\n\\\u00e9",
    " ",
    "\t\n\r",
    "é".repeat(501),
  ];
  const py = pythonUnicode(texts);
  assert.equal(py.python, "3.14.4");
  assert.equal(py.version, "16.0.0");
  assert.equal(process.versions.unicode, "17.0");
  assert.equal(py.rows.length, 17085);
  assert.equal(py.hasConfusable, false);
  assert.equal(py.hasGrapheme, false);

  const forms = ["NFC", "NFD", "NFKC", "NFKD"];
  const byCp = new Map(py.rows.map((row) => [row[0], row[1]]));
  const diffs: { cp: number; form: string; got: number[]; want: number[] }[] = [];
  for (let cp = 0; cp <= 0x10FFFF; cp += 1) {
    if (cp >= 0xD800 && cp <= 0xDFFF) continue;
    const ch = String.fromCodePoint(cp);
    const expect = byCp.get(cp);
    for (let index = 0; index < forms.length; index += 1) {
      const got = [...ch.normalize(forms[index])].map((char) => char.codePointAt(0) ?? 0);
      const want = expect ? expect[index] : [cp];
      if (got.length !== want.length || got.some((code, at) => code !== want[at])) {
        diffs.push({ cp, form: forms[index], got, want });
      }
    }
  }
  assert.deepEqual(diffs, [
    { cp: 0xA7F1, form: "NFKC", got: [0x53], want: [0xA7F1] },
    { cp: 0xA7F1, form: "NFKD", got: [0x53], want: [0xA7F1] },
  ]);

  const folded = inspectUnicode(String.fromCodePoint(0xA7F1));
  assert.equal(icuName(0xA7F1), "MODIFIER LETTER CAPITAL S");
  assert.equal(py.a7f1.points[0].cat, "Cn");
  assert.equal(py.a7f1.points[0].name, "");
  assert.equal(py.a7f1.changed.NFKC, false);
  assert.equal(py.a7f1.changed.NFKD, false);
  assert.deepEqual(py.a7f1.forms.NFKC, [0xA7F1]);
  assert.equal(folded.nfc, String.fromCodePoint(0xA7F1));
  assert.equal(folded.nfd, folded.nfc);
  assert.equal(folded.nfcChanged, false);
  assert.equal(folded.nfdChanged, false);
  assert.equal(folded.nfkc, "S");
  assert.equal(folded.nfkd, "S");
  assert.equal(folded.nfkcChanged, true);
  assert.equal(folded.nfkdChanged, true);
  assert.equal(folded.rows[0].codePoint, "U+A7F1");
  assert.equal(folded.rows[0].utf8, py.a7f1.points[0].utf8);
  assert.equal(folded.rows[0].utf16, "A7F1");
  const acute = inspectUnicode(`${String.fromCodePoint(0xA7F1)}\u0301`);
  assert.equal(acute.nfkc, "\u015A");
  assert.equal(acute.nfkd, "S\u0301");
  assert.equal(acute.nfcChanged, false);
  assert.deepEqual(py.a7f1Acute.forms.NFKC, [0xA7F1, 0x0301]);
  assert.deepEqual(py.a7f1Acute.forms.NFKD, [0xA7F1, 0x0301]);
  assert.equal(py.a7f1Acute.changed.NFKC, false);

  for (let index = 0; index < texts.length; index += 1) {
    const text = texts[index];
    const row = py.samples[index];
    const got = inspectUnicode(text);
    assert.equal(got.total, row.len, text);
    assert.equal(got.nfc, unicodeText(row.forms.NFC), text);
    assert.equal(got.nfd, unicodeText(row.forms.NFD), text);
    assert.equal(got.nfkc, unicodeText(row.forms.NFKC), text);
    assert.equal(got.nfkd, unicodeText(row.forms.NFKD), text);
    assert.equal(got.nfcChanged, row.changed.NFC, text);
    assert.equal(got.nfdChanged, row.changed.NFD, text);
    assert.equal(got.nfkcChanged, row.changed.NFKC, text);
    assert.equal(got.nfkdChanged, row.changed.NFKD, text);
    assert.equal(got.rows.length, Math.min(500, row.points.length), text);
    assert.equal(got.truncated, row.points.length > 500, text);
    for (let at = 0; at < got.rows.length; at += 1) {
      const point = row.points[at];
      const line = got.rows[at];
      assert.equal(point.utf8ok, true, text);
      assert.equal(line.codePoint, unicodeLabel(point.cp), text);
      assert.equal(line.utf8, point.utf8, text);
      assert.equal(line.utf16, point.utf16, text);
      assert.equal(Object.hasOwn(line, "name"), false, text);
    }
  }

  const accent = py.samples[2];
  assert.equal(accent.points[1].name, "COMBINING ACUTE ACCENT");
  assert.equal(accent.points[1].cat, "Mn");
  assert.equal(accent.points[1].combining, 230);
  assert.equal(inspectUnicode("e\u0301").graphemes, 1);
  assert.equal(inspectUnicode("e\u0301").total, 2);
  assert.equal(inspectUnicode("e\u0301").rows[1].notes.length, 0);
  const family = inspectUnicode("\u{1F468}\u200D\u{1F469}\u200D\u{1F467}\u200D\u{1F466}");
  assert.equal(family.graphemes, 1);
  assert.equal(family.total, 7);
  assert.equal(py.samples[0].points[0].name, "LATIN CAPITAL LETTER A");
  assert.equal(py.samples[0].points[0].cat, "Lu");
  assert.equal(inspectUnicode("é").escaped, "\\u{E9}");
  assert.equal(py.samples[1].escape, "\\xe9");
  assert.equal(inspectUnicode("\u{1F389}").escaped, "\\u{1F389}");
  assert.equal(py.samples[17].escape, "\\U0001f389");
  assert.equal(inspectUnicode("A\n\\\u00e9").escaped, "A\\n\\\\\\u{E9}");
  assert.equal(py.samples[22].escape, "A\\n\\\\\\xe9");
  assert.equal(inspectUnicode("\uFB01").nfkc, "fi");
  assert.equal(inspectUnicode("\u2126").nfc, "\u03A9");
  assert.equal(inspectUnicode("\u00A0").nfkc, " ");
  assert.equal(inspectUnicode("\u{10000}").rows[0].codePoint, "U+010000");
  assert.equal(inspectUnicode("\u{10000}").rows[0].utf16, "D800 DC00");
  assert.equal(inspectUnicode("\uFFFF").rows[0].codePoint, "U+FFFF");

  for (let cp = 0; cp < 128; cp += 1) {
    const got = inspectUnicode(String.fromCodePoint(cp)).escaped;
    const other = py.asciiEscape[cp];
    if ((cp >= 0x20 && cp <= 0x7E) || cp === 0x09 || cp === 0x0A || cp === 0x0D) {
      assert.equal(got, other, cp.toString(16));
    } else {
      assert.notEqual(got, other, cp.toString(16));
      assert.equal(got, `\\u{${cp.toString(16).toUpperCase()}}`, cp.toString(16));
    }
  }

  const lone = inspectUnicode("\uD800");
  assert.equal(lone.total, 1);
  assert.equal(lone.rows[0].codePoint, "U+D800");
  assert.equal(lone.rows[0].utf8, "EF BF BD");
  assert.equal(lone.rows[0].utf16, "D800");
  assert.deepEqual(lone.rows[0].notes, []);
  assert.equal(lone.nfc, "\uD800");
  assert.equal(py.surrogate.points[0].cat, "Cs");
  assert.equal(py.surrogate.points[0].name, "");
  assert.equal(py.surrogate.points[0].utf8ok, false);
  assert.match(py.surrogate.points[0].utf8error ?? "", /surrogates not allowed/);
  assert.match(py.surrogate.points[0].utf16error ?? "", /surrogates not allowed/);
  assert.equal(py.surrogate.points[0].surrogatepass, "ED A0 80");
  assert.equal(py.surrogate.points[0].utf16, "D800");
  assert.deepEqual(py.surrogate.forms.NFC, [0xD800]);

  assert.equal(py.cc.length, 65);
  for (const cp of py.cc) {
    const notes = inspectUnicode(String.fromCodePoint(cp)).rows[0].notes;
    if (cp === 0x09 || cp === 0x0A || cp === 0x0D) assert.deepEqual(notes, [], cp.toString(16));
    else assert.deepEqual(notes, ["control"], cp.toString(16));
  }

  const quietCf: PyUnicodeMeta[] = [];
  for (const item of py.cf) {
    const notes = inspectUnicode(String.fromCodePoint(item.cp)).rows[0].notes;
    if (item.cp >= 0xE0000 && item.cp <= 0xE007F) assert.deepEqual(notes, ["tag"], item.name);
    else if (notes.length === 0) quietCf.push(item);
    else assert.equal(notes.length, 1, item.name);
  }
  assert.equal(py.cf.length, 170);
  assert.equal(quietCf.length, 44);
  for (const [cp, name] of [
    [0x0600, "ARABIC NUMBER SIGN"],
    [0xFFF9, "INTERLINEAR ANNOTATION ANCHOR"],
    [0x110BD, "KAITHI NUMBER SIGN"],
    [0x13430, "EGYPTIAN HIEROGLYPH VERTICAL JOINER"],
    [0x1D173, "MUSICAL SYMBOL BEGIN BEAM"],
  ] as [number, string][]) {
    const item = quietCf.find((row) => row.cp === cp);
    assert.ok(item, name);
    assert.equal(item.name, name);
  }
  const languageTag = py.cf.find((row) => row.cp === 0xE0001);
  const cancelTag = py.cf.find((row) => row.cp === 0xE007F);
  assert.equal(languageTag?.name, "LANGUAGE TAG");
  assert.equal(cancelTag?.name, "CANCEL TAG");

  const quietZs = py.zs.filter((item) => inspectUnicode(String.fromCodePoint(item.cp)).rows[0].notes.length === 0);
  const notedZs = py.zs.filter((item) => inspectUnicode(String.fromCodePoint(item.cp)).rows[0].notes.length > 0);
  assert.equal(py.zs.length, 17);
  assert.deepEqual(notedZs.map((item) => item.name), ["NO-BREAK SPACE", "NARROW NO-BREAK SPACE", "IDEOGRAPHIC SPACE"]);
  for (const name of ["SPACE", "OGHAM SPACE MARK", "EN SPACE", "MEDIUM MATHEMATICAL SPACE"]) {
    assert.equal(quietZs.some((item) => item.name === name), true, name);
  }
  assert.equal(inspectUnicode("\uFE0F").rows[0].notes[0], "variation");
  assert.equal(inspectUnicode("\u034F").rows[0].notes[0], "cgj");
  const selectorMeta = py.marks.find((row) => row.cp === 0xFE0F);
  const joinerMeta = py.marks.find((row) => row.cp === 0x034F);
  assert.equal(selectorMeta?.name, "VARIATION SELECTOR-16");
  assert.equal(selectorMeta?.cat, "Mn");
  assert.equal(joinerMeta?.name, "COMBINING GRAPHEME JOINER");
  assert.equal(joinerMeta?.cat, "Mn");
  assert.equal(py.cf.find((row) => row.cp === 0xFE0F), undefined);
  const selector = inspectUnicode("\uFE0F");
  assert.equal(selector.total, 1);

  const cyrillicA = py.confusable.find((item) => item.cp === 0x0430);
  const cyrillicBe = py.confusable.find((item) => item.cp === 0x0431);
  const omicron = py.confusable.find((item) => item.cp === 0x03BF);
  assert.equal(cyrillicA?.name, "CYRILLIC SMALL LETTER A");
  assert.equal(cyrillicA?.cat, "Ll");
  assert.equal(cyrillicBe?.name, "CYRILLIC SMALL LETTER BE");
  assert.equal(omicron?.name, "GREEK SMALL LETTER OMICRON");
  assert.equal(inspectUnicode("a\u0430").rows[1].notes.includes("confusable"), true);
  assert.equal(inspectUnicode("\u0430").rows[0].notes.includes("confusable"), false);
  assert.equal(inspectUnicode("a\u0431").rows[1].notes.includes("confusable"), false);
  assert.equal(inspectUnicode("a\u03BF").rows[1].notes.includes("confusable"), true);

  assert.equal(py.emptyLen, 0);
  assert.equal(unicodeCode(catchUnicode(() => inspectUnicode(""))), "empty");
  assert.equal(py.tooLong.len, 100001);
  assert.equal(py.tooLong.nfcSame, true);
  assert.equal(unicodeCode(catchUnicode(() => inspectUnicode("x".repeat(100_001)))), "too-long");
  assert.equal(inspectUnicode("x".repeat(100_000)).total, 100_000);
  assert.equal(inspectUnicode("\u{1F389}".repeat(50_000)).total, 50_000);
  assert.equal(unicodeCode(catchUnicode(() => inspectUnicode("\u{1F389}".repeat(50_001)))), "too-long");
});

interface PyLinePack {
  lines: string[];
  keep: string[];
  lf: string;
  crlf: string;
  strip: string;
  lineStrip: string[];
}

interface PyLineFold {
  cp: number;
  lower: number[];
  fold: number[];
}

interface PyLineFloat {
  kind: string;
  sign?: number;
  value?: number;
}

interface PyLines {
  python: string;
  breaks: number[];
  strips: number[];
  folds: PyLineFold[];
  dotted: { lower: number[]; fold: number[] };
  texts: PyLinePack[];
  extras: PyLinePack[];
  sorts: { asc: string[]; desc: string[] }[];
  unique: { lines: string[]; fold: string[] }[];
  numbers: PyLineFloat[];
  numeric: { asc: string[]; desc: string[] }[];
  longLines: number;
  exactLines: number;
}

/**
 * Ask CPython how it splits lines, strips, and casefolds.
 * str.splitlines is the oracle for LF, CR, and CRLF. Vertical tab,
 * form feed, the file separators, NEL, and the Unicode line breaks
 * are recorded from a full scalar sweep, as are str.strip, str.casefold,
 * and float.
 */
function pythonLines(payload: {
  texts: string[];
  extras: string[];
  sorts: string[][];
  unique: string[][];
  numbers: string[];
  numeric: string[][];
}): PyLines {
  const result = spawnSync("python3", ["-c", `
import json, platform, sys
payload = json.loads(sys.stdin.read())
lf_end = chr(10)
crlf_end = chr(13) + chr(10)

def pack(text):
    lines = text.splitlines()
    lf = lf_end.join(lines) + lf_end if lines else ""
    crlf = crlf_end.join(lines) + crlf_end if lines else ""
    return {
        "lines": lines,
        "keep": text.splitlines(True),
        "lf": lf,
        "crlf": crlf,
        "strip": text.strip(),
        "lineStrip": [line.strip() for line in lines],
    }

def classify(token):
    if token == "":
        return {"kind": "empty"}
    try:
        value = float(token)
    except ValueError:
        return {"kind": "reject"}
    if value != value:
        return {"kind": "nan"}
    if value == float("inf"):
        return {"kind": "inf", "sign": 1}
    if value == float("-inf"):
        return {"kind": "inf", "sign": -1}
    return {"kind": "finite", "value": value}

def num_key(line):
    text = line.strip()
    if text == "":
        return (1, line)
    try:
        value = float(text)
    except ValueError:
        return (1, line)
    if value != value or value == float("inf") or value == float("-inf"):
        return (1, line)
    return (0, value)

def fold_unique(lines):
    seen = set()
    out = []
    for line in lines:
        key = line.casefold()
        if key in seen:
            continue
        seen.add(key)
        out.append(line)
    return out

breaks = []
strips = []
folds = []
for cp in range(0x110000):
    if 0xD800 <= cp <= 0xDFFF:
        continue
    ch = chr(cp)
    if ("a" + ch + "b").splitlines() != ["a" + ch + "b"]:
        breaks.append(cp)
    if (ch + "a" + ch).strip() == "a":
        strips.append(cp)
    low = ch.lower()
    folded = ch.casefold()
    if low != folded:
        folds.append({
            "cp": cp,
            "lower": [ord(item) for item in low],
            "fold": [ord(item) for item in folded],
        })

dotted = chr(0x130)
print(json.dumps({
    "python": platform.python_version(),
    "breaks": breaks,
    "strips": strips,
    "folds": folds,
    "dotted": {
        "lower": [ord(item) for item in dotted.lower()],
        "fold": [ord(item) for item in dotted.casefold()],
    },
    "texts": [pack(text) for text in payload["texts"]],
    "extras": [pack(text) for text in payload["extras"]],
    "sorts": [{"asc": sorted(lines), "desc": sorted(lines, reverse=True)} for lines in payload["sorts"]],
    "unique": [{"lines": list(dict.fromkeys(lines)), "fold": fold_unique(lines)} for lines in payload["unique"]],
    "numbers": [classify(token) for token in payload["numbers"]],
    "numeric": [{"asc": sorted(lines, key=num_key), "desc": sorted(lines, key=num_key, reverse=True)} for lines in payload["numeric"]],
    "longLines": len((("x" * 1000001).splitlines())),
    "exactLines": len((("x" * 1000000).splitlines())),
}, ensure_ascii=False))
`], {
    input: JSON.stringify(payload),
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(result.stderr || `python3 exited ${result.status}`);
  }
  return JSON.parse(result.stdout) as PyLines;
}

function lineRun(input: string, patch: {
  sort?: LineSort;
  ending?: LineEnding;
  trim?: boolean;
  unique?: boolean;
  caseSensitive?: boolean;
  dropEmpty?: boolean;
} = {}) {
  const sort: LineSort = patch.sort ?? "none";
  const ending: LineEnding = patch.ending ?? "lf";
  return transformLines(input, {
    trim: patch.trim ?? false,
    unique: patch.unique ?? false,
    sort,
    caseSensitive: patch.caseSensitive ?? true,
    dropEmpty: patch.dropEmpty ?? false,
    ending,
  });
}

function lfLines(text: string): string[] {
  if (text === "") return [];
  assert.equal(text.endsWith("\n"), true);
  return text.slice(0, -1).split("\n");
}

function codePointsOf(text: string): number[] {
  return [...text].map((char) => char.codePointAt(0) ?? 0);
}

function lineCode(error: unknown): string {
  assert.ok(error instanceof LocalToolError);
  return error.code;
}

function catchLines(run: () => unknown): unknown {
  try {
    run();
    return undefined;
  } catch (error) {
    return error;
  }
}

/**
 * LF, CR, and CRLF match str.splitlines, then the page joins with one
 * chosen break. Python also breaks on VT, FF, U+001C through U+001E,
 * NEL, U+2028, and U+2029. Trim, casefold, and localeCompare are not
 * strip, casefold, or code-point order.
 */
test("text lines match Python splitlines except Unicode breaks, trim, casefold, and sort", { timeout: 180_000 }, () => {
  assert.equal(new Intl.Collator().resolvedOptions().locale, "ru-RU");
  assert.equal("a".localeCompare("A"), -1);
  assert.equal("A".localeCompare("a", undefined, { sensitivity: "accent" }), 0);
  assert.equal("e".localeCompare("é"), -1);
  assert.equal("а".localeCompare("А"), -1);

  const texts = [
    "",
    "\n",
    "\n\n",
    "\n\n\n",
    "a",
    "a\n",
    "a\n\n",
    "a\n\nb",
    "a\nb",
    "a\r\nb",
    "a\rb",
    "a\r\n",
    "\r\n",
    "\r",
    "\r\n\r\n",
    "a\r\nb\nc\r",
    "\n a \n",
    "a\r\nb\r\n",
    " \n\na\n",
    " \n",
  ];
  const nel = "\u0085";
  const lineSep = "\u2028";
  const vt = "\u000b";
  const bom = "\uFEFFa\uFEFF";
  const fileSep = "\u001ca\u001c";
  const zwsp = "\u200ba\u200b";
  const extras = [`a\r${nel}b`, lineSep, vt, bom, `${bom}\n`, fileSep, `${fileSep}\n`, zwsp];
  const sorts = [
    ["b", "a", "A", "10", "2"],
    ["é", "e", "f", "E"],
    ["a", "A"],
    ["а", "А"],
    ["b", "A", "a"],
  ];
  const caseLines = ["A", "a", "A"];
  const foldLines = ["A", "a", "A", "İ", "i", "ß", "ss", "Σ", "ς", "σ", "ﬁ", "fi"];
  const numbers = ["0x10", "0o10", "0b10", "1_0", "Infinity", "1e309", "inf", "NaN", "1e2", "+5", "1.", ".5", "08", "  2 ", "no", ""];
  const numericLines = [
    ["-0", "0", ".5", "1.", "0b10", "2", "+5", "08", "0o10", "10", "0x10", "1e2", "1_0", "inf", "Infinity", "NaN", "no"],
    ["b", "10", "2"],
    ["10", "2", "no", "b"],
  ];
  const py = pythonLines({
    texts,
    extras,
    sorts,
    unique: [caseLines, foldLines],
    numbers,
    numeric: numericLines,
  });
  assert.equal(py.python, "3.14.4");

  for (let index = 0; index < texts.length; index += 1) {
    const text = texts[index];
    const row = py.texts[index];
    const lf = lineRun(text);
    const crlf = lineRun(text, { ending: "crlf" });
    assert.equal(lf.before, row.lines.length, JSON.stringify(text));
    assert.equal(lf.text, row.lf, JSON.stringify(text));
    assert.equal(crlf.text, row.crlf, JSON.stringify(text));
    assert.equal(lf.after, row.lines.length, JSON.stringify(text));
    const trimmed = lineRun(text, { trim: true });
    const trimmedJoin = row.lineStrip.length === 0 ? "" : `${row.lineStrip.join("\n")}\n`;
    assert.equal(trimmed.text, trimmedJoin, JSON.stringify(text));
  }

  const mixed = py.texts[texts.indexOf("a\r\nb")];
  assert.deepEqual(mixed.lines, ["a", "b"]);
  assert.deepEqual(mixed.keep, ["a\r\n", "b"]);
  assert.equal(lineRun("a\r\nb").text, "a\nb\n");
  assert.equal(lineRun("a\n\nb").text, "a\n\nb\n");
  assert.deepEqual(py.texts[texts.indexOf("a\n\nb")].lines, ["a", "", "b"]);
  assert.equal(lineRun("").text, "");
  assert.equal(lineRun("").before, 0);
  assert.equal(py.texts[0].lines.length, 0);

  const spaced = py.texts[texts.indexOf(" \n\na\n")];
  assert.deepEqual(spaced.lines, [" ", "", "a"]);
  assert.deepEqual(spaced.lineStrip, ["", "", "a"]);
  assert.equal(lineRun(" \n\na\n", { trim: true, dropEmpty: true }).text, "a\n");
  assert.equal(lineRun(" \n", { dropEmpty: true }).text, " \n");
  assert.equal(lineRun(" \n", { trim: true, dropEmpty: true }).text, "");
  assert.deepEqual(py.texts[texts.indexOf(" \n")].lineStrip, [""]);

  assert.deepEqual(py.breaks, [0x0A, 0x0B, 0x0C, 0x0D, 0x1C, 0x1D, 0x1E, 0x85, 0x2028, 0x2029]);
  for (const cp of py.breaks) {
    if (cp === 0x0A || cp === 0x0D) continue;
    const sample = `a${String.fromCodePoint(cp)}b`;
    const got = lineRun(sample);
    assert.equal(got.before, 1, cp.toString(16));
    assert.equal(got.text, `${sample}\n`, cp.toString(16));
  }

  const crNel = py.extras[extras.indexOf(`a\r${nel}b`)];
  assert.deepEqual(crNel.lines, ["a", "", "b"]);
  assert.deepEqual(codePointsOf(crNel.keep[1]), [0x85]);
  const crNelPage = lineRun(`a\r${nel}b`);
  assert.equal(crNelPage.before, 2);
  assert.equal(crNelPage.text, `a\n${nel}b\n`);

  const loneSep = py.extras[extras.indexOf(lineSep)];
  assert.deepEqual(loneSep.lines, [""]);
  assert.equal(lineRun(lineSep).text, `${lineSep}\n`);
  assert.equal(lineRun(lineSep).before, 1);
  const loneVt = py.extras[extras.indexOf(vt)];
  assert.deepEqual(loneVt.lines, [""]);
  assert.equal(lineRun(vt).text, `${vt}\n`);

  const jsStrips: number[] = [];
  for (let cp = 0; cp <= 0x10FFFF; cp += 1) {
    if (cp >= 0xD800 && cp <= 0xDFFF) continue;
    const ch = String.fromCodePoint(cp);
    if (`${ch}a${ch}`.trim() === "a") jsStrips.push(cp);
  }
  assert.equal(py.strips.length, 29);
  assert.equal(jsStrips.length, 25);
  const onlyPy = py.strips.filter((cp) => !jsStrips.includes(cp));
  const onlyJs = jsStrips.filter((cp) => !py.strips.includes(cp));
  assert.deepEqual(onlyPy, [0x1C, 0x1D, 0x1E, 0x1F, 0x85]);
  assert.deepEqual(onlyJs, [0xFEFF]);
  for (const cp of [0x09, 0x20, 0xA0, 0x1680, 0x2000, 0x200A, 0x2028, 0x2029, 0x202F, 0x205F, 0x3000]) {
    assert.equal(py.strips.includes(cp), true, cp.toString(16));
    assert.equal(jsStrips.includes(cp), true, cp.toString(16));
  }
  assert.equal(py.strips.includes(0x200B), false);
  assert.equal(jsStrips.includes(0x200B), false);
  assert.equal(py.extras[extras.indexOf(bom)].strip, bom);
  assert.equal(lineRun(bom, { trim: true }).text, "a\n");
  assert.equal(lineRun(`${bom}\n`, { trim: true }).text, "a\n");
  assert.equal(py.extras[extras.indexOf(fileSep)].strip, "a");
  assert.deepEqual(py.extras[extras.indexOf(fileSep)].lines, ["", "a"]);
  assert.equal(lineRun(fileSep, { trim: true }).text, `${fileSep}\n`);
  assert.deepEqual(py.extras[extras.indexOf(`${fileSep}\n`)].lines, ["", "a", ""]);
  assert.equal(py.extras[extras.indexOf(zwsp)].strip, zwsp);
  assert.equal(lineRun(zwsp, { trim: true }).text, `${zwsp}\n`);

  assert.equal(py.folds.length, 297);
  const lowerMismatches: { cp: number; got: number[]; lower: number[] }[] = [];
  for (const row of py.folds) {
    const got = codePointsOf(String.fromCodePoint(row.cp).toLocaleLowerCase());
    const same = got.length === row.lower.length && got.every((code, at) => code === row.lower[at]);
    if (!same) lowerMismatches.push({ cp: row.cp, got, lower: row.lower });
    const folded = got.length === row.fold.length && got.every((code, at) => code === row.fold[at]);
    assert.equal(folded, false, row.cp.toString(16));
  }
  assert.deepEqual(lowerMismatches, []);
  const eszett = py.folds.find((row) => row.cp === 0xDF);
  const finalSigma = py.folds.find((row) => row.cp === 0x3C2);
  const ligature = py.folds.find((row) => row.cp === 0xFB01);
  const micro = py.folds.find((row) => row.cp === 0xB5);
  assert.deepEqual(eszett?.lower, [0xDF]);
  assert.deepEqual(eszett?.fold, [0x73, 0x73]);
  assert.deepEqual(finalSigma?.lower, [0x3C2]);
  assert.deepEqual(finalSigma?.fold, [0x3C3]);
  assert.deepEqual(ligature?.lower, [0xFB01]);
  assert.deepEqual(ligature?.fold, [0x66, 0x69]);
  assert.deepEqual(micro?.lower, [0xB5]);
  assert.deepEqual(micro?.fold, [0x3BC]);
  assert.equal(py.folds.some((row) => row.cp === 0x130), false);
  assert.equal(py.folds.some((row) => row.cp === 0x131), false);
  assert.deepEqual(py.dotted.lower, [0x69, 0x307]);
  assert.deepEqual(py.dotted.fold, [0x69, 0x307]);
  assert.deepEqual(codePointsOf("İ".toLocaleLowerCase()), [0x69, 0x307]);
  assert.deepEqual(codePointsOf("I".toLocaleLowerCase()), [0x69]);
  assert.deepEqual(codePointsOf("i".toLocaleLowerCase()), [0x69]);

  assert.deepEqual(py.unique[0].lines, ["A", "a"]);
  assert.equal(lineRun(caseLines.join("\n"), { unique: true }).text, "A\na\n");
  assert.deepEqual(py.unique[1].lines, ["A", "a", "İ", "i", "ß", "ss", "Σ", "ς", "σ", "ﬁ", "fi"]);
  assert.equal(lineRun(foldLines.join("\n"), { unique: true }).text, `${py.unique[1].lines.join("\n")}\n`);
  assert.deepEqual(py.unique[1].fold, ["A", "İ", "i", "ß", "Σ", "ﬁ"]);
  const foldedPage = lineRun(foldLines.join("\n"), { unique: true, caseSensitive: false });
  assert.equal(foldedPage.text, "A\nİ\ni\nß\nss\nΣ\nς\nﬁ\nfi\n");
  assert.notDeepEqual(lfLines(foldedPage.text), py.unique[1].fold);

  assert.deepEqual(py.sorts[0].asc, ["10", "2", "A", "a", "b"]);
  assert.equal(lineRun(sorts[0].join("\n"), { sort: "asc" }).text, "10\n2\na\nA\nb\n");
  assert.deepEqual(py.sorts[1].asc, ["E", "e", "f", "é"]);
  assert.equal(lineRun(sorts[1].join("\n"), { sort: "asc" }).text, "e\nE\né\nf\n");
  assert.deepEqual(py.sorts[2].asc, ["A", "a"]);
  assert.equal(lineRun(sorts[2].join("\n"), { sort: "asc" }).text, "a\nA\n");
  assert.equal(lineRun(sorts[2].join("\n"), { sort: "asc", caseSensitive: false }).text, "a\nA\n");
  assert.deepEqual(py.sorts[3].asc, ["А", "а"]);
  assert.equal(lineRun(sorts[3].join("\n"), { sort: "asc" }).text, "а\nА\n");
  assert.deepEqual(py.sorts[4].asc, ["A", "a", "b"]);
  assert.equal(lineRun(sorts[4].join("\n"), { sort: "asc", caseSensitive: false }).text, "A\na\nb\n");

  const kindByToken = new Map(numbers.map((token, index) => [token, py.numbers[index]]));
  for (const token of ["0x10", "0o10", "0b10", "no"]) assert.equal(kindByToken.get(token)?.kind, "reject", token);
  assert.equal(kindByToken.get("1_0")?.kind, "finite");
  assert.equal(kindByToken.get("1_0")?.value, 10);
  assert.equal(kindByToken.get("Infinity")?.kind, "inf");
  assert.equal(kindByToken.get("1e309")?.kind, "inf");
  assert.equal(kindByToken.get("inf")?.kind, "inf");
  assert.equal(kindByToken.get("NaN")?.kind, "nan");
  assert.equal(kindByToken.get("")?.kind, "empty");
  for (const [token, value] of [["1e2", 100], ["+5", 5], ["1.", 1], [".5", 0.5], ["08", 8], ["  2 ", 2]] as [string, number][]) {
    assert.equal(kindByToken.get(token)?.kind, "finite", token);
    assert.equal(kindByToken.get(token)?.value, value, token);
  }
  assert.equal(Number("0x10"), 16);
  assert.equal(Number("0o10"), 8);
  assert.equal(Number("0b10"), 2);
  assert.equal(Number.isNaN(Number("1_0")), true);
  assert.equal(Number.isFinite(Number("Infinity")), false);
  assert.equal(Number.isFinite(Number("1e309")), false);
  assert.equal(Number.isNaN(Number("inf")), true);
  assert.equal(Number.isNaN(Number("NaN")), true);
  assert.equal(Number("1e2"), 100);
  assert.equal(Number("+5"), 5);
  assert.equal(Number("1."), 1);
  assert.equal(Number(".5"), 0.5);
  assert.equal(Number("08"), 8);
  assert.equal(Number("  2 "), 2);

  const numericText = numericLines[0].join("\n");
  const numericPage = lineRun(numericText, { sort: "numeric" });
  assert.equal(numericPage.text, "-0\n0\n.5\n1.\n0b10\n2\n+5\n08\n0o10\n10\n0x10\n1e2\n1_0\ninf\nInfinity\nNaN\nno\n");
  assert.notDeepEqual(lfLines(numericPage.text), py.numeric[0].asc);
  assert.ok(py.numeric[0].asc.indexOf("1_0") < py.numeric[0].asc.indexOf("0x10"));
  assert.equal(lineRun(["b", "10", "2"].join("\n"), { sort: "numeric-desc" }).text, "10\n2\nb\n");
  assert.deepEqual(py.numeric[1].desc, ["b", "10", "2"]);
  assert.equal(lineRun(["10", "2", "no", "b"].join("\n"), { sort: "numeric-desc" }).text, "10\n2\nno\nb\n");
  assert.deepEqual(py.numeric[2].desc, ["no", "b", "10", "2"]);

  assert.equal(py.longLines, 1);
  assert.equal(py.exactLines, 1);
  assert.equal(lineCode(catchLines(() => lineRun("x".repeat(1_000_001)))), "too-long");
  const exact = lineRun("x".repeat(1_000_000));
  assert.equal(exact.before, 1);
  assert.equal(exact.text.length, 1_000_001);
  assert.equal(exact.text.endsWith("\n"), true);
});

type TomlCanon =
  | { t: "table"; keys: string[]; items: [string, TomlCanon][] }
  | { t: "array"; items: TomlCanon[] }
  | { t: "bool"; v: boolean }
  | { t: "int"; v: string }
  | { t: "float"; v: string }
  | { t: "datetime"; v: string }
  | { t: "date"; v: string }
  | { t: "time"; v: string }
  | { t: "str"; cps: number[] };

interface TomlSide {
  ok: boolean;
  line: number | null;
  column: number | null;
  error: string | null;
  canon: TomlCanon | null;
}

interface TomlRow {
  src: TomlSide;
  out: TomlSide | null;
  same: boolean | null;
  bag: boolean | null;
}

interface PyToml {
  python: string;
  rows: Record<string, TomlRow>;
}

/**
 * Ask CPython tomllib to parse TOML documents and the page's reprint.
 * tomllib is the TOML 1.0 oracle. same keeps key order. bag ignores it.
 */
function pythonToml(payload: { docs: Record<string, string>; formatted: Record<string, string | null> }): PyToml {
  const result = spawnSync("python3", ["-c", `
import json, platform, sys, tomllib
from datetime import datetime, date, time
payload = json.loads(sys.stdin.read())

def canon(value):
    if isinstance(value, dict):
        items = [[key, canon(item)] for key, item in value.items()]
        return {"t": "table", "keys": [key for key, _ in items], "items": items}
    if isinstance(value, list):
        return {"t": "array", "items": [canon(item) for item in value]}
    if isinstance(value, bool):
        return {"t": "bool", "v": value}
    if isinstance(value, int):
        return {"t": "int", "v": str(value)}
    if isinstance(value, float):
        if value != value:
            return {"t": "float", "v": "nan"}
        if value == float("inf"):
            return {"t": "float", "v": "inf"}
        if value == float("-inf"):
            return {"t": "float", "v": "-inf"}
        return {"t": "float", "v": format(value, ".17g")}
    if isinstance(value, datetime):
        return {"t": "datetime", "v": value.isoformat()}
    if isinstance(value, date):
        return {"t": "date", "v": value.isoformat()}
    if isinstance(value, time):
        return {"t": "time", "v": value.isoformat()}
    if isinstance(value, str):
        return {"t": "str", "cps": [ord(char) for char in value]}
    raise TypeError(type(value).__name__)

def bag(node):
    if node["t"] == "table":
        items = sorted(([key, bag(item)] for key, item in node["items"]), key=lambda item: item[0])
        return {"t": "table", "keys": [key for key, _ in items], "items": items}
    if node["t"] == "array":
        return {"t": "array", "items": [bag(item) for item in node["items"]]}
    return node

def pack(text):
    if text is None:
        return None
    try:
        value = tomllib.loads(text)
    except tomllib.TOMLDecodeError as exc:
        return {"ok": False, "line": exc.lineno, "column": exc.colno, "error": str(exc), "canon": None}
    return {"ok": True, "line": None, "column": None, "error": None, "canon": canon(value)}

rows = {}
for name, text in payload["docs"].items():
    formatted = payload["formatted"].get(name)
    src = pack(text)
    out = pack(formatted) if formatted is not None else None
    same = None
    folded = None
    if src["ok"] and out is not None and out["ok"]:
        same = src["canon"] == out["canon"]
        folded = bag(src["canon"]) == bag(out["canon"])
    rows[name] = {"src": src, "out": out, "same": same, "bag": folded}
print(json.dumps({"python": platform.python_version(), "rows": rows}, ensure_ascii=False))
`], {
    input: JSON.stringify(payload),
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(result.stderr || `python3 exited ${result.status}`);
  }
  return JSON.parse(result.stdout) as PyToml;
}

interface TomlAttempt {
  ok: boolean;
  text: string | null;
  code: string | null;
  line: number | null;
  column: number | null;
}

function readToml(input: string): TomlAttempt {
  try {
    return { ok: true, text: formatToml(input), code: null, line: null, column: null };
  } catch (error) {
    if (error instanceof LocalToolError) {
      return { ok: false, text: null, code: error.code, line: error.line ?? null, column: error.column ?? null };
    }
    const thrown = error as Error;
    return { ok: false, text: null, code: thrown.name, line: null, column: null };
  }
}

/**
 * Ordinary documents reload through tomllib after formatting.
 * Comments disappear, integers become decimal, and a space before
 * a time becomes T. Signed hex, calendar dates, inline newlines,
 * and multiline quotes are not the same on both sides.
 */
test("toml format matches tomllib except signed bases, calendar dates, and multiline quotes", () => {
  validateToml("port = 80 # http\n");
  assert.equal(lineCode(catchLines(() => validateToml(" \n"))), "empty");
  assert.equal(lineCode(catchLines(() => validateToml("a = 1\na = 2\n"))), "invalid");

  const shared: Record<string, string> = {
    comment: "port = 80 # http\n",
    commentOnly: "# hi\n",
    hex: "n = 0x10\n",
    oct: "n = 0o10\n",
    bin: "n = 0b10\n",
    underHex: "n = 0x1_0\n",
    plus: "a = +5\n",
    neg: "a = -5\n",
    negZero: "a = -0\n",
    under: "n = 1_000\n",
    underFloat: "n = 1_000.5\n",
    exp: "n = 1e2\n",
    expSign: "n = +1e+2\n",
    expNeg: "n = 1e-7\n",
    plusFloat: "n = +1.50\n",
    inf: "n = inf\n",
    pinf: "n = +inf\n",
    ninf: "n = -inf\n",
    nan: "n = nan\n",
    pnan: "n = +nan\n",
    bools: "a = true\nb = false\n",
    trueKey: "true = 1\n",
    strBasic: "a = \"hi\"\n",
    strLit: "a = 'hi'\n",
    strEsc: "a = \"a\\n\\t\\\"\\\\b\"\n",
    strU: "a = \"\\u00e9\\U0001F389\"\n",
    strNull: "a = \"\\u0000\"\n",
    litBackslash: "a = 'a\\b'\n",
    bigU: "a = \"\\U0010FFFF\"\n",
    multi: "a = \"\"\"\nhello\n\"\"\"\n",
    litMulti: "a = '''\nhello\n'''\n",
    multiOne: "a = \"\"\"foo\"\"\"\n",
    escCont: "a = \"\"\"\nhello \\\n  world\"\"\"\n",
    date: "d = 2020-01-01\n",
    timeFrac: "d = 00:00:00.5\n",
    localDt: "d = 2020-01-01T00:00:00\n",
    spaceDt: "d = 2020-01-01 12:00:00Z\n",
    lowerT: "d = 2020-01-01t00:00:00Z\n",
    lowerZ: "d = 2020-01-01T00:00:00z\n",
    offset: "d = 2020-01-01T00:00:00+01:00\n",
    negOffset: "d = 2020-01-01T00:00:00-05:30\n",
    frac7: "d = 2020-01-01T00:00:00.1234567Z\n",
    leap: "d = 2020-02-29\n",
    localSpace: "d = 2020-01-01 00:00:00\n",
    array: "a = [1, 2,]\n",
    arrayNl: "a = [\n  1,\n  2,\n]\n",
    mixed: "a = [1, \"a\", true]\n",
    emptyArr: "a = []\n",
    inline: "t = { a = 1, b = 2 }\n",
    inlineEmpty: "t = {}\n",
    nestedInline: "t = { a.b = 1 }\n",
    dotted: "a.b = 1\na.c = 2\n",
    dotSpace: "a . b = 1\n",
    tables: "[a]\nx = 1\n\n[b]\ny = 2\n",
    parentFirst: "[a]\ny = 2\n\n[a.b]\nx = 1\n",
    headTail: "[a.b ]\nx = 1\n",
    arrTable: "[[products]]\nname = \"Hammer\"\n\n[products.extra]\ncolor = \"red\"\n",
    arrDotted: "[[products]]\nextra.color = \"red\"\n",
    twoArr: "[[p]]\nn = 1\n\n[[p]]\nn = 2\n",
    quotedDot: "\"a.b\" = 1\n",
    emptyKey: "\"\" = 1\n",
    qUnicode: "\"ключ\" = 1\n",
    qSpace: "\"a b\" = 1\n",
    commentTight: "a=1#c\n",
    big: `n = ${"9".repeat(40)}\n`,
    crlfPair: "a = 1\r\nb = 2\r\n",
    tab: "a\t=\t1\n",
    infKey: "inf = 1\n",
  };
  const reordered: Record<string, string> = {
    order: "b.y = 2\na = 1\n",
    childFirst: "[a.b]\nx = 1\n\n[a]\ny = 2\n",
  };
  const onlyUs: Record<string, string> = {
    plusHex: "n = +0x10\n",
    negHex: "n = -0x10\n",
    negOct: "n = -0o10\n",
    plusBin: "n = +0b10\n",
    leadingZero: "n = 01\n",
    leadingZeroFloat: "n = 01.5\n",
    dotLead: "n = .5\n",
    infUpper: "n = INF\n",
    infMix: "n = Inf\n",
    nanUpper: "n = NaN\n",
    nanMix: "n = NAN\n",
    inlineNl: "t = { a = 1,\n b = 2 }\n",
    rawCtrl: "a = \"\u0001\"\n",
    surrogate: "a = \"\\uD800\"\n",
    badDay: "d = 2020-02-31\n",
    notLeap: "d = 2019-02-29\n",
    badHour: "d = 25:00:00\n",
    hour24: "d = 24:00:00\n",
    badOffset: "d = 2020-01-01T00:00:00+25:00\n",
  };
  const onlyPy: Record<string, string> = {
    empty: "",
    blank: "  \n",
    headSpace: "[ a.b ]\nx = 1\n",
    headBoth: "[ a . b ]\nx = 1\n",
    multiEnd1: "a = \"\"\"foo\"\"\"\"\n",
    multiEnd2: "a = \"\"\"foo\"\"\"\"\"\n",
    litEnd: "a = '''foo''''\n",
  };
  const bothBad: Record<string, string> = {
    dup: "a = 1\na = 2\n",
    dupTable: "[a]\nx = 1\n\n[a]\ny = 2\n",
    port: "port =\n",
    inlineTrail: "t = { a = 1, }\n",
    doubleUnder: "n = 1__0\n",
    trailDot: "n = 1.\n",
    bareUnicode: "ключ = 1\n",
    offsetNoColon: "d = 2020-01-01T00:00:00+0100\n",
    badEsc: "a = \"\\x41\"\n",
    shortU: "a = \"\\u12\"\n",
    overU: "a = \"\\U00110000\"\n",
    infinity: "a = infinity\n",
  };
  const multiDiff: Record<string, string> = {
    multiCrlf: "a = \"\"\"\r\nhello\r\n\"\"\"\n",
    litMultiCrlf: "a = '''\r\nhello\r\n'''\n",
  };
  const stem = "a = 1\n#";
  const atCap = stem + "x".repeat(1_000_000 - stem.length);
  const overCap = `${atCap}x`;
  const docs: Record<string, string> = {
    ...shared,
    ...reordered,
    ...onlyUs,
    ...onlyPy,
    ...bothBad,
    ...multiDiff,
    atCap,
    overCap,
  };
  const local: Record<string, TomlAttempt> = {};
  const formatted: Record<string, string | null> = {};
  for (const [name, text] of Object.entries(docs)) {
    local[name] = readToml(text);
    formatted[name] = local[name].text;
  }
  const py = pythonToml({ docs, formatted });
  assert.equal(py.python, "3.14.4");

  const spelling: Record<string, string> = {
    comment: "port = 80\n",
    commentOnly: "\n",
    hex: "n = 16\n",
    oct: "n = 8\n",
    bin: "n = 2\n",
    underHex: "n = 16\n",
    plus: "a = 5\n",
    negZero: "a = -0\n",
    under: "n = 1000\n",
    underFloat: "n = 1000.5\n",
    exp: "n = 1e2\n",
    expSign: "n = 1e+2\n",
    plusFloat: "n = 1.50\n",
    spaceDt: "d = 2020-01-01T12:00:00Z\n",
    lowerT: "d = 2020-01-01t00:00:00Z\n",
    array: "a = [1, 2]\n",
    frac7: "d = 2020-01-01T00:00:00.1234567Z\n",
  };
  for (const name of Object.keys(shared)) {
    assert.equal(local[name].ok, true, name);
    assert.equal(py.rows[name].src.ok, true, name);
    assert.equal(py.rows[name].same, true, name);
    assert.equal(local[name].text?.endsWith("\n"), true, name);
    assert.equal(local[name].text?.includes("#"), false, name);
  }
  for (const [name, text] of Object.entries(spelling)) {
    assert.equal(local[name].text, text, name);
  }
  assert.deepEqual(py.rows.comment.src.canon, { t: "table", keys: ["port"], items: [["port", { t: "int", v: "80" }]] });
  assert.deepEqual(py.rows.commentOnly.src.canon, { t: "table", keys: [], items: [] });
  assert.deepEqual(py.rows.hex.src.canon, { t: "table", keys: ["n"], items: [["n", { t: "int", v: "16" }]] });
  assert.deepEqual(py.rows.exp.src.canon, { t: "table", keys: ["n"], items: [["n", { t: "float", v: "100" }]] });
  assert.deepEqual(py.rows.expNeg.src.canon, { t: "table", keys: ["n"], items: [["n", { t: "float", v: "9.9999999999999995e-08" }]] });
  assert.deepEqual(py.rows.spaceDt.src.canon, {
    t: "table",
    keys: ["d"],
    items: [["d", { t: "datetime", v: "2020-01-01T12:00:00+00:00" }]],
  });
  assert.deepEqual(py.rows.frac7.src.canon, {
    t: "table",
    keys: ["d"],
    items: [["d", { t: "datetime", v: "2020-01-01T00:00:00.123456+00:00" }]],
  });
  assert.deepEqual(py.rows.timeFrac.src.canon, {
    t: "table",
    keys: ["d"],
    items: [["d", { t: "time", v: "00:00:00.500000" }]],
  });
  assert.deepEqual(py.rows.date.src.canon, { t: "table", keys: ["d"], items: [["d", { t: "date", v: "2020-01-01" }]] });
  assert.deepEqual(py.rows.offset.src.canon, {
    t: "table",
    keys: ["d"],
    items: [["d", { t: "datetime", v: "2020-01-01T00:00:00+01:00" }]],
  });
  assert.deepEqual(py.rows.multi.src.canon, {
    t: "table",
    keys: ["a"],
    items: [["a", { t: "str", cps: codePointsOf("hello\n") }]],
  });
  assert.deepEqual(py.rows.escCont.src.canon, {
    t: "table",
    keys: ["a"],
    items: [["a", { t: "str", cps: codePointsOf("hello world") }]],
  });
  assert.deepEqual(py.rows.strU.src.canon, {
    t: "table",
    keys: ["a"],
    items: [["a", { t: "str", cps: [0xE9, 0x1F389] }]],
  });
  assert.deepEqual(py.rows.big.src.canon, {
    t: "table",
    keys: ["n"],
    items: [["n", { t: "int", v: "9".repeat(40) }]],
  });
  assert.deepEqual(py.rows.quotedDot.src.canon, { t: "table", keys: ["a.b"], items: [["a.b", { t: "int", v: "1" }]] });
  assert.deepEqual(py.rows.qUnicode.src.canon, { t: "table", keys: ["ключ"], items: [["ключ", { t: "int", v: "1" }]] });
  assert.deepEqual(py.rows.twoArr.src.canon, {
    t: "table",
    keys: ["p"],
    items: [[
      "p",
      {
        t: "array",
        items: [
          { t: "table", keys: ["n"], items: [["n", { t: "int", v: "1" }]] },
          { t: "table", keys: ["n"], items: [["n", { t: "int", v: "2" }]] },
        ],
      },
    ]],
  });
  assert.match(local.arrTable.text ?? "", /\[\[products\]\]/);
  assert.match(local.arrDotted.text ?? "", /\[products\.extra\]/);

  for (const name of Object.keys(reordered)) {
    assert.equal(local[name].ok, true, name);
    assert.equal(py.rows[name].same, false, name);
    assert.equal(py.rows[name].bag, true, name);
  }
  assert.deepEqual(py.rows.order.src.canon?.t === "table" ? py.rows.order.src.canon.keys : [], ["b", "a"]);
  assert.deepEqual(py.rows.order.out?.canon?.t === "table" ? py.rows.order.out.canon.keys : [], ["a", "b"]);
  assert.equal(local.order.text, "a = 1\n\n[b]\ny = 2\n");
  assert.equal(local.childFirst.text, "[a]\ny = 2\n\n[a.b]\nx = 1\n");

  const kept: Record<string, string> = {
    plusHex: "n = 16\n",
    negHex: "n = -16\n",
    negOct: "n = -8\n",
    plusBin: "n = 2\n",
    leadingZero: "n = 1\n",
    leadingZeroFloat: "n = 01.5\n",
    dotLead: "n = .5\n",
    infUpper: "n = inf\n",
    infMix: "n = inf\n",
    nanUpper: "n = nan\n",
    nanMix: "n = nan\n",
    inlineNl: "t = { a = 1, b = 2 }\n",
    rawCtrl: "a = \"\\u0001\"\n",
    badDay: "d = 2020-02-31\n",
    notLeap: "d = 2019-02-29\n",
    badHour: "d = 25:00:00\n",
    hour24: "d = 24:00:00\n",
    badOffset: "d = 2020-01-01T00:00:00+25:00\n",
  };
  for (const [name, text] of Object.entries(kept)) {
    assert.equal(local[name].ok, true, name);
    assert.equal(local[name].text, text, name);
    assert.equal(py.rows[name].src.ok, false, name);
  }
  for (const name of ["plusHex", "negHex", "negOct", "plusBin", "leadingZero", "infUpper", "nanUpper", "inlineNl", "rawCtrl"]) {
    assert.equal(py.rows[name].out?.ok, true, name);
  }
  assert.deepEqual(py.rows.negHex.out?.canon, { t: "table", keys: ["n"], items: [["n", { t: "int", v: "-16" }]] });
  assert.deepEqual(py.rows.rawCtrl.out?.canon, { t: "table", keys: ["a"], items: [["a", { t: "str", cps: [1] }]] });
  for (const name of ["leadingZeroFloat", "dotLead", "badDay", "notLeap", "badHour", "hour24", "badOffset"]) {
    assert.equal(py.rows[name].out?.ok, false, name);
  }
  assert.equal(local.surrogate.ok, true);
  assert.equal(py.rows.surrogate.src.ok, false);
  assert.match(py.rows.surrogate.src.error ?? "", /not a Unicode scalar/);
  assert.equal(py.rows.surrogate.out?.ok, true);
  assert.deepEqual(py.rows.surrogate.out?.canon, { t: "table", keys: ["a"], items: [["a", { t: "str", cps: [0xD800] }]] });

  for (const name of Object.keys(onlyPy)) {
    assert.equal(local[name].ok, false, name);
    assert.equal(py.rows[name].src.ok, true, name);
  }
  assert.equal(local.empty.code, "empty");
  assert.equal(local.blank.code, "empty");
  assert.deepEqual(py.rows.empty.src.canon, { t: "table", keys: [], items: [] });
  assert.equal(local.headSpace.line, 1);
  assert.equal(local.headSpace.column, 2);
  assert.deepEqual(py.rows.multiEnd1.src.canon, {
    t: "table",
    keys: ["a"],
    items: [["a", { t: "str", cps: codePointsOf("foo\"") }]],
  });
  assert.deepEqual(py.rows.multiEnd2.src.canon, {
    t: "table",
    keys: ["a"],
    items: [["a", { t: "str", cps: codePointsOf("foo\"\"") }]],
  });
  assert.deepEqual(py.rows.litEnd.src.canon, {
    t: "table",
    keys: ["a"],
    items: [["a", { t: "str", cps: codePointsOf("foo'") }]],
  });

  for (const name of Object.keys(bothBad)) {
    assert.equal(local[name].ok, false, name);
    assert.equal(py.rows[name].src.ok, false, name);
  }
  assert.equal(local.dup.line, 2);
  assert.equal(local.dup.column, 6);
  assert.equal(py.rows.dup.src.line, 2);
  assert.equal(py.rows.dup.src.column, 6);
  assert.equal(local.dupTable.line, 5);
  assert.equal(local.dupTable.column, 1);
  assert.equal(py.rows.dupTable.src.line, 4);
  assert.equal(py.rows.dupTable.src.column, 3);
  assert.equal(local.port.line, 2);
  assert.equal(local.port.column, 1);
  assert.equal(py.rows.port.src.line, 1);
  assert.equal(py.rows.port.src.column, 7);
  assert.equal(local.overU.code, "RangeError");
  assert.match(py.rows.overU.src.error ?? "", /not a Unicode scalar/);
  assert.equal(local.bareUnicode.line, 1);
  assert.equal(py.rows.bareUnicode.src.line, 1);

  assert.equal(py.rows.multiCrlf.same, false);
  assert.deepEqual(py.rows.multiCrlf.src.canon, {
    t: "table",
    keys: ["a"],
    items: [["a", { t: "str", cps: codePointsOf("hello\n") }]],
  });
  assert.deepEqual(py.rows.multiCrlf.out?.canon, {
    t: "table",
    keys: ["a"],
    items: [["a", { t: "str", cps: codePointsOf("hello\r\n") }]],
  });
  assert.deepEqual(py.rows.litMultiCrlf.src.canon, {
    t: "table",
    keys: ["a"],
    items: [["a", { t: "str", cps: codePointsOf("hello\n") }]],
  });
  assert.deepEqual(py.rows.litMultiCrlf.out?.canon, {
    t: "table",
    keys: ["a"],
    items: [["a", { t: "str", cps: codePointsOf("\r\nhello\r\n") }]],
  });

  assert.equal(atCap.length, 1_000_000);
  assert.equal(overCap.length, 1_000_001);
  assert.equal(local.atCap.text, "a = 1\n");
  assert.equal(py.rows.atCap.same, true);
  assert.equal(local.overCap.code, "too-long");
  assert.equal(py.rows.overCap.src.ok, true);
  assert.deepEqual(py.rows.overCap.src.canon, { t: "table", keys: ["a"], items: [["a", { t: "int", v: "1" }]] });
});

interface PillowField {
  id: string;
  value: string;
}

interface PillowGps {
  latitude: string;
  longitude: string;
}

interface PillowShot {
  b64: string;
  format: string | null;
  size: number[] | null;
  fields: PillowField[];
  gps: PillowGps | null;
  comment: string | null;
  xmp: string | null;
  xmp_len: number | null;
  icc_len: number;
  text: Record<string, string>;
  iptc: string | null;
  iptc_len: number | null;
  comment_len: number | null;
  vp8x: number | null;
  extra: PillowField[];
  gps_extra: PillowField[];
  open_error: string | null;
}

interface PillowMake {
  python: string;
  pillow: string;
  images: Record<string, PillowShot>;
}

interface PillowCheck {
  python: string;
  pillow: string;
  rows: Record<string, {
    opened: boolean;
    pixels: boolean;
    exif: number;
    xmp: boolean;
    icc_len: number;
    text: string[];
    comment: boolean;
    iptc: boolean;
    error: string | null;
  }>;
}

let pillowBin = "";

/** Use python3 when it can import PIL, otherwise an interpreter that already has Pillow. */
function pillowPython(): string {
  if (pillowBin) return pillowBin;
  const candidates = ["python3"];
  const root = path.join(homedir(), ".local", "share", "uv", "tools");
  if (existsSync(root)) {
    for (const name of readdirSync(root)) {
      const bin = path.join(root, name, "bin", "python");
      if (existsSync(bin)) candidates.push(bin);
    }
  }
  for (const cmd of candidates) {
    const result = spawnSync(cmd, ["-c", "import PIL"], { encoding: "utf8" });
    if (result.status === 0) {
      pillowBin = cmd;
      return cmd;
    }
  }
  throw new Error("Pillow is not importable");
}

/**
 * Build small JPEG, PNG, and WebP files in Pillow and read them back.
 * make prints Pillow's EXIF, GPS, and chunk sizes. check reopens a stripped copy.
 */
function runPillow(mode: string, input: string): PillowMake | PillowCheck {
  const result = spawnSync(pillowPython(), ["-c", `
import base64, io, json, struct, sys
from PIL import Image, ImageCms
from PIL.ExifTags import Base, GPS
from PIL.IptcImagePlugin import getiptcinfo
from PIL.PngImagePlugin import PngInfo
from PIL.TiffImagePlugin import IFDRational
import PIL

FIELD = [
    (0x010E, "description"),
    (0x010F, "make"),
    (0x0110, "model"),
    (0x0112, "orientation"),
    (0x0131, "software"),
    (0x0132, "datetime"),
    (0x013B, "artist"),
    (0x8298, "copyright"),
    (0x829A, "exposure"),
    (0x829D, "fnumber"),
    (0x8827, "iso"),
    (0x9003, "datetime-original"),
    (0x920A, "focal"),
    (0xA002, "pixel-width"),
    (0xA003, "pixel-height"),
]
KNOWN = {tag for tag, _name in FIELD} | {0x8769, 0x8825}

def text_of(value):
    if isinstance(value, IFDRational):
        num = int(value.numerator)
        den = int(value.denominator)
        return str(num) if den == 1 else f"{num}/{den}"
    if isinstance(value, bytes):
        return value.decode("latin-1")
    if isinstance(value, tuple):
        return " ".join(text_of(part) for part in value)
    return str(value)

def dms(parts, ref, negative):
    value = float(parts[0]) + float(parts[1]) / 60 + float(parts[2]) / 3600
    if str(ref).startswith(negative):
        value = -value
    return format(value, ".6f")

def icc_bytes():
    return ImageCms.ImageCmsProfile(ImageCms.createProfile("sRGB")).tobytes()

def fill_exif(south):
    exif = Image.Exif()
    exif[Base.Make] = "Canon"
    exif[Base.Model] = "R5"
    exif[Base.DateTime] = "2020:01:02 03:04:05"
    exif[Base.Orientation] = 6
    exif[Base.ImageDescription] = "a photo"
    exif[Base.Software] = "Pillow"
    exif[Base.Artist] = "Ada"
    exif[Base.Copyright] = "Ada 2020"
    sub = exif.get_ifd(0x8769)
    sub[Base.ExposureTime] = IFDRational(1, 200)
    sub[Base.FNumber] = IFDRational(28, 10)
    sub[Base.ISOSpeedRatings] = 100
    sub[Base.DateTimeOriginal] = "2020:01:02 03:04:06"
    sub[Base.FocalLength] = IFDRational(50, 1)
    sub[Base.ExifImageWidth] = 4
    sub[Base.ExifImageHeight] = 2
    sub[Base.UserComment] = "note"
    sub[Base.LensModel] = "RF 50"
    gps = exif.get_ifd(0x8825)
    gps[GPS.GPSLatitudeRef] = "S" if south else "N"
    gps[GPS.GPSLatitude] = (IFDRational(55, 1), IFDRational(45, 1), IFDRational(30123, 1000))
    gps[GPS.GPSLongitudeRef] = "W" if south else "E"
    gps[GPS.GPSLongitude] = (IFDRational(37, 1), IFDRational(36, 1), IFDRational(0, 1))
    gps[GPS.GPSAltitudeRef] = bytes([0])
    gps[GPS.GPSAltitude] = IFDRational(12, 1)
    return exif

def marker_payload(raw, marker, prefix):
    i = 2
    while i + 3 < len(raw):
        if raw[i] != 0xFF:
            return None
        at = i + 1
        while at < len(raw) and raw[at] == 0xFF:
            at += 1
        kind = raw[at]
        if kind in (0xDA, 0xD9):
            return None
        if kind in (0x00, 0x01) or 0xD0 <= kind <= 0xD7:
            i = at + 1
            continue
        length = int.from_bytes(raw[at + 1:at + 3], "big")
        payload = raw[at + 3:at + 1 + length]
        if kind == marker and (prefix is None or payload.startswith(prefix)):
            return payload
        i = at + 1 + length
    return None

def vp8x_flag(raw):
    if len(raw) < 21 or raw[12:16] != b"VP8X":
        return None
    return raw[20]

def shot(raw):
    item = {
        "b64": base64.b64encode(raw).decode(),
        "format": None,
        "size": None,
        "fields": [],
        "gps": None,
        "comment": None,
        "xmp": None,
        "xmp_len": None,
        "icc_len": 0,
        "text": {},
        "iptc": None,
        "iptc_len": None,
        "comment_len": None,
        "vp8x": vp8x_flag(raw),
        "extra": [],
        "gps_extra": [],
        "open_error": None,
    }
    xmp_payload = marker_payload(raw, 0xE1, b"http://ns.adobe.com/xap/1.0/")
    if xmp_payload is not None:
        item["xmp_len"] = len(xmp_payload)
    iptc_payload = marker_payload(raw, 0xED, None)
    if iptc_payload is not None:
        item["iptc_len"] = len(iptc_payload)
    comment_payload = marker_payload(raw, 0xFE, None)
    if comment_payload is not None:
        item["comment_len"] = len(comment_payload)
    try:
        im = Image.open(io.BytesIO(raw))
        im.load()
    except Exception as error:
        item["open_error"] = type(error).__name__ + ": " + str(error)
        return item
    item["format"] = im.format
    item["size"] = list(im.size)
    exif = im.getexif()
    merged = exif._get_merged_dict()
    for tag, name in FIELD:
        if tag in merged:
            item["fields"].append({"id": name, "value": text_of(merged[tag])})
    for tag, value in merged.items():
        if tag not in KNOWN:
            item["extra"].append({"id": format(int(tag), "04x"), "value": text_of(value)})
    gps_ifd = exif.get_ifd(0x8825)
    if 2 in gps_ifd and 4 in gps_ifd:
        item["gps"] = {
            "latitude": dms(gps_ifd[2], gps_ifd.get(1, "N"), "S"),
            "longitude": dms(gps_ifd[4], gps_ifd.get(3, "E"), "W"),
        }
    for tag, value in gps_ifd.items():
        if tag not in (1, 2, 3, 4):
            item["gps_extra"].append({"id": format(int(tag), "04x"), "value": text_of(value)})
    comment = im.info.get("comment")
    if isinstance(comment, bytes):
        item["comment"] = comment.decode("latin-1")
    xmp = im.info.get("xmp")
    if isinstance(xmp, bytes):
        item["xmp"] = xmp.decode("utf-8")
    icc = im.info.get("icc_profile")
    if isinstance(icc, bytes):
        item["icc_len"] = len(icc)
    if hasattr(im, "text"):
        for key, value in im.text.items():
            item["text"][str(key)] = str(value)
    try:
        found = getiptcinfo(im)
    except Exception:
        found = None
    if found and (2, 120) in found:
        caption = found[(2, 120)]
        item["iptc"] = caption.decode("latin-1") if isinstance(caption, bytes) else str(caption)
    return item

def app1(payload):
    return bytes([0xFF, 0xE1]) + struct.pack(">H", len(payload) + 2) + payload

def tiff_app1(little):
    order = "<" if little else ">"
    def pack(fmt, *values):
        return struct.pack(order + fmt, *values)
    make = b"Canon" + bytes([0])
    make_at = 8 + 2 + 24 + 4
    orient = 1 if little else (1 << 16)
    entries = pack("HHII", 0x010F, 2, len(make), make_at)
    entries += pack("HHII", 0x0112, 3, 1, orient)
    body = (b"II" if little else b"MM") + pack("HI", 42, 8) + pack("H", 2) + entries + pack("I", 0) + make
    return app1(b"Exif" + bytes([0, 0]) + body)

def iptc_app13():
    caption = b"hello"
    field = bytes([0x1C, 0x02, 0x78]) + struct.pack(">H", len(caption)) + caption
    body = b"Photoshop 3.0" + bytes([0]) + b"8BIM" + struct.pack(">H", 0x0404) + bytes([0, 0]) + struct.pack(">I", len(field)) + field
    if len(body) % 2:
        body += bytes([0])
    return bytes([0xFF, 0xED]) + struct.pack(">H", len(body) + 2) + body

def splice(jpeg, extra):
    return jpeg[:2] + extra + jpeg[2:]

def make():
    icc = icc_bytes()
    north = fill_exif(False)
    south = fill_exif(True)
    xmp = b'<x:xmpmeta xmlns:x="adobe:ns:meta/">oracle</x:xmpmeta>'
    picture = Image.new("RGB", (4, 2), (10, 20, 30))
    images = {}
    buf = io.BytesIO()
    picture.save(buf, format="JPEG", quality=90, exif=north, icc_profile=icc, comment=b"hello", xmp=xmp)
    images["jpeg"] = buf.getvalue()
    buf = io.BytesIO()
    picture.save(buf, format="JPEG", quality=90, exif=south)
    images["jpeg-south"] = buf.getvalue()
    buf = io.BytesIO()
    picture.save(buf, format="JPEG", quality=90)
    plain = buf.getvalue()
    images["jpeg-plain"] = plain
    buf = io.BytesIO()
    picture.save(buf, format="JPEG", quality=90, comment=bytes([99, 97, 102, 233]))
    images["jpeg-latin"] = buf.getvalue()
    buf = io.BytesIO()
    picture.save(buf, format="JPEG", quality=90, comment=b"A" * 181)
    images["jpeg-long"] = buf.getvalue()
    images["jpeg-iptc"] = splice(plain, iptc_app13())
    images["jpeg-be"] = splice(plain, tiff_app1(False))
    images["jpeg-le"] = splice(plain, tiff_app1(True))
    cafe = Image.Exif()
    cafe[Base.ImageDescription] = "Café"
    buf = io.BytesIO()
    picture.save(buf, format="JPEG", quality=90, exif=cafe)
    images["jpeg-cafe"] = buf.getvalue()
    info = PngInfo()
    info.add_text("Comment", "hello")
    info.add_text("Author", "Ada", zip=True)
    info.add_itxt("Title", "привет")
    info.add(b"tIME", struct.pack(">HBBBBB", 2020, 1, 2, 3, 4, 5))
    buf = io.BytesIO()
    picture.save(buf, format="PNG", pnginfo=info, exif=north, icc_profile=icc)
    images["png"] = buf.getvalue()
    long_text = PngInfo()
    long_text.add_text("Comment", "Z" * 501)
    buf = io.BytesIO()
    picture.save(buf, format="PNG", pnginfo=long_text)
    images["png-long"] = buf.getvalue()
    buf = io.BytesIO()
    picture.save(buf, format="PNG")
    images["png-plain"] = buf.getvalue()
    buf = io.BytesIO()
    picture.save(buf, format="WEBP", lossless=True, quality=100, exif=north, xmp=xmp, icc_profile=icc)
    images["webp"] = buf.getvalue()
    buf = io.BytesIO()
    picture.save(buf, format="WEBP", lossless=True, quality=100)
    images["webp-plain"] = buf.getvalue()
    buf = io.BytesIO()
    picture.save(buf, format="GIF")
    images["gif"] = buf.getvalue()
    buf = io.BytesIO()
    picture.save(buf, format="BMP")
    images["bmp"] = buf.getvalue()
    tiny = Image.Exif()
    tiny[Base.Make] = "Canon"
    buf = io.BytesIO()
    picture.save(buf, format="TIFF", exif=tiny)
    images["tiff"] = buf.getvalue()
    images["soi-eoi"] = bytes([0xFF, 0xD8, 0xFF, 0xD9])
    images["soi"] = bytes([0xFF, 0xD8])
    images["empty"] = b""
    images["truncated"] = bytes.fromhex("ffd8ffe10010")
    return {"images": {name: shot(raw) for name, raw in images.items()}}

def pixels(im):
    data = list(im.get_flattened_data())
    return [list(pixel) if isinstance(pixel, tuple) else pixel for pixel in data]

def check(payload):
    rows = {}
    for name, item in payload.items():
        raw = base64.b64decode(item["raw"])
        stripped = base64.b64decode(item["stripped"])
        try:
            before = Image.open(io.BytesIO(raw))
            before.load()
            after = Image.open(io.BytesIO(stripped))
            after.load()
        except Exception as error:
            rows[name] = {
                "opened": False,
                "pixels": False,
                "exif": -1,
                "xmp": False,
                "icc_len": 0,
                "text": [],
                "comment": False,
                "iptc": False,
                "error": type(error).__name__ + ": " + str(error),
            }
            continue
        icc = after.info.get("icc_profile")
        try:
            iptc = bool(getiptcinfo(after))
        except Exception:
            iptc = False
        rows[name] = {
            "opened": True,
            "pixels": pixels(before) == pixels(after),
            "exif": len(after.getexif()),
            "xmp": "xmp" in after.info,
            "icc_len": len(icc) if isinstance(icc, bytes) else 0,
            "text": sorted(str(key) for key in getattr(after, "text", {})),
            "comment": after.info.get("comment") is not None,
            "iptc": iptc,
            "error": None,
        }
    return {"rows": rows}

mode = sys.argv[1]
if mode == "make":
    body = make()
elif mode == "check":
    body = check(json.loads(sys.stdin.read()))
else:
    raise SystemExit("unknown mode")
body["python"] = sys.version.split()[0]
body["pillow"] = PIL.__version__
json.dump(body, sys.stdout)
`, mode], {
    input,
    encoding: "utf8",
    maxBuffer: 8 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Error(result.stderr || `pillow python exited ${result.status}`);
  }
  return JSON.parse(result.stdout);
}

function shotBytes(shot: PillowShot): Uint8Array {
  return new Uint8Array(Buffer.from(shot.b64, "base64"));
}

function imageCode(bytes: Uint8Array): string {
  try {
    inspectImage(bytes);
    return "";
  } catch (error) {
    return error instanceof LocalToolError ? error.code : error instanceof Error ? error.name : "error";
  }
}

function jpegTail(bytes: Uint8Array): Uint8Array | null {
  let i = 2;
  while (i + 1 < bytes.length) {
    if (bytes[i] !== 0xff) return null;
    let at = i + 1;
    while (at < bytes.length && bytes[at] === 0xff) at += 1;
    const marker = bytes[at] ?? 0;
    if (marker === 0xda) return bytes.subarray(at - 1);
    if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i = at + 1;
      continue;
    }
    if (at + 3 > bytes.length) return null;
    const length = ((bytes[at + 1] ?? 0) << 8) | (bytes[at + 2] ?? 0);
    i = at + 1 + length;
  }
  return null;
}

function pngIdat(bytes: Uint8Array): Buffer {
  const parts: Buffer[] = [];
  let i = 8;
  while (i + 12 <= bytes.length) {
    const length = ((bytes[i] ?? 0) << 24) | ((bytes[i + 1] ?? 0) << 16) | ((bytes[i + 2] ?? 0) << 8) | (bytes[i + 3] ?? 0);
    const type = Buffer.from(bytes.subarray(i + 4, i + 8)).toString("latin1");
    if (type === "IDAT") parts.push(Buffer.from(bytes.subarray(i + 8, i + 8 + length)));
    i += 12 + length;
    if (type === "IEND") break;
  }
  return Buffer.concat(parts);
}

function webpChunk(bytes: Uint8Array, id: string): Uint8Array | null {
  let i = 12;
  while (i + 8 <= bytes.length) {
    const name = Buffer.from(bytes.subarray(i, i + 4)).toString("latin1");
    const size = (bytes[i + 4] ?? 0) | ((bytes[i + 5] ?? 0) << 8) | ((bytes[i + 6] ?? 0) << 16) | ((bytes[i + 7] ?? 0) << 24);
    if (name === id) return bytes.subarray(i + 8, i + 8 + size);
    i += 8 + size + (size & 1);
  }
  return null;
}

test("image metadata matches Pillow except text, comments, and the WebP flag", () => {
  const made = runPillow("make", "") as PillowMake;
  assert.equal(made.python, "3.12.13");
  assert.equal(made.pillow, "12.2.0");
  const images = made.images;

  for (const name of ["jpeg", "jpeg-south", "png", "webp"]) {
    const shot = images[name];
    const report = inspectImage(shotBytes(shot));
    assert.equal(report.width, 4, name);
    assert.equal(report.height, 2, name);
    assert.deepEqual(report.fields, shot.fields, name);
    assert.deepEqual(report.gps, shot.gps, name);
    assert.equal(report.changed, true, name);
    assert.equal(shot.fields.find((field) => field.id === "make")?.value, "Canon", name);
    assert.equal(shot.fields.find((field) => field.id === "exposure")?.value, "1/200", name);
    assert.equal(shot.fields.find((field) => field.id === "fnumber")?.value, "14/5", name);
    assert.equal(shot.fields.find((field) => field.id === "iso")?.value, "100", name);
    assert.equal(shot.fields.find((field) => field.id === "focal")?.value, "50", name);
  }
  assert.deepEqual(images.jpeg.gps, { latitude: "55.758367", longitude: "37.600000" });
  assert.deepEqual(images["jpeg-south"].gps, { latitude: "-55.758367", longitude: "-37.600000" });
  assert.equal(images.jpeg.extra.find((field) => field.id === "9286")?.value, "note");
  assert.equal(images.jpeg.extra.find((field) => field.id === "a434")?.value, "RF 50");
  assert.equal(images.jpeg.gps_extra.find((field) => field.id === "0006")?.value, "12");
  assert.equal(inspectImage(shotBytes(images.jpeg)).fields.some((field) => field.id === "lens"), false);
  assert.equal(Object.keys(inspectImage(shotBytes(images.jpeg)).gps ?? {}).join(","), "latitude,longitude");

  const jpeg = inspectImage(shotBytes(images.jpeg));
  assert.equal(jpeg.notes.find((note) => note.id === "comment")?.detail, "hello");
  assert.equal(images.jpeg.comment, "hello");
  assert.equal(images.jpeg.xmp, '<x:xmpmeta xmlns:x="adobe:ns:meta/">oracle</x:xmpmeta>');
  assert.equal(images.jpeg.xmp_len, 83);
  assert.equal(jpeg.notes.find((note) => note.id === "xmp")?.detail, "83");
  assert.equal(images.jpeg.icc_len, 588);

  const latin = inspectImage(shotBytes(images["jpeg-latin"]));
  assert.equal(latin.notes.find((note) => note.id === "comment")?.detail, "4");
  assert.equal(images["jpeg-latin"].comment, "café");
  assert.equal(images["jpeg-latin"].comment_len, 4);
  const longComment = inspectImage(shotBytes(images["jpeg-long"]));
  assert.equal(longComment.notes.find((note) => note.id === "comment")?.detail, "181");
  assert.equal(images["jpeg-long"].comment?.length, 181);

  const iptc = inspectImage(shotBytes(images["jpeg-iptc"]));
  assert.equal(images["jpeg-iptc"].iptc, "hello");
  assert.equal(images["jpeg-iptc"].iptc_len, 36);
  assert.equal(iptc.notes.find((note) => note.id === "iptc")?.detail, "36");

  for (const name of ["jpeg-be", "jpeg-le"]) {
    const report = inspectImage(shotBytes(images[name]));
    assert.deepEqual(report.fields, images[name].fields, name);
    assert.equal(report.fields.find((field) => field.id === "make")?.value, "Canon", name);
    assert.equal(report.fields.find((field) => field.id === "orientation")?.value, "1", name);
    assert.equal(report.gps, null, name);
  }

  const cafe = inspectImage(shotBytes(images["jpeg-cafe"]));
  assert.equal(cafe.fields.find((field) => field.id === "description")?.value, "Caf?");
  assert.equal(images["jpeg-cafe"].fields.find((field) => field.id === "description")?.value, "Caf?");

  const png = inspectImage(shotBytes(images.png));
  assert.deepEqual(png.notes, [
    { id: "png-text", detail: "Comment: hello" },
    { id: "png-compressed", detail: "Author" },
    { id: "png-compressed", detail: "Title" },
    { id: "time", detail: "2020-01-02 03:04:05" },
  ]);
  assert.equal(images.png.text.Comment, "hello");
  assert.equal(images.png.text.Author, "Ada");
  assert.equal(images.png.text.Title, "привет");
  assert.equal(images.png.icc_len, 588);
  const pngLong = inspectImage(shotBytes(images["png-long"]));
  assert.deepEqual(pngLong.notes, [{ id: "png-text", detail: "Comment" }]);
  assert.equal(images["png-long"].text.Comment?.length, 501);

  const webp = inspectImage(shotBytes(images.webp));
  assert.equal(webp.notes.find((note) => note.id === "xmp")?.detail, "54");
  assert.equal(images.webp.xmp?.length, 54);
  assert.equal(images.webp.vp8x, 0x2c);
  assert.equal(webpChunk(webp.stripped, "VP8X")?.[0], 0x24);
  assert.equal(webpChunk(webp.stripped, "EXIF"), null);
  assert.equal(webpChunk(webp.stripped, "XMP "), null);
  assert.equal(webpChunk(webp.stripped, "ICCP")?.length, 588);
  assert.deepEqual(webpChunk(webp.stripped, "VP8L"), webpChunk(shotBytes(images.webp), "VP8L"));

  for (const name of ["jpeg-plain", "png-plain", "webp-plain"]) {
    const report = inspectImage(shotBytes(images[name]));
    assert.equal(report.changed, false, name);
    assert.equal(report.fields.length, 0, name);
    assert.equal(report.gps, null, name);
    assert.deepEqual(Buffer.from(report.stripped), Buffer.from(shotBytes(images[name])), name);
    assert.equal(images[name].icc_len, 0, name);
  }

  const jpegRaw = shotBytes(images.jpeg);
  assert.deepEqual(jpegTail(jpeg.stripped), jpegTail(jpegRaw));
  assert.deepEqual(pngIdat(png.stripped), pngIdat(shotBytes(images.png)));

  const strippedNames = [
    "jpeg", "jpeg-south", "jpeg-plain", "jpeg-latin", "jpeg-long", "jpeg-iptc",
    "jpeg-be", "jpeg-le", "jpeg-cafe", "png", "png-long", "png-plain", "webp", "webp-plain",
  ];
  const payload: Record<string, { raw: string; stripped: string }> = {};
  for (const name of strippedNames) {
    const report = inspectImage(shotBytes(images[name]));
    payload[name] = {
      raw: images[name].b64,
      stripped: Buffer.from(report.stripped).toString("base64"),
    };
  }
  const checked = runPillow("check", JSON.stringify(payload)) as PillowCheck;
  for (const name of strippedNames) {
    const row = checked.rows[name];
    assert.equal(row.opened, true, name);
    assert.equal(row.pixels, true, name);
    assert.equal(row.exif, 0, name);
    assert.equal(row.xmp, false, name);
    assert.equal(row.comment, false, name);
    assert.equal(row.iptc, false, name);
    assert.deepEqual(row.text, [], name);
    assert.equal(row.icc_len, images[name].icc_len, name);
    assert.equal(row.error, null, name);
  }

  for (const name of ["gif", "bmp", "tiff", "empty", "truncated"]) {
    assert.equal(imageCode(shotBytes(images[name])), "unsupported", name);
  }
  assert.equal(images.gif.format, "GIF");
  assert.deepEqual(images.gif.size, [4, 2]);
  assert.equal(images.bmp.format, "BMP");
  assert.equal(images.tiff.format, "TIFF");
  assert.equal(images.tiff.fields.find((field) => field.id === "make")?.value, "Canon");
  assert.match(images.empty.open_error ?? "", /cannot identify/);
  assert.match(images.truncated.open_error ?? "", /Truncated File Read/);
  assert.match(images["soi-eoi"].open_error ?? "", /cannot identify/);
  assert.match(images.soi.open_error ?? "", /cannot identify/);

  const markerOnly = inspectImage(shotBytes(images["soi-eoi"]));
  assert.equal(markerOnly.format, "jpeg");
  assert.equal(markerOnly.width, null);
  assert.equal(markerOnly.changed, false);
  assert.equal(markerOnly.stripped.length, 4);
  const soi = inspectImage(shotBytes(images.soi));
  assert.equal(soi.format, "jpeg");
  assert.equal(soi.width, null);
  assert.equal(soi.changed, false);
  assert.equal(soi.stripped.length, 2);
});

interface StdlibJsonPathReport {
  python: string;
  missing: Array<{ name: string; spec: boolean; error: string | null }>;
  json: string;
  tomllib: string;
  others: { jmespath: string | null; jsonpointer: string | null };
}

/** Python's standard library has no JSONPath. Do not treat another query language as that oracle. */
test("Python stdlib has no JSONPath module", () => {
  const raw = pythonBytes(`
import importlib.util, json, sys, tomllib
names = ["jsonpath", "jsonpath_ng", "jsonpath_rw"]
missing = []
for name in names:
    spec = importlib.util.find_spec(name)
    error = None
    try:
        __import__(name)
    except ModuleNotFoundError as caught:
        error = caught.name
    missing.append({"name": name, "spec": spec is not None, "error": error})
others = {}
for name in ("jmespath", "jsonpointer"):
    spec = importlib.util.find_spec(name)
    others[name] = None if spec is None else spec.name
print(json.dumps({
    "python": sys.version.split()[0],
    "missing": missing,
    "json": json.__name__,
    "tomllib": tomllib.__name__,
    "others": others,
}))
`);
  const report = JSON.parse(raw.toString("utf8")) as StdlibJsonPathReport;
  assert.equal(report.python, "3.14.4");
  assert.equal(report.json, "json");
  assert.equal(report.tomllib, "tomllib");
  assert.deepEqual(report.missing.map((row) => row.name), ["jsonpath", "jsonpath_ng", "jsonpath_rw"]);
  for (const row of report.missing) {
    assert.equal(row.spec, false, row.name);
    assert.equal(row.error, row.name, row.name);
  }
  assert.equal(report.others.jmespath, "jmespath");
  assert.equal(report.others.jsonpointer, "jsonpointer");
});

interface TotpCode {
  code?: string;
  msg?: string;
  error?: string;
}

interface TotpOracle {
  python: string;
  rows: Array<{ t: number; step: number; hash: "sha1" | "sha256" | "sha512"; digits: number; counter: string; code: string }>;
  negative: Array<{ t: number; step: number; counter: string; code: string }>;
  counters: Array<{ counter: string; unsigned: TotpCode; signed: TotpCode }>;
  b32: Array<{
    kind: string;
    same: string;
    text: string;
    strict: { hex?: string; detail?: string };
    casefold: { hex?: string; detail?: string };
    map01: { hex?: string; detail?: string };
  }>;
  remain: Array<{ t: number; step: number; rest: number; left: number; floor: string }>;
  wide: {
    two53plus1: { div: string; mod: number };
    boundary: { div: string; float: string; floatDiv: string };
  };
  emptyKey: string;
  oddDigits: { five: string; nine: string };
}

const TOTP_HASH = { sha1: "SHA-1", sha256: "SHA-256", sha512: "SHA-512" } as const satisfies Record<string, TotpHash>;

/** Published RFC 6238 appendix B codes, eight digits, step 30. */
const RFC6238: Record<"sha1" | "sha256" | "sha512", Record<number, string>> = {
  sha1: {
    59: "94287082",
    1111111109: "07081804",
    1111111111: "14050471",
    1234567890: "89005924",
    2000000000: "69279037",
    20000000000: "65353130",
  },
  sha256: {
    59: "46119246",
    1111111109: "68084774",
    1111111111: "67062674",
    1234567890: "91819424",
    2000000000: "90698825",
    20000000000: "77737706",
  },
  sha512: {
    59: "90693936",
    1111111109: "25091201",
    1111111111: "99943326",
    1234567890: "93441116",
    2000000000: "38618901",
    20000000000: "47863826",
  },
};

/** TOTP and HOTP versus Python hmac and hashlib. Padding and a negative remainder stay different. */
test("TOTP matches Python hmac except Base32 padding, negative remainder, and wide counters", async () => {
  const raw = pythonBytes(`
import hmac, hashlib, base64, json, sys
seed = b"12345678901234567890"
seeds = {"sha1": seed, "sha256": (seed * 2)[:32], "sha512": (seed * 4)[:64]}
algs = {"sha1": hashlib.sha1, "sha256": hashlib.sha256, "sha512": hashlib.sha512}

def pack(secret, counter, digits, name, signed=False):
    try:
        msg = counter.to_bytes(8, "big", signed=signed)
    except OverflowError:
        return {"error": "OverflowError"}
    mac = hmac.new(secret, msg, algs[name]).digest()
    offset = mac[-1] & 0x0F
    binary = int.from_bytes(mac[offset:offset + 4], "big") & 0x7FFFFFFF
    return {"code": f"{binary % 10 ** digits:0{digits}d}", "msg": msg.hex()}

def b32(text, **kw):
    try:
        return {"hex": base64.b32decode(text, **kw).hex()}
    except Exception as exc:
        return {"detail": str(exc)}

rows = []
times = [0, 29, 30, 59, 60, 1111111109, 1111111111, 1234567890, 2000000000, 20000000000]
for t in times:
    for step in (30, 60):
        for name in ("sha1", "sha256", "sha512"):
            for digits in (6, 7, 8):
                counter = t // step
                rows.append({
                    "t": t, "step": step, "hash": name, "digits": digits,
                    "counter": str(counter),
                    "code": pack(seeds[name], counter, digits, name)["code"],
                })
for t in (59, 1111111109, 1111111111):
    for step in (1, 15, 45, 90):
        counter = t // step
        rows.append({
            "t": t, "step": step, "hash": "sha1", "digits": 8,
            "counter": str(counter),
            "code": pack(seeds["sha1"], counter, 8, "sha1")["code"],
        })

negative = []
for t, step in ((-1, 30), (-30, 30), (-31, 30)):
    counter = t // step
    negative.append({"t": t, "step": step, "counter": str(counter), "code": pack(seeds["sha1"], counter, 6, "sha1", True)["code"]})

counters = []
for counter in (0, 1, 2**31 - 1, 2**32, 2**63 - 1, 2**63, 2**64 - 1, 2**64, 2**64 + 1, -1, -2, -(2**63), -(2**63) - 1):
    counters.append({
        "counter": str(counter),
        "unsigned": pack(seeds["sha1"], counter, 6, "sha1", False),
        "signed": pack(seeds["sha1"], counter, 6, "sha1", True),
    })

def add(kind, same, text):
    return {
        "kind": kind, "same": same, "text": text,
        "strict": b32(text),
        "casefold": b32(text, casefold=True),
        "map01": b32(text, casefold=True, map01=b"L"),
    }

sha1 = base64.b32encode(seeds["sha1"]).decode()
sha256 = base64.b32encode(seeds["sha256"]).decode()
sha512 = base64.b32encode(seeds["sha512"]).decode()
b32_rows = [
    add("match", "sha1", sha1),
    add("match", "sha256", sha256),
    add("match", "sha512", sha512),
    add("match", "00", "AA======"),
    add("match", "00", "AC======"),
    add("match", "3132", "GEZD===="),
    add("casefold", "3132", "gezd===="),
    add("unpadded", "sha256", sha256.rstrip("=")),
    add("unpadded", "sha512", sha512.rstrip("=")),
    add("extra-pad", "sha1", sha1 + "======="),
    add("spaces", "sha1", "gez dgnb vgy3 tqoj qgez dgnb vgy3 tqoj q===="),
    add("spaces", "3132", "GEZD ===="),
    add("nbsp", "3132", "GEZD" + chr(160) + "===="),
    add("internal-eq", "3132", "GE=ZD===="),
    add("short", "31", "GEZ"),
    add("short", "31", "GEZ====="),
    add("short", "", "A"),
    add("empty", "throw-empty", ""),
    add("blank", "throw-empty", "   "),
    add("digit", "throw-base32", "GEZD0==="),
    add("digit", "throw-base32", "GEZD1==="),
]
remain = []
for t, step in ((0, 30), (29, 30), (30, 30), (59, 30), (60, 60), (-1, 30), (-30, 30), (-31, 30), (-1, 60), (-30, 60)):
    rest = t % step
    remain.append({"t": t, "step": step, "rest": rest, "left": step if rest == 0 else step - rest, "floor": str(t // step)})
wide_time = 18014398509482010
report = {
    "python": sys.version.split()[0],
    "rows": rows,
    "negative": negative,
    "counters": counters,
    "b32": b32_rows,
    "remain": remain,
    "wide": {
        "two53plus1": {"div": str((2**53 + 1) // 30), "mod": (2**53 + 1) % 30},
        "boundary": {
            "div": str(wide_time // 30),
            "float": str(int(float(wide_time))),
            "floatDiv": str(int(float(wide_time)) // 30),
        },
    },
    "emptyKey": pack(b"", 1, 6, "sha1")["code"],
    "oddDigits": {"five": pack(seeds["sha1"], 1, 5, "sha1")["code"], "nine": pack(seeds["sha1"], 1, 9, "sha1")["code"]},
}
print(json.dumps(report))
`);
  const oracle = JSON.parse(raw.toString("utf8")) as TotpOracle;
  assert.equal(oracle.python, "3.14.4");
  const seeds = {
    sha1: new TextEncoder().encode("12345678901234567890"),
    sha256: new TextEncoder().encode("12345678901234567890123456789012"),
    sha512: new TextEncoder().encode("12345678901234567890".repeat(3) + "1234"),
  };
  const seedHex = {
    sha1: Buffer.from(seeds.sha1).toString("hex"),
    sha256: Buffer.from(seeds.sha256).toString("hex"),
    sha512: Buffer.from(seeds.sha512).toString("hex"),
    "00": "00",
    "3132": "3132",
    "31": "31",
    "": "",
  };

  for (const row of oracle.rows) {
    const secret = seeds[row.hash];
    const code = await totpAt(secret, row.t, row.step, row.digits, TOTP_HASH[row.hash]);
    assert.equal(code, row.code, `${row.hash} ${row.t} ${row.step} ${row.digits}`);
    assert.equal(totpCounter(row.t, row.step).toString(), row.counter, `${row.t} ${row.step}`);
    const published = RFC6238[row.hash][row.t];
    if (row.step === 30 && published) {
      assert.equal(row.code, published.slice(-row.digits), `${row.hash} ${row.t} ${row.digits}`);
    }
  }

  const split = oracle.rows.filter((row) => row.hash === "sha1" && row.digits === 8 && (row.t === 1111111109 || row.t === 1111111111));
  const at30 = split.filter((row) => row.step === 30);
  const at60 = split.filter((row) => row.step === 60);
  assert.equal(at30.length, 2);
  assert.notEqual(at30[0].code, at30[1].code);
  assert.equal(at60.length, 2);
  assert.equal(at60[0].code, at60[1].code);
  assert.equal(at60[0].counter, at60[1].counter);

  for (const row of oracle.negative) {
    assert.equal(totpCounter(row.t, row.step).toString(), row.counter, String(row.t));
    assert.equal(await totpAt(seeds.sha1, row.t, row.step, 6, "SHA-1"), row.code, String(row.t));
  }

  for (const item of oracle.counters) {
    const counter = BigInt(item.counter);
    const ours = await hotpCode(seeds.sha1, counter, 6, "SHA-1");
    const bytes = Buffer.from(counterBytes(counter)).toString("hex");
    if (item.unsigned.code) {
      assert.equal(ours, item.unsigned.code, item.counter);
      assert.equal(bytes, item.unsigned.msg, item.counter);
    } else if (item.signed.code) {
      assert.equal(item.unsigned.error, "OverflowError", item.counter);
      assert.equal(ours, item.signed.code, item.counter);
      assert.equal(bytes, item.signed.msg, item.counter);
    } else {
      assert.equal(item.unsigned.error, "OverflowError", item.counter);
      assert.equal(item.signed.error, "OverflowError", item.counter);
      const wrapped = BigInt.asUintN(64, counter);
      assert.equal(bytes, Buffer.from(counterBytes(wrapped)).toString("hex"), item.counter);
      assert.equal(ours, await hotpCode(seeds.sha1, wrapped, 6, "SHA-1"), item.counter);
    }
  }
  const zero = oracle.rows.find((row) => row.t === 0 && row.step === 30 && row.hash === "sha1" && row.digits === 6);
  assert.equal(zero?.code, "755224");
  assert.equal(await hotpCode(seeds.sha1, 2n ** 64n, 6, "SHA-1"), "755224");
  assert.equal(await hotpCode(seeds.sha1, 2n ** 64n + 1n, 6, "SHA-1"), "287082");

  for (const row of oracle.b32) {
    let ours = "";
    try {
      ours = Buffer.from(decodeBase32(row.text)).toString("hex");
    } catch (error) {
      ours = "throw:" + (error instanceof Error ? error.message : "");
    }
    if (row.same === "throw-empty") assert.equal(ours, "throw:empty", JSON.stringify(row.text));
    else if (row.same === "throw-base32") assert.equal(ours, "throw:base32", row.text);
    else assert.equal(ours, seedHex[row.same as keyof typeof seedHex], JSON.stringify(row.text));
    if (row.kind === "match") assert.equal(row.strict.hex, ours, row.text);
    else if (row.kind === "casefold") {
      assert.equal(row.strict.detail, "Non-base32 digit found");
      assert.equal(row.casefold.hex, ours);
    } else if (row.kind === "digit") {
      assert.equal(row.strict.detail, "Non-base32 digit found");
      assert.equal(row.map01.hex, row.text.includes("0") ? "313237" : "313235");
    } else if (row.kind === "empty") assert.equal(row.strict.hex, "");
    else if (row.kind === "nbsp") assert.match(row.strict.detail ?? "", /only ASCII characters/);
    else assert.match(row.strict.detail ?? "", /Incorrect padding/, row.kind);
  }

  for (const row of oracle.remain) {
    assert.equal(totpCounter(row.t, row.step).toString(), row.floor, `${row.t} ${row.step}`);
    const left = totpRemaining(row.t, row.step);
    if (row.t >= 0 || row.rest === 0) assert.equal(left, row.left, `${row.t} ${row.step}`);
    else assert.notEqual(left, row.left, `${row.t} ${row.step}`);
  }
  assert.equal(totpRemaining(-1, 30), 31);
  assert.equal(totpRemaining(-30, 30), 30);
  assert.equal(totpRemaining(-31, 30), 31);
  assert.equal(oracle.remain.find((row) => row.t === -1 && row.step === 30)?.left, 1);
  assert.equal(oracle.remain.find((row) => row.t === -31 && row.step === 30)?.left, 1);

  assert.equal(Number(9007199254740993), 9007199254740992);
  assert.equal(totpCounter(9007199254740993, 30).toString(), oracle.wide.two53plus1.div);
  assert.equal(oracle.wide.two53plus1.mod, 3);
  assert.equal(totpRemaining(9007199254740993, 30), 28);
  assert.equal(Number(18014398509482010), Number(oracle.wide.boundary.float));
  assert.equal(totpCounter(18014398509482010, 30).toString(), oracle.wide.boundary.floatDiv);
  assert.notEqual(oracle.wide.boundary.div, oracle.wide.boundary.floatDiv);
  assert.equal(oracle.wide.boundary.div, "600479950316067");
  assert.equal(oracle.wide.boundary.floatDiv, "600479950316066");

  assert.equal(oracle.emptyKey, "812658");
  await assert.rejects(() => hotpCode(new Uint8Array(), 1n, 6, "SHA-1"), /Zero-length key/);
  assert.match(oracle.oddDigits.five, /^\d{5}$/);
  assert.match(oracle.oddDigits.nine, /^\d{9}$/);
  await assert.rejects(() => hotpCode(seeds.sha1, 1n, 5, "SHA-1"), /digits/);
  await assert.rejects(() => hotpCode(seeds.sha1, 1n, 9, "SHA-1"), /digits/);
  assert.throws(() => totpCounter(59, 0), /step/);
  assert.throws(() => totpCounter(59, -30), /step/);
  assert.throws(() => totpCounter(Number.NaN, 30), /step/);
  assert.throws(() => totpCounter(59, Number.POSITIVE_INFINITY), /step/);
});

interface HmacRow {
  name: string;
  key: string;
  msg: string;
  sha256: string;
  sha512: string;
}

interface HmacText {
  name: string;
  key: string;
  msg: string;
  sha256: string;
  sha512: string;
}

interface HmacOracle {
  python: string;
  rows: HmacRow[];
  texts: HmacText[];
  sweep: string[];
  sha1Case1: string;
  surrogate: string;
  replacement: { sha256: string; sha512: string };
}

/** Full RFC 4231 digests. Case 5 publishes only the first 128 bits. */
const RFC4231: Record<string, { sha256: string; sha512: string; truncated?: boolean }> = {
  "1": {
    sha256: "b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7",
    sha512: "87aa7cdea5ef619d4ff0b4241a1d6cb02379f4e2ce4ec2787ad0b30545e17cdedaa833b7d6b8a702038b274eaea3f4e4be9d914eeb61f1702e696c203a126854",
  },
  "2": {
    sha256: "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843",
    sha512: "164b7a7bfcf819e2e395fbe73b56e0a387bd64222e831fd610270cd7ea2505549758bf75c05a994a6d034f65f8f0e6fdcaeab1a34d4a6b4b636e070a38bce737",
  },
  "3": {
    sha256: "773ea91e36800e46854db8ebd09181a72959098b3ef8c122d9635514ced565fe",
    sha512: "fa73b0089d56a284efb0f0756c890be9b1b5dbdd8ee81a3655f83e33b2279d39bf3e848279a722c806b485a47e67c807b946a337bee8942674278859e13292fb",
  },
  "4": {
    sha256: "82558a389a443c0ea4cc819899f2083a85f0faa3e578f8077a2e3ff46729665b",
    sha512: "b0ba465637458c6990e5a8c5f61d4af7e576d97ff94b872de76f8050361ee3dba91ca5c11aa25eb4d679275cc5788063a5f19741120c4f2de2adebeb10a298dd",
  },
  "5": {
    sha256: "a3b6167473100ee06e0c796c2955552b",
    sha512: "415fad6271580a531d4179bc891d87a6",
    truncated: true,
  },
  "6": {
    sha256: "60e431591ee0b67f0d8a26aacbf5b77f8e0bc6213728c5140546040f0ee37f54",
    sha512: "80b24263c7c1a3ebb71493c1dd7be8b49b46d1f41b4aeec1121b013783f8f3526b56d037e05f2598bd0fd2215d6a1e5295e64f73f63f0aec8b915a985d786598",
  },
  "7": {
    sha256: "9b09ffa71b942fcb27635fbcd5b0e944bfdc63644f0713938a7f51535c3a35e2",
    sha512: "e37b6a775dc87dbaa4dfa9f96e5e3ffddebd71f8867289865df5a32d20cdc944b6022cac3c4982b10d5eeb55c3e4de15134676fb6de0446065c97440fa8c6a58",
  },
};

/** HMAC-SHA-256 and HMAC-SHA-512 versus Python hmac. The page keeps the full digest. */
test("HMAC calculator matches Python hmac except truncation and an empty key field", (t) => afterWasm(async () => {
  const crypto = await loadDomain("cryptography", "cryptography.js");
  if (!crypto) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const sha256 = crypto.mod.hmac_sha256 as (key: Uint8Array, message: Uint8Array) => Uint8Array;
  const sha512 = crypto.mod.hmac_sha512 as (key: Uint8Array, message: Uint8Array) => Uint8Array;
  assert.equal(crypto.mod.hmac_sha1, undefined);
  assert.equal(crypto.mod.hmac_sha224, undefined);
  assert.equal(crypto.mod.hmac_sha384, undefined);
  const raw = pythonBytes(`
import hmac, hashlib, json, sys

def mac(key, msg, alg):
    return hmac.new(key, msg, alg).hexdigest()

def add(name, key, msg):
    return {
        "name": name,
        "key": key.hex(),
        "msg": msg.hex(),
        "sha256": mac(key, msg, hashlib.sha256),
        "sha512": mac(key, msg, hashlib.sha512),
    }

rows = [
    add("1", bytes.fromhex("0b" * 20), b"Hi There"),
    add("2", b"Jefe", b"what do ya want for nothing?"),
    add("3", bytes.fromhex("aa" * 20), bytes.fromhex("dd" * 50)),
    add("4", bytes(range(1, 26)), bytes.fromhex("cd" * 50)),
    add("5", bytes.fromhex("0c" * 20), b"Test With Truncation"),
    add("6", bytes.fromhex("aa" * 131), b"Test Using Larger Than Block-Size Key - Hash Key First"),
    add("7", bytes.fromhex("aa" * 131), b"This is a test using a larger than block-size key and a larger than block-size data. The key needs to be hashed before being used by the HMAC algorithm."),
    add("hex-bytes", bytes.fromhex("0b0b"), b"Hi There"),
    add("ff", b"key", bytes([0xff])),
]
pairs = [
    ("empty", "", ""),
    ("empty-message", "key", ""),
    ("empty-key", "", "message"),
    ("space-key", " Jefe", "what do ya want for nothing?"),
    ("newline", "Jefe", "what do ya want for nothing?\\n"),
    ("hex-text", "0b0b", "Hi There"),
    ("cyrillic", "ёжик", "тест"),
    ("emoji", "🔑", "тест"),
    ("block64", "a" * 64, "x"),
    ("block65", "a" * 65, "x"),
    ("block128", "a" * 128, "x"),
    ("block129", "a" * 129, "x"),
]
texts = []
for name, key, msg in pairs:
    texts.append({
        "name": name,
        "key": key,
        "msg": msg,
        "sha256": mac(key.encode(), msg.encode(), hashlib.sha256),
        "sha512": mac(key.encode(), msg.encode(), hashlib.sha512),
    })
sweep = []
for n in range(141):
    key = bytes([0x0b]) * n
    sweep.append(mac(key, b"abc", hashlib.sha256) + mac(key, b"abc", hashlib.sha512))
try:
    chr(0xD800).encode("utf-8")
    surrogate = "encoded"
except UnicodeEncodeError:
    surrogate = "UnicodeEncodeError"
replacement = bytes.fromhex("efbfbd")
print(json.dumps({
    "python": sys.version.split()[0],
    "rows": rows,
    "texts": texts,
    "sweep": sweep,
    "sha1Case1": mac(bytes.fromhex("0b" * 20), b"Hi There", hashlib.sha1),
    "surrogate": surrogate,
    "replacement": {
        "sha256": mac(b"key", replacement, hashlib.sha256),
        "sha512": mac(b"key", replacement, hashlib.sha512),
    },
}))
`);
  const oracle = JSON.parse(raw.toString("utf8")) as HmacOracle;
  assert.equal(oracle.python, "3.14.4");
  assert.equal(oracle.sha1Case1, "b617318655057264e28bc0b6fb378c8ef146be00");
  assert.equal(oracle.surrogate, "UnicodeEncodeError");
  const encoder = new TextEncoder();

  function both(key: Uint8Array, message: Uint8Array): string {
    return Buffer.from(sha256(key, message)).toString("hex") + Buffer.from(sha512(key, message)).toString("hex");
  }

  for (const row of oracle.rows) {
    const key = Uint8Array.from(Buffer.from(row.key, "hex"));
    const message = Uint8Array.from(Buffer.from(row.msg, "hex"));
    const got256 = Buffer.from(sha256(key, message)).toString("hex");
    const got512 = Buffer.from(sha512(key, message)).toString("hex");
    assert.equal(got256, row.sha256, row.name);
    assert.equal(got512, row.sha512, row.name);
    assert.match(got256, /^[0-9a-f]{64}$/, row.name);
    assert.match(got512, /^[0-9a-f]{128}$/, row.name);
    const published = RFC4231[row.name];
    if (!published) continue;
    if (published.truncated) {
      assert.equal(got256.slice(0, 32), published.sha256, row.name);
      assert.equal(got512.slice(0, 32), published.sha512, row.name);
    } else {
      assert.equal(got256, published.sha256, row.name);
      assert.equal(got512, published.sha512, row.name);
    }
  }

  for (const row of oracle.texts) {
    const got256 = Buffer.from(sha256(encoder.encode(row.key), encoder.encode(row.msg))).toString("hex");
    const got512 = Buffer.from(sha512(encoder.encode(row.key), encoder.encode(row.msg))).toString("hex");
    assert.equal(got256, row.sha256, row.name);
    assert.equal(got512, row.sha512, row.name);
  }
  assert.equal(oracle.texts.find((row) => row.name === "empty")?.sha256, "b613679a0814d9ec772f95d778c35fc5ff1697c493715653c6c712144292c5ad");
  assert.equal(oracle.texts.find((row) => row.name === "hex-text")?.sha256, "4cd6208abf81780077d2a22a7b6d2442168232168c1bb14a3f6b48553b000005");
  assert.equal(oracle.rows.find((row) => row.name === "hex-bytes")?.sha256, "d2a0e34c4b55b50d204c36b6260bb8f9d850236f5d28c2a0a117117b47012f87");

  assert.equal(oracle.sweep.length, 141);
  for (let n = 0; n < oracle.sweep.length; n++) {
    const key = new Uint8Array(n).fill(0x0b);
    assert.equal(both(key, encoder.encode("abc")), oracle.sweep[n], String(n));
  }

  const replacement = encoder.encode("\uD800");
  assert.equal(Buffer.from(replacement).toString("hex"), "efbfbd");
  assert.equal(Buffer.from(sha256(encoder.encode("key"), replacement)).toString("hex"), oracle.replacement.sha256);
  assert.equal(Buffer.from(sha512(encoder.encode("key"), replacement)).toString("hex"), oracle.replacement.sha512);
}));

interface StdlibSqlReport {
  python: string;
  missing: Array<{ name: string; spec: boolean; error: string | null }>;
  sqlite3: string;
  sqliteVersion: string;
}

/** Python's standard library has no SQL formatter. sqlite3 is a database engine, not a printer. */
test("Python stdlib has no SQL formatter", () => {
  const raw = pythonBytes(`
import importlib.util, json, sqlite3, sys
names = ["sqlparse", "sqlglot"]
missing = []
for name in names:
    spec = importlib.util.find_spec(name)
    error = None
    try:
        __import__(name)
    except ModuleNotFoundError as caught:
        error = caught.name
    missing.append({"name": name, "spec": spec is not None, "error": error})
print(json.dumps({
    "python": sys.version.split()[0],
    "missing": missing,
    "sqlite3": sqlite3.__name__,
    "sqliteVersion": sqlite3.sqlite_version,
}))
`);
  const report = JSON.parse(raw.toString("utf8")) as StdlibSqlReport;
  assert.equal(report.python, "3.14.4");
  assert.equal(report.sqlite3, "sqlite3");
  assert.equal(report.sqliteVersion, "3.46.1");
  assert.deepEqual(report.missing.map((row) => row.name), ["sqlparse", "sqlglot"]);
  for (const row of report.missing) {
    assert.equal(row.spec, false, row.name);
    assert.equal(row.error, row.name, row.name);
  }
});

interface StdlibMsgpackReport {
  python: string;
  missing: Array<{ name: string; spec: boolean; error: string | null }>;
  json: string;
}

/** Python's standard library has no MessagePack. json is a different format. */
test("Python stdlib has no MessagePack module", () => {
  const raw = pythonBytes(`
import importlib.util, json, sys
names = ["msgpack", "umsgpack"]
missing = []
for name in names:
    spec = importlib.util.find_spec(name)
    error = None
    try:
        __import__(name)
    except ModuleNotFoundError as caught:
        error = caught.name
    missing.append({"name": name, "spec": spec is not None, "error": error})
print(json.dumps({
    "python": sys.version.split()[0],
    "missing": missing,
    "json": json.__name__,
}))
`);
  const report = JSON.parse(raw.toString("utf8")) as StdlibMsgpackReport;
  assert.equal(report.python, "3.14.4");
  assert.equal(report.json, "json");
  assert.deepEqual(report.missing.map((row) => row.name), ["msgpack", "umsgpack"]);
  for (const row of report.missing) {
    assert.equal(row.spec, false, row.name);
    assert.equal(row.error, row.name, row.name);
  }
});

interface StdlibCborReport {
  python: string;
  missing: Array<{ name: string; spec: boolean; error: string | null }>;
  json: string;
}

/** Python's standard library has no CBOR. json is a different format. */
test("Python stdlib has no CBOR module", () => {
  const raw = pythonBytes(`
import importlib.util, json, sys
names = ["cbor", "cbor2"]
missing = []
for name in names:
    spec = importlib.util.find_spec(name)
    error = None
    try:
        __import__(name)
    except ModuleNotFoundError as caught:
        error = caught.name
    missing.append({"name": name, "spec": spec is not None, "error": error})
print(json.dumps({
    "python": sys.version.split()[0],
    "missing": missing,
    "json": json.__name__,
}))
`);
  const report = JSON.parse(raw.toString("utf8")) as StdlibCborReport;
  assert.equal(report.python, "3.14.4");
  assert.equal(report.json, "json");
  assert.deepEqual(report.missing.map((row) => row.name), ["cbor", "cbor2"]);
  for (const row of report.missing) {
    assert.equal(row.spec, false, row.name);
    assert.equal(row.error, row.name, row.name);
  }
});

interface Md5Row {
  name: string;
  md5: string;
}

interface Md5Oracle {
  python: string;
  rows: Md5Row[];
  lengths: Array<{ n: number; md5: string }>;
  all256: string;
  nul: string;
  ff: string;
  eighty: string;
  surrogate: string;
  replacement: string;
}

/** RFC 1321 MD5 vectors. The empty string is included beside the non-empty ones. */
const RFC1321: Record<string, string> = {
  empty: "d41d8cd98f00b204e9800998ecf8427e",
  a: "0cc175b9c0f1b6a831c399e269772661",
  abc: "900150983cd24fb0d6963f7d28e17f72",
  message: "f96b697d7cb7938d525a2f31aaf161d0",
  alphabet: "c3fcd3d76192e4007dfb496cca67e13b",
  alnum: "d174ab98d277d9f5a5611c2c9f419d9f",
  digits80: "57edf4a22be3c955ac49da2e2107b67a",
  fox: "9e107d9d372bb6826bd81d3542a419d6",
};

const MD5_TEXT: Record<string, string> = {
  empty: "",
  a: "a",
  abc: "abc",
  ABC: "ABC",
  message: "message digest",
  alphabet: "abcdefghijklmnopqrstuvwxyz",
  alnum: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789",
  digits80: "12345678901234567890123456789012345678901234567890123456789012345678901234567890",
  fox: "The quick brown fox jumps over the lazy dog",
  space: " ",
  cyr: "ёжик",
  emoji: "🔑",
  nl: "a\nb",
};

/** Hash-page MD5 versus Python hashlib. Text is UTF-8 and the hex is lowercase. */
test("hash page MD5 matches Python hashlib on a non-empty input", (t) => afterWasm(async () => {
  const hash = await loadDomain("hash", "hash.js");
  if (!hash) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const hashBytes = hash.mod.hash_bytes as (algorithm: string, bytes: Uint8Array) => string;
  const hashText = hash.mod.hash_text_utf8 as (algorithm: string, text: string) => string;
  const Hasher = hash.mod.Hasher as new (algorithm: string) => {
    update(chunk: Uint8Array): void;
    finalize(): string;
  };
  const raw = pythonBytes(`
import hashlib, json, sys

def md5(data):
    return hashlib.md5(data).hexdigest()

texts = [
    ("empty", ""),
    ("a", "a"),
    ("abc", "abc"),
    ("ABC", "ABC"),
    ("message", "message digest"),
    ("alphabet", "abcdefghijklmnopqrstuvwxyz"),
    ("alnum", "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"),
    ("digits80", "12345678901234567890123456789012345678901234567890123456789012345678901234567890"),
    ("fox", "The quick brown fox jumps over the lazy dog"),
    ("space", " "),
    ("cyr", "ёжик"),
    ("emoji", "🔑"),
    ("nl", "a\\nb"),
]
rows = [{"name": name, "md5": md5(text.encode())} for name, text in texts]
lengths = [{"n": n, "md5": md5(b"a" * n)} for n in (1, 55, 56, 63, 64, 65, 128)]
try:
    "\\ud800".encode()
    surrogate = "encoded"
except UnicodeEncodeError:
    surrogate = "UnicodeEncodeError"
print(json.dumps({
    "python": sys.version.split()[0],
    "rows": rows,
    "lengths": lengths,
    "all256": md5(bytes(range(256))),
    "nul": md5(b"\\x00"),
    "ff": md5(b"\\xff"),
    "eighty": md5(b"a" * 80),
    "surrogate": surrogate,
    "replacement": md5(bytes.fromhex("efbfbd")),
}))
`);
  const oracle = JSON.parse(raw.toString("utf8")) as Md5Oracle;
  assert.equal(oracle.python, "3.14.4");
  assert.equal(oracle.surrogate, "UnicodeEncodeError");
  const encoder = new TextEncoder();

  for (const row of oracle.rows) {
    const text = MD5_TEXT[row.name];
    assert.equal(text !== undefined, true, row.name);
    const bytes = encoder.encode(text);
    assert.equal(hashText("md5", text), row.md5, row.name);
    assert.equal(hashBytes("md5", bytes), row.md5, row.name);
    assert.match(row.md5, /^[0-9a-f]{32}$/, row.name);
    const published = RFC1321[row.name];
    if (published) assert.equal(row.md5, published, row.name);
  }
  assert.notEqual(oracle.rows.find((row) => row.name === "ABC")?.md5, RFC1321.abc);

  for (const row of oracle.lengths) {
    assert.equal(hashBytes("md5", new Uint8Array(row.n).fill(0x61)), row.md5, String(row.n));
  }
  assert.equal(hashBytes("md5", Uint8Array.from({ length: 256 }, (_byte, index) => index)), oracle.all256);
  assert.equal(hashBytes("md5", Uint8Array.of(0x00)), oracle.nul);
  assert.equal(hashBytes("md5", Uint8Array.of(0xff)), oracle.ff);

  const eighty = new Uint8Array(80).fill(0x61);
  const acrossBlock = new Hasher("md5");
  acrossBlock.update(eighty.subarray(0, 64));
  acrossBlock.update(eighty.subarray(64));
  assert.equal(acrossBlock.finalize(), oracle.eighty);

  const fox = encoder.encode(MD5_TEXT.fox);
  const parts = new Hasher("md5");
  parts.update(fox.subarray(0, 10));
  parts.update(fox.subarray(10, 25));
  parts.update(fox.subarray(25));
  assert.equal(parts.finalize(), oracle.rows.find((row) => row.name === "fox")?.md5);

  const replacement = encoder.encode("\uD800");
  assert.equal(Buffer.from(replacement).toString("hex"), "efbfbd");
  assert.equal(hashBytes("md5", replacement), oracle.replacement);
  const blobBytes = new Uint8Array(await new Blob(["\uD800"]).arrayBuffer());
  assert.equal(Buffer.from(blobBytes).toString("hex"), "efbfbd");
  assert.equal(hashBytes("md5", blobBytes), oracle.replacement);
}));

interface Sha1Row {
  name: string;
  sha1: string;
}

interface Sha1Oracle {
  python: string;
  rows: Sha1Row[];
  lengths: Array<{ n: number; sha1: string }>;
  million: string;
  all256: string;
  nul: string;
  ff: string;
  eighty: string;
  surrogate: string;
  replacement: string;
}

/** FIPS 180-1 SHA-1 vectors. The empty string sits beside the non-empty ones. */
const FIPS180_SHA1: Record<string, string> = {
  empty: "da39a3ee5e6b4b0d3255bfef95601890afd80709",
  abc: "a9993e364706816aba3e25717850c26c9cd0d89d",
  long: "84983e441c3bd26ebaae4aa1f95129e5e54670f1",
  million: "34aa973cd4c4daa4f61eeb2bdbad27316534016f",
  fox: "2fd4e1c67a2d28fced849ee1bb76e7391b93eb12",
};

const SHA1_TEXT: Record<string, string> = {
  empty: "",
  abc: "abc",
  ABC: "ABC",
  long: "abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq",
  fox: "The quick brown fox jumps over the lazy dog",
  space: " ",
  cyr: "ёжик",
  emoji: "🔑",
  nl: "a\nb",
};

/** Hash-page SHA-1 versus Python hashlib. Text is UTF-8 and the hex is lowercase. */
test("hash page SHA-1 matches Python hashlib on a non-empty input", (t) => afterWasm(async () => {
  const hash = await loadDomain("hash", "hash.js");
  if (!hash) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const hashBytes = hash.mod.hash_bytes as (algorithm: string, bytes: Uint8Array) => string;
  const hashText = hash.mod.hash_text_utf8 as (algorithm: string, text: string) => string;
  const Hasher = hash.mod.Hasher as new (algorithm: string) => {
    update(chunk: Uint8Array): void;
    finalize(): string;
  };
  const raw = pythonBytes(`
import hashlib, json, sys

def sha1(data):
    return hashlib.sha1(data).hexdigest()

texts = [
    ("empty", ""),
    ("abc", "abc"),
    ("ABC", "ABC"),
    ("long", "abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"),
    ("fox", "The quick brown fox jumps over the lazy dog"),
    ("space", " "),
    ("cyr", "ёжик"),
    ("emoji", "🔑"),
    ("nl", "a\\nb"),
]
rows = [{"name": name, "sha1": sha1(text.encode())} for name, text in texts]
lengths = [{"n": n, "sha1": sha1(b"a" * n)} for n in (1, 55, 56, 63, 64, 65, 128)]
try:
    "\\ud800".encode()
    surrogate = "encoded"
except UnicodeEncodeError:
    surrogate = "UnicodeEncodeError"
print(json.dumps({
    "python": sys.version.split()[0],
    "rows": rows,
    "lengths": lengths,
    "million": sha1(b"a" * 1000000),
    "all256": sha1(bytes(range(256))),
    "nul": sha1(b"\\x00"),
    "ff": sha1(b"\\xff"),
    "eighty": sha1(b"a" * 80),
    "surrogate": surrogate,
    "replacement": sha1(bytes.fromhex("efbfbd")),
}))
`);
  const oracle = JSON.parse(raw.toString("utf8")) as Sha1Oracle;
  assert.equal(oracle.python, "3.14.4");
  assert.equal(oracle.surrogate, "UnicodeEncodeError");
  assert.equal(oracle.million, FIPS180_SHA1.million);
  const encoder = new TextEncoder();

  for (const row of oracle.rows) {
    const text = SHA1_TEXT[row.name];
    assert.equal(text !== undefined, true, row.name);
    const bytes = encoder.encode(text);
    assert.equal(hashText("sha1", text), row.sha1, row.name);
    assert.equal(hashBytes("sha1", bytes), row.sha1, row.name);
    assert.match(row.sha1, /^[0-9a-f]{40}$/, row.name);
    const published = FIPS180_SHA1[row.name];
    if (published) assert.equal(row.sha1, published, row.name);
  }
  assert.notEqual(oracle.rows.find((row) => row.name === "ABC")?.sha1, FIPS180_SHA1.abc);

  for (const row of oracle.lengths) {
    assert.equal(hashBytes("sha1", new Uint8Array(row.n).fill(0x61)), row.sha1, String(row.n));
  }
  const million = new Uint8Array(1_000_000).fill(0x61);
  assert.equal(hashBytes("sha1", million), oracle.million);
  const streamed = new Hasher("sha1");
  streamed.update(million.subarray(0, 500_000));
  streamed.update(million.subarray(500_000));
  assert.equal(streamed.finalize(), oracle.million);

  assert.equal(hashBytes("sha1", Uint8Array.from({ length: 256 }, (_byte, index) => index)), oracle.all256);
  assert.equal(hashBytes("sha1", Uint8Array.of(0x00)), oracle.nul);
  assert.equal(hashBytes("sha1", Uint8Array.of(0xff)), oracle.ff);

  const eighty = new Uint8Array(80).fill(0x61);
  const acrossBlock = new Hasher("sha1");
  acrossBlock.update(eighty.subarray(0, 64));
  acrossBlock.update(eighty.subarray(64));
  assert.equal(acrossBlock.finalize(), oracle.eighty);

  const fox = encoder.encode(SHA1_TEXT.fox);
  const parts = new Hasher("sha1");
  parts.update(fox.subarray(0, 10));
  parts.update(fox.subarray(10, 25));
  parts.update(fox.subarray(25));
  assert.equal(parts.finalize(), oracle.rows.find((row) => row.name === "fox")?.sha1);

  const replacement = encoder.encode("\uD800");
  assert.equal(Buffer.from(replacement).toString("hex"), "efbfbd");
  assert.equal(hashBytes("sha1", replacement), oracle.replacement);
  const blobBytes = new Uint8Array(await new Blob(["\uD800"]).arrayBuffer());
  assert.equal(Buffer.from(blobBytes).toString("hex"), "efbfbd");
  assert.equal(hashBytes("sha1", blobBytes), oracle.replacement);
}));

interface Sha224Row {
  name: string;
  sha224: string;
}

interface Sha224Oracle {
  python: string;
  rows: Sha224Row[];
  lengths: Array<{ n: number; sha224: string }>;
  million: string;
  all256: string;
  nul: string;
  ff: string;
  eighty: string;
  surrogate: string;
  replacement: string;
}

/** FIPS 180-4 SHA-224 vectors. The empty string sits beside the non-empty ones. */
const FIPS180_SHA224: Record<string, string> = {
  empty: "d14a028c2a3a2bc9476102bb288234c415a2b01f828ea62ac5b3e42f",
  abc: "23097d223405d8228642a477bda255b32aadbce4bda0b3f7e36c9da7",
  long: "75388b16512776cc5dba5da1fd890150b0c6455cb4f58b1952522525",
  million: "20794655980c91d8bbb4c1ea97618a4bf03f42581948b2ee4ee7ad67",
  fox: "730e109bd7a8a32b1cb9d9a09aa2325d2430587ddbc0c38bad911525",
};

const SHA224_TEXT: Record<string, string> = {
  empty: "",
  abc: "abc",
  ABC: "ABC",
  long: "abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq",
  fox: "The quick brown fox jumps over the lazy dog",
  space: " ",
  cyr: "ёжик",
  emoji: "🔑",
  nl: "a\nb",
};

/** Hash-page SHA-224 versus Python hashlib. Text is UTF-8 and the hex is lowercase. */
test("hash page SHA-224 matches Python hashlib on a non-empty input", (t) => afterWasm(async () => {
  const hash = await loadDomain("hash", "hash.js");
  if (!hash) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const hashBytes = hash.mod.hash_bytes as (algorithm: string, bytes: Uint8Array) => string;
  const hashText = hash.mod.hash_text_utf8 as (algorithm: string, text: string) => string;
  const Hasher = hash.mod.Hasher as new (algorithm: string) => {
    update(chunk: Uint8Array): void;
    finalize(): string;
  };
  const raw = pythonBytes(`
import hashlib, json, sys

def sha224(data):
    return hashlib.sha224(data).hexdigest()

texts = [
    ("empty", ""),
    ("abc", "abc"),
    ("ABC", "ABC"),
    ("long", "abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"),
    ("fox", "The quick brown fox jumps over the lazy dog"),
    ("space", " "),
    ("cyr", "ёжик"),
    ("emoji", "🔑"),
    ("nl", "a\\nb"),
]
rows = [{"name": name, "sha224": sha224(text.encode())} for name, text in texts]
lengths = [{"n": n, "sha224": sha224(b"a" * n)} for n in (1, 55, 56, 63, 64, 65, 128)]
try:
    "\\ud800".encode()
    surrogate = "encoded"
except UnicodeEncodeError:
    surrogate = "UnicodeEncodeError"
print(json.dumps({
    "python": sys.version.split()[0],
    "rows": rows,
    "lengths": lengths,
    "million": sha224(b"a" * 1000000),
    "all256": sha224(bytes(range(256))),
    "nul": sha224(b"\\x00"),
    "ff": sha224(b"\\xff"),
    "eighty": sha224(b"a" * 80),
    "surrogate": surrogate,
    "replacement": sha224(bytes.fromhex("efbfbd")),
}))
`);
  const oracle = JSON.parse(raw.toString("utf8")) as Sha224Oracle;
  assert.equal(oracle.python, "3.14.4");
  assert.equal(oracle.surrogate, "UnicodeEncodeError");
  assert.equal(oracle.million, FIPS180_SHA224.million);
  const encoder = new TextEncoder();

  for (const row of oracle.rows) {
    const text = SHA224_TEXT[row.name];
    assert.equal(text !== undefined, true, row.name);
    const bytes = encoder.encode(text);
    assert.equal(hashText("sha224", text), row.sha224, row.name);
    assert.equal(hashBytes("sha224", bytes), row.sha224, row.name);
    assert.match(row.sha224, /^[0-9a-f]{56}$/, row.name);
    const published = FIPS180_SHA224[row.name];
    if (published) assert.equal(row.sha224, published, row.name);
  }
  assert.notEqual(oracle.rows.find((row) => row.name === "ABC")?.sha224, FIPS180_SHA224.abc);

  for (const row of oracle.lengths) {
    assert.equal(hashBytes("sha224", new Uint8Array(row.n).fill(0x61)), row.sha224, String(row.n));
  }
  const million = new Uint8Array(1_000_000).fill(0x61);
  assert.equal(hashBytes("sha224", million), oracle.million);
  const streamed = new Hasher("sha224");
  streamed.update(million.subarray(0, 500_000));
  streamed.update(million.subarray(500_000));
  assert.equal(streamed.finalize(), oracle.million);

  assert.equal(hashBytes("sha224", Uint8Array.from({ length: 256 }, (_byte, index) => index)), oracle.all256);
  assert.equal(hashBytes("sha224", Uint8Array.of(0x00)), oracle.nul);
  assert.equal(hashBytes("sha224", Uint8Array.of(0xff)), oracle.ff);

  const eighty = new Uint8Array(80).fill(0x61);
  const acrossBlock = new Hasher("sha224");
  acrossBlock.update(eighty.subarray(0, 64));
  acrossBlock.update(eighty.subarray(64));
  assert.equal(acrossBlock.finalize(), oracle.eighty);

  const fox = encoder.encode(SHA224_TEXT.fox);
  const parts = new Hasher("sha224");
  parts.update(fox.subarray(0, 10));
  parts.update(fox.subarray(10, 25));
  parts.update(fox.subarray(25));
  assert.equal(parts.finalize(), oracle.rows.find((row) => row.name === "fox")?.sha224);

  const replacement = encoder.encode("\uD800");
  assert.equal(Buffer.from(replacement).toString("hex"), "efbfbd");
  assert.equal(hashBytes("sha224", replacement), oracle.replacement);
  const blobBytes = new Uint8Array(await new Blob(["\uD800"]).arrayBuffer());
  assert.equal(Buffer.from(blobBytes).toString("hex"), "efbfbd");
  assert.equal(hashBytes("sha224", blobBytes), oracle.replacement);
}));

interface Sha384Row {
  name: string;
  sha384: string;
}

interface Sha384Oracle {
  python: string;
  rows: Sha384Row[];
  lengths: Array<{ n: number; sha384: string }>;
  million: string;
  all256: string;
  nul: string;
  ff: string;
  block: string;
  surrogate: string;
  replacement: string;
}

/** FIPS 180-4 SHA-384 vectors. The empty string sits beside the non-empty ones. */
const FIPS180_SHA384: Record<string, string> = {
  empty: "38b060a751ac96384cd9327eb1b1e36a21fdb71114be07434c0cc7bf63f6e1da274edebfe76f65fbd51ad2f14898b95b",
  abc: "cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7",
  long: "3391fdddfc8dc7393707a65b1b4709397cf8b1d162af05abfe8f450de5f36bc6b0455a8520bc4e6f5fe95b1fe3c8452b",
  million: "9d0e1809716474cb086e834e310a4a1ced149e9c00f248527972cec5704c2a5b07b8b3dc38ecc4ebae97ddd87f3d8985",
  fox: "ca737f1014a48f4c0b6dd43cb177b0afd9e5169367544c494011e3317dbf9a509cb1e5dc1e85a941bbee3d7f2afbc9b1",
};

const SHA384_TEXT: Record<string, string> = {
  empty: "",
  abc: "abc",
  ABC: "ABC",
  long: "abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq",
  fox: "The quick brown fox jumps over the lazy dog",
  space: " ",
  cyr: "ёжик",
  emoji: "🔑",
  nl: "a\nb",
};

/** Hash-page SHA-384 versus Python hashlib. Text is UTF-8 and the hex is lowercase. */
test("hash page SHA-384 matches Python hashlib on a non-empty input", (t) => afterWasm(async () => {
  const hash = await loadDomain("hash", "hash.js");
  if (!hash) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const hashBytes = hash.mod.hash_bytes as (algorithm: string, bytes: Uint8Array) => string;
  const hashText = hash.mod.hash_text_utf8 as (algorithm: string, text: string) => string;
  const Hasher = hash.mod.Hasher as new (algorithm: string) => {
    update(chunk: Uint8Array): void;
    finalize(): string;
  };
  const raw = pythonBytes(`
import hashlib, json, sys

def sha384(data):
    return hashlib.sha384(data).hexdigest()

texts = [
    ("empty", ""),
    ("abc", "abc"),
    ("ABC", "ABC"),
    ("long", "abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"),
    ("fox", "The quick brown fox jumps over the lazy dog"),
    ("space", " "),
    ("cyr", "ёжик"),
    ("emoji", "🔑"),
    ("nl", "a\\nb"),
]
rows = [{"name": name, "sha384": sha384(text.encode())} for name, text in texts]
lengths = [{"n": n, "sha384": sha384(b"a" * n)} for n in (1, 111, 112, 127, 128, 129, 256)]
try:
    "\\ud800".encode()
    surrogate = "encoded"
except UnicodeEncodeError:
    surrogate = "UnicodeEncodeError"
print(json.dumps({
    "python": sys.version.split()[0],
    "rows": rows,
    "lengths": lengths,
    "million": sha384(b"a" * 1000000),
    "all256": sha384(bytes(range(256))),
    "nul": sha384(b"\\x00"),
    "ff": sha384(b"\\xff"),
    "block": sha384(b"a" * 160),
    "surrogate": surrogate,
    "replacement": sha384(bytes.fromhex("efbfbd")),
}))
`);
  const oracle = JSON.parse(raw.toString("utf8")) as Sha384Oracle;
  assert.equal(oracle.python, "3.14.4");
  assert.equal(oracle.surrogate, "UnicodeEncodeError");
  assert.equal(oracle.million, FIPS180_SHA384.million);
  const encoder = new TextEncoder();

  for (const row of oracle.rows) {
    const text = SHA384_TEXT[row.name];
    assert.equal(text !== undefined, true, row.name);
    const bytes = encoder.encode(text);
    assert.equal(hashText("sha384", text), row.sha384, row.name);
    assert.equal(hashBytes("sha384", bytes), row.sha384, row.name);
    assert.match(row.sha384, /^[0-9a-f]{96}$/, row.name);
    const published = FIPS180_SHA384[row.name];
    if (published) assert.equal(row.sha384, published, row.name);
  }
  assert.notEqual(oracle.rows.find((row) => row.name === "ABC")?.sha384, FIPS180_SHA384.abc);

  for (const row of oracle.lengths) {
    assert.equal(hashBytes("sha384", new Uint8Array(row.n).fill(0x61)), row.sha384, String(row.n));
  }
  const million = new Uint8Array(1_000_000).fill(0x61);
  assert.equal(hashBytes("sha384", million), oracle.million);
  const streamed = new Hasher("sha384");
  streamed.update(million.subarray(0, 500_000));
  streamed.update(million.subarray(500_000));
  assert.equal(streamed.finalize(), oracle.million);

  assert.equal(hashBytes("sha384", Uint8Array.from({ length: 256 }, (_byte, index) => index)), oracle.all256);
  assert.equal(hashBytes("sha384", Uint8Array.of(0x00)), oracle.nul);
  assert.equal(hashBytes("sha384", Uint8Array.of(0xff)), oracle.ff);

  const across = new Uint8Array(160).fill(0x61);
  const acrossBlock = new Hasher("sha384");
  acrossBlock.update(across.subarray(0, 128));
  acrossBlock.update(across.subarray(128));
  assert.equal(acrossBlock.finalize(), oracle.block);

  const fox = encoder.encode(SHA384_TEXT.fox);
  const parts = new Hasher("sha384");
  parts.update(fox.subarray(0, 10));
  parts.update(fox.subarray(10, 25));
  parts.update(fox.subarray(25));
  assert.equal(parts.finalize(), oracle.rows.find((row) => row.name === "fox")?.sha384);

  const replacement = encoder.encode("\uD800");
  assert.equal(Buffer.from(replacement).toString("hex"), "efbfbd");
  assert.equal(hashBytes("sha384", replacement), oracle.replacement);
  const blobBytes = new Uint8Array(await new Blob(["\uD800"]).arrayBuffer());
  assert.equal(Buffer.from(blobBytes).toString("hex"), "efbfbd");
  assert.equal(hashBytes("sha384", blobBytes), oracle.replacement);
}));

interface Sha512Row {
  name: string;
  sha512: string;
}

interface Sha512Oracle {
  python: string;
  rows: Sha512Row[];
  lengths: Array<{ n: number; sha512: string }>;
  million: string;
  all256: string;
  nul: string;
  ff: string;
  block: string;
  surrogate: string;
  replacement: string;
}

/** FIPS 180-4 SHA-512 vectors. The empty string sits beside the non-empty ones. */
const FIPS180_SHA512: Record<string, string> = {
  empty: "cf83e1357eefb8bdf1542850d66d8007d620e4050b5715dc83f4a921d36ce9ce47d0d13c5d85f2b0ff8318d2877eec2f63b931bd47417a81a538327af927da3e",
  abc: "ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f",
  long: "204a8fc6dda82f0a0ced7beb8e08a41657c16ef468b228a8279be331a703c33596fd15c13b1b07f9aa1d3bea57789ca031ad85c7a71dd70354ec631238ca3445",
  million: "e718483d0ce769644e2e42c7bc15b4638e1f98b13b2044285632a803afa973ebde0ff244877ea60a4cb0432ce577c31beb009c5c2c49aa2e4eadb217ad8cc09b",
  fox: "07e547d9586f6a73f73fbac0435ed76951218fb7d0c8d788a309d785436bbb642e93a252a954f23912547d1e8a3b5ed6e1bfd7097821233fa0538f3db854fee6",
};

const SHA512_TEXT: Record<string, string> = {
  empty: "",
  abc: "abc",
  ABC: "ABC",
  long: "abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq",
  fox: "The quick brown fox jumps over the lazy dog",
  space: " ",
  cyr: "ёжик",
  emoji: "🔑",
  nl: "a\nb",
};

/** Hash-page SHA-512 versus Python hashlib. Text is UTF-8 and the hex is lowercase. */
test("hash page SHA-512 matches Python hashlib on a non-empty input", (t) => afterWasm(async () => {
  const hash = await loadDomain("hash", "hash.js");
  if (!hash) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const hashBytes = hash.mod.hash_bytes as (algorithm: string, bytes: Uint8Array) => string;
  const hashText = hash.mod.hash_text_utf8 as (algorithm: string, text: string) => string;
  const Hasher = hash.mod.Hasher as new (algorithm: string) => {
    update(chunk: Uint8Array): void;
    finalize(): string;
  };
  const raw = pythonBytes(`
import hashlib, json, sys

def sha512(data):
    return hashlib.sha512(data).hexdigest()

texts = [
    ("empty", ""),
    ("abc", "abc"),
    ("ABC", "ABC"),
    ("long", "abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"),
    ("fox", "The quick brown fox jumps over the lazy dog"),
    ("space", " "),
    ("cyr", "ёжик"),
    ("emoji", "🔑"),
    ("nl", "a\\nb"),
]
rows = [{"name": name, "sha512": sha512(text.encode())} for name, text in texts]
lengths = [{"n": n, "sha512": sha512(b"a" * n)} for n in (1, 111, 112, 127, 128, 129, 256)]
try:
    "\\ud800".encode()
    surrogate = "encoded"
except UnicodeEncodeError:
    surrogate = "UnicodeEncodeError"
print(json.dumps({
    "python": sys.version.split()[0],
    "rows": rows,
    "lengths": lengths,
    "million": sha512(b"a" * 1000000),
    "all256": sha512(bytes(range(256))),
    "nul": sha512(b"\\x00"),
    "ff": sha512(b"\\xff"),
    "block": sha512(b"a" * 160),
    "surrogate": surrogate,
    "replacement": sha512(bytes.fromhex("efbfbd")),
}))
`);
  const oracle = JSON.parse(raw.toString("utf8")) as Sha512Oracle;
  assert.equal(oracle.python, "3.14.4");
  assert.equal(oracle.surrogate, "UnicodeEncodeError");
  assert.equal(oracle.million, FIPS180_SHA512.million);
  const encoder = new TextEncoder();

  for (const row of oracle.rows) {
    const text = SHA512_TEXT[row.name];
    assert.equal(text !== undefined, true, row.name);
    const bytes = encoder.encode(text);
    assert.equal(hashText("sha512", text), row.sha512, row.name);
    assert.equal(hashBytes("sha512", bytes), row.sha512, row.name);
    assert.match(row.sha512, /^[0-9a-f]{128}$/, row.name);
    const published = FIPS180_SHA512[row.name];
    if (published) assert.equal(row.sha512, published, row.name);
  }
  assert.notEqual(oracle.rows.find((row) => row.name === "ABC")?.sha512, FIPS180_SHA512.abc);

  for (const row of oracle.lengths) {
    assert.equal(hashBytes("sha512", new Uint8Array(row.n).fill(0x61)), row.sha512, String(row.n));
  }
  const million = new Uint8Array(1_000_000).fill(0x61);
  assert.equal(hashBytes("sha512", million), oracle.million);
  const streamed = new Hasher("sha512");
  streamed.update(million.subarray(0, 500_000));
  streamed.update(million.subarray(500_000));
  assert.equal(streamed.finalize(), oracle.million);

  assert.equal(hashBytes("sha512", Uint8Array.from({ length: 256 }, (_byte, index) => index)), oracle.all256);
  assert.equal(hashBytes("sha512", Uint8Array.of(0x00)), oracle.nul);
  assert.equal(hashBytes("sha512", Uint8Array.of(0xff)), oracle.ff);

  const across = new Uint8Array(160).fill(0x61);
  const acrossBlock = new Hasher("sha512");
  acrossBlock.update(across.subarray(0, 128));
  acrossBlock.update(across.subarray(128));
  assert.equal(acrossBlock.finalize(), oracle.block);

  const fox = encoder.encode(SHA512_TEXT.fox);
  const parts = new Hasher("sha512");
  parts.update(fox.subarray(0, 10));
  parts.update(fox.subarray(10, 25));
  parts.update(fox.subarray(25));
  assert.equal(parts.finalize(), oracle.rows.find((row) => row.name === "fox")?.sha512);

  const replacement = encoder.encode("\uD800");
  assert.equal(Buffer.from(replacement).toString("hex"), "efbfbd");
  assert.equal(hashBytes("sha512", replacement), oracle.replacement);
  const blobBytes = new Uint8Array(await new Blob(["\uD800"]).arrayBuffer());
  assert.equal(Buffer.from(blobBytes).toString("hex"), "efbfbd");
  assert.equal(hashBytes("sha512", blobBytes), oracle.replacement);
}));

interface Sha512224Row {
  name: string;
  sha512224: string;
}

interface Sha512224Oracle {
  python: string;
  attr: boolean;
  rows: Sha512224Row[];
  lengths: Array<{ n: number; sha512224: string }>;
  million: string;
  all256: string;
  nul: string;
  ff: string;
  block: string;
  surrogate: string;
  replacement: string;
}

/** FIPS 180-4 SHA-512/224 vectors. The empty string sits beside the non-empty ones. */
const FIPS180_SHA512224: Record<string, string> = {
  empty: "6ed0dd02806fa89e25de060c19d3ac86cabb87d6a0ddd05c333b84f4",
  abc: "4634270f707b6a54daae7530460842e20e37ed265ceee9a43e8924aa",
  long: "23fec5bb94d60b23308192640b0c453335d664734fe40e7268674af9",
  million: "37ab331d76f0d36de422bd0edeb22a28accd487b7a8453ae965dd287",
  fox: "944cd2847fb54558d4775db0485a50003111c8e5daa63fe722c6aa37",
};

const SHA512224_LONG = "abcdefghbcdefghicdefghijdefghijkefghijklfghijklmghijklmnhijklmnoijklmnopjklmnopqklmnopqrlmnopqrsmnopqrstnopqrstu";

const SHA512224_TEXT: Record<string, string> = {
  empty: "",
  abc: "abc",
  ABC: "ABC",
  long: SHA512224_LONG,
  fox: "The quick brown fox jumps over the lazy dog",
  space: " ",
  cyr: "ёжик",
  emoji: "🔑",
  nl: "a\nb",
};

/** Hash-page SHA-512/224 versus hashlib.new. The sha512_224 attribute is absent. */
test("hash page SHA-512/224 matches Python hashlib on a non-empty input", (t) => afterWasm(async () => {
  const hash = await loadDomain("hash", "hash.js");
  if (!hash) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const hashBytes = hash.mod.hash_bytes as (algorithm: string, bytes: Uint8Array) => string;
  const hashText = hash.mod.hash_text_utf8 as (algorithm: string, text: string) => string;
  const Hasher = hash.mod.Hasher as new (algorithm: string) => {
    update(chunk: Uint8Array): void;
    finalize(): string;
  };
  const raw = pythonBytes(`
import hashlib, json, sys

def dig(data):
    return hashlib.new("sha512_224", data).hexdigest()

long512 = "abcdefghbcdefghicdefghijdefghijkefghijklfghijklmghijklmnhijklmnoijklmnopjklmnopqklmnopqrlmnopqrsmnopqrstnopqrstu"
texts = [
    ("empty", ""),
    ("abc", "abc"),
    ("ABC", "ABC"),
    ("long", long512),
    ("fox", "The quick brown fox jumps over the lazy dog"),
    ("space", " "),
    ("cyr", "ёжик"),
    ("emoji", "🔑"),
    ("nl", "a\\nb"),
]
rows = [{"name": name, "sha512224": dig(text.encode())} for name, text in texts]
lengths = [{"n": n, "sha512224": dig(b"a" * n)} for n in (1, 111, 112, 127, 128, 129, 256)]
try:
    "\\ud800".encode()
    surrogate = "encoded"
except UnicodeEncodeError:
    surrogate = "UnicodeEncodeError"
print(json.dumps({
    "python": sys.version.split()[0],
    "attr": hasattr(hashlib, "sha512_224"),
    "rows": rows,
    "lengths": lengths,
    "million": dig(b"a" * 1000000),
    "all256": dig(bytes(range(256))),
    "nul": dig(b"\\x00"),
    "ff": dig(b"\\xff"),
    "block": dig(b"a" * 160),
    "surrogate": surrogate,
    "replacement": dig(bytes.fromhex("efbfbd")),
}))
`);
  const oracle = JSON.parse(raw.toString("utf8")) as Sha512224Oracle;
  assert.equal(oracle.python, "3.14.4");
  assert.equal(oracle.attr, false);
  assert.equal(oracle.surrogate, "UnicodeEncodeError");
  assert.equal(oracle.million, FIPS180_SHA512224.million);
  const encoder = new TextEncoder();

  for (const row of oracle.rows) {
    const text = SHA512224_TEXT[row.name];
    assert.equal(text !== undefined, true, row.name);
    const bytes = encoder.encode(text);
    assert.equal(hashText("sha512-224", text), row.sha512224, row.name);
    assert.equal(hashBytes("sha512-224", bytes), row.sha512224, row.name);
    assert.match(row.sha512224, /^[0-9a-f]{56}$/, row.name);
    const published = FIPS180_SHA512224[row.name];
    if (published) assert.equal(row.sha512224, published, row.name);
  }
  assert.notEqual(oracle.rows.find((row) => row.name === "ABC")?.sha512224, FIPS180_SHA512224.abc);

  for (const row of oracle.lengths) {
    assert.equal(hashBytes("sha512-224", new Uint8Array(row.n).fill(0x61)), row.sha512224, String(row.n));
  }
  const million = new Uint8Array(1_000_000).fill(0x61);
  assert.equal(hashBytes("sha512-224", million), oracle.million);
  const streamed = new Hasher("sha512-224");
  streamed.update(million.subarray(0, 500_000));
  streamed.update(million.subarray(500_000));
  assert.equal(streamed.finalize(), oracle.million);

  assert.equal(hashBytes("sha512-224", Uint8Array.from({ length: 256 }, (_byte, index) => index)), oracle.all256);
  assert.equal(hashBytes("sha512-224", Uint8Array.of(0x00)), oracle.nul);
  assert.equal(hashBytes("sha512-224", Uint8Array.of(0xff)), oracle.ff);

  const across = new Uint8Array(160).fill(0x61);
  const acrossBlock = new Hasher("sha512-224");
  acrossBlock.update(across.subarray(0, 128));
  acrossBlock.update(across.subarray(128));
  assert.equal(acrossBlock.finalize(), oracle.block);

  const fox = encoder.encode(SHA512224_TEXT.fox);
  const parts = new Hasher("sha512-224");
  parts.update(fox.subarray(0, 10));
  parts.update(fox.subarray(10, 25));
  parts.update(fox.subarray(25));
  assert.equal(parts.finalize(), oracle.rows.find((row) => row.name === "fox")?.sha512224);

  const replacement = encoder.encode("\uD800");
  assert.equal(Buffer.from(replacement).toString("hex"), "efbfbd");
  assert.equal(hashBytes("sha512-224", replacement), oracle.replacement);
  const blobBytes = new Uint8Array(await new Blob(["\uD800"]).arrayBuffer());
  assert.equal(Buffer.from(blobBytes).toString("hex"), "efbfbd");
  assert.equal(hashBytes("sha512-224", blobBytes), oracle.replacement);
}));

interface Sha512256Row {
  name: string;
  sha512256: string;
}

interface Sha512256Oracle {
  python: string;
  attr: boolean;
  rows: Sha512256Row[];
  lengths: Array<{ n: number; sha512256: string }>;
  million: string;
  all256: string;
  nul: string;
  ff: string;
  block: string;
  surrogate: string;
  replacement: string;
}

/** FIPS 180-4 SHA-512/256 vectors. The empty string sits beside the non-empty ones. */
const FIPS180_SHA512256: Record<string, string> = {
  empty: "c672b8d1ef56ed28ab87c3622c5114069bdd3ad7b8f9737498d0c01ecef0967a",
  abc: "53048e2681941ef99b2e29b76b4c7dabe4c2d0c634fc6d46e0e2f13107e7af23",
  long: "3928e184fb8690f840da3988121d31be65cb9d3ef83ee6146feac861e19b563a",
  million: "9a59a052930187a97038cae692f30708aa6491923ef5194394dc68d56c74fb21",
  fox: "dd9d67b371519c339ed8dbd25af90e976a1eeefd4ad3d889005e532fc5bef04d",
};

const SHA512256_LONG = "abcdefghbcdefghicdefghijdefghijkefghijklfghijklmghijklmnhijklmnoijklmnopjklmnopqklmnopqrlmnopqrsmnopqrstnopqrstu";

const SHA512256_TEXT: Record<string, string> = {
  empty: "",
  abc: "abc",
  ABC: "ABC",
  long: SHA512256_LONG,
  fox: "The quick brown fox jumps over the lazy dog",
  space: " ",
  cyr: "ёжик",
  emoji: "🔑",
  nl: "a\nb",
};

/** Hash-page SHA-512/256 versus hashlib.new. The sha512_256 attribute is absent. */
test("hash page SHA-512/256 matches Python hashlib on a non-empty input", (t) => afterWasm(async () => {
  const hash = await loadDomain("hash", "hash.js");
  if (!hash) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const hashBytes = hash.mod.hash_bytes as (algorithm: string, bytes: Uint8Array) => string;
  const hashText = hash.mod.hash_text_utf8 as (algorithm: string, text: string) => string;
  const Hasher = hash.mod.Hasher as new (algorithm: string) => {
    update(chunk: Uint8Array): void;
    finalize(): string;
  };
  const raw = pythonBytes(`
import hashlib, json, sys

def dig(data):
    return hashlib.new("sha512_256", data).hexdigest()

long512 = "abcdefghbcdefghicdefghijdefghijkefghijklfghijklmghijklmnhijklmnoijklmnopjklmnopqklmnopqrlmnopqrsmnopqrstnopqrstu"
texts = [
    ("empty", ""),
    ("abc", "abc"),
    ("ABC", "ABC"),
    ("long", long512),
    ("fox", "The quick brown fox jumps over the lazy dog"),
    ("space", " "),
    ("cyr", "ёжик"),
    ("emoji", "🔑"),
    ("nl", "a\\nb"),
]
rows = [{"name": name, "sha512256": dig(text.encode())} for name, text in texts]
lengths = [{"n": n, "sha512256": dig(b"a" * n)} for n in (1, 111, 112, 127, 128, 129, 256)]
try:
    "\\ud800".encode()
    surrogate = "encoded"
except UnicodeEncodeError:
    surrogate = "UnicodeEncodeError"
print(json.dumps({
    "python": sys.version.split()[0],
    "attr": hasattr(hashlib, "sha512_256"),
    "rows": rows,
    "lengths": lengths,
    "million": dig(b"a" * 1000000),
    "all256": dig(bytes(range(256))),
    "nul": dig(b"\\x00"),
    "ff": dig(b"\\xff"),
    "block": dig(b"a" * 160),
    "surrogate": surrogate,
    "replacement": dig(bytes.fromhex("efbfbd")),
}))
`);
  const oracle = JSON.parse(raw.toString("utf8")) as Sha512256Oracle;
  assert.equal(oracle.python, "3.14.4");
  assert.equal(oracle.attr, false);
  assert.equal(oracle.surrogate, "UnicodeEncodeError");
  assert.equal(oracle.million, FIPS180_SHA512256.million);
  const encoder = new TextEncoder();

  for (const row of oracle.rows) {
    const text = SHA512256_TEXT[row.name];
    assert.equal(text !== undefined, true, row.name);
    const bytes = encoder.encode(text);
    assert.equal(hashText("sha512-256", text), row.sha512256, row.name);
    assert.equal(hashBytes("sha512-256", bytes), row.sha512256, row.name);
    assert.match(row.sha512256, /^[0-9a-f]{64}$/, row.name);
    const published = FIPS180_SHA512256[row.name];
    if (published) assert.equal(row.sha512256, published, row.name);
  }
  assert.notEqual(oracle.rows.find((row) => row.name === "ABC")?.sha512256, FIPS180_SHA512256.abc);

  for (const row of oracle.lengths) {
    assert.equal(hashBytes("sha512-256", new Uint8Array(row.n).fill(0x61)), row.sha512256, String(row.n));
  }
  const million = new Uint8Array(1_000_000).fill(0x61);
  assert.equal(hashBytes("sha512-256", million), oracle.million);
  const streamed = new Hasher("sha512-256");
  streamed.update(million.subarray(0, 500_000));
  streamed.update(million.subarray(500_000));
  assert.equal(streamed.finalize(), oracle.million);

  assert.equal(hashBytes("sha512-256", Uint8Array.from({ length: 256 }, (_byte, index) => index)), oracle.all256);
  assert.equal(hashBytes("sha512-256", Uint8Array.of(0x00)), oracle.nul);
  assert.equal(hashBytes("sha512-256", Uint8Array.of(0xff)), oracle.ff);

  const across = new Uint8Array(160).fill(0x61);
  const acrossBlock = new Hasher("sha512-256");
  acrossBlock.update(across.subarray(0, 128));
  acrossBlock.update(across.subarray(128));
  assert.equal(acrossBlock.finalize(), oracle.block);

  const fox = encoder.encode(SHA512256_TEXT.fox);
  const parts = new Hasher("sha512-256");
  parts.update(fox.subarray(0, 10));
  parts.update(fox.subarray(10, 25));
  parts.update(fox.subarray(25));
  assert.equal(parts.finalize(), oracle.rows.find((row) => row.name === "fox")?.sha512256);

  const replacement = encoder.encode("\uD800");
  assert.equal(Buffer.from(replacement).toString("hex"), "efbfbd");
  assert.equal(hashBytes("sha512-256", replacement), oracle.replacement);
  const blobBytes = new Uint8Array(await new Blob(["\uD800"]).arrayBuffer());
  assert.equal(Buffer.from(blobBytes).toString("hex"), "efbfbd");
  assert.equal(hashBytes("sha512-256", blobBytes), oracle.replacement);
}));

interface StdlibStreebogReport {
  python: string;
  rows: Array<{ name: string; error: string | null }>;
  sha3_224: boolean;
}

/** Python hashlib has no Streebog name. sha3_224 is a different hash and is not called. */
test("Python hashlib has no Streebog hash", () => {
  const raw = pythonBytes(`
import hashlib, json, sys
names = ["streebog256", "streebog512", "streebog-256", "streebog-512", "streebog", "gost"]
rows = []
for name in names:
    error = None
    try:
        hashlib.new(name)
    except ValueError as caught:
        error = str(caught)
    rows.append({"name": name, "error": error})
print(json.dumps({
    "python": sys.version.split()[0],
    "rows": rows,
    "sha3_224": hasattr(hashlib, "sha3_224"),
}))
`);
  const report = JSON.parse(raw.toString("utf8")) as StdlibStreebogReport;
  assert.equal(report.python, "3.14.4");
  assert.equal(report.sha3_224, true);
  assert.deepEqual(report.rows.map((row) => row.name), [
    "streebog256", "streebog512", "streebog-256", "streebog-512", "streebog", "gost",
  ]);
  for (const row of report.rows) {
    assert.equal(row.error, `unsupported hash type ${row.name}`, row.name);
  }
});

interface Sha3224Row {
  name: string;
  sha3_224: string;
}

interface Sha3224Oracle {
  python: string;
  rows: Sha3224Row[];
  lengths: Array<{ n: number; sha3_224: string }>;
  million: string;
  all256: string;
  nul: string;
  ff: string;
  block: string;
  surrogate: string;
  replacement: string;
}

/** FIPS 202 SHA3-224 vectors. The empty string sits beside the non-empty ones. */
const FIPS202_SHA3_224: Record<string, string> = {
  empty: "6b4e03423667dbb73b6e15454f0eb1abd4597f9a1b078e3f5b5a6bc7",
  abc: "e642824c3f8cf24ad09234ee7d3c766fc9a3a5168d0c94ad73b46fdf",
  fox: "d15dadceaa4d5d7bb3b48f446421d542e08ad8887305e28d58335795",
  million: "d69335b93325192e516a912e6d19a15cb51c6ed5c15243e7a7fd653c",
};

const SHA3_224_TEXT: Record<string, string> = {
  empty: "",
  abc: "abc",
  ABC: "ABC",
  fox: "The quick brown fox jumps over the lazy dog",
  space: " ",
  cyr: "ёжик",
  emoji: "🔑",
  nl: "a\nb",
};

/** Hash-page SHA3-224 versus hashlib.sha3_224. The rate is 144 bytes. */
test("hash page SHA3-224 matches Python hashlib on a non-empty input", (t) => afterWasm(async () => {
  const hash = await loadDomain("hash", "hash.js");
  if (!hash) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const hashBytes = hash.mod.hash_bytes as (algorithm: string, bytes: Uint8Array) => string;
  const hashText = hash.mod.hash_text_utf8 as (algorithm: string, text: string) => string;
  const Hasher = hash.mod.Hasher as new (algorithm: string) => {
    update(chunk: Uint8Array): void;
    finalize(): string;
  };
  const raw = pythonBytes(`
import hashlib, json, sys

def dig(data):
    return hashlib.sha3_224(data).hexdigest()

texts = [
    ("empty", ""),
    ("abc", "abc"),
    ("ABC", "ABC"),
    ("fox", "The quick brown fox jumps over the lazy dog"),
    ("space", " "),
    ("cyr", "ёжик"),
    ("emoji", "🔑"),
    ("nl", "a\\nb"),
]
rows = [{"name": name, "sha3_224": dig(text.encode())} for name, text in texts]
lengths = [{"n": n, "sha3_224": dig(b"a" * n)} for n in (1, 143, 144, 145, 288)]
try:
    "\\ud800".encode()
    surrogate = "encoded"
except UnicodeEncodeError:
    surrogate = "UnicodeEncodeError"
print(json.dumps({
    "python": sys.version.split()[0],
    "rows": rows,
    "lengths": lengths,
    "million": dig(b"a" * 1000000),
    "all256": dig(bytes(range(256))),
    "nul": dig(b"\\x00"),
    "ff": dig(b"\\xff"),
    "block": dig(b"a" * 160),
    "surrogate": surrogate,
    "replacement": dig(bytes.fromhex("efbfbd")),
}))
`);
  const oracle = JSON.parse(raw.toString("utf8")) as Sha3224Oracle;
  assert.equal(oracle.python, "3.14.4");
  assert.equal(oracle.surrogate, "UnicodeEncodeError");
  assert.equal(oracle.million, FIPS202_SHA3_224.million);
  const encoder = new TextEncoder();

  for (const row of oracle.rows) {
    const text = SHA3_224_TEXT[row.name];
    assert.equal(text !== undefined, true, row.name);
    const bytes = encoder.encode(text);
    assert.equal(hashText("sha3-224", text), row.sha3_224, row.name);
    assert.equal(hashBytes("sha3-224", bytes), row.sha3_224, row.name);
    assert.match(row.sha3_224, /^[0-9a-f]{56}$/, row.name);
    const published = FIPS202_SHA3_224[row.name];
    if (published) assert.equal(row.sha3_224, published, row.name);
  }
  assert.notEqual(oracle.rows.find((row) => row.name === "ABC")?.sha3_224, FIPS202_SHA3_224.abc);

  for (const row of oracle.lengths) {
    assert.equal(hashBytes("sha3-224", new Uint8Array(row.n).fill(0x61)), row.sha3_224, String(row.n));
  }
  const million = new Uint8Array(1_000_000).fill(0x61);
  assert.equal(hashBytes("sha3-224", million), oracle.million);
  const streamed = new Hasher("sha3-224");
  streamed.update(million.subarray(0, 500_000));
  streamed.update(million.subarray(500_000));
  assert.equal(streamed.finalize(), oracle.million);

  assert.equal(hashBytes("sha3-224", Uint8Array.from({ length: 256 }, (_byte, index) => index)), oracle.all256);
  assert.equal(hashBytes("sha3-224", Uint8Array.of(0x00)), oracle.nul);
  assert.equal(hashBytes("sha3-224", Uint8Array.of(0xff)), oracle.ff);

  const across = new Uint8Array(160).fill(0x61);
  const acrossBlock = new Hasher("sha3-224");
  acrossBlock.update(across.subarray(0, 144));
  acrossBlock.update(across.subarray(144));
  assert.equal(acrossBlock.finalize(), oracle.block);

  const fox = encoder.encode(SHA3_224_TEXT.fox);
  const parts = new Hasher("sha3-224");
  parts.update(fox.subarray(0, 10));
  parts.update(fox.subarray(10, 25));
  parts.update(fox.subarray(25));
  assert.equal(parts.finalize(), oracle.rows.find((row) => row.name === "fox")?.sha3_224);

  const replacement = encoder.encode("\uD800");
  assert.equal(Buffer.from(replacement).toString("hex"), "efbfbd");
  assert.equal(hashBytes("sha3-224", replacement), oracle.replacement);
  const blobBytes = new Uint8Array(await new Blob(["\uD800"]).arrayBuffer());
  assert.equal(Buffer.from(blobBytes).toString("hex"), "efbfbd");
  assert.equal(hashBytes("sha3-224", blobBytes), oracle.replacement);
}));

interface Sha3256Row {
  name: string;
  sha3_256: string;
}

interface Sha3256Oracle {
  python: string;
  rows: Sha3256Row[];
  lengths: Array<{ n: number; sha3_256: string }>;
  million: string;
  all256: string;
  nul: string;
  ff: string;
  block: string;
  surrogate: string;
  replacement: string;
}

/** FIPS 202 SHA3-256 vectors. The empty string sits beside the non-empty ones. */
const FIPS202_SHA3_256: Record<string, string> = {
  empty: "a7ffc6f8bf1ed76651c14756a061d662f580ff4de43b49fa82d80a4b80f8434a",
  abc: "3a985da74fe225b2045c172d6bd390bd855f086e3e9d525b46bfe24511431532",
  fox: "69070dda01975c8c120c3aada1b282394e7f032fa9cf32f4cb2259a0897dfc04",
  million: "5c8875ae474a3634ba4fd55ec85bffd661f32aca75c6d699d0cdcb6c115891c1",
};

const SHA3_256_TEXT: Record<string, string> = {
  empty: "",
  abc: "abc",
  ABC: "ABC",
  fox: "The quick brown fox jumps over the lazy dog",
  space: " ",
  cyr: "ёжик",
  emoji: "🔑",
  nl: "a\nb",
};

/** Hash-page SHA3-256 versus hashlib.sha3_256. The rate is 136 bytes. */
test("hash page SHA3-256 matches Python hashlib on a non-empty input", (t) => afterWasm(async () => {
  const hash = await loadDomain("hash", "hash.js");
  if (!hash) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const hashBytes = hash.mod.hash_bytes as (algorithm: string, bytes: Uint8Array) => string;
  const hashText = hash.mod.hash_text_utf8 as (algorithm: string, text: string) => string;
  const Hasher = hash.mod.Hasher as new (algorithm: string) => {
    update(chunk: Uint8Array): void;
    finalize(): string;
  };
  const raw = pythonBytes(`
import hashlib, json, sys

def dig(data):
    return hashlib.sha3_256(data).hexdigest()

texts = [
    ("empty", ""),
    ("abc", "abc"),
    ("ABC", "ABC"),
    ("fox", "The quick brown fox jumps over the lazy dog"),
    ("space", " "),
    ("cyr", "ёжик"),
    ("emoji", "🔑"),
    ("nl", "a\\nb"),
]
rows = [{"name": name, "sha3_256": dig(text.encode())} for name, text in texts]
lengths = [{"n": n, "sha3_256": dig(b"a" * n)} for n in (1, 135, 136, 137, 272)]
try:
    "\\ud800".encode()
    surrogate = "encoded"
except UnicodeEncodeError:
    surrogate = "UnicodeEncodeError"
print(json.dumps({
    "python": sys.version.split()[0],
    "rows": rows,
    "lengths": lengths,
    "million": dig(b"a" * 1000000),
    "all256": dig(bytes(range(256))),
    "nul": dig(b"\\x00"),
    "ff": dig(b"\\xff"),
    "block": dig(b"a" * 160),
    "surrogate": surrogate,
    "replacement": dig(bytes.fromhex("efbfbd")),
}))
`);
  const oracle = JSON.parse(raw.toString("utf8")) as Sha3256Oracle;
  assert.equal(oracle.python, "3.14.4");
  assert.equal(oracle.surrogate, "UnicodeEncodeError");
  assert.equal(oracle.million, FIPS202_SHA3_256.million);
  const encoder = new TextEncoder();

  for (const row of oracle.rows) {
    const text = SHA3_256_TEXT[row.name];
    assert.equal(text !== undefined, true, row.name);
    const bytes = encoder.encode(text);
    assert.equal(hashText("sha3-256", text), row.sha3_256, row.name);
    assert.equal(hashBytes("sha3-256", bytes), row.sha3_256, row.name);
    assert.match(row.sha3_256, /^[0-9a-f]{64}$/, row.name);
    const published = FIPS202_SHA3_256[row.name];
    if (published) assert.equal(row.sha3_256, published, row.name);
  }
  assert.notEqual(oracle.rows.find((row) => row.name === "ABC")?.sha3_256, FIPS202_SHA3_256.abc);

  for (const row of oracle.lengths) {
    assert.equal(hashBytes("sha3-256", new Uint8Array(row.n).fill(0x61)), row.sha3_256, String(row.n));
  }
  const million = new Uint8Array(1_000_000).fill(0x61);
  assert.equal(hashBytes("sha3-256", million), oracle.million);
  const streamed = new Hasher("sha3-256");
  streamed.update(million.subarray(0, 500_000));
  streamed.update(million.subarray(500_000));
  assert.equal(streamed.finalize(), oracle.million);

  assert.equal(hashBytes("sha3-256", Uint8Array.from({ length: 256 }, (_byte, index) => index)), oracle.all256);
  assert.equal(hashBytes("sha3-256", Uint8Array.of(0x00)), oracle.nul);
  assert.equal(hashBytes("sha3-256", Uint8Array.of(0xff)), oracle.ff);

  const across = new Uint8Array(160).fill(0x61);
  const acrossBlock = new Hasher("sha3-256");
  acrossBlock.update(across.subarray(0, 136));
  acrossBlock.update(across.subarray(136));
  assert.equal(acrossBlock.finalize(), oracle.block);

  const fox = encoder.encode(SHA3_256_TEXT.fox);
  const parts = new Hasher("sha3-256");
  parts.update(fox.subarray(0, 10));
  parts.update(fox.subarray(10, 25));
  parts.update(fox.subarray(25));
  assert.equal(parts.finalize(), oracle.rows.find((row) => row.name === "fox")?.sha3_256);

  const replacement = encoder.encode("\uD800");
  assert.equal(Buffer.from(replacement).toString("hex"), "efbfbd");
  assert.equal(hashBytes("sha3-256", replacement), oracle.replacement);
  const blobBytes = new Uint8Array(await new Blob(["\uD800"]).arrayBuffer());
  assert.equal(Buffer.from(blobBytes).toString("hex"), "efbfbd");
  assert.equal(hashBytes("sha3-256", blobBytes), oracle.replacement);
}));

interface Sha3384Row {
  name: string;
  sha3_384: string;
}

interface Sha3384Oracle {
  python: string;
  rows: Sha3384Row[];
  lengths: Array<{ n: number; sha3_384: string }>;
  million: string;
  all256: string;
  nul: string;
  ff: string;
  block: string;
  surrogate: string;
  replacement: string;
}

/** FIPS 202 SHA3-384 vectors. The empty string sits beside the non-empty ones. */
const FIPS202_SHA3_384: Record<string, string> = {
  empty: "0c63a75b845e4f7d01107d852e4c2485c51a50aaaa94fc61995e71bbee983a2ac3713831264adb47fb6bd1e058d5f004",
  abc: "ec01498288516fc926459f58e2c6ad8df9b473cb0fc08c2596da7cf0e49be4b298d88cea927ac7f539f1edf228376d25",
  fox: "7063465e08a93bce31cd89d2e3ca8f602498696e253592ed26f07bf7e703cf328581e1471a7ba7ab119b1a9ebdf8be41",
  million: "eee9e24d78c1855337983451df97c8ad9eedf256c6334f8e948d252d5e0e76847aa0774ddb90a842190d2c558b4b8340",
};

const SHA3_384_TEXT: Record<string, string> = {
  empty: "",
  abc: "abc",
  ABC: "ABC",
  fox: "The quick brown fox jumps over the lazy dog",
  space: " ",
  cyr: "ёжик",
  emoji: "🔑",
  nl: "a\nb",
};

/** Hash-page SHA3-384 versus hashlib.sha3_384. The rate is 104 bytes. */
test("hash page SHA3-384 matches Python hashlib on a non-empty input", (t) => afterWasm(async () => {
  const hash = await loadDomain("hash", "hash.js");
  if (!hash) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const hashBytes = hash.mod.hash_bytes as (algorithm: string, bytes: Uint8Array) => string;
  const hashText = hash.mod.hash_text_utf8 as (algorithm: string, text: string) => string;
  const Hasher = hash.mod.Hasher as new (algorithm: string) => {
    update(chunk: Uint8Array): void;
    finalize(): string;
  };
  const raw = pythonBytes(`
import hashlib, json, sys

def dig(data):
    return hashlib.sha3_384(data).hexdigest()

texts = [
    ("empty", ""),
    ("abc", "abc"),
    ("ABC", "ABC"),
    ("fox", "The quick brown fox jumps over the lazy dog"),
    ("space", " "),
    ("cyr", "ёжик"),
    ("emoji", "🔑"),
    ("nl", "a\\nb"),
]
rows = [{"name": name, "sha3_384": dig(text.encode())} for name, text in texts]
lengths = [{"n": n, "sha3_384": dig(b"a" * n)} for n in (1, 103, 104, 105, 208)]
try:
    "\\ud800".encode()
    surrogate = "encoded"
except UnicodeEncodeError:
    surrogate = "UnicodeEncodeError"
print(json.dumps({
    "python": sys.version.split()[0],
    "rows": rows,
    "lengths": lengths,
    "million": dig(b"a" * 1000000),
    "all256": dig(bytes(range(256))),
    "nul": dig(b"\\x00"),
    "ff": dig(b"\\xff"),
    "block": dig(b"a" * 160),
    "surrogate": surrogate,
    "replacement": dig(bytes.fromhex("efbfbd")),
}))
`);
  const oracle = JSON.parse(raw.toString("utf8")) as Sha3384Oracle;
  assert.equal(oracle.python, "3.14.4");
  assert.equal(oracle.surrogate, "UnicodeEncodeError");
  assert.equal(oracle.million, FIPS202_SHA3_384.million);
  const encoder = new TextEncoder();

  for (const row of oracle.rows) {
    const text = SHA3_384_TEXT[row.name];
    assert.equal(text !== undefined, true, row.name);
    const bytes = encoder.encode(text);
    assert.equal(hashText("sha3-384", text), row.sha3_384, row.name);
    assert.equal(hashBytes("sha3-384", bytes), row.sha3_384, row.name);
    assert.match(row.sha3_384, /^[0-9a-f]{96}$/, row.name);
    const published = FIPS202_SHA3_384[row.name];
    if (published) assert.equal(row.sha3_384, published, row.name);
  }
  assert.notEqual(oracle.rows.find((row) => row.name === "ABC")?.sha3_384, FIPS202_SHA3_384.abc);

  for (const row of oracle.lengths) {
    assert.equal(hashBytes("sha3-384", new Uint8Array(row.n).fill(0x61)), row.sha3_384, String(row.n));
  }
  const million = new Uint8Array(1_000_000).fill(0x61);
  assert.equal(hashBytes("sha3-384", million), oracle.million);
  const streamed = new Hasher("sha3-384");
  streamed.update(million.subarray(0, 500_000));
  streamed.update(million.subarray(500_000));
  assert.equal(streamed.finalize(), oracle.million);

  assert.equal(hashBytes("sha3-384", Uint8Array.from({ length: 256 }, (_byte, index) => index)), oracle.all256);
  assert.equal(hashBytes("sha3-384", Uint8Array.of(0x00)), oracle.nul);
  assert.equal(hashBytes("sha3-384", Uint8Array.of(0xff)), oracle.ff);

  const across = new Uint8Array(160).fill(0x61);
  const acrossBlock = new Hasher("sha3-384");
  acrossBlock.update(across.subarray(0, 104));
  acrossBlock.update(across.subarray(104));
  assert.equal(acrossBlock.finalize(), oracle.block);

  const fox = encoder.encode(SHA3_384_TEXT.fox);
  const parts = new Hasher("sha3-384");
  parts.update(fox.subarray(0, 10));
  parts.update(fox.subarray(10, 25));
  parts.update(fox.subarray(25));
  assert.equal(parts.finalize(), oracle.rows.find((row) => row.name === "fox")?.sha3_384);

  const replacement = encoder.encode("\uD800");
  assert.equal(Buffer.from(replacement).toString("hex"), "efbfbd");
  assert.equal(hashBytes("sha3-384", replacement), oracle.replacement);
  const blobBytes = new Uint8Array(await new Blob(["\uD800"]).arrayBuffer());
  assert.equal(Buffer.from(blobBytes).toString("hex"), "efbfbd");
  assert.equal(hashBytes("sha3-384", blobBytes), oracle.replacement);
}));

interface Sha3512Row {
  name: string;
  sha3_512: string;
}

interface Sha3512Oracle {
  python: string;
  rows: Sha3512Row[];
  lengths: Array<{ n: number; sha3_512: string }>;
  million: string;
  all256: string;
  nul: string;
  ff: string;
  block: string;
  surrogate: string;
  replacement: string;
}

/** FIPS 202 SHA3-512 vectors. The empty string sits beside the non-empty ones. */
const FIPS202_SHA3_512: Record<string, string> = {
  empty: "a69f73cca23a9ac5c8b567dc185a756e97c982164fe25859e0d1dcc1475c80a615b2123af1f5f94c11e3e9402c3ac558f500199d95b6d3e301758586281dcd26",
  abc: "b751850b1a57168a5693cd924b6b096e08f621827444f70d884f5d0240d2712e10e116e9192af3c91a7ec57647e3934057340b4cf408d5a56592f8274eec53f0",
  fox: "01dedd5de4ef14642445ba5f5b97c15e47b9ad931326e4b0727cd94cefc44fff23f07bf543139939b49128caf436dc1bdee54fcb24023a08d9403f9b4bf0d450",
  million: "3c3a876da14034ab60627c077bb98f7e120a2a5370212dffb3385a18d4f38859ed311d0a9d5141ce9cc5c66ee689b266a8aa18ace8282a0e0db596c90b0a7b87",
};

const SHA3_512_TEXT: Record<string, string> = {
  empty: "",
  abc: "abc",
  ABC: "ABC",
  fox: "The quick brown fox jumps over the lazy dog",
  space: " ",
  cyr: "ёжик",
  emoji: "🔑",
  nl: "a\nb",
};

/** Hash-page SHA3-512 versus hashlib.sha3_512. The rate is 72 bytes. */
test("hash page SHA3-512 matches Python hashlib on a non-empty input", (t) => afterWasm(async () => {
  const hash = await loadDomain("hash", "hash.js");
  if (!hash) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const hashBytes = hash.mod.hash_bytes as (algorithm: string, bytes: Uint8Array) => string;
  const hashText = hash.mod.hash_text_utf8 as (algorithm: string, text: string) => string;
  const Hasher = hash.mod.Hasher as new (algorithm: string) => {
    update(chunk: Uint8Array): void;
    finalize(): string;
  };
  const raw = pythonBytes(`
import hashlib, json, sys

def dig(data):
    return hashlib.sha3_512(data).hexdigest()

texts = [
    ("empty", ""),
    ("abc", "abc"),
    ("ABC", "ABC"),
    ("fox", "The quick brown fox jumps over the lazy dog"),
    ("space", " "),
    ("cyr", "ёжик"),
    ("emoji", "🔑"),
    ("nl", "a\\nb"),
]
rows = [{"name": name, "sha3_512": dig(text.encode())} for name, text in texts]
lengths = [{"n": n, "sha3_512": dig(b"a" * n)} for n in (1, 71, 72, 73, 144)]
try:
    "\\ud800".encode()
    surrogate = "encoded"
except UnicodeEncodeError:
    surrogate = "UnicodeEncodeError"
print(json.dumps({
    "python": sys.version.split()[0],
    "rows": rows,
    "lengths": lengths,
    "million": dig(b"a" * 1000000),
    "all256": dig(bytes(range(256))),
    "nul": dig(b"\\x00"),
    "ff": dig(b"\\xff"),
    "block": dig(b"a" * 100),
    "surrogate": surrogate,
    "replacement": dig(bytes.fromhex("efbfbd")),
}))
`);
  const oracle = JSON.parse(raw.toString("utf8")) as Sha3512Oracle;
  assert.equal(oracle.python, "3.14.4");
  assert.equal(oracle.surrogate, "UnicodeEncodeError");
  assert.equal(oracle.million, FIPS202_SHA3_512.million);
  const encoder = new TextEncoder();

  for (const row of oracle.rows) {
    const text = SHA3_512_TEXT[row.name];
    assert.equal(text !== undefined, true, row.name);
    const bytes = encoder.encode(text);
    assert.equal(hashText("sha3-512", text), row.sha3_512, row.name);
    assert.equal(hashBytes("sha3-512", bytes), row.sha3_512, row.name);
    assert.match(row.sha3_512, /^[0-9a-f]{128}$/, row.name);
    const published = FIPS202_SHA3_512[row.name];
    if (published) assert.equal(row.sha3_512, published, row.name);
  }
  assert.notEqual(oracle.rows.find((row) => row.name === "ABC")?.sha3_512, FIPS202_SHA3_512.abc);

  for (const row of oracle.lengths) {
    assert.equal(hashBytes("sha3-512", new Uint8Array(row.n).fill(0x61)), row.sha3_512, String(row.n));
  }
  const million = new Uint8Array(1_000_000).fill(0x61);
  assert.equal(hashBytes("sha3-512", million), oracle.million);
  const streamed = new Hasher("sha3-512");
  streamed.update(million.subarray(0, 500_000));
  streamed.update(million.subarray(500_000));
  assert.equal(streamed.finalize(), oracle.million);

  assert.equal(hashBytes("sha3-512", Uint8Array.from({ length: 256 }, (_byte, index) => index)), oracle.all256);
  assert.equal(hashBytes("sha3-512", Uint8Array.of(0x00)), oracle.nul);
  assert.equal(hashBytes("sha3-512", Uint8Array.of(0xff)), oracle.ff);

  const across = new Uint8Array(100).fill(0x61);
  const acrossBlock = new Hasher("sha3-512");
  acrossBlock.update(across.subarray(0, 72));
  acrossBlock.update(across.subarray(72));
  assert.equal(acrossBlock.finalize(), oracle.block);

  const fox = encoder.encode(SHA3_512_TEXT.fox);
  const parts = new Hasher("sha3-512");
  parts.update(fox.subarray(0, 10));
  parts.update(fox.subarray(10, 25));
  parts.update(fox.subarray(25));
  assert.equal(parts.finalize(), oracle.rows.find((row) => row.name === "fox")?.sha3_512);

  const replacement = encoder.encode("\uD800");
  assert.equal(Buffer.from(replacement).toString("hex"), "efbfbd");
  assert.equal(hashBytes("sha3-512", replacement), oracle.replacement);
  const blobBytes = new Uint8Array(await new Blob(["\uD800"]).arrayBuffer());
  assert.equal(Buffer.from(blobBytes).toString("hex"), "efbfbd");
  assert.equal(hashBytes("sha3-512", blobBytes), oracle.replacement);
}));

interface Keccak256Row {
  name: string;
  keccak256: string;
  sha3: string;
}

interface Keccak256Oracle {
  python: string;
  attr: boolean;
  rows: Keccak256Row[];
  lengths: Array<{ n: number; keccak256: string }>;
  million: string;
  all256: string;
  nul: string;
  ff: string;
  block: string;
  surrogate: string;
  replacement: string;
}

/** Published Keccak-256, the pre-FIPS padding. The empty string sits beside the non-empty ones. */
const KECCAK256: Record<string, string> = {
  empty: "c5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470",
  abc: "4e03657aea45a94fc7d47ba826c8d667c0d1e6e33a64a036ec44f58fa12d6c45",
  fox: "4d741b6f1eb29cb2a9b9911c82f56fa8d73b04959d3d9d222895df6c0b28aa15",
  million: "fadae6b49f129bbb812be8407b7b2894f34aecf6dbd1f9b0f0c7e9853098fc96",
};

const KECCAK256_TEXT: Record<string, string> = {
  empty: "",
  abc: "abc",
  ABC: "ABC",
  fox: "The quick brown fox jumps over the lazy dog",
  space: " ",
  cyr: "ёжик",
  emoji: "🔑",
  nl: "a\nb",
};

/** Hash-page Keccak-256 versus hashlib.new. The rate is 136 bytes and the padding is not SHA-3. */
test("hash page Keccak-256 matches Python hashlib on a non-empty input", (t) => afterWasm(async () => {
  const hash = await loadDomain("hash", "hash.js");
  if (!hash) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const hashBytes = hash.mod.hash_bytes as (algorithm: string, bytes: Uint8Array) => string;
  const hashText = hash.mod.hash_text_utf8 as (algorithm: string, text: string) => string;
  const Hasher = hash.mod.Hasher as new (algorithm: string) => {
    update(chunk: Uint8Array): void;
    finalize(): string;
  };
  const raw = pythonBytes(`
import hashlib, json, sys

def dig(data):
    return hashlib.new("keccak-256", data).hexdigest()

texts = [
    ("empty", ""),
    ("abc", "abc"),
    ("ABC", "ABC"),
    ("fox", "The quick brown fox jumps over the lazy dog"),
    ("space", " "),
    ("cyr", "ёжик"),
    ("emoji", "🔑"),
    ("nl", "a\\nb"),
]
rows = [{"name": name, "keccak256": dig(text.encode()), "sha3": hashlib.sha3_256(text.encode()).hexdigest()} for name, text in texts]
lengths = [{"n": n, "keccak256": dig(b"a" * n)} for n in (1, 135, 136, 137, 272)]
try:
    "\\ud800".encode()
    surrogate = "encoded"
except UnicodeEncodeError:
    surrogate = "UnicodeEncodeError"
print(json.dumps({
    "python": sys.version.split()[0],
    "attr": hasattr(hashlib, "keccak_256"),
    "rows": rows,
    "lengths": lengths,
    "million": dig(b"a" * 1000000),
    "all256": dig(bytes(range(256))),
    "nul": dig(b"\\x00"),
    "ff": dig(b"\\xff"),
    "block": dig(b"a" * 160),
    "surrogate": surrogate,
    "replacement": dig(bytes.fromhex("efbfbd")),
}))
`);
  const oracle = JSON.parse(raw.toString("utf8")) as Keccak256Oracle;
  assert.equal(oracle.python, "3.14.4");
  assert.equal(oracle.attr, false);
  assert.equal(oracle.surrogate, "UnicodeEncodeError");
  assert.equal(oracle.million, KECCAK256.million);
  const encoder = new TextEncoder();

  for (const row of oracle.rows) {
    const text = KECCAK256_TEXT[row.name];
    assert.equal(text !== undefined, true, row.name);
    const bytes = encoder.encode(text);
    assert.equal(hashText("keccak-256", text), row.keccak256, row.name);
    assert.equal(hashBytes("keccak-256", bytes), row.keccak256, row.name);
    assert.match(row.keccak256, /^[0-9a-f]{64}$/, row.name);
    assert.notEqual(row.keccak256, row.sha3, row.name);
    const published = KECCAK256[row.name];
    if (published) assert.equal(row.keccak256, published, row.name);
  }
  assert.notEqual(oracle.rows.find((row) => row.name === "abc")?.keccak256, FIPS202_SHA3_256.abc);

  for (const row of oracle.lengths) {
    assert.equal(hashBytes("keccak-256", new Uint8Array(row.n).fill(0x61)), row.keccak256, String(row.n));
  }
  const million = new Uint8Array(1_000_000).fill(0x61);
  assert.equal(hashBytes("keccak-256", million), oracle.million);
  const streamed = new Hasher("keccak-256");
  streamed.update(million.subarray(0, 500_000));
  streamed.update(million.subarray(500_000));
  assert.equal(streamed.finalize(), oracle.million);

  assert.equal(hashBytes("keccak-256", Uint8Array.from({ length: 256 }, (_byte, index) => index)), oracle.all256);
  assert.equal(hashBytes("keccak-256", Uint8Array.of(0x00)), oracle.nul);
  assert.equal(hashBytes("keccak-256", Uint8Array.of(0xff)), oracle.ff);

  const across = new Uint8Array(160).fill(0x61);
  const acrossBlock = new Hasher("keccak-256");
  acrossBlock.update(across.subarray(0, 136));
  acrossBlock.update(across.subarray(136));
  assert.equal(acrossBlock.finalize(), oracle.block);

  const fox = encoder.encode(KECCAK256_TEXT.fox);
  const parts = new Hasher("keccak-256");
  parts.update(fox.subarray(0, 10));
  parts.update(fox.subarray(10, 25));
  parts.update(fox.subarray(25));
  assert.equal(parts.finalize(), oracle.rows.find((row) => row.name === "fox")?.keccak256);

  const replacement = encoder.encode("\uD800");
  assert.equal(Buffer.from(replacement).toString("hex"), "efbfbd");
  assert.equal(hashBytes("keccak-256", replacement), oracle.replacement);
  const blobBytes = new Uint8Array(await new Blob(["\uD800"]).arrayBuffer());
  assert.equal(Buffer.from(blobBytes).toString("hex"), "efbfbd");
  assert.equal(hashBytes("keccak-256", blobBytes), oracle.replacement);
}));

interface Keccak384Row {
  name: string;
  keccak384: string;
  sha3: string;
}

interface Keccak384Oracle {
  python: string;
  attr: boolean;
  rows: Keccak384Row[];
  lengths: Array<{ n: number; keccak384: string }>;
  million: string;
  all256: string;
  nul: string;
  ff: string;
  block: string;
  surrogate: string;
  replacement: string;
}

/** Published Keccak-384, the pre-FIPS padding. The empty string sits beside the non-empty ones. */
const KECCAK384: Record<string, string> = {
  empty: "2c23146a63a29acf99e73b88f8c24eaa7dc60aa771780ccc006afbfa8fe2479b2dd2b21362337441ac12b515911957ff",
  abc: "f7df1165f033337be098e7d288ad6a2f74409d7a60b49c36642218de161b1f99f8c681e4afaf31a34db29fb763e3c28e",
  fox: "283990fa9d5fb731d786c5bbee94ea4db4910f18c62c03d173fc0a5e494422e8a0b3da7574dae7fa0baf005e504063b3",
  million: "0c8324e1ebc182822c5e2a086cac07c2fe00e3bce61d01ba8ad6b71780e2dec5fb89e5ae90cb593e57bc6258fdd94e17",
};

const KECCAK384_TEXT: Record<string, string> = {
  empty: "",
  abc: "abc",
  ABC: "ABC",
  fox: "The quick brown fox jumps over the lazy dog",
  space: " ",
  cyr: "ёжик",
  emoji: "🔑",
  nl: "a\nb",
};

/** Hash-page Keccak-384 versus hashlib.new. The rate is 104 bytes and the padding is not SHA-3. */
test("hash page Keccak-384 matches Python hashlib on a non-empty input", (t) => afterWasm(async () => {
  const hash = await loadDomain("hash", "hash.js");
  if (!hash) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const hashBytes = hash.mod.hash_bytes as (algorithm: string, bytes: Uint8Array) => string;
  const hashText = hash.mod.hash_text_utf8 as (algorithm: string, text: string) => string;
  const Hasher = hash.mod.Hasher as new (algorithm: string) => {
    update(chunk: Uint8Array): void;
    finalize(): string;
  };
  const raw = pythonBytes(`
import hashlib, json, sys

def dig(data):
    return hashlib.new("keccak-384", data).hexdigest()

texts = [
    ("empty", ""),
    ("abc", "abc"),
    ("ABC", "ABC"),
    ("fox", "The quick brown fox jumps over the lazy dog"),
    ("space", " "),
    ("cyr", "ёжик"),
    ("emoji", "🔑"),
    ("nl", "a\\nb"),
]
rows = [{"name": name, "keccak384": dig(text.encode()), "sha3": hashlib.sha3_384(text.encode()).hexdigest()} for name, text in texts]
lengths = [{"n": n, "keccak384": dig(b"a" * n)} for n in (1, 103, 104, 105, 208)]
try:
    "\\ud800".encode()
    surrogate = "encoded"
except UnicodeEncodeError:
    surrogate = "UnicodeEncodeError"
print(json.dumps({
    "python": sys.version.split()[0],
    "attr": hasattr(hashlib, "keccak_384"),
    "rows": rows,
    "lengths": lengths,
    "million": dig(b"a" * 1000000),
    "all256": dig(bytes(range(256))),
    "nul": dig(b"\\x00"),
    "ff": dig(b"\\xff"),
    "block": dig(b"a" * 160),
    "surrogate": surrogate,
    "replacement": dig(bytes.fromhex("efbfbd")),
}))
`);
  const oracle = JSON.parse(raw.toString("utf8")) as Keccak384Oracle;
  assert.equal(oracle.python, "3.14.4");
  assert.equal(oracle.attr, false);
  assert.equal(oracle.surrogate, "UnicodeEncodeError");
  assert.equal(oracle.million, KECCAK384.million);
  const encoder = new TextEncoder();

  for (const row of oracle.rows) {
    const text = KECCAK384_TEXT[row.name];
    assert.equal(text !== undefined, true, row.name);
    const bytes = encoder.encode(text);
    assert.equal(hashText("keccak-384", text), row.keccak384, row.name);
    assert.equal(hashBytes("keccak-384", bytes), row.keccak384, row.name);
    assert.match(row.keccak384, /^[0-9a-f]{96}$/, row.name);
    assert.notEqual(row.keccak384, row.sha3, row.name);
    const published = KECCAK384[row.name];
    if (published) assert.equal(row.keccak384, published, row.name);
  }
  assert.notEqual(oracle.rows.find((row) => row.name === "abc")?.keccak384, FIPS202_SHA3_384.abc);

  for (const row of oracle.lengths) {
    assert.equal(hashBytes("keccak-384", new Uint8Array(row.n).fill(0x61)), row.keccak384, String(row.n));
  }
  const million = new Uint8Array(1_000_000).fill(0x61);
  assert.equal(hashBytes("keccak-384", million), oracle.million);
  const streamed = new Hasher("keccak-384");
  streamed.update(million.subarray(0, 500_000));
  streamed.update(million.subarray(500_000));
  assert.equal(streamed.finalize(), oracle.million);

  assert.equal(hashBytes("keccak-384", Uint8Array.from({ length: 256 }, (_byte, index) => index)), oracle.all256);
  assert.equal(hashBytes("keccak-384", Uint8Array.of(0x00)), oracle.nul);
  assert.equal(hashBytes("keccak-384", Uint8Array.of(0xff)), oracle.ff);

  const across = new Uint8Array(160).fill(0x61);
  const acrossBlock = new Hasher("keccak-384");
  acrossBlock.update(across.subarray(0, 104));
  acrossBlock.update(across.subarray(104));
  assert.equal(acrossBlock.finalize(), oracle.block);

  const fox = encoder.encode(KECCAK384_TEXT.fox);
  const parts = new Hasher("keccak-384");
  parts.update(fox.subarray(0, 10));
  parts.update(fox.subarray(10, 25));
  parts.update(fox.subarray(25));
  assert.equal(parts.finalize(), oracle.rows.find((row) => row.name === "fox")?.keccak384);

  const replacement = encoder.encode("\uD800");
  assert.equal(Buffer.from(replacement).toString("hex"), "efbfbd");
  assert.equal(hashBytes("keccak-384", replacement), oracle.replacement);
  const blobBytes = new Uint8Array(await new Blob(["\uD800"]).arrayBuffer());
  assert.equal(Buffer.from(blobBytes).toString("hex"), "efbfbd");
  assert.equal(hashBytes("keccak-384", blobBytes), oracle.replacement);
}));

interface Keccak512Row {
  name: string;
  keccak512: string;
  sha3: string;
}

interface Keccak512Oracle {
  python: string;
  attr: boolean;
  rows: Keccak512Row[];
  lengths: Array<{ n: number; keccak512: string }>;
  million: string;
  all256: string;
  nul: string;
  ff: string;
  block: string;
  surrogate: string;
  replacement: string;
}

/** Published Keccak-512, the pre-FIPS padding. The empty string sits beside the non-empty ones. */
const KECCAK512: Record<string, string> = {
  empty: "0eab42de4c3ceb9235fc91acffe746b29c29a8c366b7c60e4e67c466f36a4304c00fa9caf9d87976ba469bcbe06713b435f091ef2769fb160cdab33d3670680e",
  abc: "18587dc2ea106b9a1563e32b3312421ca164c7f1f07bc922a9c83d77cea3a1e5d0c69910739025372dc14ac9642629379540c17e2a65b19d77aa511a9d00bb96",
  fox: "d135bb84d0439dbac432247ee573a23ea7d3c9deb2a968eb31d47c4fb45f1ef4422d6c531b5b9bd6f449ebcc449ea94d0a8f05f62130fda612da53c79659f609",
  million: "5cf53f2e556be5a624425ede23d0e8b2c7814b4ba0e4e09cbbf3c2fac7056f61e048fc341262875ebc58a5183fea651447124370c1ebf4d6c89bc9a7731063bb",
};

const KECCAK512_TEXT: Record<string, string> = {
  empty: "",
  abc: "abc",
  ABC: "ABC",
  fox: "The quick brown fox jumps over the lazy dog",
  space: " ",
  cyr: "ёжик",
  emoji: "🔑",
  nl: "a\nb",
};

/** Hash-page Keccak-512 versus hashlib.new. The rate is 72 bytes and the padding is not SHA-3. */
test("hash page Keccak-512 matches Python hashlib on a non-empty input", (t) => afterWasm(async () => {
  const hash = await loadDomain("hash", "hash.js");
  if (!hash) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const hashBytes = hash.mod.hash_bytes as (algorithm: string, bytes: Uint8Array) => string;
  const hashText = hash.mod.hash_text_utf8 as (algorithm: string, text: string) => string;
  const Hasher = hash.mod.Hasher as new (algorithm: string) => {
    update(chunk: Uint8Array): void;
    finalize(): string;
  };
  const raw = pythonBytes(`
import hashlib, json, sys

def dig(data):
    return hashlib.new("keccak-512", data).hexdigest()

texts = [
    ("empty", ""),
    ("abc", "abc"),
    ("ABC", "ABC"),
    ("fox", "The quick brown fox jumps over the lazy dog"),
    ("space", " "),
    ("cyr", "ёжик"),
    ("emoji", "🔑"),
    ("nl", "a\\nb"),
]
rows = [{"name": name, "keccak512": dig(text.encode()), "sha3": hashlib.sha3_512(text.encode()).hexdigest()} for name, text in texts]
lengths = [{"n": n, "keccak512": dig(b"a" * n)} for n in (1, 71, 72, 73, 144)]
try:
    "\\ud800".encode()
    surrogate = "encoded"
except UnicodeEncodeError:
    surrogate = "UnicodeEncodeError"
print(json.dumps({
    "python": sys.version.split()[0],
    "attr": hasattr(hashlib, "keccak_512"),
    "rows": rows,
    "lengths": lengths,
    "million": dig(b"a" * 1000000),
    "all256": dig(bytes(range(256))),
    "nul": dig(b"\\x00"),
    "ff": dig(b"\\xff"),
    "block": dig(b"a" * 100),
    "surrogate": surrogate,
    "replacement": dig(bytes.fromhex("efbfbd")),
}))
`);
  const oracle = JSON.parse(raw.toString("utf8")) as Keccak512Oracle;
  assert.equal(oracle.python, "3.14.4");
  assert.equal(oracle.attr, false);
  assert.equal(oracle.surrogate, "UnicodeEncodeError");
  assert.equal(oracle.million, KECCAK512.million);
  const encoder = new TextEncoder();

  for (const row of oracle.rows) {
    const text = KECCAK512_TEXT[row.name];
    assert.equal(text !== undefined, true, row.name);
    const bytes = encoder.encode(text);
    assert.equal(hashText("keccak-512", text), row.keccak512, row.name);
    assert.equal(hashBytes("keccak-512", bytes), row.keccak512, row.name);
    assert.match(row.keccak512, /^[0-9a-f]{128}$/, row.name);
    assert.notEqual(row.keccak512, row.sha3, row.name);
    const published = KECCAK512[row.name];
    if (published) assert.equal(row.keccak512, published, row.name);
  }
  assert.notEqual(oracle.rows.find((row) => row.name === "abc")?.keccak512, FIPS202_SHA3_512.abc);

  for (const row of oracle.lengths) {
    assert.equal(hashBytes("keccak-512", new Uint8Array(row.n).fill(0x61)), row.keccak512, String(row.n));
  }
  const million = new Uint8Array(1_000_000).fill(0x61);
  assert.equal(hashBytes("keccak-512", million), oracle.million);
  const streamed = new Hasher("keccak-512");
  streamed.update(million.subarray(0, 500_000));
  streamed.update(million.subarray(500_000));
  assert.equal(streamed.finalize(), oracle.million);

  assert.equal(hashBytes("keccak-512", Uint8Array.from({ length: 256 }, (_byte, index) => index)), oracle.all256);
  assert.equal(hashBytes("keccak-512", Uint8Array.of(0x00)), oracle.nul);
  assert.equal(hashBytes("keccak-512", Uint8Array.of(0xff)), oracle.ff);

  const across = new Uint8Array(100).fill(0x61);
  const acrossBlock = new Hasher("keccak-512");
  acrossBlock.update(across.subarray(0, 72));
  acrossBlock.update(across.subarray(72));
  assert.equal(acrossBlock.finalize(), oracle.block);

  const fox = encoder.encode(KECCAK512_TEXT.fox);
  const parts = new Hasher("keccak-512");
  parts.update(fox.subarray(0, 10));
  parts.update(fox.subarray(10, 25));
  parts.update(fox.subarray(25));
  assert.equal(parts.finalize(), oracle.rows.find((row) => row.name === "fox")?.keccak512);

  const replacement = encoder.encode("\uD800");
  assert.equal(Buffer.from(replacement).toString("hex"), "efbfbd");
  assert.equal(hashBytes("keccak-512", replacement), oracle.replacement);
  const blobBytes = new Uint8Array(await new Blob(["\uD800"]).arrayBuffer());
  assert.equal(Buffer.from(blobBytes).toString("hex"), "efbfbd");
  assert.equal(hashBytes("keccak-512", blobBytes), oracle.replacement);
}));

interface Shake128Row {
  name: string;
  shake128: string;
  longer: string;
}

interface Shake128Oracle {
  python: string;
  attr: boolean;
  rows: Shake128Row[];
  lengths: Array<{ n: number; shake128: string }>;
  million: string;
  all256: string;
  nul: string;
  ff: string;
  block: string;
  surrogate: string;
  replacement: string;
}

/** FIPS 202 SHAKE128, the first 32 bytes. The empty string sits beside the non-empty ones. */
const FIPS202_SHAKE128: Record<string, string> = {
  empty: "7f9c2ba4e88f827d616045507605853ed73b8093f6efbc88eb1a6eacfa66ef26",
  abc: "5881092dd818bf5cf8a3ddb793fbcba74097d5c526a6d35f97b83351940f2cc8",
  fox: "f4202e3c5852f9182a0430fd8144f0a74b95e7417ecae17db0f8cfeed0e3e66e",
  million: "9d222c79c4ff9d092cf6ca86143aa411e369973808ef97093255826c5572ef58",
};

const SHAKE128_TEXT: Record<string, string> = {
  empty: "",
  abc: "abc",
  ABC: "ABC",
  fox: "The quick brown fox jumps over the lazy dog",
  space: " ",
  cyr: "ёжик",
  emoji: "🔑",
  nl: "a\nb",
};

/** Hash-page SHAKE128-256 versus hashlib.shake_128. The rate is 168 bytes and the read is 32 bytes. */
test("hash page SHAKE128 matches Python hashlib on a non-empty input", (t) => afterWasm(async () => {
  const hash = await loadDomain("hash", "hash.js");
  if (!hash) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const hashBytes = hash.mod.hash_bytes as (algorithm: string, bytes: Uint8Array) => string;
  const hashText = hash.mod.hash_text_utf8 as (algorithm: string, text: string) => string;
  const Hasher = hash.mod.Hasher as new (algorithm: string) => {
    update(chunk: Uint8Array): void;
    finalize(): string;
  };
  const raw = pythonBytes(`
import hashlib, json, sys

def dig(data):
    return hashlib.shake_128(data).hexdigest(32)

texts = [
    ("empty", ""),
    ("abc", "abc"),
    ("ABC", "ABC"),
    ("fox", "The quick brown fox jumps over the lazy dog"),
    ("space", " "),
    ("cyr", "ёжик"),
    ("emoji", "🔑"),
    ("nl", "a\\nb"),
]
rows = [{"name": name, "shake128": dig(text.encode()), "longer": hashlib.shake_128(text.encode()).hexdigest(64)} for name, text in texts]
lengths = [{"n": n, "shake128": dig(b"a" * n)} for n in (1, 167, 168, 169, 336)]
try:
    "\\ud800".encode()
    surrogate = "encoded"
except UnicodeEncodeError:
    surrogate = "UnicodeEncodeError"
print(json.dumps({
    "python": sys.version.split()[0],
    "attr": hasattr(hashlib, "shake_128"),
    "rows": rows,
    "lengths": lengths,
    "million": dig(b"a" * 1000000),
    "all256": dig(bytes(range(256))),
    "nul": dig(b"\\x00"),
    "ff": dig(b"\\xff"),
    "block": dig(b"a" * 200),
    "surrogate": surrogate,
    "replacement": dig(bytes.fromhex("efbfbd")),
}))
`);
  const oracle = JSON.parse(raw.toString("utf8")) as Shake128Oracle;
  assert.equal(oracle.python, "3.14.4");
  assert.equal(oracle.attr, true);
  assert.equal(oracle.surrogate, "UnicodeEncodeError");
  assert.equal(oracle.million, FIPS202_SHAKE128.million);
  const encoder = new TextEncoder();

  for (const row of oracle.rows) {
    const text = SHAKE128_TEXT[row.name];
    assert.equal(text !== undefined, true, row.name);
    const bytes = encoder.encode(text);
    assert.equal(hashText("shake128", text), row.shake128, row.name);
    assert.equal(hashBytes("shake128", bytes), row.shake128, row.name);
    assert.match(row.shake128, /^[0-9a-f]{64}$/, row.name);
    assert.match(row.longer, /^[0-9a-f]{128}$/, row.name);
    assert.equal(row.longer.startsWith(row.shake128), true, row.name);
    assert.notEqual(row.shake128, row.longer, row.name);
    const published = FIPS202_SHAKE128[row.name];
    if (published) assert.equal(row.shake128, published, row.name);
  }

  for (const row of oracle.lengths) {
    assert.equal(hashBytes("shake128", new Uint8Array(row.n).fill(0x61)), row.shake128, String(row.n));
  }
  const million = new Uint8Array(1_000_000).fill(0x61);
  assert.equal(hashBytes("shake128", million), oracle.million);
  const streamed = new Hasher("shake128");
  streamed.update(million.subarray(0, 500_000));
  streamed.update(million.subarray(500_000));
  assert.equal(streamed.finalize(), oracle.million);

  assert.equal(hashBytes("shake128", Uint8Array.from({ length: 256 }, (_byte, index) => index)), oracle.all256);
  assert.equal(hashBytes("shake128", Uint8Array.of(0x00)), oracle.nul);
  assert.equal(hashBytes("shake128", Uint8Array.of(0xff)), oracle.ff);

  const across = new Uint8Array(200).fill(0x61);
  const acrossBlock = new Hasher("shake128");
  acrossBlock.update(across.subarray(0, 168));
  acrossBlock.update(across.subarray(168));
  assert.equal(acrossBlock.finalize(), oracle.block);

  const fox = encoder.encode(SHAKE128_TEXT.fox);
  const parts = new Hasher("shake128");
  parts.update(fox.subarray(0, 10));
  parts.update(fox.subarray(10, 25));
  parts.update(fox.subarray(25));
  assert.equal(parts.finalize(), oracle.rows.find((row) => row.name === "fox")?.shake128);

  const replacement = encoder.encode("\uD800");
  assert.equal(Buffer.from(replacement).toString("hex"), "efbfbd");
  assert.equal(hashBytes("shake128", replacement), oracle.replacement);
  const blobBytes = new Uint8Array(await new Blob(["\uD800"]).arrayBuffer());
  assert.equal(Buffer.from(blobBytes).toString("hex"), "efbfbd");
  assert.equal(hashBytes("shake128", blobBytes), oracle.replacement);
}));

interface Shake256Row {
  name: string;
  shake256: string;
  longer: string;
  shake128: string;
}

interface Shake256Oracle {
  python: string;
  attr: boolean;
  rows: Shake256Row[];
  lengths: Array<{ n: number; shake256: string }>;
  million: string;
  all256: string;
  nul: string;
  ff: string;
  block: string;
  surrogate: string;
  replacement: string;
}

/** FIPS 202 SHAKE256, the first 32 bytes. The empty string sits beside the non-empty ones. */
const FIPS202_SHAKE256: Record<string, string> = {
  empty: "46b9dd2b0ba88d13233b3feb743eeb243fcd52ea62b81b82b50c27646ed5762f",
  abc: "483366601360a8771c6863080cc4114d8db44530f8f1e1ee4f94ea37e78b5739",
  fox: "2f671343d9b2e1604dc9dcf0753e5fe15c7c64a0d283cbbf722d411a0e36f6ca",
  million: "3578a7a4ca9137569cdf76ed617d31bb994fca9c1bbf8b184013de8234dfd13a",
};

const SHAKE256_TEXT: Record<string, string> = {
  empty: "",
  abc: "abc",
  ABC: "ABC",
  fox: "The quick brown fox jumps over the lazy dog",
  space: " ",
  cyr: "ёжик",
  emoji: "🔑",
  nl: "a\nb",
};

/** Hash-page SHAKE256-256 versus hashlib.shake_256. The rate is 136 bytes and the read is 32 bytes. */
test("hash page SHAKE256 matches Python hashlib on a non-empty input", (t) => afterWasm(async () => {
  const hash = await loadDomain("hash", "hash.js");
  if (!hash) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const hashBytes = hash.mod.hash_bytes as (algorithm: string, bytes: Uint8Array) => string;
  const hashText = hash.mod.hash_text_utf8 as (algorithm: string, text: string) => string;
  const Hasher = hash.mod.Hasher as new (algorithm: string) => {
    update(chunk: Uint8Array): void;
    finalize(): string;
  };
  const raw = pythonBytes(`
import hashlib, json, sys

def dig(data):
    return hashlib.shake_256(data).hexdigest(32)

texts = [
    ("empty", ""),
    ("abc", "abc"),
    ("ABC", "ABC"),
    ("fox", "The quick brown fox jumps over the lazy dog"),
    ("space", " "),
    ("cyr", "ёжик"),
    ("emoji", "🔑"),
    ("nl", "a\\nb"),
]
rows = [{
    "name": name,
    "shake256": dig(text.encode()),
    "longer": hashlib.shake_256(text.encode()).hexdigest(64),
    "shake128": hashlib.shake_128(text.encode()).hexdigest(32),
} for name, text in texts]
lengths = [{"n": n, "shake256": dig(b"a" * n)} for n in (1, 135, 136, 137, 272)]
try:
    "\\ud800".encode()
    surrogate = "encoded"
except UnicodeEncodeError:
    surrogate = "UnicodeEncodeError"
print(json.dumps({
    "python": sys.version.split()[0],
    "attr": hasattr(hashlib, "shake_256"),
    "rows": rows,
    "lengths": lengths,
    "million": dig(b"a" * 1000000),
    "all256": dig(bytes(range(256))),
    "nul": dig(b"\\x00"),
    "ff": dig(b"\\xff"),
    "block": dig(b"a" * 160),
    "surrogate": surrogate,
    "replacement": dig(bytes.fromhex("efbfbd")),
}))
`);
  const oracle = JSON.parse(raw.toString("utf8")) as Shake256Oracle;
  assert.equal(oracle.python, "3.14.4");
  assert.equal(oracle.attr, true);
  assert.equal(oracle.surrogate, "UnicodeEncodeError");
  assert.equal(oracle.million, FIPS202_SHAKE256.million);
  const encoder = new TextEncoder();

  for (const row of oracle.rows) {
    const text = SHAKE256_TEXT[row.name];
    assert.equal(text !== undefined, true, row.name);
    const bytes = encoder.encode(text);
    assert.equal(hashText("shake256", text), row.shake256, row.name);
    assert.equal(hashBytes("shake256", bytes), row.shake256, row.name);
    assert.match(row.shake256, /^[0-9a-f]{64}$/, row.name);
    assert.match(row.longer, /^[0-9a-f]{128}$/, row.name);
    assert.equal(row.longer.startsWith(row.shake256), true, row.name);
    assert.notEqual(row.shake256, row.longer, row.name);
    assert.notEqual(row.shake256, row.shake128, row.name);
    const published = FIPS202_SHAKE256[row.name];
    if (published) assert.equal(row.shake256, published, row.name);
  }
  assert.notEqual(oracle.rows.find((row) => row.name === "abc")?.shake256, FIPS202_SHAKE128.abc);

  for (const row of oracle.lengths) {
    assert.equal(hashBytes("shake256", new Uint8Array(row.n).fill(0x61)), row.shake256, String(row.n));
  }
  const million = new Uint8Array(1_000_000).fill(0x61);
  assert.equal(hashBytes("shake256", million), oracle.million);
  const streamed = new Hasher("shake256");
  streamed.update(million.subarray(0, 500_000));
  streamed.update(million.subarray(500_000));
  assert.equal(streamed.finalize(), oracle.million);

  assert.equal(hashBytes("shake256", Uint8Array.from({ length: 256 }, (_byte, index) => index)), oracle.all256);
  assert.equal(hashBytes("shake256", Uint8Array.of(0x00)), oracle.nul);
  assert.equal(hashBytes("shake256", Uint8Array.of(0xff)), oracle.ff);

  const across = new Uint8Array(160).fill(0x61);
  const acrossBlock = new Hasher("shake256");
  acrossBlock.update(across.subarray(0, 136));
  acrossBlock.update(across.subarray(136));
  assert.equal(acrossBlock.finalize(), oracle.block);

  const fox = encoder.encode(SHAKE256_TEXT.fox);
  const parts = new Hasher("shake256");
  parts.update(fox.subarray(0, 10));
  parts.update(fox.subarray(10, 25));
  parts.update(fox.subarray(25));
  assert.equal(parts.finalize(), oracle.rows.find((row) => row.name === "fox")?.shake256);

  const replacement = encoder.encode("\uD800");
  assert.equal(Buffer.from(replacement).toString("hex"), "efbfbd");
  assert.equal(hashBytes("shake256", replacement), oracle.replacement);
  const blobBytes = new Uint8Array(await new Blob(["\uD800"]).arrayBuffer());
  assert.equal(Buffer.from(blobBytes).toString("hex"), "efbfbd");
  assert.equal(hashBytes("shake256", blobBytes), oracle.replacement);
}));

interface StdlibBlake3Report {
  python: string;
  attr: boolean;
  rows: Array<{ name: string; error: string | null }>;
  blake2b: boolean;
  blake2s: boolean;
}

/** Python hashlib has no BLAKE3 name. BLAKE2 is a different hash and is not called. */
test("Python hashlib has no BLAKE3 hash", () => {
  const raw = pythonBytes(`
import hashlib, json, sys
names = ["blake3", "blake-3", "blake3-256", "blake3_256", "BLAKE3"]
rows = []
for name in names:
    error = None
    try:
        hashlib.new(name)
    except ValueError as caught:
        error = str(caught)
    rows.append({"name": name, "error": error})
print(json.dumps({
    "python": sys.version.split()[0],
    "attr": hasattr(hashlib, "blake3"),
    "rows": rows,
    "blake2b": hasattr(hashlib, "blake2b"),
    "blake2s": hasattr(hashlib, "blake2s"),
}))
`);
  const report = JSON.parse(raw.toString("utf8")) as StdlibBlake3Report;
  assert.equal(report.python, "3.14.4");
  assert.equal(report.attr, false);
  assert.equal(report.blake2b, true);
  assert.equal(report.blake2s, true);
  assert.deepEqual(report.rows.map((row) => row.name), [
    "blake3", "blake-3", "blake3-256", "blake3_256", "BLAKE3",
  ]);
  for (const row of report.rows) {
    assert.equal(row.error, `unsupported hash type ${row.name}`, row.name);
  }
});

interface Blake2bRow {
  name: string;
  blake2b: string;
  blake2s: string;
}

interface Blake2bOracle {
  python: string;
  digestSize: number;
  blockSize: number;
  rows: Blake2bRow[];
  lengths: Array<{ n: number; blake2b: string }>;
  million: string;
  all256: string;
  nul: string;
  ff: string;
  block: string;
  surrogate: string;
  replacement: string;
}

/** RFC 7693 BLAKE2b-512, unkeyed. The empty string sits beside the non-empty ones. */
const RFC7693_BLAKE2B: Record<string, string> = {
  empty: "786a02f742015903c6c6fd852552d272912f4740e15847618a86e217f71f5419d25e1031afee585313896444934eb04b903a685b1448b755d56f701afe9be2ce",
  abc: "ba80a53f981c4d0d6a2797b69f12f6e94c212f14685ac4b74b12bb6fdbffa2d17d87c5392aab792dc252d5de4533cc9518d38aa8dbf1925ab92386edd4009923",
  fox: "a8add4bdddfd93e4877d2746e62817b116364a1fa7bc148d95090bc7333b3673f82401cf7aa2e4cb1ecd90296e3f14cb5413f8ed77be73045b13914cdcd6a918",
  million: "98fb3efb7206fd19ebf69b6f312cf7b64e3b94dbe1a17107913975a793f177e1d077609d7fba363cbba00d05f7aa4e4fa8715d6428104c0a75643b0ff3fd3eaf",
};

const BLAKE2B_TEXT: Record<string, string> = {
  empty: "",
  abc: "abc",
  ABC: "ABC",
  fox: "The quick brown fox jumps over the lazy dog",
  space: " ",
  cyr: "ёжик",
  emoji: "🔑",
  nl: "a\nb",
};

/** Hash-page BLAKE2b-512 versus hashlib.blake2b. Unkeyed, 64-byte digest, 128-byte block. */
test("hash page BLAKE2b matches Python hashlib on a non-empty input", (t) => afterWasm(async () => {
  const hash = await loadDomain("hash", "hash.js");
  if (!hash) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const hashBytes = hash.mod.hash_bytes as (algorithm: string, bytes: Uint8Array) => string;
  const hashText = hash.mod.hash_text_utf8 as (algorithm: string, text: string) => string;
  const Hasher = hash.mod.Hasher as new (algorithm: string) => {
    update(chunk: Uint8Array): void;
    finalize(): string;
  };
  const raw = pythonBytes(`
import hashlib, json, sys

def dig(data):
    return hashlib.blake2b(data).hexdigest()

texts = [
    ("empty", ""),
    ("abc", "abc"),
    ("ABC", "ABC"),
    ("fox", "The quick brown fox jumps over the lazy dog"),
    ("space", " "),
    ("cyr", "ёжик"),
    ("emoji", "🔑"),
    ("nl", "a\\nb"),
]
rows = [{"name": name, "blake2b": dig(text.encode()), "blake2s": hashlib.blake2s(text.encode()).hexdigest()} for name, text in texts]
lengths = [{"n": n, "blake2b": dig(b"a" * n)} for n in (1, 127, 128, 129, 256)]
try:
    "\\ud800".encode()
    surrogate = "encoded"
except UnicodeEncodeError:
    surrogate = "UnicodeEncodeError"
fresh = hashlib.blake2b()
print(json.dumps({
    "python": sys.version.split()[0],
    "digestSize": fresh.digest_size,
    "blockSize": fresh.block_size,
    "rows": rows,
    "lengths": lengths,
    "million": dig(b"a" * 1000000),
    "all256": dig(bytes(range(256))),
    "nul": dig(b"\\x00"),
    "ff": dig(b"\\xff"),
    "block": dig(b"a" * 160),
    "surrogate": surrogate,
    "replacement": dig(bytes.fromhex("efbfbd")),
}))
`);
  const oracle = JSON.parse(raw.toString("utf8")) as Blake2bOracle;
  assert.equal(oracle.python, "3.14.4");
  assert.equal(oracle.digestSize, 64);
  assert.equal(oracle.blockSize, 128);
  assert.equal(oracle.surrogate, "UnicodeEncodeError");
  assert.equal(oracle.million, RFC7693_BLAKE2B.million);
  const encoder = new TextEncoder();

  for (const row of oracle.rows) {
    const text = BLAKE2B_TEXT[row.name];
    assert.equal(text !== undefined, true, row.name);
    const bytes = encoder.encode(text);
    assert.equal(hashText("blake2b", text), row.blake2b, row.name);
    assert.equal(hashBytes("blake2b", bytes), row.blake2b, row.name);
    assert.match(row.blake2b, /^[0-9a-f]{128}$/, row.name);
    assert.notEqual(row.blake2b, row.blake2s, row.name);
    const published = RFC7693_BLAKE2B[row.name];
    if (published) assert.equal(row.blake2b, published, row.name);
  }

  for (const row of oracle.lengths) {
    assert.equal(hashBytes("blake2b", new Uint8Array(row.n).fill(0x61)), row.blake2b, String(row.n));
  }
  const million = new Uint8Array(1_000_000).fill(0x61);
  assert.equal(hashBytes("blake2b", million), oracle.million);
  const streamed = new Hasher("blake2b");
  streamed.update(million.subarray(0, 500_000));
  streamed.update(million.subarray(500_000));
  assert.equal(streamed.finalize(), oracle.million);

  assert.equal(hashBytes("blake2b", Uint8Array.from({ length: 256 }, (_byte, index) => index)), oracle.all256);
  assert.equal(hashBytes("blake2b", Uint8Array.of(0x00)), oracle.nul);
  assert.equal(hashBytes("blake2b", Uint8Array.of(0xff)), oracle.ff);

  const across = new Uint8Array(160).fill(0x61);
  const acrossBlock = new Hasher("blake2b");
  acrossBlock.update(across.subarray(0, 128));
  acrossBlock.update(across.subarray(128));
  assert.equal(acrossBlock.finalize(), oracle.block);

  const fox = encoder.encode(BLAKE2B_TEXT.fox);
  const parts = new Hasher("blake2b");
  parts.update(fox.subarray(0, 10));
  parts.update(fox.subarray(10, 25));
  parts.update(fox.subarray(25));
  assert.equal(parts.finalize(), oracle.rows.find((row) => row.name === "fox")?.blake2b);

  const replacement = encoder.encode("\uD800");
  assert.equal(Buffer.from(replacement).toString("hex"), "efbfbd");
  assert.equal(hashBytes("blake2b", replacement), oracle.replacement);
  const blobBytes = new Uint8Array(await new Blob(["\uD800"]).arrayBuffer());
  assert.equal(Buffer.from(blobBytes).toString("hex"), "efbfbd");
  assert.equal(hashBytes("blake2b", blobBytes), oracle.replacement);
}));

interface Blake2sRow {
  name: string;
  blake2s: string;
  blake2b: string;
}

interface Blake2sOracle {
  python: string;
  digestSize: number;
  blockSize: number;
  rows: Blake2sRow[];
  lengths: Array<{ n: number; blake2s: string }>;
  million: string;
  all256: string;
  nul: string;
  ff: string;
  block: string;
  surrogate: string;
  replacement: string;
}

/** RFC 7693 BLAKE2s-256, unkeyed. The empty string sits beside the non-empty ones. */
const RFC7693_BLAKE2S: Record<string, string> = {
  empty: "69217a3079908094e11121d042354a7c1f55b6482ca1a51e1b250dfd1ed0eef9",
  abc: "508c5e8c327c14e2e1a72ba34eeb452f37458b209ed63a294d999b4c86675982",
  fox: "606beeec743ccbeff6cbcdf5d5302aa855c256c29b88c8ed331ea1a6bf3c8812",
  million: "bec0c0e6cde5b67acb73b81f79a67a4079ae1c60dac9d2661af18e9f8b50dfa5",
};

const BLAKE2S_TEXT: Record<string, string> = {
  empty: "",
  abc: "abc",
  ABC: "ABC",
  fox: "The quick brown fox jumps over the lazy dog",
  space: " ",
  cyr: "ёжик",
  emoji: "🔑",
  nl: "a\nb",
};

/** Hash-page BLAKE2s-256 versus hashlib.blake2s. Unkeyed, 32-byte digest, 64-byte block. */
test("hash page BLAKE2s matches Python hashlib on a non-empty input", (t) => afterWasm(async () => {
  const hash = await loadDomain("hash", "hash.js");
  if (!hash) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const hashBytes = hash.mod.hash_bytes as (algorithm: string, bytes: Uint8Array) => string;
  const hashText = hash.mod.hash_text_utf8 as (algorithm: string, text: string) => string;
  const Hasher = hash.mod.Hasher as new (algorithm: string) => {
    update(chunk: Uint8Array): void;
    finalize(): string;
  };
  const raw = pythonBytes(`
import hashlib, json, sys

def dig(data):
    return hashlib.blake2s(data).hexdigest()

texts = [
    ("empty", ""),
    ("abc", "abc"),
    ("ABC", "ABC"),
    ("fox", "The quick brown fox jumps over the lazy dog"),
    ("space", " "),
    ("cyr", "ёжик"),
    ("emoji", "🔑"),
    ("nl", "a\\nb"),
]
rows = [{"name": name, "blake2s": dig(text.encode()), "blake2b": hashlib.blake2b(text.encode()).hexdigest()} for name, text in texts]
lengths = [{"n": n, "blake2s": dig(b"a" * n)} for n in (1, 63, 64, 65, 128)]
try:
    "\\ud800".encode()
    surrogate = "encoded"
except UnicodeEncodeError:
    surrogate = "UnicodeEncodeError"
fresh = hashlib.blake2s()
print(json.dumps({
    "python": sys.version.split()[0],
    "digestSize": fresh.digest_size,
    "blockSize": fresh.block_size,
    "rows": rows,
    "lengths": lengths,
    "million": dig(b"a" * 1000000),
    "all256": dig(bytes(range(256))),
    "nul": dig(b"\\x00"),
    "ff": dig(b"\\xff"),
    "block": dig(b"a" * 80),
    "surrogate": surrogate,
    "replacement": dig(bytes.fromhex("efbfbd")),
}))
`);
  const oracle = JSON.parse(raw.toString("utf8")) as Blake2sOracle;
  assert.equal(oracle.python, "3.14.4");
  assert.equal(oracle.digestSize, 32);
  assert.equal(oracle.blockSize, 64);
  assert.equal(oracle.surrogate, "UnicodeEncodeError");
  assert.equal(oracle.million, RFC7693_BLAKE2S.million);
  const encoder = new TextEncoder();

  for (const row of oracle.rows) {
    const text = BLAKE2S_TEXT[row.name];
    assert.equal(text !== undefined, true, row.name);
    const bytes = encoder.encode(text);
    assert.equal(hashText("blake2s", text), row.blake2s, row.name);
    assert.equal(hashBytes("blake2s", bytes), row.blake2s, row.name);
    assert.match(row.blake2s, /^[0-9a-f]{64}$/, row.name);
    assert.notEqual(row.blake2s, row.blake2b, row.name);
    const published = RFC7693_BLAKE2S[row.name];
    if (published) assert.equal(row.blake2s, published, row.name);
  }

  for (const row of oracle.lengths) {
    assert.equal(hashBytes("blake2s", new Uint8Array(row.n).fill(0x61)), row.blake2s, String(row.n));
  }
  const million = new Uint8Array(1_000_000).fill(0x61);
  assert.equal(hashBytes("blake2s", million), oracle.million);
  const streamed = new Hasher("blake2s");
  streamed.update(million.subarray(0, 500_000));
  streamed.update(million.subarray(500_000));
  assert.equal(streamed.finalize(), oracle.million);

  assert.equal(hashBytes("blake2s", Uint8Array.from({ length: 256 }, (_byte, index) => index)), oracle.all256);
  assert.equal(hashBytes("blake2s", Uint8Array.of(0x00)), oracle.nul);
  assert.equal(hashBytes("blake2s", Uint8Array.of(0xff)), oracle.ff);

  const across = new Uint8Array(80).fill(0x61);
  const acrossBlock = new Hasher("blake2s");
  acrossBlock.update(across.subarray(0, 64));
  acrossBlock.update(across.subarray(64));
  assert.equal(acrossBlock.finalize(), oracle.block);

  const fox = encoder.encode(BLAKE2S_TEXT.fox);
  const parts = new Hasher("blake2s");
  parts.update(fox.subarray(0, 10));
  parts.update(fox.subarray(10, 25));
  parts.update(fox.subarray(25));
  assert.equal(parts.finalize(), oracle.rows.find((row) => row.name === "fox")?.blake2s);

  const replacement = encoder.encode("\uD800");
  assert.equal(Buffer.from(replacement).toString("hex"), "efbfbd");
  assert.equal(hashBytes("blake2s", replacement), oracle.replacement);
  const blobBytes = new Uint8Array(await new Blob(["\uD800"]).arrayBuffer());
  assert.equal(Buffer.from(blobBytes).toString("hex"), "efbfbd");
  assert.equal(hashBytes("blake2s", blobBytes), oracle.replacement);
}));

interface StdlibRipemd128Report {
  python: string;
  attr: boolean;
  rows: Array<{ name: string; error: string | null }>;
  ripemd160: string;
}

/** Python hashlib has no RIPEMD-128 name. RIPEMD-160 constructs and is not used to hash. */
test("Python hashlib has no RIPEMD-128 hash", () => {
  const raw = pythonBytes(`
import hashlib, json, sys
names = ["ripemd128", "ripemd-128", "ripemd_128", "RIPEMD128", "rmd128"]
rows = []
for name in names:
    error = None
    try:
        hashlib.new(name)
    except ValueError as caught:
        error = str(caught)
    rows.append({"name": name, "error": error})
ripe = "raised"
try:
    hashlib.new("ripemd160")
    ripe = "constructs"
except ValueError as caught:
    ripe = str(caught)
print(json.dumps({
    "python": sys.version.split()[0],
    "attr": hasattr(hashlib, "ripemd128"),
    "rows": rows,
    "ripemd160": ripe,
}))
`);
  const report = JSON.parse(raw.toString("utf8")) as StdlibRipemd128Report;
  assert.equal(report.python, "3.14.4");
  assert.equal(report.attr, false);
  assert.equal(report.ripemd160, "constructs");
  assert.deepEqual(report.rows.map((row) => row.name), [
    "ripemd128", "ripemd-128", "ripemd_128", "RIPEMD128", "rmd128",
  ]);
  for (const row of report.rows) {
    assert.equal(row.error, `unsupported hash type ${row.name}`, row.name);
  }
});

interface Ripemd160Row {
  name: string;
  ripemd160: string;
}

interface Ripemd160Oracle {
  python: string;
  attr: boolean;
  digestSize: number;
  blockSize: number;
  rows: Ripemd160Row[];
  lengths: Array<{ n: number; ripemd160: string }>;
  million: string;
  all256: string;
  nul: string;
  ff: string;
  block: string;
  surrogate: string;
  replacement: string;
}

/** RIPEMD-160 from Bosselaers' table. The empty string sits beside the non-empty ones. */
const RIPEMD160: Record<string, string> = {
  empty: "9c1185a5c5e9fc54612808977ee8f548b2258d31",
  abc: "8eb208f7e05d987a9b044a8e98c6b087f15a0bfc",
  fox: "37f332f68db77bd9d7edd4969571ad671cf9dd3b",
  million: "52783243c1697bdbe16d37f97f68f08325dc1528",
};

const RIPEMD160_TEXT: Record<string, string> = {
  empty: "",
  abc: "abc",
  ABC: "ABC",
  fox: "The quick brown fox jumps over the lazy dog",
  space: " ",
  cyr: "ёжик",
  emoji: "🔑",
  nl: "a\nb",
};

/** Hash-page RIPEMD-160 versus hashlib.new. The digest is 20 bytes and the block is 64. */
test("hash page RIPEMD-160 matches Python hashlib on a non-empty input", (t) => afterWasm(async () => {
  const hash = await loadDomain("hash", "hash.js");
  if (!hash) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const hashBytes = hash.mod.hash_bytes as (algorithm: string, bytes: Uint8Array) => string;
  const hashText = hash.mod.hash_text_utf8 as (algorithm: string, text: string) => string;
  const Hasher = hash.mod.Hasher as new (algorithm: string) => {
    update(chunk: Uint8Array): void;
    finalize(): string;
  };
  const raw = pythonBytes(`
import hashlib, json, sys

def dig(data):
    return hashlib.new("ripemd160", data).hexdigest()

texts = [
    ("empty", ""),
    ("abc", "abc"),
    ("ABC", "ABC"),
    ("fox", "The quick brown fox jumps over the lazy dog"),
    ("space", " "),
    ("cyr", "ёжик"),
    ("emoji", "🔑"),
    ("nl", "a\\nb"),
]
rows = [{"name": name, "ripemd160": dig(text.encode())} for name, text in texts]
lengths = [{"n": n, "ripemd160": dig(b"a" * n)} for n in (1, 55, 56, 63, 64, 65, 128)]
try:
    "\\ud800".encode()
    surrogate = "encoded"
except UnicodeEncodeError:
    surrogate = "UnicodeEncodeError"
fresh = hashlib.new("ripemd160")
print(json.dumps({
    "python": sys.version.split()[0],
    "attr": hasattr(hashlib, "ripemd160"),
    "digestSize": fresh.digest_size,
    "blockSize": fresh.block_size,
    "rows": rows,
    "lengths": lengths,
    "million": dig(b"a" * 1000000),
    "all256": dig(bytes(range(256))),
    "nul": dig(b"\\x00"),
    "ff": dig(b"\\xff"),
    "block": dig(b"a" * 80),
    "surrogate": surrogate,
    "replacement": dig(bytes.fromhex("efbfbd")),
}))
`);
  const oracle = JSON.parse(raw.toString("utf8")) as Ripemd160Oracle;
  assert.equal(oracle.python, "3.14.4");
  assert.equal(oracle.attr, false);
  assert.equal(oracle.digestSize, 20);
  assert.equal(oracle.blockSize, 64);
  assert.equal(oracle.surrogate, "UnicodeEncodeError");
  assert.equal(oracle.million, RIPEMD160.million);
  const encoder = new TextEncoder();

  for (const row of oracle.rows) {
    const text = RIPEMD160_TEXT[row.name];
    assert.equal(text !== undefined, true, row.name);
    const bytes = encoder.encode(text);
    assert.equal(hashText("ripemd160", text), row.ripemd160, row.name);
    assert.equal(hashBytes("ripemd160", bytes), row.ripemd160, row.name);
    assert.match(row.ripemd160, /^[0-9a-f]{40}$/, row.name);
    const published = RIPEMD160[row.name];
    if (published) assert.equal(row.ripemd160, published, row.name);
  }

  for (const row of oracle.lengths) {
    assert.equal(hashBytes("ripemd160", new Uint8Array(row.n).fill(0x61)), row.ripemd160, String(row.n));
  }
  const million = new Uint8Array(1_000_000).fill(0x61);
  assert.equal(hashBytes("ripemd160", million), oracle.million);
  const streamed = new Hasher("ripemd160");
  streamed.update(million.subarray(0, 500_000));
  streamed.update(million.subarray(500_000));
  assert.equal(streamed.finalize(), oracle.million);

  assert.equal(hashBytes("ripemd160", Uint8Array.from({ length: 256 }, (_byte, index) => index)), oracle.all256);
  assert.equal(hashBytes("ripemd160", Uint8Array.of(0x00)), oracle.nul);
  assert.equal(hashBytes("ripemd160", Uint8Array.of(0xff)), oracle.ff);

  const across = new Uint8Array(80).fill(0x61);
  const acrossBlock = new Hasher("ripemd160");
  acrossBlock.update(across.subarray(0, 64));
  acrossBlock.update(across.subarray(64));
  assert.equal(acrossBlock.finalize(), oracle.block);

  const fox = encoder.encode(RIPEMD160_TEXT.fox);
  const parts = new Hasher("ripemd160");
  parts.update(fox.subarray(0, 10));
  parts.update(fox.subarray(10, 25));
  parts.update(fox.subarray(25));
  assert.equal(parts.finalize(), oracle.rows.find((row) => row.name === "fox")?.ripemd160);

  const replacement = encoder.encode("\uD800");
  assert.equal(Buffer.from(replacement).toString("hex"), "efbfbd");
  assert.equal(hashBytes("ripemd160", replacement), oracle.replacement);
  const blobBytes = new Uint8Array(await new Blob(["\uD800"]).arrayBuffer());
  assert.equal(Buffer.from(blobBytes).toString("hex"), "efbfbd");
  assert.equal(hashBytes("ripemd160", blobBytes), oracle.replacement);
}));

interface StdlibRipemd256Report {
  python: string;
  attr: boolean;
  rows: Array<{ name: string; error: string | null }>;
  ripemd160: string;
}

/** Python hashlib has no RIPEMD-256 name. RIPEMD-160 constructs and is not used to hash. */
test("Python hashlib has no RIPEMD-256 hash", () => {
  const raw = pythonBytes(`
import hashlib, json, sys
names = ["ripemd256", "ripemd-256", "ripemd_256", "RIPEMD256", "rmd256"]
rows = []
for name in names:
    error = None
    try:
        hashlib.new(name)
    except ValueError as caught:
        error = str(caught)
    rows.append({"name": name, "error": error})
ripe = "raised"
try:
    hashlib.new("ripemd160")
    ripe = "constructs"
except ValueError as caught:
    ripe = str(caught)
print(json.dumps({
    "python": sys.version.split()[0],
    "attr": hasattr(hashlib, "ripemd256"),
    "rows": rows,
    "ripemd160": ripe,
}))
`);
  const report = JSON.parse(raw.toString("utf8")) as StdlibRipemd256Report;
  assert.equal(report.python, "3.14.4");
  assert.equal(report.attr, false);
  assert.equal(report.ripemd160, "constructs");
  assert.deepEqual(report.rows.map((row) => row.name), [
    "ripemd256", "ripemd-256", "ripemd_256", "RIPEMD256", "rmd256",
  ]);
  for (const row of report.rows) {
    assert.equal(row.error, `unsupported hash type ${row.name}`, row.name);
  }
});

interface StdlibRipemd320Report {
  python: string;
  attr: boolean;
  rows: Array<{ name: string; error: string | null }>;
  ripemd160: string;
}

/** Python hashlib has no RIPEMD-320 name. RIPEMD-160 constructs and is not used to hash. */
test("Python hashlib has no RIPEMD-320 hash", () => {
  const raw = pythonBytes(`
import hashlib, json, sys
names = ["ripemd320", "ripemd-320", "ripemd_320", "RIPEMD320", "rmd320"]
rows = []
for name in names:
    error = None
    try:
        hashlib.new(name)
    except ValueError as caught:
        error = str(caught)
    rows.append({"name": name, "error": error})
ripe = "raised"
try:
    hashlib.new("ripemd160")
    ripe = "constructs"
except ValueError as caught:
    ripe = str(caught)
print(json.dumps({
    "python": sys.version.split()[0],
    "attr": hasattr(hashlib, "ripemd320"),
    "rows": rows,
    "ripemd160": ripe,
}))
`);
  const report = JSON.parse(raw.toString("utf8")) as StdlibRipemd320Report;
  assert.equal(report.python, "3.14.4");
  assert.equal(report.attr, false);
  assert.equal(report.ripemd160, "constructs");
  assert.deepEqual(report.rows.map((row) => row.name), [
    "ripemd320", "ripemd-320", "ripemd_320", "RIPEMD320", "rmd320",
  ]);
  for (const row of report.rows) {
    assert.equal(row.error, `unsupported hash type ${row.name}`, row.name);
  }
});

interface StdlibXxh32Report {
  python: string;
  attr: boolean;
  rows: Array<{ name: string; error: string | null }>;
}

/** Python hashlib has no xxHash32 name. The page hasher is not called. */
test("Python hashlib has no xxHash32 hash", () => {
  const raw = pythonBytes(`
import hashlib, json, sys
names = ["xxh32", "xxhash32", "xxhash-32", "XXH32", "xxh_32"]
rows = []
for name in names:
    error = None
    try:
        hashlib.new(name)
    except ValueError as caught:
        error = str(caught)
    rows.append({"name": name, "error": error})
print(json.dumps({
    "python": sys.version.split()[0],
    "attr": hasattr(hashlib, "xxh32"),
    "rows": rows,
}))
`);
  const report = JSON.parse(raw.toString("utf8")) as StdlibXxh32Report;
  assert.equal(report.python, "3.14.4");
  assert.equal(report.attr, false);
  assert.deepEqual(report.rows.map((row) => row.name), [
    "xxh32", "xxhash32", "xxhash-32", "XXH32", "xxh_32",
  ]);
  for (const row of report.rows) {
    assert.equal(row.error, `unsupported hash type ${row.name}`, row.name);
  }
});

interface StdlibXxh64Report {
  python: string;
  attr: boolean;
  rows: Array<{ name: string; error: string | null }>;
}

/** Python hashlib has no xxHash64 name. The page hasher is not called. */
test("Python hashlib has no xxHash64 hash", () => {
  const raw = pythonBytes(`
import hashlib, json, sys
names = ["xxh64", "xxhash64", "xxhash-64", "XXH64", "xxh_64"]
rows = []
for name in names:
    error = None
    try:
        hashlib.new(name)
    except ValueError as caught:
        error = str(caught)
    rows.append({"name": name, "error": error})
print(json.dumps({
    "python": sys.version.split()[0],
    "attr": hasattr(hashlib, "xxh64"),
    "rows": rows,
}))
`);
  const report = JSON.parse(raw.toString("utf8")) as StdlibXxh64Report;
  assert.equal(report.python, "3.14.4");
  assert.equal(report.attr, false);
  assert.deepEqual(report.rows.map((row) => row.name), [
    "xxh64", "xxhash64", "xxhash-64", "XXH64", "xxh_64",
  ]);
  for (const row of report.rows) {
    assert.equal(row.error, `unsupported hash type ${row.name}`, row.name);
  }
});

interface StdlibXxh3Report {
  python: string;
  attr: boolean;
  rows: Array<{ name: string; error: string | null }>;
}

/** Python hashlib has no xxh3 name. The page hasher is not called. */
test("Python hashlib has no xxh3 hash", () => {
  const raw = pythonBytes(`
import hashlib, json, sys
names = ["xxh3", "xxh3-64", "xxhash", "XXH3", "xxh3_64"]
rows = []
for name in names:
    error = None
    try:
        hashlib.new(name)
    except ValueError as caught:
        error = str(caught)
    rows.append({"name": name, "error": error})
print(json.dumps({
    "python": sys.version.split()[0],
    "attr": hasattr(hashlib, "xxh3"),
    "rows": rows,
}))
`);
  const report = JSON.parse(raw.toString("utf8")) as StdlibXxh3Report;
  assert.equal(report.python, "3.14.4");
  assert.equal(report.attr, false);
  assert.deepEqual(report.rows.map((row) => row.name), [
    "xxh3", "xxh3-64", "xxhash", "XXH3", "xxh3_64",
  ]);
  for (const row of report.rows) {
    assert.equal(row.error, `unsupported hash type ${row.name}`, row.name);
  }
});

interface StdlibFxHashReport {
  python: string;
  attr: boolean;
  rows: Array<{ name: string; error: string | null }>;
}

/** Python hashlib has no FxHash name. The page hasher is not called. */
test("Python hashlib has no FxHash hash", () => {
  const raw = pythonBytes(`
import hashlib, json, sys
names = ["fxhash", "fxhash64", "fx-hash", "FXHASH", "rustc-hash"]
rows = []
for name in names:
    error = None
    try:
        hashlib.new(name)
    except ValueError as caught:
        error = str(caught)
    rows.append({"name": name, "error": error})
print(json.dumps({
    "python": sys.version.split()[0],
    "attr": hasattr(hashlib, "fxhash"),
    "rows": rows,
}))
`);
  const report = JSON.parse(raw.toString("utf8")) as StdlibFxHashReport;
  assert.equal(report.python, "3.14.4");
  assert.equal(report.attr, false);
  assert.deepEqual(report.rows.map((row) => row.name), [
    "fxhash", "fxhash64", "fx-hash", "FXHASH", "rustc-hash",
  ]);
  for (const row of report.rows) {
    assert.equal(row.error, `unsupported hash type ${row.name}`, row.name);
  }
});

interface StdlibFnvReport {
  python: string;
  attr: boolean;
  rows: Array<{ name: string; error: string | null }>;
}

/** Python hashlib has no FNV-1a name. The page hasher is not called. */
test("Python hashlib has no FNV-1a hash", () => {
  const raw = pythonBytes(`
import hashlib, json, sys
names = ["fnv", "fnv1a", "fnv1a64", "fnv-1a", "FNV"]
rows = []
for name in names:
    error = None
    try:
        hashlib.new(name)
    except ValueError as caught:
        error = str(caught)
    rows.append({"name": name, "error": error})
print(json.dumps({
    "python": sys.version.split()[0],
    "attr": hasattr(hashlib, "fnv"),
    "rows": rows,
}))
`);
  const report = JSON.parse(raw.toString("utf8")) as StdlibFnvReport;
  assert.equal(report.python, "3.14.4");
  assert.equal(report.attr, false);
  assert.deepEqual(report.rows.map((row) => row.name), [
    "fnv", "fnv1a", "fnv1a64", "fnv-1a", "FNV",
  ]);
  for (const row of report.rows) {
    assert.equal(row.error, `unsupported hash type ${row.name}`, row.name);
  }
});

interface StdlibSeaHashReport {
  python: string;
  attr: boolean;
  rows: Array<{ name: string; error: string | null }>;
}

/** Python hashlib has no SeaHash name. The page hasher is not called. */
test("Python hashlib has no SeaHash hash", () => {
  const raw = pythonBytes(`
import hashlib, json, sys
names = ["seahash", "seahash64", "sea-hash", "SEAHASH", "seahash-4"]
rows = []
for name in names:
    error = None
    try:
        hashlib.new(name)
    except ValueError as caught:
        error = str(caught)
    rows.append({"name": name, "error": error})
print(json.dumps({
    "python": sys.version.split()[0],
    "attr": hasattr(hashlib, "seahash"),
    "rows": rows,
}))
`);
  const report = JSON.parse(raw.toString("utf8")) as StdlibSeaHashReport;
  assert.equal(report.python, "3.14.4");
  assert.equal(report.attr, false);
  assert.deepEqual(report.rows.map((row) => row.name), [
    "seahash", "seahash64", "sea-hash", "SEAHASH", "seahash-4",
  ]);
  for (const row of report.rows) {
    assert.equal(row.error, `unsupported hash type ${row.name}`, row.name);
  }
});

interface Crc32Row {
  name: string;
  crc32: string;
  adler32: string;
}

interface Crc32Oracle {
  python: string;
  zlib: string;
  rows: Crc32Row[];
  lengths: Array<{ n: number; crc32: string }>;
  million: string;
  all256: string;
  nul: string;
  ff: string;
  block: string;
  surrogate: string;
  replacement: string;
}

/** ISO-HDLC CRC-32, the same bytes zlib prints. The empty string sits beside the check value. */
const ZLIB_CRC32: Record<string, string> = {
  empty: "00000000",
  digits: "cbf43926",
  abc: "352441c2",
  fox: "414fa339",
  million: "dc25bfbc",
};

const CRC32_TEXT: Record<string, string> = {
  empty: "",
  digits: "123456789",
  abc: "abc",
  ABC: "ABC",
  fox: "The quick brown fox jumps over the lazy dog",
  space: " ",
  cyr: "ёжик",
  emoji: "🔑",
  nl: "a\nb",
};

/** Hash-page CRC-32 versus zlib.crc32. Eight lowercase hex digits, not Adler-32. */
test("hash page CRC-32 matches Python zlib on a non-empty input", (t) => afterWasm(async () => {
  const hash = await loadDomain("hash", "hash.js");
  if (!hash) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const hashBytes = hash.mod.hash_bytes as (algorithm: string, bytes: Uint8Array) => string;
  const hashText = hash.mod.hash_text_utf8 as (algorithm: string, text: string) => string;
  const Hasher = hash.mod.Hasher as new (algorithm: string) => {
    update(chunk: Uint8Array): void;
    finalize(): string;
  };
  const raw = pythonBytes(`
import json, sys, zlib

def dig(data):
    return format(zlib.crc32(data) & 0xffffffff, "08x")

texts = [
    ("empty", ""),
    ("digits", "123456789"),
    ("abc", "abc"),
    ("ABC", "ABC"),
    ("fox", "The quick brown fox jumps over the lazy dog"),
    ("space", " "),
    ("cyr", "ёжик"),
    ("emoji", "🔑"),
    ("nl", "a\\nb"),
]
rows = [{"name": name, "crc32": dig(text.encode()), "adler32": format(zlib.adler32(text.encode()) & 0xffffffff, "08x")} for name, text in texts]
lengths = [{"n": n, "crc32": dig(b"a" * n)} for n in (1, 63, 64, 65, 128)]
try:
    "\\ud800".encode()
    surrogate = "encoded"
except UnicodeEncodeError:
    surrogate = "UnicodeEncodeError"
print(json.dumps({
    "python": sys.version.split()[0],
    "zlib": zlib.ZLIB_VERSION,
    "rows": rows,
    "lengths": lengths,
    "million": dig(b"a" * 1000000),
    "all256": dig(bytes(range(256))),
    "nul": dig(b"\\x00"),
    "ff": dig(b"\\xff"),
    "block": dig(b"a" * 80),
    "surrogate": surrogate,
    "replacement": dig(bytes.fromhex("efbfbd")),
}))
`);
  const oracle = JSON.parse(raw.toString("utf8")) as Crc32Oracle;
  assert.equal(oracle.python, "3.14.4");
  assert.equal(oracle.zlib, "1.3.1");
  assert.equal(oracle.surrogate, "UnicodeEncodeError");
  assert.equal(oracle.million, ZLIB_CRC32.million);
  const encoder = new TextEncoder();

  for (const row of oracle.rows) {
    const text = CRC32_TEXT[row.name];
    assert.equal(text !== undefined, true, row.name);
    const bytes = encoder.encode(text);
    assert.equal(hashText("crc32", text), row.crc32, row.name);
    assert.equal(hashBytes("crc32", bytes), row.crc32, row.name);
    assert.match(row.crc32, /^[0-9a-f]{8}$/, row.name);
    assert.notEqual(row.crc32, row.adler32, row.name);
    const published = ZLIB_CRC32[row.name];
    if (published) assert.equal(row.crc32, published, row.name);
  }

  for (const row of oracle.lengths) {
    assert.equal(hashBytes("crc32", new Uint8Array(row.n).fill(0x61)), row.crc32, String(row.n));
  }
  const million = new Uint8Array(1_000_000).fill(0x61);
  assert.equal(hashBytes("crc32", million), oracle.million);
  const streamed = new Hasher("crc32");
  streamed.update(million.subarray(0, 500_000));
  streamed.update(million.subarray(500_000));
  assert.equal(streamed.finalize(), oracle.million);

  assert.equal(hashBytes("crc32", Uint8Array.from({ length: 256 }, (_byte, index) => index)), oracle.all256);
  assert.equal(hashBytes("crc32", Uint8Array.of(0x00)), oracle.nul);
  assert.equal(hashBytes("crc32", Uint8Array.of(0xff)), oracle.ff);

  const across = new Uint8Array(80).fill(0x61);
  const acrossBlock = new Hasher("crc32");
  acrossBlock.update(across.subarray(0, 64));
  acrossBlock.update(across.subarray(64));
  assert.equal(acrossBlock.finalize(), oracle.block);

  const fox = encoder.encode(CRC32_TEXT.fox);
  const parts = new Hasher("crc32");
  parts.update(fox.subarray(0, 10));
  parts.update(fox.subarray(10, 25));
  parts.update(fox.subarray(25));
  assert.equal(parts.finalize(), oracle.rows.find((row) => row.name === "fox")?.crc32);

  const replacement = encoder.encode("\uD800");
  assert.equal(Buffer.from(replacement).toString("hex"), "efbfbd");
  assert.equal(hashBytes("crc32", replacement), oracle.replacement);
  const blobBytes = new Uint8Array(await new Blob(["\uD800"]).arrayBuffer());
  assert.equal(Buffer.from(blobBytes).toString("hex"), "efbfbd");
  assert.equal(hashBytes("crc32", blobBytes), oracle.replacement);
}));

interface Adler32Row {
  name: string;
  adler32: string;
  crc32: string;
}

interface Adler32Oracle {
  python: string;
  zlib: string;
  rows: Adler32Row[];
  lengths: Array<{ n: number; adler32: string }>;
  million: string;
  all256: string;
  nul: string;
  ff: string;
  block: string;
  surrogate: string;
  replacement: string;
}

/** Adler-32, the same bytes zlib prints. The empty checksum is 1, not 0. */
const ZLIB_ADLER32: Record<string, string> = {
  empty: "00000001",
  wiki: "11e60398",
  abc: "024d0127",
  fox: "5bdc0fda",
  million: "15d870f9",
};

const ADLER32_TEXT: Record<string, string> = {
  empty: "",
  wiki: "Wikipedia",
  abc: "abc",
  ABC: "ABC",
  fox: "The quick brown fox jumps over the lazy dog",
  space: " ",
  cyr: "ёжик",
  emoji: "🔑",
  nl: "a\nb",
};

/** Hash-page Adler-32 versus zlib.adler32. Eight lowercase hex digits, not CRC-32. */
test("hash page Adler-32 matches Python zlib on a non-empty input", (t) => afterWasm(async () => {
  const hash = await loadDomain("hash", "hash.js");
  if (!hash) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const hashBytes = hash.mod.hash_bytes as (algorithm: string, bytes: Uint8Array) => string;
  const hashText = hash.mod.hash_text_utf8 as (algorithm: string, text: string) => string;
  const Hasher = hash.mod.Hasher as new (algorithm: string) => {
    update(chunk: Uint8Array): void;
    finalize(): string;
  };
  const raw = pythonBytes(`
import json, sys, zlib

def dig(data):
    return format(zlib.adler32(data) & 0xffffffff, "08x")

texts = [
    ("empty", ""),
    ("wiki", "Wikipedia"),
    ("abc", "abc"),
    ("ABC", "ABC"),
    ("fox", "The quick brown fox jumps over the lazy dog"),
    ("space", " "),
    ("cyr", "ёжик"),
    ("emoji", "🔑"),
    ("nl", "a\\nb"),
]
rows = [{"name": name, "adler32": dig(text.encode()), "crc32": format(zlib.crc32(text.encode()) & 0xffffffff, "08x")} for name, text in texts]
lengths = [{"n": n, "adler32": dig(b"a" * n)} for n in (1, 63, 64, 65, 128)]
try:
    "\\ud800".encode()
    surrogate = "encoded"
except UnicodeEncodeError:
    surrogate = "UnicodeEncodeError"
print(json.dumps({
    "python": sys.version.split()[0],
    "zlib": zlib.ZLIB_VERSION,
    "rows": rows,
    "lengths": lengths,
    "million": dig(b"a" * 1000000),
    "all256": dig(bytes(range(256))),
    "nul": dig(b"\\x00"),
    "ff": dig(b"\\xff"),
    "block": dig(b"a" * 80),
    "surrogate": surrogate,
    "replacement": dig(bytes.fromhex("efbfbd")),
}))
`);
  const oracle = JSON.parse(raw.toString("utf8")) as Adler32Oracle;
  assert.equal(oracle.python, "3.14.4");
  assert.equal(oracle.zlib, "1.3.1");
  assert.equal(oracle.surrogate, "UnicodeEncodeError");
  assert.equal(oracle.million, ZLIB_ADLER32.million);
  const encoder = new TextEncoder();

  for (const row of oracle.rows) {
    const text = ADLER32_TEXT[row.name];
    assert.equal(text !== undefined, true, row.name);
    const bytes = encoder.encode(text);
    assert.equal(hashText("adler32", text), row.adler32, row.name);
    assert.equal(hashBytes("adler32", bytes), row.adler32, row.name);
    assert.match(row.adler32, /^[0-9a-f]{8}$/, row.name);
    assert.notEqual(row.adler32, row.crc32, row.name);
    const published = ZLIB_ADLER32[row.name];
    if (published) assert.equal(row.adler32, published, row.name);
  }

  for (const row of oracle.lengths) {
    assert.equal(hashBytes("adler32", new Uint8Array(row.n).fill(0x61)), row.adler32, String(row.n));
  }
  const million = new Uint8Array(1_000_000).fill(0x61);
  assert.equal(hashBytes("adler32", million), oracle.million);
  const streamed = new Hasher("adler32");
  streamed.update(million.subarray(0, 500_000));
  streamed.update(million.subarray(500_000));
  assert.equal(streamed.finalize(), oracle.million);

  assert.equal(hashBytes("adler32", Uint8Array.from({ length: 256 }, (_byte, index) => index)), oracle.all256);
  assert.equal(hashBytes("adler32", Uint8Array.of(0x00)), oracle.nul);
  assert.equal(hashBytes("adler32", Uint8Array.of(0xff)), oracle.ff);

  const across = new Uint8Array(80).fill(0x61);
  const acrossBlock = new Hasher("adler32");
  acrossBlock.update(across.subarray(0, 64));
  acrossBlock.update(across.subarray(64));
  assert.equal(acrossBlock.finalize(), oracle.block);

  const fox = encoder.encode(ADLER32_TEXT.fox);
  const parts = new Hasher("adler32");
  parts.update(fox.subarray(0, 10));
  parts.update(fox.subarray(10, 25));
  parts.update(fox.subarray(25));
  assert.equal(parts.finalize(), oracle.rows.find((row) => row.name === "fox")?.adler32);

  const replacement = encoder.encode("\uD800");
  assert.equal(Buffer.from(replacement).toString("hex"), "efbfbd");
  assert.equal(hashBytes("adler32", replacement), oracle.replacement);
  const blobBytes = new Uint8Array(await new Blob(["\uD800"]).arrayBuffer());
  assert.equal(Buffer.from(blobBytes).toString("hex"), "efbfbd");
  assert.equal(hashBytes("adler32", blobBytes), oracle.replacement);
}));

interface StdlibSipHash13Report {
  python: string;
  attr: boolean;
  rows: Array<{ name: string; error: string | null }>;
}

/** Python hashlib has no SipHash-1-3 name. The page hasher is not called. */
test("Python hashlib has no SipHash-1-3 hash", () => {
  const raw = pythonBytes(`
import hashlib, json, sys
names = ["siphash", "siphash13", "siphash-1-3", "siphash1-3", "SIPHASH"]
rows = []
for name in names:
    error = None
    try:
        hashlib.new(name)
    except ValueError as caught:
        error = str(caught)
    rows.append({"name": name, "error": error})
print(json.dumps({
    "python": sys.version.split()[0],
    "attr": hasattr(hashlib, "siphash"),
    "rows": rows,
}))
`);
  const report = JSON.parse(raw.toString("utf8")) as StdlibSipHash13Report;
  assert.equal(report.python, "3.14.4");
  assert.equal(report.attr, false);
  assert.deepEqual(report.rows.map((row) => row.name), [
    "siphash", "siphash13", "siphash-1-3", "siphash1-3", "SIPHASH",
  ]);
  for (const row of report.rows) {
    assert.equal(row.error, `unsupported hash type ${row.name}`, row.name);
  }
});

interface StdlibSipHash24Report {
  python: string;
  attr: boolean;
  rows: Array<{ name: string; error: string | null }>;
}

/** Python hashlib has no SipHash-2-4 name. The page hasher is not called. */
test("Python hashlib has no SipHash-2-4 hash", () => {
  const raw = pythonBytes(`
import hashlib, json, sys
names = ["siphash24", "siphash-2-4", "siphash2-4", "SIPHASH24", "siphash-24"]
rows = []
for name in names:
    error = None
    try:
        hashlib.new(name)
    except ValueError as caught:
        error = str(caught)
    rows.append({"name": name, "error": error})
print(json.dumps({
    "python": sys.version.split()[0],
    "attr": hasattr(hashlib, "siphash24"),
    "rows": rows,
}))
`);
  const report = JSON.parse(raw.toString("utf8")) as StdlibSipHash24Report;
  assert.equal(report.python, "3.14.4");
  assert.equal(report.attr, false);
  assert.deepEqual(report.rows.map((row) => row.name), [
    "siphash24", "siphash-2-4", "siphash2-4", "SIPHASH24", "siphash-24",
  ]);
  for (const row of report.rows) {
    assert.equal(row.error, `unsupported hash type ${row.name}`, row.name);
  }
});

interface StdlibHighwayHashReport {
  python: string;
  attr: boolean;
  rows: Array<{ name: string; error: string | null }>;
}

/** Python hashlib has no HighwayHash64 name. The page hasher is not called. */
test("Python hashlib has no HighwayHash64 hash", () => {
  const raw = pythonBytes(`
import hashlib, json, sys
names = ["highwayhash", "highwayhash64", "highwayhash-64", "highway64", "HIGHWAYHASH"]
rows = []
for name in names:
    error = None
    try:
        hashlib.new(name)
    except ValueError as caught:
        error = str(caught)
    rows.append({"name": name, "error": error})
print(json.dumps({
    "python": sys.version.split()[0],
    "attr": hasattr(hashlib, "highwayhash"),
    "rows": rows,
}))
`);
  const report = JSON.parse(raw.toString("utf8")) as StdlibHighwayHashReport;
  assert.equal(report.python, "3.14.4");
  assert.equal(report.attr, false);
  assert.deepEqual(report.rows.map((row) => row.name), [
    "highwayhash", "highwayhash64", "highwayhash-64", "highway64", "HIGHWAYHASH",
  ]);
  for (const row of report.rows) {
    assert.equal(row.error, `unsupported hash type ${row.name}`, row.name);
  }
});

interface StdlibMetroHashReport {
  python: string;
  attr: boolean;
  rows: Array<{ name: string; error: string | null }>;
}

/** Python hashlib has no MetroHash64 name. The page hasher is not called. */
test("Python hashlib has no MetroHash64 hash", () => {
  const raw = pythonBytes(`
import hashlib, json, sys
names = ["metrohash", "metrohash64", "metrohash-64", "metro64", "METROHASH"]
rows = []
for name in names:
    error = None
    try:
        hashlib.new(name)
    except ValueError as caught:
        error = str(caught)
    rows.append({"name": name, "error": error})
print(json.dumps({
    "python": sys.version.split()[0],
    "attr": hasattr(hashlib, "metrohash"),
    "rows": rows,
}))
`);
  const report = JSON.parse(raw.toString("utf8")) as StdlibMetroHashReport;
  assert.equal(report.python, "3.14.4");
  assert.equal(report.attr, false);
  assert.deepEqual(report.rows.map((row) => row.name), [
    "metrohash", "metrohash64", "metrohash-64", "metro64", "METROHASH",
  ]);
  for (const row of report.rows) {
    assert.equal(row.error, `unsupported hash type ${row.name}`, row.name);
  }
});

interface Keccak224Row {
  name: string;
  keccak224: string;
  sha3: string;
}

interface Keccak224Oracle {
  python: string;
  attr: boolean;
  rows: Keccak224Row[];
  lengths: Array<{ n: number; keccak224: string }>;
  rejected: Record<string, string | null>;
  million: string;
  all256: string;
  nul: string;
  ff: string;
  block: string;
  surrogate: string;
  replacement: string;
}

/** Published Keccak-224, the pre-FIPS padding. The empty string sits beside the non-empty ones. */
const KECCAK224: Record<string, string> = {
  empty: "f71837502ba8e10837bdd8d365adb85591895602fc552b48b7390abd",
  abc: "c30411768506ebe1c2871b1ee2e87d38df342317300a9b97a95ec6a8",
  fox: "310aee6b30c47350576ac2873fa89fd190cdc488442f3ef654cf23fe",
  million: "19f9167be2a04c43abd0ed554788101b9c339031acc8e1468531303f",
};

const KECCAK224_TEXT: Record<string, string> = {
  empty: "",
  abc: "abc",
  ABC: "ABC",
  fox: "The quick brown fox jumps over the lazy dog",
  space: " ",
  cyr: "ёжик",
  emoji: "🔑",
  nl: "a\nb",
};

/** Hash-page Keccak-224 versus hashlib.new. The rate is 144 bytes and the padding is not SHA-3. */
test("hash page Keccak-224 matches Python hashlib on a non-empty input", (t) => afterWasm(async () => {
  const hash = await loadDomain("hash", "hash.js");
  if (!hash) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const hashBytes = hash.mod.hash_bytes as (algorithm: string, bytes: Uint8Array) => string;
  const hashText = hash.mod.hash_text_utf8 as (algorithm: string, text: string) => string;
  const Hasher = hash.mod.Hasher as new (algorithm: string) => {
    update(chunk: Uint8Array): void;
    finalize(): string;
  };
  const raw = pythonBytes(`
import hashlib, json, sys

def dig(data):
    return hashlib.new("keccak-224", data).hexdigest()

texts = [
    ("empty", ""),
    ("abc", "abc"),
    ("ABC", "ABC"),
    ("fox", "The quick brown fox jumps over the lazy dog"),
    ("space", " "),
    ("cyr", "ёжик"),
    ("emoji", "🔑"),
    ("nl", "a\\nb"),
]
rows = [{"name": name, "keccak224": dig(text.encode()), "sha3": hashlib.sha3_224(text.encode()).hexdigest()} for name, text in texts]
lengths = [{"n": n, "keccak224": dig(b"a" * n)} for n in (1, 143, 144, 145, 288)]
rejected = {}
for bad in ("keccak224", "keccak_224"):
    try:
        hashlib.new(bad)
        rejected[bad] = None
    except ValueError as caught:
        rejected[bad] = str(caught)
try:
    "\\ud800".encode()
    surrogate = "encoded"
except UnicodeEncodeError:
    surrogate = "UnicodeEncodeError"
print(json.dumps({
    "python": sys.version.split()[0],
    "attr": hasattr(hashlib, "keccak_224"),
    "rows": rows,
    "lengths": lengths,
    "rejected": rejected,
    "million": dig(b"a" * 1000000),
    "all256": dig(bytes(range(256))),
    "nul": dig(b"\\x00"),
    "ff": dig(b"\\xff"),
    "block": dig(b"a" * 160),
    "surrogate": surrogate,
    "replacement": dig(bytes.fromhex("efbfbd")),
}))
`);
  const oracle = JSON.parse(raw.toString("utf8")) as Keccak224Oracle;
  assert.equal(oracle.python, "3.14.4");
  assert.equal(oracle.attr, false);
  assert.equal(oracle.surrogate, "UnicodeEncodeError");
  assert.equal(oracle.rejected.keccak224, "unsupported hash type keccak224");
  assert.equal(oracle.rejected.keccak_224, "unsupported hash type keccak_224");
  assert.equal(oracle.million, KECCAK224.million);
  const encoder = new TextEncoder();

  for (const row of oracle.rows) {
    const text = KECCAK224_TEXT[row.name];
    assert.equal(text !== undefined, true, row.name);
    const bytes = encoder.encode(text);
    assert.equal(hashText("keccak-224", text), row.keccak224, row.name);
    assert.equal(hashBytes("keccak-224", bytes), row.keccak224, row.name);
    assert.match(row.keccak224, /^[0-9a-f]{56}$/, row.name);
    assert.notEqual(row.keccak224, row.sha3, row.name);
    const published = KECCAK224[row.name];
    if (published) assert.equal(row.keccak224, published, row.name);
  }
  assert.notEqual(oracle.rows.find((row) => row.name === "abc")?.keccak224, FIPS202_SHA3_224.abc);

  for (const row of oracle.lengths) {
    assert.equal(hashBytes("keccak-224", new Uint8Array(row.n).fill(0x61)), row.keccak224, String(row.n));
  }
  const million = new Uint8Array(1_000_000).fill(0x61);
  assert.equal(hashBytes("keccak-224", million), oracle.million);
  const streamed = new Hasher("keccak-224");
  streamed.update(million.subarray(0, 500_000));
  streamed.update(million.subarray(500_000));
  assert.equal(streamed.finalize(), oracle.million);

  assert.equal(hashBytes("keccak-224", Uint8Array.from({ length: 256 }, (_byte, index) => index)), oracle.all256);
  assert.equal(hashBytes("keccak-224", Uint8Array.of(0x00)), oracle.nul);
  assert.equal(hashBytes("keccak-224", Uint8Array.of(0xff)), oracle.ff);

  const across = new Uint8Array(160).fill(0x61);
  const acrossBlock = new Hasher("keccak-224");
  acrossBlock.update(across.subarray(0, 144));
  acrossBlock.update(across.subarray(144));
  assert.equal(acrossBlock.finalize(), oracle.block);

  const fox = encoder.encode(KECCAK224_TEXT.fox);
  const parts = new Hasher("keccak-224");
  parts.update(fox.subarray(0, 10));
  parts.update(fox.subarray(10, 25));
  parts.update(fox.subarray(25));
  assert.equal(parts.finalize(), oracle.rows.find((row) => row.name === "fox")?.keccak224);

  const replacement = encoder.encode("\uD800");
  assert.equal(Buffer.from(replacement).toString("hex"), "efbfbd");
  assert.equal(hashBytes("keccak-224", replacement), oracle.replacement);
  const blobBytes = new Uint8Array(await new Blob(["\uD800"]).arrayBuffer());
  assert.equal(Buffer.from(blobBytes).toString("hex"), "efbfbd");
  assert.equal(hashBytes("keccak-224", blobBytes), oracle.replacement);
}));
