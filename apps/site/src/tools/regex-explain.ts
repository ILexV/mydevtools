/**
 * Explains a Rust-regex subset as one sentence and a row of source-token boxes.
 * The live matcher stays in WASM. Look-around, backreferences, verbose `(?x)`
 * and atomic groups are reported unsupported so the tester can still ask the engine.
 * A `{` that is not a real quantifier stays a literal, matching the Rust engine.
 */

export type Quant =
  | { kind: "one" }
  | { kind: "opt"; lazy: boolean }
  | { kind: "star"; lazy: boolean }
  | { kind: "plus"; lazy: boolean }
  | { kind: "exact"; n: number; lazy: boolean }
  | { kind: "min"; n: number; lazy: boolean }
  | { kind: "range"; n: number; m: number; lazy: boolean };

export type AtomKind =
  | "literal"
  | "any"
  | "digit"
  | "nonDigit"
  | "word"
  | "nonWord"
  | "space"
  | "nonSpace"
  | "class"
  | "classNot"
  | "start"
  | "end"
  | "absStart"
  | "absEnd"
  | "boundary"
  | "nonBoundary"
  | "property"
  | "nonProperty";

export type Node =
  | { type: "empty" }
  | { type: "flag"; enable: string; disable: string }
  | { type: "atom"; kind: AtomKind; text: string; quant: Quant }
  | { type: "group"; name: string | null; capture: boolean; body: Node; quant: Quant }
  | { type: "alt"; options: Node[] }
  | { type: "seq"; items: Node[] };

export type ExplainFailure = "syntax" | "unsupported";

export type ExplainTree =
  | { ok: true; tree: Node }
  | { ok: false; reason: ExplainFailure };

/** Localized phrases. Placeholders are `{text}`, `{name}`, `{flags}`, `{n}`, `{m}`. */
export interface ExplainTexts {
  literal: string;
  any: string;
  digit: string;
  nonDigit: string;
  word: string;
  nonWord: string;
  space: string;
  nonSpace: string;
  class: string;
  classNot: string;
  start: string;
  end: string;
  absStart: string;
  absEnd: string;
  boundary: string;
  nonBoundary: string;
  property: string;
  nonProperty: string;
  empty: string;
  group: string;
  named: string;
  flagOn: string;
  flagOff: string;
  then: string;
  or: string;
  quantOptional: string;
  quantMany: string;
  quantSome: string;
  quantExact: string;
  quantMin: string;
  quantRange: string;
  lazy: string;
}

export interface DiagramBox {
  text: string;
  /** True for `|` and parenthesis markers, so the row can style operators apart from tokens. */
  op: boolean;
}

const ONE: Quant = { kind: "one" };
const MAX_DEPTH = 32;
const MAX_EXPLAIN = 2000;
const MAX_BOXES = 40;
const MAX_DIAGRAM_CHARS = 1200;

function atom(kind: AtomKind, text: string): Node {
  return { type: "atom", kind, text, quant: ONE };
}

function fill(template: string, vars: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => vars[key] ?? "");
}

/** Parse a pattern. Syntax errors and unsupported constructs do not throw. */
export function explainPattern(pattern: string): ExplainTree {
  try {
    const parser = new Parser(pattern);
    const tree = parser.parseAlt(0);
    if (!parser.done()) return { ok: false, reason: "syntax" };
    return { ok: true, tree };
  } catch (error) {
    if (error === "syntax" || error === "unsupported") return { ok: false, reason: error };
    throw error;
  }
}

/** One localized sentence, truncated so a huge pattern cannot fill the panel. */
export function formatExplain(node: Node, texts: ExplainTexts): string {
  const sentence = phrase(node, texts);
  return sentence.length > MAX_EXPLAIN ? `${sentence.slice(0, MAX_EXPLAIN - 1)}…` : sentence;
}

/**
 * Source-token boxes for the structure row. Null when the row would be wider
 * than about 40 atoms or 1200 characters — the sentence still stands alone.
 */
export function diagramBoxes(node: Node): DiagramBox[] | null {
  const boxes = boxesOf(node);
  if (boxes.length > MAX_BOXES) return null;
  const width = boxes.reduce((sum, box) => sum + box.text.length, 0);
  if (width > MAX_DIAGRAM_CHARS) return null;
  return boxes;
}

