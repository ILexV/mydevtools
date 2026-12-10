/**
 * TOML check and format. Comments are dropped. Tables stay in source order.
 * Strings are re-emitted as basic strings. Integers become decimal.
 * A value that this parser does not recognize is an error, not a guess.
 */
import { LocalToolError } from "./local-tool-error.ts";

type TomlNode =
  | { kind: "string"; value: string }
  | { kind: "int"; value: string }
  | { kind: "float"; value: string }
  | { kind: "bool"; value: boolean }
  | { kind: "date"; value: string }
  | { kind: "array"; items: TomlNode[] }
  | { kind: "inline"; entries: Entry[] }
  | { kind: "table"; entries: Entry[]; explicit: boolean }
  | { kind: "table-array"; items: Entry[][] };

type Entry = [string, TomlNode];

const MAX_CHARS = 1_000_000;

class Parser {
  private index = 0;
  private line = 1;
  private column = 1;
  private readonly source: string;

  constructor(source: string) {
    this.source = source;
  }

  document(): TomlNode {
    const root: TomlNode = { kind: "table", entries: [], explicit: true };
    let current = root;
    while (!this.eof()) {
      this.skipBlank();
      if (this.eof()) break;
      if (this.peek() === "[") {
        current = this.header(root);
        continue;
      }
      const keys = this.key();
      this.skipSpace(false);
      if (this.peek() !== "=") this.fail("invalid");
      this.bump();
      const value = this.value();
      this.assign(current, keys, value);
      this.endStatement();
    }
    return root;
  }

  private header(root: Extract<TomlNode, { kind: "table" }>): Extract<TomlNode, { kind: "table" }> {
    this.bump();
    const array = this.peek() === "[";
    if (array) this.bump();
    const keys = this.key();
    this.skipSpace(false);
    if (this.peek() !== "]") this.fail("invalid");
    this.bump();
    if (array) {
      if (this.peek() !== "]") this.fail("invalid");
      this.bump();
    }
    this.endStatement();
    return array ? this.openArray(root, keys) : this.openTable(root, keys);
  }

  private openTable(root: Extract<TomlNode, { kind: "table" }>, keys: string[]): Extract<TomlNode, { kind: "table" }> {
    let table = root;
    for (let i = 0; i < keys.length; i += 1) {
      const key = keys[i]!;
      const last = i === keys.length - 1;
      const found = table.entries.find((entry) => entry[0] === key);
      if (!found) {
        const created: TomlNode = { kind: "table", entries: [], explicit: last };
        table.entries.push([key, created]);
        table = created;
        continue;
      }
      // [products.extra] after [[products]] belongs to the last array item.
      if (found[1].kind === "table-array") {
        if (last) this.fail("invalid");
        const item = found[1].items[found[1].items.length - 1];
        if (!item) this.fail("invalid");
        table = { kind: "table", entries: item, explicit: true };
        continue;
      }
      if (found[1].kind !== "table") this.fail("invalid");
      if (last && found[1].explicit) this.fail("invalid");
      if (last) found[1].explicit = true;
      table = found[1];
    }
    return table;
  }

  private openArray(root: Extract<TomlNode, { kind: "table" }>, keys: string[]): Extract<TomlNode, { kind: "table" }> {
    let table = root;
    for (let i = 0; i < keys.length - 1; i += 1) {
      const key = keys[i]!;
      const found = table.entries.find((entry) => entry[0] === key);
      if (!found) {
        const created: TomlNode = { kind: "table", entries: [], explicit: false };
        table.entries.push([key, created]);
        table = created;
      } else if (found[1].kind === "table") {
        table = found[1];
      } else if (found[1].kind === "table-array") {
        const item = found[1].items[found[1].items.length - 1];
        if (!item) this.fail("invalid");
        table = { kind: "table", entries: item, explicit: true };
      } else this.fail("invalid");
    }
    const key = keys[keys.length - 1]!;
    const found = table.entries.find((entry) => entry[0] === key);
    let list: Extract<TomlNode, { kind: "table-array" }>;
    if (!found) {
      list = { kind: "table-array", items: [] };
      table.entries.push([key, list]);
    } else if (found[1].kind === "table-array") {
      list = found[1];
    } else this.fail("invalid");
    const item: Entry[] = [];
    list.items.push(item);
    return { kind: "table", entries: item, explicit: true };
  }

  private assign(table: Extract<TomlNode, { kind: "table" }>, keys: string[], value: TomlNode): void {
    let current = table;
    for (let i = 0; i < keys.length - 1; i += 1) {
      const key = keys[i]!;
      const found = current.entries.find((entry) => entry[0] === key);
      if (!found) {
        const created: TomlNode = { kind: "table", entries: [], explicit: false };
        current.entries.push([key, created]);
        current = created;
      } else if (found[1].kind === "table") {
        current = found[1];
      } else this.fail("invalid");
    }
    const key = keys[keys.length - 1]!;
    if (current.entries.some((entry) => entry[0] === key)) this.fail("invalid");
    current.entries.push([key, value]);
  }

