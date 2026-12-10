/**
 * Shared byte cursor for MessagePack and CBOR. Caps a single value at
 * 1_000_000 bytes so a hostile length cannot allocate the tab.
 */
import { LocalToolError } from "./local-tool-error.ts";

export const CODEC_MAX_BYTES = 1_000_000;
export const CODEC_MAX_DEPTH = 64;

export class ByteWriter {
  private readonly parts: number[] = [];

  u8(value: number): void {
    this.parts.push(value & 0xff);
    if (this.parts.length > CODEC_MAX_BYTES) throw new LocalToolError("too-long");
  }

  bytes(value: Uint8Array): void {
    for (const byte of value) this.u8(byte);
  }

  u16(value: number): void {
    this.u8(value >> 8);
    this.u8(value);
  }

  u32(value: number): void {
    this.u8(value >>> 24);
    this.u8(value >>> 16);
    this.u8(value >>> 8);
    this.u8(value);
  }

  u64(value: bigint): void {
    for (let shift = 56n; shift >= 0n; shift -= 8n) this.u8(Number((value >> shift) & 0xffn));
  }

  f32(value: number): void {
    const buffer = new ArrayBuffer(4);
    new DataView(buffer).setFloat32(0, value);
    this.bytes(new Uint8Array(buffer));
  }

  f64(value: number): void {
    const buffer = new ArrayBuffer(8);
    new DataView(buffer).setFloat64(0, value);
    this.bytes(new Uint8Array(buffer));
  }

  toUint8Array(): Uint8Array {
    return Uint8Array.from(this.parts);
  }
}

export class ByteReader {
  private offset = 0;
  private readonly data: Uint8Array;

  constructor(data: Uint8Array) {
    if (data.length > CODEC_MAX_BYTES) throw new LocalToolError("too-long");
    this.data = data;
  }

  get remaining(): number {
    return this.data.length - this.offset;
  }

  get done(): boolean {
    return this.offset >= this.data.length;
  }

  /** Next byte, without consuming it. Used to see a CBOR break (0xff). */
  peek(): number {
    if (this.offset >= this.data.length) throw new LocalToolError("invalid");
    return this.data[this.offset];
  }

  u8(): number {
    if (this.offset >= this.data.length) throw new LocalToolError("invalid");
    return this.data[this.offset++];
  }

  take(count: number): Uint8Array {
    if (count < 0 || count > this.remaining) throw new LocalToolError("invalid");
    const out = this.data.subarray(this.offset, this.offset + count);
    this.offset += count;
    return out;
  }

  u16(): number {
    return (this.u8() << 8) | this.u8();
  }

  u32(): number {
    const bytes = this.take(4);
    return ((bytes[0] * 0x1000000) + (bytes[1] << 16) + (bytes[2] << 8) + bytes[3]) >>> 0;
  }

  u64(): bigint {
    let value = 0n;
    for (let i = 0; i < 8; i++) value = (value << 8n) | BigInt(this.u8());
    return value;
  }

  f32(): number {
    const buffer = new ArrayBuffer(4);
    new Uint8Array(buffer).set(this.take(4));
    return new DataView(buffer).getFloat32(0);
  }

  f64(): number {
    const buffer = new ArrayBuffer(8);
    new Uint8Array(buffer).set(this.take(8));
    return new DataView(buffer).getFloat64(0);
  }
}

export function bytesToHex(bytes: Uint8Array): string {
  const parts = new Array<string>(bytes.length);
  for (let i = 0; i < bytes.length; i++) parts[i] = bytes[i].toString(16).padStart(2, "0");
  return parts.join("");
}

/** Hex text. A leading `0x` on each byte and spaces, colons and dashes are ignored. */
export function bytesFromHex(text: string): Uint8Array {
  const cleaned = text.replace(/0x/gi, "").replace(/[\s:_-]/g, "");
  if (!cleaned) throw new LocalToolError("empty");
  if (cleaned.length % 2 !== 0 || /[^0-9a-f]/i.test(cleaned)) throw new LocalToolError("invalid");
  if (cleaned.length / 2 > CODEC_MAX_BYTES) throw new LocalToolError("too-long");
  const out = new Uint8Array(cleaned.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(cleaned.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

/** Standard, URL-safe and passlib (`.` for `+`) Base64. Padding is optional. */
export function bytesFromBase64(text: string, allowEmpty = false): Uint8Array {
  const cleaned = text.replace(/\s/g, "");
  if (!cleaned) {
    if (allowEmpty) return new Uint8Array();
    throw new LocalToolError("empty");
  }
  if (/[^A-Za-z0-9+/=._-]/.test(cleaned)) throw new LocalToolError("invalid");
  let standard = cleaned.replace(/-/g, "+").replace(/_/g, "/").replace(/\./g, "+").replace(/=+$/, "");
  if (standard.length % 4 === 1) throw new LocalToolError("invalid");
  if (Math.floor((standard.length * 3) / 4) > CODEC_MAX_BYTES) throw new LocalToolError("too-long");
  standard += "=".repeat((4 - (standard.length % 4)) % 4);
  let binary: string;
  try {
    binary = atob(standard);
  } catch {
    throw new LocalToolError("invalid");
  }
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder("utf-8", { fatal: true });

export function encodeUtf8(value: string): Uint8Array {
  return textEncoder.encode(value);
}

export function decodeUtf8(bytes: Uint8Array): string {
  try {
    return textDecoder.decode(bytes);
  } catch {
    throw new LocalToolError("invalid");
  }
}
