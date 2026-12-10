/**
 * MessagePack (spec) encode and decode for one JSON value. Binary is
 * `{"$bin":"<base64>"}` and an extension is `{"$ext":n,"$bin":"<base64>"}`
 * so neither is dropped. Map keys that are not strings become their
 * decimal or JSON text. Integers past the safe range stay bigint.
 * Values that do not fit in 64 bits are refused rather than rounded.
 */
import { ByteReader, ByteWriter, CODEC_MAX_DEPTH, decodeUtf8, encodeUtf8 } from "./codec-bytes.ts";
import { bytesFromBase64, bytesToBase64 } from "./codec-bytes.ts";
import { asFloatWord, finiteNumber, type JsonExact } from "./json-exact.ts";
import { LocalToolError } from "./local-tool-error.ts";

const MAX_U64 = (1n << 64n) - 1n;
const MIN_I64 = -(1n << 63n);

export function encodeMsgpack(value: JsonExact): Uint8Array {
  const writer = new ByteWriter();
  writeValue(writer, value, 1);
  return writer.toUint8Array();
}

export function decodeMsgpack(bytes: Uint8Array): JsonExact {
  const reader = new ByteReader(bytes);
  if (reader.done) throw new LocalToolError("empty");
  const value = readValue(reader, 1);
  if (!reader.done) throw new LocalToolError("invalid");
  return value;
}

function writeValue(writer: ByteWriter, value: JsonExact, depth: number): void {
  if (depth > CODEC_MAX_DEPTH) throw new LocalToolError("depth");
  if (value === null) {
    writer.u8(0xc0);
    return;
  }
  if (typeof value === "boolean") {
    writer.u8(value ? 0xc3 : 0xc2);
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
    writer.u8(0xcb);
    writer.f64(value);
    return;
  }
  if (typeof value === "string") {
    writeString(writer, value);
    return;
  }
  if (Array.isArray(value)) {
    writeContainer(writer, value.length, 0x90, 0xdc, 0xdd);
    for (const item of value) writeValue(writer, item, depth + 1);
    return;
  }
  const word = asFloatWord(value);
  if (word) {
    writer.u8(0xcb);
    writer.f64(word === "NaN" ? Number.NaN : Number(word));
    return;
  }
  const binary = asBinary(value);
  if (binary) {
    if (binary.ext === undefined) writeLength(writer, binary.bytes.length, -1, 0xc4, 0xc5, 0xc6);
    else writeExt(writer, binary.ext, binary.bytes);
    writer.bytes(binary.bytes);
    return;
  }
  const keys = Object.keys(value);
  writeContainer(writer, keys.length, 0x80, 0xde, 0xdf);
  for (const key of keys) {
    writeString(writer, key);
    writeValue(writer, value[key], depth + 1);
  }
}

function writeInt(writer: ByteWriter, value: bigint): void {
  if (typeof value !== "bigint") throw new LocalToolError("invalid");
  if (value >= 0n && value <= 127n) writer.u8(Number(value));
  else if (value >= -32n && value < 0n) writer.u8(Number(value) & 0xff);
  else if (value >= 0n && value <= 0xffn) {
    writer.u8(0xcc);
    writer.u8(Number(value));
  } else if (value >= 0n && value <= 0xffffn) {
    writer.u8(0xcd);
    writer.u16(Number(value));
  } else if (value >= 0n && value <= 0xffffffffn) {
    writer.u8(0xce);
    writer.u32(Number(value));
  } else if (value >= 0n && value <= MAX_U64) {
    writer.u8(0xcf);
    writer.u64(value);
  } else if (value >= -128n && value < 0n) {
    writer.u8(0xd0);
    writer.u8(Number(value) & 0xff);
  } else if (value >= -32768n && value < 0n) {
    writer.u8(0xd1);
    writer.u16(Number(value) & 0xffff);
  } else if (value >= -2147483648n && value < 0n) {
    writer.u8(0xd2);
    writer.u32(Number(value) & 0xffffffff);
  } else if (value >= MIN_I64 && value < 0n) {
    writer.u8(0xd3);
    writer.u64((1n << 64n) + value);
  } else throw new LocalToolError("range");
}

function writeString(writer: ByteWriter, value: string): void {
  const bytes = encodeUtf8(value);
  if (bytes.length <= 31) writer.u8(0xa0 | bytes.length);
  else if (bytes.length <= 0xff) {
    writer.u8(0xd9);
    writer.u8(bytes.length);
  } else if (bytes.length <= 0xffff) {
    writer.u8(0xda);
    writer.u16(bytes.length);
  } else {
    writer.u8(0xdb);
    writer.u32(bytes.length);
  }
  writer.bytes(bytes);
}

/** Arrays and maps have a fix form and then 16/32, with no 8-bit header. */
function writeContainer(writer: ByteWriter, length: number, fix: number, head16: number, head32: number): void {
  if (length <= 15) writer.u8(fix | length);
  else if (length <= 0xffff) {
    writer.u8(head16);
    writer.u16(length);
  } else {
    writer.u8(head32);
    writer.u32(length);
  }
}

/** Bin has 8/16/32 headers and no fix form. */
function writeLength(writer: ByteWriter, length: number, fix: number, head8: number, head16: number, head32 = 0): void {
  if (fix >= 0 && length <= 15) writer.u8(fix | length);
  else if (length <= 0xff) {
    writer.u8(head8);
    writer.u8(length);
  } else if (length <= 0xffff) {
    writer.u8(head16);
    writer.u16(length);
  } else {
    writer.u8(head32);
    writer.u32(length);
  }
}

