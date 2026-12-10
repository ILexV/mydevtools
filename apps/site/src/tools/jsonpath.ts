/**
 * A JSONPath subset: dot and bracket names, wildcards, slices, unions,
 * recursive descent, and filters with comparisons and && / ||.
 * No script expressions and no functions. Paths in the result use brackets.
 */
import { LocalToolError } from "./local-tool-error.ts";

export interface JsonPathMatch {
  path: string;
  value: unknown;
}

type Segment =
  | { kind: "prop"; name: string }
  | { kind: "wild" }
  | { kind: "recurse"; name: string }
  | { kind: "index"; index: number }
  | { kind: "slice"; start?: number; end?: number; step?: number }
  | { kind: "multi"; parts: Segment[] }
  | { kind: "filter"; test: Filter };

type Filter =
  | { kind: "cmp"; left: string[]; op: string; right: FilterValue }
  | { kind: "and"; left: Filter; right: Filter }
  | { kind: "or"; left: Filter; right: Filter }
  | { kind: "exists"; path: string[] };

type FilterValue = string | number | boolean | null | { path: string[] };

interface Node {
  path: string;
  value: unknown;
}

const MAX_DOCUMENT = 1_000_000;
const MAX_MATCHES = 10_000;

class PathParser {
  private index = 0;
  private readonly source: string;

  constructor(source: string) {
    this.source = source;
  }

  parse(): Segment[] {
    this.skip();
    if (this.peek() !== "$") throw new LocalToolError("invalid-path");
    this.index += 1;
    const segments: Segment[] = [];
    while (this.skip(), this.index < this.source.length) {
      const char = this.peek();
      if (char === ".") segments.push(this.dot());
      else if (char === "[") segments.push(this.bracket());
      else throw new LocalToolError("invalid-path");
    }
    return segments;
  }

  private peek(): string {
    return this.source[this.index] ?? "";
  }

  private skip(): void {
    while (this.peek() === " " || this.peek() === "\n" || this.peek() === "\t" || this.peek() === "\r") this.index += 1;
  }

  private dot(): Segment {
    this.index += 1;
    if (this.peek() === ".") {
      this.index += 1;
      this.skip();
      if (this.peek() === "*") {
        this.index += 1;
        return { kind: "recurse", name: "*" };
      }
      return { kind: "recurse", name: this.identifier() };
    }
    this.skip();
    if (this.peek() === "*") {
      this.index += 1;
      return { kind: "wild" };
    }
    return { kind: "prop", name: this.identifier() };
  }

  private identifier(): string {
    const start = this.index;
    while (/[A-Za-z0-9_$]/.test(this.peek()) || (this.peek() !== "" && (this.peek().codePointAt(0) ?? 0) > 127)) this.index += 1;
    if (this.index === start) throw new LocalToolError("invalid-path");
    return this.source.slice(start, this.index);
  }

  private bracket(): Segment {
    this.index += 1;
    this.skip();
    if (this.peek() === "*") {
      this.index += 1;
      this.closeBracket();
      return { kind: "wild" };
    }
    if (this.peek() === "?") return { kind: "filter", test: this.filter() };
    if (this.peek() === "'" || this.peek() === '"') return this.names();
    return this.indexes();
  }

  private closeBracket(): void {
    this.skip();
    if (this.peek() !== "]") throw new LocalToolError("invalid-path");
    this.index += 1;
  }

  private names(): Segment {
    const names: Segment[] = [];
    while (this.peek() === "'" || this.peek() === '"') {
      names.push({ kind: "prop", name: this.quoted() });
      this.skip();
      if (this.peek() === ",") {
        this.index += 1;
        this.skip();
        continue;
      }
      break;
    }
    this.closeBracket();
    return names.length === 1 ? names[0]! : { kind: "multi", parts: names };
  }

  private quoted(): string {
    const quote = this.peek();
    this.index += 1;
    let text = "";
    while (this.index < this.source.length && this.peek() !== quote) {
      if (this.peek() === "\\") {
        this.index += 1;
        const escaped = this.peek();
        text += escaped === "n" ? "\n" : escaped === "t" ? "\t" : escaped;
        this.index += 1;
        continue;
      }
      text += this.peek();
      this.index += 1;
    }
    if (this.peek() !== quote) throw new LocalToolError("invalid-path");
    this.index += 1;
    return text;
  }

  private indexes(): Segment {
    const parts: Segment[] = [];
    while (this.peek() !== "]" && this.index < this.source.length) {
      parts.push(this.sliceOrIndex());
      this.skip();
      if (this.peek() === ",") {
        this.index += 1;
        this.skip();
        continue;
      }
      break;
    }
    this.closeBracket();
    if (parts.length === 0) throw new LocalToolError("invalid-path");
    return parts.length === 1 ? parts[0]! : { kind: "multi", parts };
  }