function phrase(node: Node, texts: ExplainTexts): string {
  switch (node.type) {
    case "empty":
      return texts.empty;
    case "flag":
      return flagPhrase(node, texts);
    case "atom":
      return quantWrap(atomPhrase(node, texts), node.quant, texts);
    case "group": {
      const inner = phrase(node.body, texts);
      const label = node.name
        ? fill(texts.named, { name: node.name, text: inner })
        : node.capture
          ? fill(texts.group, { text: inner })
          : inner;
      return quantWrap(label, node.quant, texts);
    }
    case "alt":
      return node.options.map((option) => phrase(option, texts)).join(texts.or);
    case "seq":
      return node.items.map((item) => phrase(item, texts)).join(texts.then);
  }
}

function flagPhrase(node: { enable: string; disable: string }, texts: ExplainTexts): string {
  const parts: string[] = [];
  if (node.enable) parts.push(fill(texts.flagOn, { flags: node.enable }));
  if (node.disable) parts.push(fill(texts.flagOff, { flags: node.disable }));
  return parts.join(texts.then) || texts.empty;
}

function atomPhrase(node: { kind: AtomKind; text: string }, texts: ExplainTexts): string {
  switch (node.kind) {
    case "literal":
      return fill(texts.literal, { text: node.text });
    case "any":
      return texts.any;
    case "digit":
      return texts.digit;
    case "nonDigit":
      return texts.nonDigit;
    case "word":
      return texts.word;
    case "nonWord":
      return texts.nonWord;
    case "space":
      return texts.space;
    case "nonSpace":
      return texts.nonSpace;
    case "class":
      return fill(texts.class, { text: node.text });
    case "classNot":
      return fill(texts.classNot, { text: node.text });
    case "start":
      return texts.start;
    case "end":
      return texts.end;
    case "absStart":
      return texts.absStart;
    case "absEnd":
      return texts.absEnd;
    case "boundary":
      return texts.boundary;
    case "nonBoundary":
      return texts.nonBoundary;
    case "property":
      return fill(texts.property, { text: node.text });
    case "nonProperty":
      return fill(texts.nonProperty, { text: node.text });
  }
}

function quantWrap(text: string, quant: Quant, texts: ExplainTexts): string {
  const n = "n" in quant ? String(quant.n) : "";
  const m = "m" in quant ? String(quant.m) : "";
  let sentence = text;
  switch (quant.kind) {
    case "one":
      return text;
    case "opt":
      sentence = fill(texts.quantOptional, { text });
      break;
    case "star":
      sentence = fill(texts.quantMany, { text });
      break;
    case "plus":
      sentence = fill(texts.quantSome, { text });
      break;
    case "exact":
      sentence = fill(texts.quantExact, { text, n });
      break;
    case "min":
      sentence = fill(texts.quantMin, { text, n });
      break;
    case "range":
      sentence = fill(texts.quantRange, { text, n, m });
      break;
  }
  return quant.lazy ? fill(texts.lazy, { text: sentence }) : sentence;
}

function tokenOf(node: { kind: AtomKind; text: string }): string {
  switch (node.kind) {
    case "literal":
      return node.text;
    case "any":
      return ".";
    case "digit":
      return "\\d";
    case "nonDigit":
      return "\\D";
    case "word":
      return "\\w";
    case "nonWord":
      return "\\W";
    case "space":
      return "\\s";
    case "nonSpace":
      return "\\S";
    case "class":
      return `[${node.text}]`;
    case "classNot":
      return `[^${node.text}]`;
    case "start":
      return "^";
    case "end":
      return "$";
    case "absStart":
      return "\\A";
    case "absEnd":
      return "\\z";
    case "boundary":
      return "\\b";
    case "nonBoundary":
      return "\\B";
    case "property":
      return `\\p{${node.text}}`;
    case "nonProperty":
      return `\\P{${node.text}}`;
  }
}

function quantSuffix(quant: Quant): string {
  const lazy = quant.kind !== "one" && quant.lazy ? "?" : "";
  switch (quant.kind) {
    case "one":
      return "";
    case "opt":
      return `?${lazy}`;
    case "star":
      return `*${lazy}`;
    case "plus":
      return `+${lazy}`;
    case "exact":
      return `{${quant.n}}${lazy}`;
    case "min":
      return `{${quant.n},}${lazy}`;
    case "range":
      return `{${quant.n},${quant.m}}${lazy}`;
  }
}

