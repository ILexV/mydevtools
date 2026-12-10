/**
 * Unicode inspection without a name database: code points, UTF-8 and UTF-16
 * bytes, NFC/NFD/NFKC/NFKD, \\u{ } escapes, invisible characters, and a short
 * homoglyph list used when the text also contains ASCII letters.
 */
import { LocalToolError } from "./local-tool-error.ts";

export interface UnicodeRow {
  /** The code point as a string. A surrogate pair is one row. */
  char: string;
  /** U+0041 style. */
  codePoint: string;
  utf8: string;
  utf16: string;
  /** Stable note tokens: invisible ids, or "confusable". */
  notes: string[];
}

export interface UnicodeReport {
  nfc: string;
  nfd: string;
  nfkc: string;
  nfkd: string;
  nfcChanged: boolean;
  nfdChanged: boolean;
  nfkcChanged: boolean;
  nfkdChanged: boolean;
  escaped: string;
  graphemes: number;
  total: number;
  /** Rows stop at 500. total is the full code-point count. */
  truncated: boolean;
  rows: UnicodeRow[];
}

const MAX_CHARS = 100_000;
const MAX_ROWS = 500;

const INVISIBLE = new Map<number, string>([
  [0x00AD, "soft-hyphen"],
  [0x034F, "cgj"],
  [0x061C, "al-mark"],
  [0x115F, "hangul-filler"],
  [0x1160, "hangul-filler"],
  [0x17B4, "khmer-vowel"],
  [0x17B5, "khmer-vowel"],
  [0x180E, "mvs"],
  [0x200B, "zwsp"],
  [0x200C, "zwnj"],
  [0x200D, "zwj"],
  [0x200E, "lrm"],
  [0x200F, "rlm"],
  [0x202A, "lre"],
  [0x202B, "rle"],
  [0x202C, "pdf"],
  [0x202D, "lro"],
  [0x202E, "rlo"],
  [0x2060, "wj"],
  [0x2061, "function"],
  [0x2062, "invisible-times"],
  [0x2063, "invisible-separator"],
  [0x2064, "invisible-plus"],
  [0x2066, "lri"],
  [0x2067, "rli"],
  [0x2068, "fsi"],
  [0x2069, "pdi"],
  [0x206A, "inhibit-swap"],
  [0x206B, "activate-swap"],
  [0x206C, "inhibit-arabic"],
  [0x206D, "activate-arabic"],
  [0x206E, "national-digit"],
  [0x206F, "nominal-digit"],
  [0xFEFF, "bom"],
  [0x00A0, "nbsp"],
  [0x202F, "narrow-nbsp"],
  [0x3000, "ideographic-space"],
]);

/** Letters that often stand in for ASCII in a mixed string. */
const CONFUSABLE = new Set<number>([
  0x0410, 0x0412, 0x0415, 0x0417, 0x0418, 0x041A, 0x041C, 0x041D, 0x041E, 0x0420, 0x0421, 0x0422, 0x0423, 0x0425,
  0x0430, 0x0435, 0x043E, 0x0440, 0x0441, 0x0443, 0x0445, 0x0456, 0x0458, 0x04BB,
  0x0391, 0x0392, 0x0395, 0x0396, 0x0397, 0x0399, 0x039A, 0x039C, 0x039D, 0x039F, 0x03A1, 0x03A4, 0x03A5, 0x03A7,
  0x03B1, 0x03BF, 0x03C1,
]);

function invisibleNote(code: number): string | null {
  const named = INVISIBLE.get(code);
  if (named) return named;
  if ((code >= 0xFE00 && code <= 0xFE0F) || (code >= 0xE0100 && code <= 0xE01EF)) return "variation";
  if (code >= 0xE0000 && code <= 0xE007F) return "tag";
  if (code <= 0x1F && code !== 0x09 && code !== 0x0A && code !== 0x0D) return "control";
  if (code >= 0x7F && code <= 0x9F) return "control";
  return null;
}

function hex(code: number, width: number): string {
  return code.toString(16).toUpperCase().padStart(width, "0");
}

function escapeCodePoint(code: number): string {
  if (code === 0x5C) return "\\\\";
  if (code === 0x09) return "\\t";
  if (code === 0x0A) return "\\n";
  if (code === 0x0D) return "\\r";
  if (code >= 0x20 && code <= 0x7E) return String.fromCodePoint(code);
  return `\\u{${code.toString(16).toUpperCase()}}`;
}

function countGraphemes(text: string): number {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
    let count = 0;
    for (const _ of segmenter.segment(text)) count += 1;
    return count;
  }
  return [...text].length;
}

/** Inspect one string. More than 100 000 characters is refused. The table shows the first 500 code points. */
export function inspectUnicode(input: string): UnicodeReport {
  if (input.length === 0) throw new LocalToolError("empty");
  if (input.length > MAX_CHARS) throw new LocalToolError("too-long");
  const points = [...input];
  const hasAsciiLetter = points.some((char) => /^[A-Za-z]$/.test(char));
  const rows: UnicodeRow[] = [];
  let escaped = "";
  for (const char of points) {
    const code = char.codePointAt(0) ?? 0;
    escaped += escapeCodePoint(code);
    if (rows.length >= MAX_ROWS) continue;
    const notes: string[] = [];
    const hidden = invisibleNote(code);
    if (hidden) notes.push(hidden);
    if (hasAsciiLetter && CONFUSABLE.has(code)) notes.push("confusable");
    const units: string[] = [];
    for (let index = 0; index < char.length; index += 1) units.push(hex(char.charCodeAt(index), 4));
    rows.push({
      char,
      codePoint: `U+${hex(code, code > 0xFFFF ? 6 : 4)}`,
      utf8: [...new TextEncoder().encode(char)].map((byte) => hex(byte, 2)).join(" "),
      utf16: units.join(" "),
      notes,
    });
  }
  const nfc = input.normalize("NFC");
  const nfd = input.normalize("NFD");
  const nfkc = input.normalize("NFKC");
  const nfkd = input.normalize("NFKD");
  return {
    nfc,
    nfd,
    nfkc,
    nfkd,
    nfcChanged: nfc !== input,
    nfdChanged: nfd !== input,
    nfkcChanged: nfkc !== input,
    nfkdChanged: nfkd !== input,
    escaped,
    graphemes: countGraphemes(input),
    total: points.length,
    truncated: points.length > MAX_ROWS,
    rows,
  };
}