  private sliceOrIndex(): Segment {
    const start = this.readBound();
    this.skip();
    if (this.peek() !== ":") {
      if (start === undefined) throw new LocalToolError("invalid-path");
      return { kind: "index", index: start };
    }
    this.index += 1;
    const end = this.readBound();
    let step: number | undefined;
    this.skip();
    if (this.peek() === ":") {
      this.index += 1;
      step = this.readBound();
    }
    return { kind: "slice", start, end, step };
  }

  private readBound(): number | undefined {
    this.skip();
    if (this.peek() !== "-" && !/[0-9]/.test(this.peek())) return undefined;
    const negative = this.peek() === "-";
    if (negative) this.index += 1;
    const start = this.index;
    while (/[0-9]/.test(this.peek())) this.index += 1;
    if (this.index === start) throw new LocalToolError("invalid-path");
    const value = Number(this.source.slice(start, this.index));
    return negative ? -value : value;
  }

  private filter(): Filter {
    this.index += 1;
    this.skip();
    if (this.peek() !== "(") throw new LocalToolError("invalid-path");
    this.index += 1;
    const test = this.filterOr();
    this.skip();
    if (this.peek() !== ")") throw new LocalToolError("invalid-path");
    this.index += 1;
    this.closeBracket();
    return test;
  }

  private filterOr(): Filter {
    let left = this.filterAnd();
    for (;;) {
      this.skip();
      if (this.source.startsWith("||", this.index)) {
        this.index += 2;
        left = { kind: "or", left, right: this.filterAnd() };
      } else break;
    }
    return left;
  }

  private filterAnd(): Filter {
    let left = this.filterTerm();
    for (;;) {
      this.skip();
      if (this.source.startsWith("&&", this.index)) {
        this.index += 2;
        left = { kind: "and", left, right: this.filterTerm() };
      } else break;
    }
    return left;
  }

  private filterTerm(): Filter {
    this.skip();
    if (this.peek() !== "@") throw new LocalToolError("invalid-path");
    this.index += 1;
    const path = this.filterPath();
    this.skip();
    const op = this.operator();
    if (!op) return { kind: "exists", path };
    this.skip();
    return { kind: "cmp", left: path, op, right: this.filterValue() };
  }

  private filterPath(): string[] {
    const names: string[] = [];
    for (;;) {
      if (this.peek() === ".") {
        this.index += 1;
        names.push(this.identifier());
      } else if (this.peek() === "[") {
        this.index += 1;
        this.skip();
        names.push(this.quoted());
        this.closeBracket();
      } else break;
    }
    return names;
  }

  private operator(): string | null {
    const ops = ["==", "!=", "<=", ">=", "<", ">"];
    for (const op of ops) {
      if (this.source.startsWith(op, this.index)) {
        this.index += op.length;
        return op;
      }
    }
    return null;
  }

  private filterValue(): FilterValue {
    this.skip();
    if (this.peek() === "@") {
      this.index += 1;
      return { path: this.filterPath() };
    }
    if (this.peek() === "'" || this.peek() === '"') return this.quoted();
    if (this.source.startsWith("true", this.index)) {
      this.index += 4;
      return true;
    }
    if (this.source.startsWith("false", this.index)) {
      this.index += 5;
      return false;
    }
    if (this.source.startsWith("null", this.index)) {
      this.index += 4;
      return null;
    }
    const start = this.index;
    if (this.peek() === "-") this.index += 1;
    while (/[0-9]/.test(this.peek())) this.index += 1;
    if (this.peek() === ".") {
      this.index += 1;
      while (/[0-9]/.test(this.peek())) this.index += 1;
    }
    if (this.index === start || this.source[this.index - 1] === "-") throw new LocalToolError("invalid-path");
    return Number(this.source.slice(start, this.index));
  }
}

function childPath(parent: string, key: string | number): string {
  return `${parent}[${typeof key === "number" ? key : JSON.stringify(key)}]`;
}

function children(node: Node): Node[] {
  if (Array.isArray(node.value)) {
    return node.value.map((value, index) => ({ path: childPath(node.path, index), value }));
  }
  if (node.value && typeof node.value === "object") {
    return Object.entries(node.value).map(([key, value]) => ({ path: childPath(node.path, key), value }));
  }
  return [];
}

function property(node: Node, name: string): Node[] {
  if (!node.value || typeof node.value !== "object" || Array.isArray(node.value)) return [];
  if (!Object.prototype.hasOwnProperty.call(node.value, name)) return [];
  return [{ path: childPath(node.path, name), value: (node.value as Record<string, unknown>)[name] }];
}

