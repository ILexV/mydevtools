/**
 * CBOR (RFC 8949) encode and decode for one JSON value. Encoding is
 * definite. Decoding also accepts indefinite bytes, text, arrays and maps.
 * A tag is `{"$tag":n,"$value":...}` except bignum tags 2 and 3, which
 * become the integer itself. Bytes are `{"$bin":"<base64>"}`. NaN and
 * infinities are `{"$float":"NaN"|"Infinity"|"-Infinity"}`. Undefined
 * becomes null. Simple values that are not bool or null stay as
 * `{"$simple":n}` so they are not dropped.
 */
import { ByteReader, ByteWriter, CODEC_MAX_BYTES, CODEC_MAX_DEPTH, decodeUtf8, encodeUtf8 } from "./codec-bytes.ts";
import { bytesFromBase64, bytesToBase64 } from "./codec-bytes.ts";
import { asFloatWord, finiteNumber, type JsonExact } from "./json-exact.ts";
import { LocalToolError } from "./local-tool-error.ts";

const MAX_U64 = (1n << 64n) - 1n;

interface Count {
  kind: "count";
  value: number | bigint;
  indefinite: boolean;
}

export function encodeCbor(value: JsonExact): Uint8Array {
  const writer = new ByteWriter();
  writeValue(writer, value, 1);
  return writer.toUint8Array();
}

export function decodeCbor(bytes: Uint8Array): JsonExact {
  const reader = new ByteReader(bytes);
  if (reader.done) throw new LocalToolError("empty");
  const value = readValue(reader, 1);
  if (!reader.done) throw new LocalToolError("invalid");
  return value;
}

function writeValue(writer: ByteWriter, value: JsonExact, depth: number): void {
  if (depth > CODEC_MAX_DEPTH) throw new LocalToolError("depth");
  if (value === null) {
    writer.u8(0xf6);
    return;
  }
  if (typeof value === "boolean") {
    writer.u8(value ? 0xf5 : 0xf4);
    return;
  }
  if (typeof value === "bigint") {
    writeInt(writer, value);
    return;
  }
  if (typeof value === "number" && Number.isInteger(value)) {
    if (!Number.isSafeInteger(value)) throw new LocalToolError("range");
    writeInt(writer, BigInt(value));
    return;
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new LocalToolError("invalid");
    writer.u8(0xfb);
    writer.f64(value);
    return;
  }
  if (typeof value === "string") {
    const bytes = encodeUtf8(value);
    writeHead(writer, 3, BigInt(bytes.length));
    writer.bytes(bytes);
    return;
  }
  if (Array.isArray(value)) {
    writeHead(writer, 4, BigInt(value.length));
    for (const item of value) writeValue(writer, item, depth + 1);
    return;
  }
  const word = asFloatWord(value);
  if (word) {
    writer.u8(0xfb);
    writer.f64(word === "NaN" ? Number.NaN : Number(word));
    return;
  }
  const simple = asSimple(value);
  if (simple !== null) {
    writeSimple(writer, simple);
    return;
  }
  const binary = asBinary(value);
  if (binary) {
    writeHead(writer, 2, BigInt(binary.length));
    writer.bytes(binary);
    return;
  }
  const tag = asTag(value);
  if (tag) {
    writeHead(writer, 6, tag.tag);
    writeValue(writer, tag.value, depth + 1);
    return;
  }
  const keys = Object.keys(value);
  writeHead(writer, 5, BigInt(keys.length));
  for (const key of keys) {
    const bytes = encodeUtf8(key);
    writeHead(writer, 3, BigInt(bytes.length));
    writer.bytes(bytes);
    writeValue(writer, value[key], depth + 1);
  }
}

function writeInt(writer: ByteWriter, value: bigint): void {
  if (value >= 0n && value <= MAX_U64) writeHead(writer, 0, value);
  else if (value < 0n && -1n - value <= MAX_U64) writeHead(writer, 1, -1n - value);
  else if (value > MAX_U64) writeBignum(writer, 2, value);
  else writeBignum(writer, 3, -1n - value);
}