function writeExt(writer: ByteWriter, type: number, bytes: Uint8Array): void {
  const fixed: Record<number, number> = { 1: 0xd4, 2: 0xd5, 4: 0xd6, 8: 0xd7, 16: 0xd8 };
  const marker = fixed[bytes.length];
  if (marker) writer.u8(marker);
  else if (bytes.length <= 0xff) {
    writer.u8(0xc7);
    writer.u8(bytes.length);
  } else if (bytes.length <= 0xffff) {
    writer.u8(0xc8);
    writer.u16(bytes.length);
  } else {
    writer.u8(0xc9);
    writer.u32(bytes.length);
  }
  writer.u8(type & 0xff);
}

function asBinary(value: { [key: string]: JsonExact }): { bytes: Uint8Array; ext?: number } | null {
  const keys = Object.keys(value);
  const binOnly = keys.length === 1 && keys[0] === "$bin";
  const ext = keys.length === 2 && keys.includes("$bin") && keys.includes("$ext");
  if (!binOnly && !ext) return null;
  if (typeof value.$bin !== "string") throw new LocalToolError("invalid");
  const bytes = bytesFromBase64(value.$bin, true);
  if (!ext) return { bytes };
  const type = value.$ext;
  if (typeof type !== "number" || !Number.isInteger(type) || type < -128 || type > 127) throw new LocalToolError("invalid");
  return { bytes, ext: type };
}

function readValue(reader: ByteReader, depth: number): JsonExact {
  if (depth > CODEC_MAX_DEPTH) throw new LocalToolError("depth");
  const marker = reader.u8();
  if (marker <= 0x7f) return marker;
  if (marker >= 0xe0) return marker - 256;
  if ((marker & 0xf0) === 0x80) return readMap(reader, marker & 0x0f, depth);
  if ((marker & 0xf0) === 0x90) return readArray(reader, marker & 0x0f, depth);
  if ((marker & 0xe0) === 0xa0) return decodeUtf8(reader.take(marker & 0x1f));
  if (marker === 0xc0) return null;
  if (marker === 0xc2) return false;
  if (marker === 0xc3) return true;
  if (marker === 0xc4) return bin(reader.take(reader.u8()));
  if (marker === 0xc5) return bin(reader.take(reader.u16()));
  if (marker === 0xc6) return bin(reader.take(reader.u32()));
  if (marker === 0xc7) return ext(reader, reader.u8());
  if (marker === 0xc8) return ext(reader, reader.u16());
  if (marker === 0xc9) return ext(reader, reader.u32());
  if (marker === 0xca) return finiteNumber(reader.f32());
  if (marker === 0xcb) return finiteNumber(reader.f64());
  if (marker === 0xcc) return reader.u8();
  if (marker === 0xcd) return reader.u16();
  if (marker === 0xce) return reader.u32();
  if (marker === 0xcf) return wideInt(reader.u64());
  if (marker === 0xd0) return signedByte(reader.u8());
  if (marker === 0xd1) return signed16(reader.u16());
  if (marker === 0xd2) return signed32(reader.u32());
  if (marker === 0xd3) return wideInt(reader.u64() - (1n << 64n));
  if (marker === 0xd4) return ext(reader, 1);
  if (marker === 0xd5) return ext(reader, 2);
  if (marker === 0xd6) return ext(reader, 4);
  if (marker === 0xd7) return ext(reader, 8);
  if (marker === 0xd8) return ext(reader, 16);
  if (marker === 0xd9) return decodeUtf8(reader.take(reader.u8()));
  if (marker === 0xda) return decodeUtf8(reader.take(reader.u16()));
  if (marker === 0xdb) return decodeUtf8(reader.take(reader.u32()));
  if (marker === 0xdc) return readArray(reader, reader.u16(), depth);
  if (marker === 0xdd) return readArray(reader, reader.u32(), depth);
  if (marker === 0xde) return readMap(reader, reader.u16(), depth);
  if (marker === 0xdf) return readMap(reader, reader.u32(), depth);
  throw new LocalToolError("invalid");
}

function readArray(reader: ByteReader, length: number, depth: number): JsonExact[] {
  const out: JsonExact[] = [];
  for (let i = 0; i < length; i++) out.push(readValue(reader, depth + 1));
  return out;
}

function readMap(reader: ByteReader, length: number, depth: number): { [key: string]: JsonExact } {
  const out: { [key: string]: JsonExact } = {};
  for (let i = 0; i < length; i++) {
    const key = readValue(reader, depth + 1);
    out[mapKey(key)] = readValue(reader, depth + 1);
  }
  return out;
}

/** Non-string keys are kept as decimal text, or as compact JSON when they are a container. */
function mapKey(key: JsonExact): string {
  if (typeof key === "string") return key;
  if (typeof key === "bigint" || typeof key === "number") return String(key);
  if (typeof key === "boolean") return key ? "true" : "false";
  if (key === null) return "null";
  return JSON.stringify(key, (_name, item) => (typeof item === "bigint" ? item.toString() : item));
}

function bin(bytes: Uint8Array): JsonExact {
  return { $bin: bytesToBase64(bytes) };
}

function ext(reader: ByteReader, length: number): JsonExact {
  const type = signedByte(reader.u8());
  return { $ext: type, $bin: bytesToBase64(reader.take(length)) };
}

function signedByte(value: number): number {
  return value > 127 ? value - 256 : value;
}

function signed16(value: number): number {
  return value > 0x7fff ? value - 0x10000 : value;
}

function signed32(value: number): number {
  return value > 0x7fffffff ? value - 0x100000000 : value;
}

function wideInt(value: bigint): number | bigint {
  if (value >= BigInt(Number.MIN_SAFE_INTEGER) && value <= BigInt(Number.MAX_SAFE_INTEGER)) return Number(value);
  return value;
}