  private key(): string[] {
    const parts = [this.keyPart()];
    for (;;) {
      this.skipSpace(false);
      if (this.peek() !== ".") break;
      this.bump();
      this.skipSpace(false);
      parts.push(this.keyPart());
    }
    return parts;
  }

  private keyPart(): string {
    if (this.peek() === '"') return this.basicString(false);
    if (this.peek() === "'") return this.literalString(false);
    const start = this.index;
    while (/[A-Za-z0-9_-]/.test(this.peek())) this.bump();
    if (this.index === start) this.fail("invalid");
    return this.source.slice(start, this.index);
  }

  private value(): TomlNode {
    this.skipSpace(true);
    const char = this.peek();
    if (char === '"') return { kind: "string", value: this.basicString(this.source.startsWith('"""', this.index)) };
    if (char === "'") return { kind: "string", value: this.literalString(this.source.startsWith("'''", this.index)) };
    if (char === "[") return this.array();
    if (char === "{") return this.inline();
    if (this.source.startsWith("true", this.index) && !/[A-Za-z0-9_]/.test(this.source[this.index + 4] ?? "")) {
      this.index += 4;
      this.column += 4;
      return { kind: "bool", value: true };
    }
    if (this.source.startsWith("false", this.index) && !/[A-Za-z0-9_]/.test(this.source[this.index + 5] ?? "")) {
      this.index += 5;
      this.column += 5;
      return { kind: "bool", value: false };
    }
    return this.numberOrDate();
  }

  private array(): TomlNode {
    this.bump();
    const items: TomlNode[] = [];
    for (;;) {
      this.skipSpace(true);
      if (this.peek() === "]") {
        this.bump();
        return { kind: "array", items };
      }
      items.push(this.value());
      this.skipSpace(true);
      if (this.peek() === ",") {
        this.bump();
        continue;
      }
      if (this.peek() === "]") {
        this.bump();
        return { kind: "array", items };
      }
      this.fail("invalid");
    }
  }

  private inline(): TomlNode {
    this.bump();
    const entries: Entry[] = [];
    for (;;) {
      this.skipSpace(true);
      if (this.peek() === "}") {
        if (entries.length === 0) {
          this.bump();
          return { kind: "inline", entries };
        }
        this.fail("invalid");
      }
      const keys = this.key();
      this.skipSpace(true);
      if (this.peek() !== "=") this.fail("invalid");
      this.bump();
      const value = this.value();
      this.putInline(entries, keys, value);
      this.skipSpace(true);
      if (this.peek() === ",") {
        this.bump();
        this.skipSpace(true);
        if (this.peek() === "}") this.fail("invalid");
        continue;
      }
      if (this.peek() === "}") {
        this.bump();
        return { kind: "inline", entries };
      }
      this.fail("invalid");
    }
  }

  private putInline(entries: Entry[], keys: string[], value: TomlNode): void {
    let list = entries;
    for (let i = 0; i < keys.length - 1; i += 1) {
      const key = keys[i]!;
      let found = list.find((entry) => entry[0] === key);
      if (!found) {
        found = [key, { kind: "inline", entries: [] }];
        list.push(found);
      }
      if (found[1].kind !== "inline") this.fail("invalid");
      list = found[1].entries;
    }
    const key = keys[keys.length - 1]!;
    if (list.some((entry) => entry[0] === key)) this.fail("invalid");
    list.push([key, value]);
  }

