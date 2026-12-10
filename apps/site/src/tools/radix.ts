/**
 * Integer base conversion, including a fixed word width and two's complement.
 * Bases run from 2 through 36. A width of 0 means the mathematical integer,
 * with a minus sign. A positive width shows the bit pattern, padded, and the
 * signed checkbox reads that pattern as two's complement.
 */
import { LocalToolError } from "./local-tool-error.ts";

const DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz";

export type RadixWidth = 0 | 8 | 16 | 32 | 64;

export interface RadixResult {
  /** Signed reading when a width and the signed option are on, otherwise the integer. */
  decimal: string;
  binary: string;
  octal: string;
  hex: string;
  /** The same value in the requested target base. */
  target: string;
}

function parseMagnitude(body: string, base: number): bigint {
  const alphabet = DIGITS.slice(0, base);
  let value = 0n;
  const step = BigInt(base);
  for (const char of body) {
    const digit = alphabet.indexOf(char);
    if (digit < 0) throw new LocalToolError("bad-digit");
    value = value * step + BigInt(digit);
  }
  return value;
}

function formatDigits(value: bigint, base: number, minDigits: number): string {
  const alphabet = DIGITS.slice(0, base);
  if (value < 0n) return `-${formatDigits(-value, base, 1)}`;
  let text = "";
  let rest = value;
  const step = BigInt(base);
  do {
    text = alphabet[Number(rest % step)] + text;
    rest /= step;
  } while (rest > 0n);
  return text.padStart(minDigits, "0");
}

/** Convert one integer between bases. Throws LocalToolError for empty, bad digits, or a value that does not fit the word. */
export function convertRadix(input: string, fromBase: number, toBase: number, width: RadixWidth, signed: boolean): RadixResult {
  if (!Number.isInteger(fromBase) || fromBase < 2 || fromBase > 36 || !Number.isInteger(toBase) || toBase < 2 || toBase > 36) {
    throw new LocalToolError("bad-base");
  }
  let body = input.trim().replace(/_/g, "");
  if (!body) throw new LocalToolError("empty");
  if (body.length > 4096) throw new LocalToolError("too-long");
  let negative = false;
  if (body[0] === "+" || body[0] === "-") {
    negative = body[0] === "-";
    body = body.slice(1);
  }
  body = body.toLowerCase();
  if (fromBase === 16 && body.startsWith("0x")) body = body.slice(2);
  else if (fromBase === 2 && body.startsWith("0b")) body = body.slice(2);
  else if (fromBase === 8 && body.startsWith("0o")) body = body.slice(2);
  if (!body) throw new LocalToolError("bad-digit");

  const magnitude = parseMagnitude(body, fromBase);
  const value = negative ? -magnitude : magnitude;

  if (width === 0) {
    return {
      decimal: value.toString(10),
      binary: formatDigits(value, 2, 1),
      octal: formatDigits(value, 8, 1),
      hex: formatDigits(value, 16, 1),
      target: formatDigits(value, toBase, 1),
    };
  }

  const mod = 1n << BigInt(width);
  let pattern: bigint;
  if (value < 0n) {
    if (!signed || value < -(mod >> 1n)) throw new LocalToolError("overflow");
    pattern = mod + value;
  } else if (value >= mod) {
    throw new LocalToolError("overflow");
  } else {
    pattern = value;
  }
  const decimal = signed && pattern >= (mod >> 1n) ? pattern - mod : pattern;
  return {
    decimal: decimal.toString(10),
    binary: formatDigits(pattern, 2, width),
    octal: formatDigits(pattern, 8, Math.ceil(width / 3)),
    hex: formatDigits(pattern, 16, width / 4),
    target: formatDigits(pattern, toBase, 1),
  };
}
