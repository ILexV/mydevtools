import { test } from "node:test";
import assert from "node:assert/strict";
import {
  isPdfFile,
  compressedFileName,
  textFileName,
  savingsPercent,
  moveItem,
  classifyPdfError,
  countExtractedPages,
  PDF_PREVIEW_CHARS,
  previewText,
  parseCompressLevel,
} from "../src/tools/pdf-files.ts";

test("isPdfFile: MIME type or .pdf extension (case-insensitive)", () => {
  assert.equal(isPdfFile({ name: "a.pdf", type: "" }), true);
  assert.equal(isPdfFile({ name: "REPORT.PDF", type: "" }), true);
  assert.equal(isPdfFile({ name: "scan", type: "application/pdf" }), true);
  assert.equal(isPdfFile({ name: "photo.png", type: "image/png" }), false);
  assert.equal(isPdfFile({ name: "notes.pdf.txt", type: "text/plain" }), false);
  assert.equal(isPdfFile({ name: "", type: "" }), false);
});

test("compressedFileName / textFileName: legacy download names", () => {
  assert.equal(compressedFileName("doc.pdf"), "compressed_doc.pdf");
  assert.equal(textFileName("doc.pdf"), "doc.txt");
  assert.equal(textFileName("Doc.PDF"), "Doc.txt");
  assert.equal(textFileName("archive.pdf.pdf"), "archive.pdf.txt");
  assert.equal(textFileName("no-extension"), "no-extension.txt");
  assert.equal(textFileName("Отчёт 2026 📄.pdf"), "Отчёт 2026 📄.txt");
});

test("parseCompressLevel: unknown values are Recommended", () => {
  assert.equal(parseCompressLevel("balanced"), "balanced");
  assert.equal(parseCompressLevel("strong"), "strong");
  assert.equal(parseCompressLevel("lossless"), "lossless");
  assert.equal(parseCompressLevel("tiny"), "balanced");
  assert.equal(parseCompressLevel(""), "balanced");
  assert.equal(parseCompressLevel(undefined), "balanced");
  assert.equal(parseCompressLevel(1), "balanced");
});

test("savingsPercent: rounded, negative when output grows, 0 for empty input", () => {
  // parity-fixtures.md: 649 → 588 B = 9 %
  assert.equal(savingsPercent(649, 588), 9);
  assert.equal(savingsPercent(100, 100), 0);
  assert.equal(savingsPercent(100, 125), -25);
  assert.equal(savingsPercent(100, 0), 100);
  assert.equal(savingsPercent(0, 10), 0);
});

test("moveItem: moves, clamps target, ignores invalid source, never mutates", () => {
  const src = ["a", "b", "c", "d"];
  assert.deepEqual(moveItem(src, 0, 1), ["b", "a", "c", "d"]);
  assert.deepEqual(moveItem(src, 3, 2), ["a", "b", "d", "c"]);
  assert.deepEqual(moveItem(src, 1, -5), ["b", "a", "c", "d"]);
  assert.deepEqual(moveItem(src, 1, 99), ["a", "c", "d", "b"]);
  assert.deepEqual(moveItem(src, 7, 0), src);
  assert.deepEqual(src, ["a", "b", "c", "d"]);
});

test("classifyPdfError: maps pdf crate messages to kinds + merge index", () => {
  assert.deepEqual(classifyPdfError("PDF is encrypted (password protected)"), { kind: "encrypted", index: null });
  assert.deepEqual(classifyPdfError("PDF 2: PDF is encrypted (password protected)"), { kind: "encrypted", index: 2 });
  assert.deepEqual(classifyPdfError("Failed to load PDF: Header"), { kind: "invalid", index: null });
  assert.deepEqual(classifyPdfError("PDF 0: Failed to load PDF: Xref"), { kind: "invalid", index: 0 });
  assert.deepEqual(classifyPdfError("Failed to save PDF: Io"), { kind: "other", index: null });
  assert.deepEqual(classifyPdfError(""), { kind: "other", index: null });
});

test("countExtractedPages: pages joined by a blank line, empty pages count", () => {
  assert.equal(countExtractedPages(""), 1);
  assert.equal(countExtractedPages("A\nB"), 1);
  assert.equal(countExtractedPages("A\n\nB"), 2);
  assert.equal(countExtractedPages("A\n\n\n\nB"), 3);
  assert.equal(countExtractedPages("A\n\n\nB"), 2);
});

test("pdf preview of exactly 2000 characters is shown whole and one extra character is cut", () => {
  assert.equal(PDF_PREVIEW_CHARS, 2000);
  const atCap = `${"x".repeat(PDF_PREVIEW_CHARS - 2)}😀`;
  assert.equal(atCap.length, PDF_PREVIEW_CHARS);
  const whole = previewText(atCap);
  assert.equal(whole.truncated, false);
  assert.equal(whole.text.length, PDF_PREVIEW_CHARS);
  assert.equal(whole.text.endsWith("😀"), true);

  const ascii = previewText("y".repeat(PDF_PREVIEW_CHARS + 1));
  assert.equal(ascii.truncated, true);
  assert.equal(ascii.text.length, PDF_PREVIEW_CHARS);

  const over = `${"x".repeat(PDF_PREVIEW_CHARS - 1)}😀`;
  assert.equal(over.length, PDF_PREVIEW_CHARS + 1);
  const cut = previewText(over);
  assert.equal(cut.truncated, true);
  assert.equal(cut.text.length, PDF_PREVIEW_CHARS - 1);
  assert.equal(cut.text.endsWith("x"), true);
  assert.equal(cut.text.includes("😀"), false);
});

test("previewText: limit, truncated flag, no split surrogate pair", () => {
  assert.deepEqual(previewText("abc", 5), { text: "abc", truncated: false });
  assert.deepEqual(previewText("abcdef", 3), { text: "abc", truncated: true });
  assert.deepEqual(previewText("ab\u{1F600}cd", 3), { text: "ab", truncated: true });
});