  private numberOrDate(): TomlNode {
    const start = this.index;
    const startColumn = this.column;
    if (/[0-9]/.test(this.peek())) {
      const date = this.tryDate();
      if (date) return { kind: "date", value: date };
      this.index = start;
      this.column = startColumn;
    }
    let text = "";
    const take = () => {
      text += this.peek();
      this.bump();
    };
    if (this.peek() === "+" || this.peek() === "-") take();
    const rest = this.source.slice(this.index).toLowerCase();
    if (rest.startsWith("inf")) {
      this.index += 3;
      this.column += 3;
      return { kind: "float", value: `${text === "-" ? "-" : ""}inf` };
    }
    if (rest.startsWith("nan")) {
      this.index += 3;
      this.column += 3;
      return { kind: "float", value: "nan" };
    }
    if (this.source.startsWith("0x", this.index) || this.source.startsWith("0o", this.index) || this.source.startsWith("0b", this.index)) {
      const base = this.source[this.index + 1] === "x" ? 16 : this.source[this.index + 1] === "o" ? 8 : 2;
      this.index += 2;
      this.column += 2;
      const digits = this.digits(base);
      if (!digits) this.fail("invalid");
      const sign = text === "-" ? "-" : "";
      return { kind: "int", value: `${sign}${parseIntSafe(digits, base)}` };
    }
    const whole = this.digits(10);
    if (!whole && text !== "") this.fail("invalid");
    let float = false;
    if (this.peek() === ".") {
      float = true;
      this.bump();
      const frac = this.digits(10);
      if (!frac) this.fail("invalid");
      text += `${whole}.${frac}`;
    } else text += whole;
    if (this.peek() === "e" || this.peek() === "E") {
      float = true;
      this.bump();
      let exp = "";
      if (this.peek() === "+" || this.peek() === "-") {
        exp += this.peek();
        this.bump();
      }
      const digits = this.digits(10);
      if (!digits) this.fail("invalid");
      text += `e${exp}${digits}`;
    }
    if (!text || text === "+" || text === "-") this.fail("invalid");
    if (float) return { kind: "float", value: text.replace(/^\+/, "") };
    const sign = text.startsWith("-") ? "-" : "";
    const digits = text.replace(/^[+-]/, "");
    return { kind: "int", value: `${sign}${BigInt(digits).toString(10)}` };
  }

  private tryDate(): string | null {
    const slice = this.source.slice(this.index, this.index + 64);
    const match = /^(?:\d{4}-\d{2}-\d{2}(?:[Tt ][0-9:.]+(?:[Zz]|[+-]\d{2}:\d{2})?)?|\d{2}:\d{2}:\d{2}(?:\.\d+)?)(?![\w-])/.exec(slice);
    if (!match) return null;
    this.index += match[0].length;
    this.column += match[0].length;
    return match[0].replace(" ", "T");
  }

  private digits(base: number): string {
    const alphabet = base === 16 ? /[0-9A-Fa-f_]/ : base === 8 ? /[0-7_]/ : base === 2 ? /[01_]/ : /[0-9_]/;
    let text = "";
    let digits = "";
    while (alphabet.test(this.peek())) {
      if (this.peek() !== "_") digits += this.peek();
      text += this.peek();
      this.bump();
    }
    if (text.startsWith("_") || text.endsWith("_") || text.includes("__")) this.fail("invalid");
    return digits;
  }

  private basicString(multi: boolean): string {
    if (multi) {
      this.index += 3;
      this.column += 3;
    } else this.bump();
    let text = "";
    if (multi && this.peek() === "\n") this.bump();
    else if (multi && this.peek() === "\r") {
      this.bump();
      if (this.peek() === "\n") this.bump();
    }
    while (!this.eof()) {
      if (!multi && (this.peek() === "\n" || this.peek() === "\r")) this.fail("invalid");
      if (multi && this.source.startsWith('"""', this.index)) {
        this.index += 3;
        this.column += 3;
        return text;
      }
      if (!multi && this.peek() === '"') {
        this.bump();
        return text;
      }
      if (this.peek() === "\\") {
        this.bump();
        const escaped = this.peek();
        const map: Record<string, string> = { b: "\b", t: "\t", n: "\n", f: "\f", r: "\r", '"': '"', "\\": "\\" };
        if (escaped === "u" || escaped === "U") {
          this.bump();
          const width = escaped === "u" ? 4 : 8;
          const hex = this.source.slice(this.index, this.index + width);
          if (!/^[0-9A-Fa-f]+$/.test(hex) || hex.length !== width) this.fail("invalid");
          this.index += width;
          this.column += width;
          text += String.fromCodePoint(Number.parseInt(hex, 16));
          continue;
        }
        if (multi && (escaped === "\n" || escaped === "\r" || escaped === " " || escaped === "\t")) {
          while (this.peek() === " " || this.peek() === "\t" || this.peek() === "\n" || this.peek() === "\r") this.bump();
          continue;
        }
        if (!(escaped in map)) this.fail("invalid");
        text += map[escaped];
        this.bump();
        continue;
      }
      text += this.peek();
      this.bump();
    }
    this.fail("invalid");
  }

  private literalString(multi: boolean): string {
    if (multi) {
      this.index += 3;
      this.column += 3;
    } else this.bump();
    let text = "";
    if (multi && this.peek() === "\n") this.bump();
    while (!this.eof()) {
      if (!multi && (this.peek() === "\n" || this.peek() === "\r")) this.fail("invalid");
      if (multi && this.source.startsWith("'''", this.index)) {
        this.index += 3;
        this.column += 3;
        return text;
      }
      if (!multi && this.peek() === "'") {
        this.bump();
        return text;
      }
      text += this.peek();
      this.bump();
    }
    this.fail("invalid");
  }