function boxesOf(node: Node): DiagramBox[] {
  switch (node.type) {
    case "empty":
      return [];
    case "flag": {
      const body = `${node.enable}${node.disable ? `-${node.disable}` : ""}`;
      return [{ text: `(?${body})`, op: false }];
    }
    case "atom":
      return [{ text: `${tokenOf(node)}${quantSuffix(node.quant)}`, op: false }];
    case "group": {
      const suffix = quantSuffix(node.quant);
      const inner = boxesOf(node.body);
      const open = node.name ? `(?<${node.name}>` : "(";
      // A quantified non-capturing group is not the same as quantifying its last
      // character: `(?:ab)?` is optional "ab", while `ab?` is "a" plus optional "b".
      if (!node.capture && !node.name) {
        if (!suffix) return inner;
        if (inner.length === 1 && inner[0] && !inner[0].op) {
          return [{ text: `(?:${inner[0].text})${suffix}`, op: false }];
        }
        return [{ text: "(?:", op: true }, ...inner, { text: `)${suffix}`, op: true }];
      }
      if (inner.length === 1 && inner[0] && !inner[0].op) {
        return [{ text: `${open}${inner[0].text})${suffix}`, op: false }];
      }
      return [{ text: open, op: true }, ...inner, { text: `)${suffix}`, op: true }];
    }
    case "alt": {
      const out: DiagramBox[] = [];
      node.options.forEach((option, index) => {
        if (index > 0) out.push({ text: "|", op: true });
        out.push(...boxesOf(option));
      });
      return out;
    }
    case "seq":
      return node.items.flatMap((item) => boxesOf(item));
  }
}

function coalesce(items: Node[]): Node[] {
  const out: Node[] = [];
  for (const item of items) {
    const prev = out[out.length - 1];
    if (
      item.type === "atom" &&
      item.kind === "literal" &&
      item.quant.kind === "one" &&
      prev?.type === "atom" &&
      prev.kind === "literal" &&
      prev.quant.kind === "one"
    ) {
      prev.text += item.text;
    } else {
      out.push(item);
    }
  }
  return out;
}

function seq(items: Node[]): Node {
  const merged = coalesce(items);
  if (merged.length === 0) return { type: "empty" };
  if (merged.length === 1) return merged[0] ?? { type: "empty" };
  return { type: "seq", items: merged };
}

class Parser {
  private i = 0;
  private readonly source: string;

  constructor(source: string) {
    this.source = source;
  }

  done(): boolean {
    return this.i >= this.source.length;
  }

  parseAlt(depth: number): Node {
    if (depth > MAX_DEPTH) throw "syntax";
    const options: Node[] = [];
    for (;;) {
      options.push(this.parseSeq(depth));
      if (this.peek() !== "|") break;
      this.i++;
    }
    if (options.length === 1) return options[0] ?? { type: "empty" };
    return { type: "alt", options };
  }

  private parseSeq(depth: number): Node {
    const items: Node[] = [];
    while (!this.done() && this.peek() !== "|" && this.peek() !== ")") items.push(this.parseAtom(depth));
    return seq(items);
  }

  private parseAtom(depth: number): Node {
    const current = this.peek();
    if (current === "*" || current === "+" || current === "?") throw "syntax";
    if (current === "{") {
      if (this.looksLikeQuant()) throw "syntax";
      this.i++;
      return this.withQuant(atom("literal", "{"));
    }
    if (current === "(") return this.parseGroup(depth);
    if (current === "[") return this.withQuant(this.parseClass());
    if (current === ".") {
      this.i++;
      return this.withQuant(atom("any", "."));
    }
    if (current === "^") {
      this.i++;
      return this.withQuant(atom("start", "^"));
    }
    if (current === "$") {
      this.i++;
      return this.withQuant(atom("end", "$"));
    }
    if (current === "\\") return this.withQuant(this.parseEscape());
    if (current === "") throw "syntax";
    this.i++;
    return this.withQuant(atom("literal", current));
  }

