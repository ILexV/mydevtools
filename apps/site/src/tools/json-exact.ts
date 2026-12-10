/**
 * JSON parser and serializer that keep integers outside
 * `Number.MAX_SAFE_INTEGER` as bigint. `JSON.parse` would round them, and
 * `JSON.stringify` cannot emit a bigint. Used by the MessagePack and CBOR
 * page so a 64-bit id survives a round trip.
 */
import { LocalToolError } from "./local-tool-error.ts";

export const JSON_EXACT_MAX_CHARS = 1_000_000;
export const JSON_EXACT_MAX_DEPTH = 64;

export type JsonExact =
  | null
  | boolean
  | number
  | bigint
  | string
  | JsonExact[]
  | { [key: string]: JsonExact };

/** NaN and infinities are not JSON numbers. Callers wrap them before encoding. */
export function finiteNumber(value: number): JsonExact {
  if (Object.is(value, -0)) return 0;
  if (Number.isNaN(value)) return { $float: "NaN" };
  if (value === Infinity) return { $float: "Infinity" };
  if (value === -Infinity) return { $float: "-Infinity" };
  return value;
}

const FLOAT_WORDS = new Set(["NaN", "Infinity", "-Infinity"]);

export function asFloatWord(value: JsonExact): "NaN" | "Infinity" | "-Infinity" | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as { [key: string]: JsonExact };
  if (Object.keys(record).length !== 1 || typeof record.$float !== "string") return null;
  return FLOAT_WORDS.has(record.$float) ? (record.$float as "NaN" | "Infinity" | "-Infinity") : null;
}

export function parseJsonExact(text: string): JsonExact {
  if (text.length > JSON_EXACT_MAX_CHARS) throw new LocalToolError("too-long");
  const parser = new Parser(text.replace(/^\uFEFF/, ""));
  const value = parser.parseValue(1);
  parser.skipSpace();
  if (!parser.done) throw new LocalToolError("invalid");
  return value;
}

export function stringifyJsonExact(value: JsonExact): string {
  const out = writeValue(value, 0);
  if (out.length > JSON_EXACT_MAX_CHARS) throw new LocalToolError("too-long");
  return out;
}

class Parser {
  private index = 0;
  private readonly text: string;

  constructor(text: string) {
    this.text = text;
  }

  get done(): boolean {
    return this.index >= this.text.length;
  }

  skipSpace(): void {
    while (this.index < this.text.length && /\s/.test(this.text[this.index])) this.index++;
  }

  parseValue(depth: number): JsonExact {
    if (depth > JSON_EXACT_MAX_DEPTH) throw new LocalToolError("depth");
    this.skipSpace();
    const char = this.text[this.index];
    if (char === "{") return this.parseObject(depth);
    if (char === "[") return this.parseArray(depth);
    if (char === '"') return this.parseString();
    if (char === "t") return this.literal("true", true);
    if (char === "f") return this.literal("false", false);
    if (char === "n") return this.literal("null", null);
    if (char === "-" || (char >= "0" && char <= "9")) return this.parseNumber();
    throw new LocalToolError("invalid");
  }

  private literal(word: string, value: JsonExact): JsonExact {
    if (this.text.slice(this.index, this.index + word.length) !== word) throw new LocalToolError("invalid");
    this.index += word.length;
    return value;
  }

  private parseNumber(): number | bigint {
    const start = this.index;
    if (this.text[this.index] === "-") this.index++;
    if (this.text[this.index] === "0") this.index++;
    else if (this.text[this.index] >= "1" && this.text[this.index] <= "9") {
      while (this.text[this.index] >= "0" && this.text[this.index] <= "9") this.index++;
    } else throw new LocalToolError("invalid");
    let fractional = false;
    if (this.text[this.index] === ".") {
      fractional = true;
      this.index++;
      if (this.text[this.index] < "0" || this.text[this.index] > "9") throw new LocalToolError("invalid");
      while (this.text[this.index] >= "0" && this.text[this.index] <= "9") this.index++;
    }
    if (this.text[this.index] === "e" || this.text[this.index] === "E") {
      fractional = true;
      this.index++;
      if (this.text[this.index] === "+" || this.text[this.index] === "-") this.index++;
      if (this.text[this.index] < "0" || this.text[this.index] > "9") throw new LocalToolError("invalid");
      while (this.text[this.index] >= "0" && this.text[this.index] <= "9") this.index++;
    }
    const token = this.text.slice(start, this.index);
    if (!fractional) {
      const wide = BigInt(token);
      if (wide >= BigInt(Number.MIN_SAFE_INTEGER) && wide <= BigInt(Number.MAX_SAFE_INTEGER)) return Number(wide);
      return wide;
    }
    const value = Number(token);
    if (!Number.isFinite(value)) throw new LocalToolError("invalid");
    return value;
  }