function descend(node: Node, name: string, out: Node[]): void {
  if (Array.isArray(node.value)) {
    node.value.forEach((value, index) => {
      const child = { path: childPath(node.path, index), value };
      if (name === "*") out.push(child);
      descend(child, name, out);
    });
    return;
  }
  if (!node.value || typeof node.value !== "object") return;
  for (const [key, value] of Object.entries(node.value)) {
    const child = { path: childPath(node.path, key), value };
    if (name === "*" || key === name) out.push(child);
    descend(child, name, out);
  }
}

function sliceIndexes(length: number, start: number | undefined, end: number | undefined, step: number | undefined): number[] {
  const stride = step ?? 1;
  if (stride === 0) throw new LocalToolError("invalid-path");
  const norm = (value: number | undefined, fallback: number) => {
    if (value === undefined) return fallback;
    const index = value < 0 ? length + value : value;
    return Math.min(length, Math.max(0, index));
  };
  const from = norm(start, stride > 0 ? 0 : length - 1);
  const to = norm(end, stride > 0 ? length : -1);
  const indexes: number[] = [];
  if (stride > 0) {
    for (let index = from; index < to; index += stride) indexes.push(index);
  } else {
    for (let index = from; index > to; index += stride) indexes.push(index);
  }
  return indexes;
}

function readFilterPath(value: unknown, path: string[]): unknown {
  let current = value;
  for (const name of path) {
    if (!current || typeof current !== "object" || Array.isArray(current)) return undefined;
    current = (current as Record<string, unknown>)[name];
  }
  return current;
}

function compare(left: unknown, op: string, right: unknown): boolean {
  if (op === "==") return Object.is(left, right) || (Number.isNaN(left) && Number.isNaN(right));
  if (op === "!=") return !compare(left, "==", right);
  if (typeof left === "number" && typeof right === "number") {
    if (op === "<") return left < right;
    if (op === "<=") return left <= right;
    if (op === ">") return left > right;
    if (op === ">=") return left >= right;
  }
  if (typeof left === "string" && typeof right === "string") {
    if (op === "<") return left < right;
    if (op === "<=") return left <= right;
    if (op === ">") return left > right;
    if (op === ">=") return left >= right;
  }
  return false;
}

function testFilter(item: unknown, filter: Filter): boolean {
  if (filter.kind === "and") return testFilter(item, filter.left) && testFilter(item, filter.right);
  if (filter.kind === "or") return testFilter(item, filter.left) || testFilter(item, filter.right);
  if (filter.kind === "exists") {
    const value = readFilterPath(item, filter.path);
    return value !== undefined && value !== null;
  }
  const left = readFilterPath(item, filter.left);
  const right = typeof filter.right === "object" && filter.right && "path" in filter.right
    ? readFilterPath(item, filter.right.path)
    : filter.right;
  return compare(left, filter.op, right);
}

function apply(nodes: Node[], segment: Segment): Node[] {
  const next: Node[] = [];
  for (const node of nodes) {
    if (segment.kind === "prop") next.push(...property(node, segment.name));
    else if (segment.kind === "wild") next.push(...children(node));
    else if (segment.kind === "recurse") descend(node, segment.name, next);
    else if (segment.kind === "multi") {
      for (const part of segment.parts) next.push(...apply([node], part));
    } else if (segment.kind === "index" || segment.kind === "slice") {
      if (!Array.isArray(node.value)) continue;
      const indexes = segment.kind === "index"
        ? [segment.index < 0 ? node.value.length + segment.index : segment.index]
        : sliceIndexes(node.value.length, segment.start, segment.end, segment.step);
      for (const index of indexes) {
        if (index >= 0 && index < node.value.length) next.push({ path: childPath(node.path, index), value: node.value[index] });
      }
    } else if (Array.isArray(node.value)) {
      node.value.forEach((value, index) => {
        if (testFilter(value, segment.test)) next.push({ path: childPath(node.path, index), value });
      });
    }
    if (next.length > MAX_MATCHES) throw new LocalToolError("too-long");
  }
  return next;
}

/** Query a JSON document. The expression starts with `$`. */
export function queryJsonPath(documentText: string, expression: string): JsonPathMatch[] {
  if (documentText.length > MAX_DOCUMENT || expression.length > 2000) throw new LocalToolError("too-long");
  if (!documentText.trim() || !expression.trim()) throw new LocalToolError("empty");
  let document: unknown;
  try {
    document = JSON.parse(documentText);
  } catch {
    throw new LocalToolError("invalid-json");
  }
  const segments = new PathParser(expression.trim()).parse();
  let nodes: Node[] = [{ path: "$", value: document }];
  for (const segment of segments) nodes = apply(nodes, segment);
  return nodes.map((node) => ({ path: node.path, value: node.value }));
}