  private parseGroup(depth: number): Node {
    this.i++;
    if (this.peek() !== "?") {
      const body = this.parseAlt(depth + 1);
      this.expect(")");
      return this.withQuant({ type: "group", name: null, capture: true, body, quant: ONE });
    }
    this.i++;
    const marker = this.peek();
    if (marker === "=" || marker === "!") throw "unsupported";
    if (marker === ">") throw "unsupported";
    if (marker === "<") {
      const next = this.source[this.i + 1] ?? "";
      if (next === "=" || next === "!") throw "unsupported";
      return this.namedGroup(depth, false);
    }
    if (marker === "P") {
      const next = this.source[this.i + 1] ?? "";
      if (next === "=") throw "unsupported";
      if (next === "<") return this.namedGroup(depth, true);
      throw "syntax";
    }
    if (marker === "#") throw "syntax";
    return this.flagGroup(depth);
  }

  private namedGroup(depth: number, perl: boolean): Node {
    if (perl) this.i++;
    this.expect("<");
    const start = this.i;
    while (!this.done() && this.peek() !== ">") this.i++;
    this.expect(">");
    const name = this.source.slice(start, this.i - 1);
    if (!/^[\p{L}_][\p{L}\p{N}_]*$/u.test(name)) throw "syntax";
    const body = this.parseAlt(depth + 1);
    this.expect(")");
    return this.withQuant({ type: "group", name, capture: true, body, quant: ONE });
  }

  private flagGroup(depth: number): Node {
    let enable = "";
    let disable = "";
    let neg = false;
    while (!this.done()) {
      const current = this.peek();
      if (current === ")" || current === ":") {
        if ((neg && disable === "") || (current === ")" && enable === "" && disable === "")) throw "syntax";
      }
      if (current === ")") {
        this.i++;
        return this.quantifyFlag({ type: "flag", enable, disable });
      }
      if (current === ":") {
        this.i++;
        const body = this.parseAlt(depth + 1);
        this.expect(")");
        const inner = enable || disable ? seq([{ type: "flag", enable, disable }, body]) : body;
        return this.withQuant(asGroupBody(inner));
      }
      if (current === "-") {
        neg = true;
        this.i++;
        continue;
      }
      if (!/[imsuxRU]/.test(current)) throw "syntax";
      if (current === "x" && !neg) throw "unsupported";
      if (neg) disable += current;
      else enable += current;
      this.i++;
    }
    throw "syntax";
  }

  private quantifyFlag(flag: Node): Node {
    const quant = this.takeQuant();
    if (!quant || quant.kind === "one") return flag;
    return { type: "group", name: null, capture: false, body: flag, quant };
  }

  private parseClass(): Node {
    this.i++;
    let negated = false;
    if (this.peek() === "^") {
      negated = true;
      this.i++;
    }
    let text = "";
    if (this.peek() === "]") {
      text += "]";
      this.i++;
    }
    while (!this.done() && this.peek() !== "]") {
      if (this.peek() === "\\") text += this.readClassEscape();
      else {
        text += this.peek();
        this.i++;
      }
    }
    this.expect("]");
    return atom(negated ? "classNot" : "class", text);
  }

  private readClassEscape(): string {
    const start = this.i;
    this.i++;
    if (this.done()) throw "syntax";
    const current = this.peek();
    this.i++;
    if ((current === "x" || current === "u") && this.peek() === "{") {
      while (!this.done() && this.peek() !== "}") this.i++;
      this.expect("}");
    } else if (current === "u" && /[0-9a-fA-F]/.test(this.peek())) {
      for (let n = 0; n < 3 && /[0-9a-fA-F]/.test(this.peek()); n++) this.i++;
    } else if (current === "x") {
      for (let n = 0; n < 2 && /[0-9a-fA-F]/.test(this.peek()); n++) this.i++;
    }
    return this.source.slice(start, this.i);
  }

