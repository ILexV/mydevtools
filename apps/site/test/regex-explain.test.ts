import { test } from "node:test";
import assert from "node:assert/strict";
import { diagramBoxes, explainPattern, formatExplain, type ExplainTexts } from "../src/tools/regex-explain.ts";

const texts: ExplainTexts = {
  literal: "the text “{text}”",
  any: "any character",
  digit: "a digit",
  nonDigit: "a non-digit",
  word: "a word character",
  nonWord: "a non-word character",
  space: "whitespace",
  nonSpace: "a non-whitespace character",
  class: "a character in [{text}]",
  classNot: "a character not in [{text}]",
  start: "the start",
  end: "the end",
  absStart: "the absolute start",
  absEnd: "the absolute end",
  boundary: "a word boundary",
  nonBoundary: "a non-word boundary",
  property: "a {text} character",
  nonProperty: "a non-{text} character",
  empty: "an empty match",
  group: "a group of {text}",
  named: "a group “{name}” of {text}",
  flagOn: "turn on {flags}",
  flagOff: "turn off {flags}",
  then: ", then ",
  or: " or ",
  quantOptional: "{text}, optionally",
  quantMany: "{text}, any number of times",
  quantSome: "{text}, one or more times",
  quantExact: "{text}, exactly {n} times",
  quantMin: "{text}, at least {n} times",
  quantRange: "{text}, from {n} to {m} times",
  lazy: "{text}, as few as possible",
};

function labels(pattern: string): string[] | null {
  const parsed = explainPattern(pattern);
  assert.equal(parsed.ok, true, pattern);
  if (!parsed.ok) return null;
  const boxes = diagramBoxes(parsed.tree);
  return boxes ? boxes.map((box) => box.text) : null;
}

function sentence(pattern: string): string {
  const parsed = explainPattern(pattern);
  assert.equal(parsed.ok, true, pattern);
  if (!parsed.ok) return "";
  return formatExplain(parsed.tree, texts);
}

test("regex explain: literals coalesce, quantifiers stay separate", () => {
  assert.deepEqual(labels("abc"), ["abc"]);
  assert.deepEqual(labels("a+b"), ["a+", "b"]);
  assert.deepEqual(labels("a{2}b"), ["a{2}", "b"]);
  assert.deepEqual(labels("\\d{2,4}"), ["\\d{2,4}"]);
  assert.equal(sentence("abc"), "the text “abc”");
  assert.equal(sentence("a+b"), "the text “a”, one or more times, then the text “b”");
  assert.equal(sentence("a{2,4}?"), "the text “a”, from 2 to 4 times, as few as possible");
});

test("regex explain: classes, anchors, properties and groups", () => {
  assert.deepEqual(labels("[a-z]+"), ["[a-z]+"]);
  assert.deepEqual(labels("[^0-9]"), ["[^0-9]"]);
  assert.deepEqual(labels("[]a]"), ["[]a]"]);
  assert.deepEqual(labels("^\\w+\\b$"), ["^", "\\w+", "\\b", "$"]);
  assert.deepEqual(labels("\\p{Cyrillic}"), ["\\p{Cyrillic}"]);
  assert.deepEqual(labels("(?<id>\\d+)"), ["(?<id>\\d+)"]);
  assert.deepEqual(labels("(?P<name>ab)"), ["(?<name>ab)"]);
  assert.equal(sentence("(?<id>\\d+)"), "a group “id” of a digit, one or more times");
  assert.equal(sentence("[^0-9]"), "a character not in [0-9]");
});

test("regex explain: alternation keeps empty branches and a brace can be literal", () => {
  assert.deepEqual(labels("a|b"), ["a", "|", "b"]);
  assert.deepEqual(labels("a|"), ["a", "|"]);
  assert.deepEqual(labels("a{"), ["a{"]);
  assert.equal(sentence("a|"), "the text “a” or an empty match");
  assert.equal(sentence(""), "an empty match");
  assert.deepEqual(labels("(?:ab)?"), ["(?:ab)?"]);
  assert.deepEqual(labels("ab?"), ["a", "b?"]);
});

test("regex explain: unsupported constructs do not throw", () => {
  for (const pattern of ["(?=a)", "(?!a)", "(?<=a)", "(?<!a)", "(?>a)", "\\1", "(?P=name)", "(?x)", "(?x:a)", "\\k<name>"]) {
    const parsed = explainPattern(pattern);
    assert.equal(parsed.ok, false, pattern);
    if (!parsed.ok) assert.equal(parsed.reason, "unsupported", pattern);
  }
});

test("regex explain: syntax errors stay quiet failures", () => {
  for (const pattern of ["(", "[", "*", "a{2,1}", "\\q", "(?)"]) {
    const parsed = explainPattern(pattern);
    assert.equal(parsed.ok, false, pattern);
    if (!parsed.ok) assert.equal(parsed.reason, "syntax", pattern);
  }
  const deep = `${"(".repeat(40)}a${")".repeat(40)}`;
  const parsed = explainPattern(deep);
  assert.equal(parsed.ok, false);
});
