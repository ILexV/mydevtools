/**
 * One-page line edits: trim, drop blanks, stable unique, sort, and choose LF or CRLF.
 * The split keeps a blank line between two breaks. A trailing break does not add an extra empty line.
 */
import { LocalToolError } from "./local-tool-error.ts";

export type LineSort = "none" | "asc" | "desc" | "numeric" | "numeric-desc";
export type LineEnding = "lf" | "crlf";

export interface LineOptions {
  trim: boolean;
  unique: boolean;
  sort: LineSort;
  /** Unique and text sort. Numeric sort always compares the numbers. */
  caseSensitive: boolean;
  dropEmpty: boolean;
  ending: LineEnding;
}

export interface LineResult {
  text: string;
  before: number;
  after: number;
}

const MAX_CHARS = 1_000_000;

function numericValue(line: string): number | null {
  const text = line.trim();
  if (!text) return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

/** Apply the selected line edits. The result ends with the chosen break when it has at least one line. */
export function transformLines(input: string, options: LineOptions): LineResult {
  if (input.length > MAX_CHARS) throw new LocalToolError("too-long");
  const trailing = input.endsWith("\n") || input.endsWith("\r");
  let lines = input.split(/\r\n|\n|\r/);
  if (trailing && lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
  if (input.length === 0) lines = [];
  const before = lines.length;
  if (options.trim) lines = lines.map((line) => line.trim());
  if (options.dropEmpty) lines = lines.filter((line) => line.length > 0);
  if (options.unique) {
    const seen = new Set<string>();
    const next: string[] = [];
    for (const line of lines) {
      const key = options.caseSensitive ? line : line.toLocaleLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      next.push(line);
    }
    lines = next;
  }
  if (options.sort !== "none") {
    const textDir = options.sort === "desc" || options.sort === "numeric-desc" ? -1 : 1;
    const numeric = options.sort === "numeric" || options.sort === "numeric-desc";
    lines = [...lines].sort((left, right) => {
      if (numeric) {
        const a = numericValue(left);
        const b = numericValue(right);
        if (a !== null && b !== null && a !== b) return (a - b) * textDir;
        if (a !== null && b === null) return -1;
        if (a === null && b !== null) return 1;
      }
      const cmp = options.caseSensitive ? left.localeCompare(right) : left.localeCompare(right, undefined, { sensitivity: "accent" });
      return cmp * textDir;
    });
  }
  const ending = options.ending === "crlf" ? "\r\n" : "\n";
  return {
    text: lines.length === 0 ? "" : `${lines.join(ending)}${ending}`,
    before,
    after: lines.length,
  };
}