  private parseEscape(): Node {
    this.i++;
    const current = this.peek();
    if (!current) throw "syntax";
    if (/[1-9]/.test(current)) throw "unsupported";
    if (current === "k") throw "unsupported";
    const simple: Record<string, Node> = {
      d: atom("digit", "\\d"),
      D: atom("nonDigit", "\\D"),
      w: atom("word", "\\w"),
      W: atom("nonWord", "\\W"),
      s: atom("space", "\\s"),
      S: atom("nonSpace", "\\S"),
      A: atom("absStart", "\\A"),
      z: atom("absEnd", "\\z"),
      b: atom("boundary", "\\b"),
      B: atom("nonBoundary", "\\B"),
    };
    if (simple[current]) {
      this.i++;
      return simple[current];
    }
    if ("nrtfaev".includes(current)) {
      this.i++;
      return atom("literal", `\\${current}`);
    }
    if (current === "p" || current === "P") return this.parseProperty(current);
    if (current === "x" || current === "u") return atom("literal", this.readHexEscape(current));
    if (!/[\p{L}\p{N}_]/u.test(current)) {
      this.i++;
      return atom("literal", current);
    }
    throw "syntax";
  }

  private parseProperty(which: "p" | "P"): Node {
    this.i++;
    let name = "";
    if (this.peek() === "{") {
      this.i++;
      const start = this.i;
      while (!this.done() && this.peek() !== "}") this.i++;
      this.expect("}");
      name = this.source.slice(start, this.i - 1);
    } else if (/[\p{L}]/u.test(this.peek())) {
      name = this.peek();
      this.i++;
    }
    if (!name) throw "syntax";
    return atom(which === "p" ? "property" : "nonProperty", name);
  }

  private readHexEscape(which: "x" | "u"): string {
    const start = this.i - 1;
    this.i++;
    if (this.peek() === "{") {
      this.i++;
      const hex = this.i;
      while (!this.done() && this.peek() !== "}") this.i++;
      if (this.source.slice(hex, this.i).length === 0) throw "syntax";
      this.expect("}");
      return this.source.slice(start, this.i);
    }
    const digits = which === "u" ? 4 : 2;
    for (let n = 0; n < digits; n++) {
      if (!/[0-9a-fA-F]/.test(this.peek())) throw "syntax";
      this.i++;
    }
    return this.source.slice(start, this.i);
  }

  private withQuant(node: Node): Node {
    const quant = this.takeQuant();
    if (!quant || quant.kind === "one") return node;
    // A multi-character literal keeps the quantifier on a group, so the diagram
    // cannot draw `(?:ab)?` as the different pattern `ab?`.
    if (node.type === "atom" && (node.kind !== "literal" || node.text.length <= 1)) return { ...node, quant };
    if (node.type === "group") return { ...node, quant };
    return { type: "group", name: null, capture: false, body: node, quant };
  }

  /** A following `?*+` or `{n,m}`, or null when `{` is only a literal brace. */
  private takeQuant(): Quant | null {
    const current = this.peek();
    if (current === "?" || current === "*" || current === "+") {
      this.i++;
      const lazy = this.consumeLazy();
      if (current === "?") return { kind: "opt", lazy };
      if (current === "*") return { kind: "star", lazy };
      return { kind: "plus", lazy };
    }
    if (current !== "{" || !this.looksLikeQuant()) return null;
    this.i++;
    const min = this.readDigits();
    let quant: Quant;
    if (this.peek() === ",") {
      this.i++;
      if (this.peek() === "}") quant = { kind: "min", n: min, lazy: false };
      else {
        const max = this.readDigits();
        if (min > max) throw "syntax";
        quant = { kind: "range", n: min, m: max, lazy: false };
      }
    } else {
      quant = { kind: "exact", n: min, lazy: false };
    }
    this.expect("}");
    const lazy = this.consumeLazy();
    return { ...quant, lazy };
  }

  private looksLikeQuant(): boolean {
    return /^\{(\d{1,9})(?:,(\d{0,9}))?\}/.test(this.source.slice(this.i));
  }

  private consumeLazy(): boolean {
    if (this.peek() !== "?") return false;
    this.i++;
    return true;
  }

  private readDigits(): number {
    const start = this.i;
    while (/[0-9]/.test(this.peek())) this.i++;
    if (this.i === start) throw "syntax";
    return Number(this.source.slice(start, this.i));
  }

  private expect(char: string): void {
    if (this.peek() !== char) throw "syntax";
    this.i++;
  }

  private peek(): string {
    return this.source[this.i] ?? "";
  }
}

/** Non-capturing bodies keep their own node; a quantifier wraps them later. */
function asGroupBody(node: Node): Node {
  return node;
}