  private endStatement(): void {
    this.skipSpace(false);
    if (this.peek() === "#") this.comment();
    if (this.eof()) return;
    if (this.peek() === "\n" || this.peek() === "\r") {
      this.bump();
      return;
    }
    this.fail("invalid");
  }

  private skipBlank(): void {
    for (;;) {
      this.skipSpace(true);
      if (this.peek() !== "#") return;
      this.comment();
    }
  }

  private skipSpace(newlines: boolean): void {
    for (;;) {
      const char = this.peek();
      if (char === " " || char === "\t") this.bump();
      else if (newlines && (char === "\n" || char === "\r")) this.bump();
      else if (newlines && char === "#") this.comment();
      else return;
    }
  }

  private comment(): void {
    while (!this.eof() && this.peek() !== "\n" && this.peek() !== "\r") this.bump();
  }

  private peek(): string {
    return this.source[this.index] ?? "";
  }

  private eof(): boolean {
    return this.index >= this.source.length;
  }

  private bump(): string {
    const char = this.source[this.index] ?? "";
    this.index += 1;
    if (char === "\n") {
      this.line += 1;
      this.column = 1;
    } else this.column += 1;
    return char;
  }

  private fail(code: string): never {
    throw new LocalToolError(code, this.line, this.column);
  }
}

function parseIntSafe(digits: string, base: number): string {
  return BigInt(digits ? `0${base === 16 ? "x" : base === 8 ? "o" : base === 2 ? "b" : ""}${base === 10 ? digits : digits}` : "0").toString(10);
}

function quote(value: string): string {
  let text = "";
  for (const char of value) {
    const code = char.codePointAt(0) ?? 0;
    if (char === "\\") text += "\\\\";
    else if (char === '"') text += '\\"';
    else if (char === "\n") text += "\\n";
    else if (char === "\r") text += "\\r";
    else if (char === "\t") text += "\\t";
    else if (code < 0x20) text += `\\u${code.toString(16).padStart(4, "0")}`;
    else text += char;
  }
  return `"${text}"`;
}

function bare(key: string): string {
  return /^[A-Za-z0-9_-]+$/.test(key) ? key : quote(key);
}

function emitValue(node: TomlNode): string {
  if (node.kind === "string") return quote(node.value);
  if (node.kind === "bool") return node.value ? "true" : "false";
  if (node.kind === "int" || node.kind === "float" || node.kind === "date") return node.value;
  if (node.kind === "array") {
    const items = node.items.map(emitValue);
    const line = `[${items.join(", ")}]`;
    return line.length <= 80 ? line : `[\n${items.map((item) => `  ${item}`).join(",\n")}\n]`;
  }
  if (node.kind === "inline") return `{ ${node.entries.map(([key, value]) => `${bare(key)} = ${emitValue(value)}`).join(", ")} }`;
  return "";
}

function emitTable(entries: Entry[], prefix: string[]): string[] {
  const lines: string[] = [];
  const values = entries.filter((entry) => entry[1].kind !== "table" && entry[1].kind !== "table-array");
  const header = prefix.length > 0 ? `[${prefix.map(bare).join(".")}]` : "";
  const onlyChildren = prefix.length > 0 && values.length === 0
    && entries.some((entry) => entry[1].kind === "table" || entry[1].kind === "table-array");
  if (header && !onlyChildren) lines.push(header);
  for (const [key, value] of values) lines.push(`${bare(key)} = ${emitValue(value)}`);
  for (const [key, value] of entries) {
    if (value.kind !== "table" && value.kind !== "table-array") continue;
    const path = [...prefix, key];
    if (value.kind === "table") {
      if (lines.length && lines[lines.length - 1] !== "") lines.push("");
      lines.push(...emitTable(value.entries, path));
      continue;
    }
    const itemHeader = `[${path.map(bare).join(".")}]`;
    for (const item of value.items) {
      if (lines.length && lines[lines.length - 1] !== "") lines.push("");
      lines.push(`[[${path.map(bare).join(".")}]]`);
      const body = emitTable(item, path);
      if (body[0] === itemHeader) body.shift();
      if (body[0] === "") body.shift();
      lines.push(...body);
    }
  }
  return lines;
}

/** Parse TOML and return the formatted document. Throws LocalToolError("invalid") with a line and column. */
export function formatToml(input: string): string {
  if (input.length > MAX_CHARS) throw new LocalToolError("too-long");
  if (!input.trim()) throw new LocalToolError("empty");
  const root = new Parser(input).document();
  if (root.kind !== "table") throw new LocalToolError("invalid");
  const lines = emitTable(root.entries, []);
  return `${lines.filter((line, index) => line !== "" || (index > 0 && lines[index - 1] !== "")).join("\n")}\n`;
}

/** Parse TOML and return nothing when it is valid. */
export function validateToml(input: string): void {
  formatToml(input);
}