function writeBignum(writer: ByteWriter, tag: number, magnitude: bigint): void {
  let hex = magnitude.toString(16);
  if (hex.length % 2) hex = `0${hex}`;
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  writeHead(writer, 6, BigInt(tag));
  writeHead(writer, 2, BigInt(bytes.length));
  writer.bytes(bytes);
}

function writeHead(writer: ByteWriter, major: number, value: bigint): void {
  const head = major << 5;
  if (value < 24n) writer.u8(head | Number(value));
  else if (value <= 0xffn) {
    writer.u8(head | 24);
    writer.u8(Number(value));
  } else if (value <= 0xffffn) {
    writer.u8(head | 25);
    writer.u16(Number(value));
  } else if (value <= 0xffffffffn) {
    writer.u8(head | 26);
    writer.u32(Number(value));
  } else if (value <= MAX_U64) {
    writer.u8(head | 27);
    writer.u64(value);
  } else throw new LocalToolError("range");
}

function writeSimple(writer: ByteWriter, value: number): void {
  if (value < 24) writer.u8(0xe0 | value);
  else {
    writer.u8(0xf8);
    writer.u8(value);
  }
}

function readValue(reader: ByteReader, depth: number): JsonExact {
  if (depth > CODEC_MAX_DEPTH) throw new LocalToolError("depth");
  const initial = reader.u8();
  const major = initial >> 5;
  const info = initial & 0x1f;
  if (major === 7) return readSimple(reader, info);
  const count = readCount(reader, info);
  if (major === 0) return fitInt(requireDefinite(count));
  if (major === 1) return fitInt(-1n - requireDefinite(count));
  if (major === 2) return { $bin: bytesToBase64(readChunks(reader, count, 2)) };
  if (major === 3) return decodeUtf8(readChunks(reader, count, 3));
  if (major === 4) return readArray(reader, count, depth);
  if (major === 5) return readMap(reader, count, depth);
  if (major === 6) return readTag(reader, requireDefinite(count), depth);
  throw new LocalToolError("invalid");
}

function readCount(reader: ByteReader, info: number): Count {
  if (info < 24) return { kind: "count", value: info, indefinite: false };
  if (info === 24) return { kind: "count", value: reader.u8(), indefinite: false };
  if (info === 25) return { kind: "count", value: reader.u16(), indefinite: false };
  if (info === 26) return { kind: "count", value: reader.u32(), indefinite: false };
  if (info === 27) return { kind: "count", value: reader.u64(), indefinite: false };
  if (info === 31) return { kind: "count", value: 0, indefinite: true };
  throw new LocalToolError("invalid");
}

function requireDefinite(count: Count): bigint {
  if (count.indefinite) throw new LocalToolError("invalid");
  return BigInt(count.value);
}

