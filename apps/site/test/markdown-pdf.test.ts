/**
 * Markdown to PDF sheet: size cap, code line numbers, and the HTML the browser
 * prints. Highlighting itself stays in the page (vendored highlight.js).
 */
import assert from "node:assert/strict";
import test from "node:test";
import { TOOLS } from "../src/registry/tools.ts";
import { toolsForFiles } from "../src/desktop/file-routes.ts";
import {
  MARKDOWN_PDF_CONTENT_CSS,
  MARKDOWN_PDF_MAX_BYTES,
  codeLanguage,
  looksBinary,
  markdownPdfDocument,
  markdownPdfTitle,
  markdownTooLarge,
  numberCodeLines,
  titleFromFileName,
} from "../src/tools/markdown-pdf.ts";

test("markdown size cap accepts 1 MiB and refuses one byte more", () => {
  assert.equal(markdownTooLarge("a".repeat(MARKDOWN_PDF_MAX_BYTES)), false);
  assert.equal(markdownTooLarge("a".repeat(MARKDOWN_PDF_MAX_BYTES + 1)), true);
  assert.equal(markdownTooLarge(""), false);
});

test("a NUL means the file is not markdown text", () => {
  assert.equal(looksBinary("hello"), false);
  assert.equal(looksBinary("hel\0lo"), true);
});

test("code language comes from the fence class", () => {
  assert.equal(codeLanguage("language-ts"), "ts");
  assert.equal(codeLanguage("language-c++"), "c++");
  assert.equal(codeLanguage("hljs language-rust"), "rust");
  assert.equal(codeLanguage(""), "");
  assert.equal(codeLanguage("hljs"), "");
});

test("pdf title drops the markdown extension and escapes later", () => {
  assert.equal(titleFromFileName("docs/README.md"), "README");
  assert.equal(titleFromFileName("notes.markdown"), "notes");
  assert.equal(titleFromFileName("plain.txt"), "plain");
  assert.equal(markdownPdfTitle("", "Заметки"), "Заметки");
  assert.equal(markdownPdfTitle("A&B.md", "Markdown"), "A&B");
});

test("line numbers skip a trailing newline and keep highlighted markup", () => {
  const html = numberCodeLines('<span class="hljs-keyword">let</span> x\n');
  assert.match(html, /md-ln/);
  assert.match(html, /hljs-keyword/);
  assert.equal(html.split('class="md-line"').length - 1, 1);
  const two = numberCodeLines("a\nb\n");
  assert.equal(two.split('class="md-line"').length - 1, 2);
  assert.match(two, />2</);
});

test("print document sets paper, wrapping, and a safe title", () => {
  assert.doesNotMatch(MARKDOWN_PDF_CONTENT_CSS, /@page/);
  const doc = markdownPdfDocument('<p>Hi</p><pre></script></pre>', {
    paper: "letter",
    orientation: "landscape",
    wrapCode: true,
    title: "A&B.md",
    lang: "ru",
  });
  assert.match(doc, /lang="ru"/);
  assert.match(doc, /<title>A&amp;B<\/title>/);
  assert.match(doc, /size: letter landscape/);
  assert.match(doc, /class="md-pdf is-wrap"/);
  assert.match(doc, /@page/);
  assert.doesNotMatch(doc, /<\/script>/i);
  const portrait = markdownPdfDocument("<p>x</p>", {
    paper: "a4",
    orientation: "portrait",
    wrapCode: false,
    title: "",
    lang: "not a lang",
  });
  assert.match(portrait, /size: A4 portrait/);
  assert.match(portrait, /lang="en"/);
  assert.match(portrait, /<body class="md-pdf">/);
  assert.doesNotMatch(portrait, /<body class="md-pdf is-wrap">/);
  // Wider than this and Chromium's print dialog draws the date and the title.
  assert.match(portrait, /margin: 6mm 12mm 7mm/);
  assert.match(portrait, /@bottom-center \{ content: counter\(page\)/);
  assert.doesNotMatch(portrait, /margin: 16mm/);
});

test("a mermaid svg keeps its style and a script outside the svg is neutralized", () => {
  const doc = markdownPdfDocument(
    '<div class="md-mermaid"><svg><style>.n{fill:#111}</style><script>nope</script></svg></div><script>alert(1)</script>',
    { paper: "a4", orientation: "portrait", wrapCode: false, title: "Markdown", lang: "en" },
  );
  assert.match(doc, /<svg><style>\.n\{fill:#111\}<\/style>&lt;script>nope&lt;\/script><\/svg>/);
  assert.match(doc, /&lt;script>alert\(1\)&lt;\/script>/);
  assert.doesNotMatch(doc, /<script>/i);
  assert.match(doc, /margin: 6mm 12mm 7mm/);
  assert.match(doc, /\.md-mermaid svg/);
});

test("a markdown file opens in markdown-preview", () => {
  const available = new Set(TOOLS.map((tool) => tool.slug));
  const tools = toolsForFiles([{ name: "README.md", type: "" }], available);
  assert.equal(tools[0], "markdown-preview");
  assert.equal(tools.includes("markdown-to-pdf"), true);
  assert.equal(tools.includes("word-counter"), true);
  const markdown = toolsForFiles([{ name: "notes.markdown", type: "text/markdown" }], available);
  assert.equal(markdown[0], "markdown-preview");
  assert.equal(markdown.includes("markdown-to-pdf"), true);
  const plain = toolsForFiles([{ name: "notes.txt", type: "text/plain" }], available);
  assert.equal(plain.includes("markdown-to-pdf"), false);
  assert.equal(plain.includes("markdown-preview"), false);
  assert.equal(plain[0], "log-analyzer");
  assert.equal(plain.includes("word-counter"), true);
  assert.equal(plain.includes("text-case-converter"), true);
});