  private parseString(): string {
    this.index++;
    let out = "";
    while (this.index < this.text.length) {
      const char = this.text[this.index++];
      if (char === '"') return out;
      if (char === "\\") {
        const esc = this.text[this.index++];
        if (esc === '"' || esc === "\\" || esc === "/") out += esc;
        else if (esc === "b") out += "\b";
        else if (esc === "f") out += "\f";
        else if (esc === "n") out += "\n";
        else if (esc === "r") out += "\r";
        else if (esc === "t") out += "\t";
        else if (esc === "u") {
          const hex = this.text.slice(this.index, this.index + 4);
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) throw new LocalToolError("invalid");
          this.index += 4;
          const code = parseInt(hex, 16);
          const next = this.text.slice(this.index, this.index + 6);
          if (code >= 0xd800 && code <= 0xdbff && next.startsWith("\\u")) {
            const low = next.slice(2);
            if (/^[0-9a-fA-F]{4}$/.test(low)) {
              const lowCode = parseInt(low, 16);
              if (lowCode >= 0xdc00 && lowCode <= 0xdfff) {
                this.index += 6;
                out += String.fromCharCode(code, lowCode);
                continue;
              }
            }
          }
          out += String.fromCharCode(code);
        } else throw new LocalToolError("invalid");
      } else if (char >= "\u0000" && char <= "\u001f") throw new LocalToolError("invalid");
      else out += char;
    }
    throw new LocalToolError("invalid");
  }

  private parseArray(depth: number): JsonExact[] {
    this.index++;
    const out: JsonExact[] = [];
    this.skipSpace();
    if (this.text[this.index] === "]") {
      this.index++;
      return out;
    }
    while (this.index < this.text.length) {
      out.push(this.parseValue(depth + 1));
      this.skipSpace();
      const mark = this.text[this.index++];
      if (mark === "]") return out;
      if (mark !== ",") throw new LocalToolError("invalid");
    }
    throw new LocalToolError("invalid");
  }

  private parseObject(depth: number): { [key: string]: JsonExact } {
    this.index++;
    const out: { [key: string]: JsonExact } = {};
    this.skipSpace();
    if (this.text[this.index] === "}") {
      this.index++;
      return out;
    }
    while (this.index < this.text.length) {
      this.skipSpace();
      if (this.text[this.index] !== '"') throw new LocalToolError("invalid");
      const key = this.parseString();
      this.skipSpace();
      if (this.text[this.index++] !== ":") throw new LocalToolError("invalid");
      out[key] = this.parseValue(depth + 1);
      this.skipSpace();
      const mark = this.text[this.index++];
      if (mark === "}") return out;
      if (mark !== ",") throw new LocalToolError("invalid");
    }
    throw new LocalToolError("invalid");
  }
}

function writeString(value: string): string {
  let out = '"';
  for (const char of value) {
    const code = char.charCodeAt(0);
    if (char === '"') out += '\\"';
    else if (char === "\\") out += "\\\\";
    else if (char === "\b") out += "\\b";
    else if (char === "\f") out += "\\f";
    else if (char === "\n") out += "\\n";
    else if (char === "\r") out += "\\r";
    else if (char === "\t") out += "\\t";
    else if (code < 0x20) out += `\\u${code.toString(16).padStart(4, "0")}`;
    else out += char;
  }
  return `${out}"`;
}

function writeValue(value: JsonExact, depth: number): string {
  if (depth > JSON_EXACT_MAX_DEPTH) throw new LocalToolError("depth");
  if (value === null) return "null";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "bigint") return value.toString();
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new LocalToolError("invalid");
    return Object.is(value, -0) ? "0" : String(value);
  }
  if (typeof value === "string") return writeString(value);
  const pad = "  ".repeat(depth + 1);
  const close = "  ".repeat(depth);
  if (Array.isArray(value)) {
    if (value.length === 0) return "[]";
    return `[\n${value.map((item) => `${pad}${writeValue(item, depth + 1)}`).join(",\n")}\n${close}]`;
  }
  const keys = Object.keys(value);
  if (keys.length === 0) return "{}";
  return `{\n${keys.map((key) => `${pad}${writeString(key)}: ${writeValue(value[key], depth + 1)}`).join(",\n")}\n${close}}`;
}