function readChunks(reader: ByteReader, count: Count, major: number): Uint8Array {
  if (!count.indefinite) {
    const length = countNumber(count.value);
    return reader.take(length);
  }
  const parts: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const marker = reader.u8();
    if (marker === 0xff) break;
    if (marker >> 5 !== major || (marker & 0x1f) === 31) throw new LocalToolError("invalid");
    const chunk = readChunks(reader, readCount(reader, marker & 0x1f), major);
    total += chunk.length;
    if (total > CODEC_MAX_BYTES) throw new LocalToolError("too-long");
    parts.push(chunk);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function readArray(reader: ByteReader, count: Count, depth: number): JsonExact[] {
  const out: JsonExact[] = [];
  if (!count.indefinite) {
    const length = countNumber(count.value);
    for (let i = 0; i < length; i++) out.push(readValue(reader, depth + 1));
    return out;
  }
  while (true) {
    if (reader.remaining > 0 && reader.peek() === 0xff) {
      reader.u8();
      return out;
    }
    out.push(readValue(reader, depth + 1));
  }
}

function readMap(reader: ByteReader, count: Count, depth: number): { [key: string]: JsonExact } {
  const out: { [key: string]: JsonExact } = {};
  const pairs = count.indefinite ? Infinity : countNumber(count.value);
  for (let i = 0; i < pairs; i++) {
    if (count.indefinite && reader.remaining > 0 && reader.peek() === 0xff) {
      reader.u8();
      return out;
    }
    const key = readValue(reader, depth + 1);
    out[mapKey(key)] = readValue(reader, depth + 1);
  }
  return out;
}

function readTag(reader: ByteReader, tag: bigint, depth: number): JsonExact {
  const value = readValue(reader, depth + 1);
  if ((tag === 2n || tag === 3n) && value && typeof value === "object" && !Array.isArray(value) && typeof value.$bin === "string" && Object.keys(value).length === 1) {
    const magnitude = bytesToBigint(bytesFromBase64(value.$bin));
    return fitInt(tag === 2n ? magnitude : -1n - magnitude);
  }
  return { $tag: fitInt(tag), $value: value };
}

function readSimple(reader: ByteReader, info: number): JsonExact {
  if (info < 20) return { $simple: info };
  if (info === 20) return false;
  if (info === 21) return true;
  if (info === 22 || info === 23) return null;
  if (info === 24) {
    const value = reader.u8();
    if (value < 32) throw new LocalToolError("invalid");
    return { $simple: value };
  }
  if (info === 25) return finiteNumber(halfToNumber(reader.u16()));
  if (info === 26) return finiteNumber(reader.f32());
  if (info === 27) return finiteNumber(reader.f64());
  throw new LocalToolError("invalid");
}

function halfToNumber(bits: number): number {
  const sign = bits & 0x8000 ? -1 : 1;
  const exponent = (bits >> 10) & 0x1f;
  const fraction = bits & 0x3ff;
  if (exponent === 0) return sign * 2 ** -14 * (fraction / 1024);
  if (exponent === 31) return fraction === 0 ? sign * Infinity : Number.NaN;
  return sign * 2 ** (exponent - 15) * (1 + fraction / 1024);
}

function countNumber(value: number | bigint): number {
  const number = typeof value === "bigint" ? Number(value) : value;
  if (!Number.isSafeInteger(number) || number < 0 || number > CODEC_MAX_BYTES) throw new LocalToolError("too-long");
  return number;
}

function fitInt(value: bigint): number | bigint {
  if (value >= BigInt(Number.MIN_SAFE_INTEGER) && value <= BigInt(Number.MAX_SAFE_INTEGER)) return Number(value);
  return value;
}

function bytesToBigint(bytes: Uint8Array): bigint {
  let value = 0n;
  for (const byte of bytes) value = (value << 8n) | BigInt(byte);
  return value;
}

function mapKey(key: JsonExact): string {
  if (typeof key === "string") return key;
  if (typeof key === "bigint" || typeof key === "number") return String(key);
  if (typeof key === "boolean") return key ? "true" : "false";
  if (key === null) return "null";
  return JSON.stringify(key, (_name, item) => (typeof item === "bigint" ? item.toString() : item));
}

function asBinary(value: { [key: string]: JsonExact }): Uint8Array | null {
  if (Object.keys(value).length !== 1 || typeof value.$bin !== "string") return null;
  return bytesFromBase64(value.$bin, true);
}

function asTag(value: { [key: string]: JsonExact }): { tag: bigint; value: JsonExact } | null {
  const keys = Object.keys(value);
  if (keys.length !== 2 || !keys.includes("$tag") || !keys.includes("$value")) return null;
  const tag = value.$tag;
  if (typeof tag === "bigint" && tag >= 0n) return { tag, value: value.$value };
  if (typeof tag === "number" && Number.isInteger(tag) && tag >= 0) return { tag: BigInt(tag), value: value.$value };
  throw new LocalToolError("invalid");
}

function asSimple(value: { [key: string]: JsonExact }): number | null {
  if (Object.keys(value).length !== 1 || typeof value.$simple !== "number") return null;
  const simple = value.$simple;
  if (!Number.isInteger(simple) || simple < 0 || simple > 255 || simple === 20 || simple === 21 || simple === 22 || simple === 23) {
    throw new LocalToolError("invalid");
  }
  return simple;
}
