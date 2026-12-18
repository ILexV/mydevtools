import { bytesFromBase64, bytesToBase64, decodeUtf8, encodeUtf8 } from "./codec-bytes.ts";
import { encodeCsvRow } from "./explorer-delimited.ts";
import { JSON_EXACT_MAX_CHARS, parseJsonExact, stringifyJsonExact, type JsonExact } from "./json-exact.ts";
import { LocalToolError } from "./local-tool-error.ts";
import { MAX_RESIZE_DIMENSION } from "./image-tools.ts";

export type RecipeStep =
  | { op: "decode" | "encode" | "format" | "csv" | "strip" | "zip" }
  | { op: "select"; fields: string }
  | { op: "resize"; side: number }
  | { op: "webp"; quality: number };
export interface Recipe {
  version: 1;
  name: string;
  mode: "text" | "images";
  steps: RecipeStep[];
}

export const RECIPE_MAX_STEPS = 16;
export const RECIPE_OPERATIONS: Record<Recipe["mode"], readonly RecipeStep[]> = {
  text: [{ op: "decode" }, { op: "format" }, { op: "select", fields: "id, name" }, { op: "csv" }, { op: "encode" }],
  images: [{ op: "strip" }, { op: "resize", side: 1600 }, { op: "webp", quality: 82 }, { op: "zip" }],
};

function columnNames(fields: string): string[] {
  const names = fields.split(",").map((key) => key.trim());
  if (names.includes("") || new Set(names).size !== names.length) throw new LocalToolError("FieldsError");
  return names;
}

/** The same allowlist applies to file import, local storage and outbound documents. */
export function readRecipe(value: unknown): Recipe {
  const invalid = () => new LocalToolError("InvalidRecipe");
  if (!value || typeof value !== "object" || Object.keys(value).length !== 4) throw invalid();
  const { version, mode, name, steps } = value as Partial<Recipe>;
  if (version !== 1 || (mode !== "text" && mode !== "images") || typeof name !== "string" ||
      !name.trim() || name.length > 80 || /[\u0000-\u001f]/.test(name) || !Array.isArray(steps) ||
      !steps.length || steps.length > RECIPE_MAX_STEPS) throw invalid();
  const validated = steps.map((step, i): RecipeStep => {
    const template = RECIPE_OPERATIONS[mode].find(({ op }) => op === step?.op);
    if (!template || Object.keys(step).length !== Object.keys(template).length) throw invalid();
    switch (step.op) {
      case "select":
        if (typeof step.fields !== "string" || step.fields.length > 512 || /[\r\n]/.test(step.fields)) throw invalid();
        columnNames(step.fields);
        return { op: step.op, fields: step.fields };
      case "resize":
        if (!Number.isInteger(step.side) || step.side < 1 || step.side > MAX_RESIZE_DIMENSION) throw invalid();
        return { op: step.op, side: step.side };
      case "webp":
        if (!Number.isInteger(step.quality) || step.quality < 1 || step.quality > 100) throw invalid();
        return { op: step.op, quality: step.quality };
      case "zip":
        if (i !== steps.length - 1) throw new LocalToolError("ZipLast");
        return { op: step.op };
      default: return { op: step.op };
    }
  });
  return { version, mode, name: name.trim(), steps: validated };
}

type Row = Record<string, JsonExact>;

function rowsOf(value: JsonExact): Row[] {
  const rows = Array.isArray(value) ? value : [value];
  if (!rows.length || !rows.every((row): row is Row => !!row && typeof row === "object" && !Array.isArray(row))) {
    throw new LocalToolError("RowsError");
  }
  return rows;
}

/** Cap wide, sparse objects before expanding their keys into a rectangular table. */
function checkCells(rows: Row[], columns: number): void {
  if (rows.length * columns > JSON_EXACT_MAX_CHARS) throw new LocalToolError("TextLimit");
}

function project(value: JsonExact, fields: string): JsonExact {
  const rows = rowsOf(value);
  const names = columnNames(fields);
  checkCells(rows, names.length);
  const unseen = new Set(names);
  const result = rows.map((row) => {
    const out: Row = Object.create(null);
    for (const name of names) {
      if (!Object.hasOwn(row, name)) continue;
      unseen.delete(name);
      out[name] = row[name];
    }
    return out;
  });
  if (unseen.size) throw new LocalToolError("FieldsError");
  return Array.isArray(value) ? result : result[0];
}

function csv(value: JsonExact, fields?: string): string {
  const rows = rowsOf(value);
  const keys = fields ? columnNames(fields) : [...new Set(rows.flatMap(Object.keys))];
  if (!keys.length) throw new LocalToolError("RowsError");
  checkCells(rows, keys.length);
  const lines = [encodeCsvRow(keys)];
  for (const row of rows) {
    lines.push(keys.map((key) => {
      const cell = Object.hasOwn(row, key) ? row[key] : null;
      if (cell === null) return "";
      // Protect strings from spreadsheet formulas without changing negative numbers.
      if (typeof cell === "string") return encodeCsvRow([cell]);
      if (typeof cell === "object") return encodeCsvRow([stringifyJsonExact(cell)]);
      return String(cell);
    }).join(","));
  }
  return lines.join("\r\n");
}

/** Every stage consumes the previous stage's text, including in reordered chains. */
export function transformText(input: string, step: RecipeStep, previous?: RecipeStep): string {
  if (input.length > JSON_EXACT_MAX_CHARS) throw new LocalToolError("TextLimit");
  let output: string;
  switch (step.op) {
    case "decode": {
      const text = input.replace(/\s/g, "");
      if (!/^[A-Za-z0-9+/_-]+={0,2}$/.test(text) || (text.endsWith("=") && text.length % 4)) {
        throw new LocalToolError("DecodeError");
      }
      output = decodeUtf8(bytesFromBase64(text));
      break;
    }
    case "encode": output = bytesToBase64(encodeUtf8(input)); break;
    case "format": output = stringifyJsonExact(parseJsonExact(input)); break;
    case "select": output = stringifyJsonExact(project(parseJsonExact(input), step.fields)); break;
    case "csv": output = csv(parseJsonExact(input), previous?.op === "select" ? previous.fields : undefined); break;
    default: throw new LocalToolError("InvalidRecipe");
  }
  if (output.length > JSON_EXACT_MAX_CHARS) throw new LocalToolError("TextLimit");
  return output;
}
