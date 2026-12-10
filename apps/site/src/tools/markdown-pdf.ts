/**
 * Markdown → PDF print sheet. The browser prints sanitized GitHub Flavored
 * Markdown (tables, fenced code) to a real PDF; this module only builds the
 * standalone HTML and the paper rules. Syntax colors are spans already in
 * `bodyHtml`. Remote images are omitted by the caller so the print does not
 * fetch them. A document of exactly 1 MiB is accepted; one byte more is refused
 * before parsing.
 */

/** Whole Markdown document kept in the page and sent to the print dialog. */
export const MARKDOWN_PDF_MAX_BYTES = 1024 * 1024;

export type MarkdownPdfPaper = "a4" | "letter";
export type MarkdownPdfOrientation = "portrait" | "landscape";

export interface MarkdownPdfOptions {
  paper: MarkdownPdfPaper;
  orientation: MarkdownPdfOrientation;
  /** Wrap long code lines so they stay inside the page. */
  wrapCode: boolean;
  /** Document title, also the name the print dialog suggests for the PDF. */
  title: string;
  /** BCP 47 language of the page, used as the print document's `lang`. */
  lang: string;
}

const LANGUAGE_CLASS = /(?:^|\s)(?:language|lang)-([\w#+.-]+)/;

/**
 * Fence language from a `<code>` class (`language-ts`, `lang-py`). Empty when
 * the block is not labeled. The highlighter decides whether it knows the name.
 */
export function codeLanguage(className: string): string {
  return LANGUAGE_CLASS.exec(className)?.[1] ?? "";
}

/** File name without a Markdown or plain-text extension, for the PDF title. */
export function titleFromFileName(name: string): string {
  const base = name.replace(/^.*[/\\]/, "").trim();
  const stripped = base.replace(/\.(?:md|markdown|txt)$/i, "").trim();
  return stripped || base;
}

/** Title shown in the print dialog: the file name, otherwise the localized fallback. */
export function markdownPdfTitle(name: string, fallback: string): string {
  const fromFile = name.trim() ? titleFromFileName(name) : "";
  const title = (fromFile || fallback).trim() || "Markdown";
  return [...title].slice(0, 120).join("");
}

/** True when `text` is one byte over 1 MiB of UTF-8. Exactly 1 MiB is still accepted. */
export function markdownTooLarge(text: string): boolean {
  if (text.length > MARKDOWN_PDF_MAX_BYTES) return true;
  // A BMP character is at most 3 bytes. Under that budget the UTF-8 length cannot pass the cap.
  if (text.length * 3 <= MARKDOWN_PDF_MAX_BYTES) return false;
  return new TextEncoder().encode(text).byteLength > MARKDOWN_PDF_MAX_BYTES;
}

/** True when the file contains a NUL and should not be treated as Markdown. */
export function looksBinary(text: string): boolean {
  return text.includes("\0");
}

/** Escape text that is inserted into HTML (titles, plain code). */
export function escapeHtmlText(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Number already-highlighted code HTML one line per row. A trailing newline
 * does not add an extra number. The line number is not part of the copied
 * text (`aria-hidden`).
 */
export function numberCodeLines(highlightedHtml: string): string {
  const lines = highlightedHtml.split("\n");
  if (lines.length > 1 && lines[lines.length - 1] === "") lines.pop();
  const width = String(Math.max(lines.length, 1)).length;
  return lines
    .map((line, index) => {
      const n = String(index + 1);
      const body = line.length > 0 ? line : " ";
      return `<span class="md-line"><span class="md-ln" style="min-width:${width + 1}ch" aria-hidden="true">${n}</span>${body}</span>`;
    })
    .join("\n");
}

/**
 * Stop a serialized fragment from closing the print document early
 * (`</style>`, `<script>`). Highlighted code is already escaped, so this only
 * catches a raw tag that should not have been in the body.
 * A Mermaid SVG keeps its own `<style>`: the diagram colors live there, and
 * the print document's style tag is already closed before the body.
 */
export function neutralizeMarkupClosers(html: string): string {
  const parts = html.split(/(<svg\b[^>]*>[\s\S]*?<\/svg>)/gi);
  return parts.map((part) => (part.slice(0, 4).toLowerCase() === "<svg" ? neutralizeSvg(part) : neutralizeOutsideSvg(part))).join("");
}

function neutralizeOutsideSvg(html: string): string {
  return html
    .replace(/<!--/g, "&lt;!--")
    .replace(/<(script|style)\b/gi, "&lt;$1")
    .replace(/<\/(script|style|title|head|body|html)\b/gi, "&lt;/$1");
}

function neutralizeSvg(svg: string): string {
  return svg
    .replace(/<!--/g, "&lt;!--")
    .replace(/<script\b/gi, "&lt;script")
    .replace(/<\/(script|title|head|body|html)\b/gi, "&lt;/$1");
}

/**
 * Paper styles for the on-page preview and the print document. Selectors stay
 * under `.md-pdf` so they do not restyle the tool chrome. `@page` is not here:
 * it belongs only in the print document, otherwise printing the tool page
 * itself would pick up the sheet size.
 */
export const MARKDOWN_PDF_CONTENT_CSS = `
.md-pdf {
  color-scheme: light;
  font-family: Inter, ui-sans-serif, system-ui, "Segoe UI", "Noto Sans", "Noto Sans CJK SC", "Noto Sans CJK JP", "Noto Sans CJK KR", "Noto Sans Devanagari", sans-serif;
  font-size: 11pt;
  line-height: 1.5;
  color: #1f2328;
  background: #fff;
}
.md-pdf h1, .md-pdf h2, .md-pdf h3, .md-pdf h4, .md-pdf h5, .md-pdf h6,
.md-pdf .md-h1, .md-pdf .md-h2, .md-pdf .md-h3, .md-pdf .md-h4, .md-pdf .md-h5, .md-pdf .md-h6 {
  margin: 1.1em 0 0.4em;
  line-height: 1.25;
  font-weight: 700;
  break-after: avoid;
  page-break-after: avoid;
}
.md-pdf h1, .md-pdf .md-h1 { font-size: 1.6em; }
.md-pdf h2, .md-pdf .md-h2 { font-size: 1.35em; }
.md-pdf h3, .md-pdf .md-h3 { font-size: 1.15em; }
.md-pdf h4, .md-pdf .md-h4 { font-size: 1em; }
.md-pdf h5, .md-pdf .md-h5 { font-size: 0.92em; }
.md-pdf h6, .md-pdf .md-h6 { font-size: 0.85em; color: #57606a; }
.md-pdf p { margin: 0.55em 0; }
.md-pdf a { color: #0969da; }
.md-pdf ul, .md-pdf ol { margin: 0.55em 0; padding-left: 1.4em; }
.md-pdf blockquote {
  margin: 0.8em 0;
  padding-left: 0.9em;
  border-left: 3px solid #d0d7de;
  color: #57606a;
  break-inside: avoid;
}
.md-pdf hr { border: none; border-top: 1px solid #d0d7de; margin: 1.2em 0; }
.md-pdf img { max-width: 100%; height: auto; break-inside: avoid; }
.md-pdf .md-mermaid { margin: 0.8em 0; overflow: visible; break-inside: avoid; page-break-inside: avoid; }
.md-pdf .md-mermaid svg { max-width: 100%; height: auto; }
.md-pdf .md-img-omit:not(:empty) {
  font-style: italic;
  color: #57606a;
}
.md-pdf :not(pre) > code {
  font-family: "JetBrains Mono", ui-monospace, "Cascadia Code", "SF Mono", Menlo, Consolas, monospace;
  font-size: 0.9em;
  background: #f6f8fa;
  padding: 0.1em 0.35em;
  border-radius: 4px;
}
.md-pdf pre {
  margin: 0.8em 0;
  padding: 0.7em 0.9em;
  background: #f6f8fa;
  border: 1px solid #d0d7de;
  border-radius: 6px;
  white-space: pre;
  overflow-x: auto;
  box-decoration-break: clone;
  -webkit-box-decoration-break: clone;
}
.md-pdf.is-wrap pre {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  overflow-x: visible;
}
.md-pdf pre[data-lang] { padding-top: 1.55em; position: relative; }
.md-pdf pre[data-lang]::before {
  content: attr(data-lang);
  position: absolute;
  top: 0.35em;
  right: 0.7em;
  font-family: ui-sans-serif, system-ui, sans-serif;
  font-size: 8pt;
  letter-spacing: 0.04em;
  color: #57606a;
}
.md-pdf pre code {
  font-family: "JetBrains Mono", ui-monospace, "Cascadia Code", "SF Mono", Menlo, Consolas, monospace;
  font-size: 9pt;
  line-height: 1.45;
  background: none;
  padding: 0;
}
.md-pdf .md-line { display: block; }
.md-pdf .md-ln {
  display: inline-block;
  margin-right: 0.9em;
  text-align: right;
  color: #8c959f;
  user-select: none;
}
.md-pdf table {
  border-collapse: collapse;
  width: 100%;
  margin: 0.8em 0;
  font-size: 0.92em;
}
.md-pdf thead { display: table-header-group; }
.md-pdf tr { break-inside: avoid; page-break-inside: avoid; }
.md-pdf th, .md-pdf td {
  border: 1px solid #d0d7de;
  padding: 0.35em 0.55em;
  text-align: left;
  vertical-align: top;
  overflow-wrap: anywhere;
}
.md-pdf th { background: #eef1f4; font-weight: 650; }
.md-pdf th[align="center"], .md-pdf td[align="center"] { text-align: center; }
.md-pdf th[align="right"], .md-pdf td[align="right"] { text-align: right; }
.md-pdf input[type="checkbox"] { margin-right: 0.35em; }
.md-pdf kbd {
  font-family: "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace;
  font-size: 0.85em;
  padding: 0.05em 0.35em;
  border: 1px solid #d0d7de;
  border-bottom-width: 2px;
  border-radius: 4px;
}
.md-pdf .hljs-keyword, .md-pdf .hljs-selector-tag, .md-pdf .hljs-literal { color: #cf222e; }
.md-pdf .hljs-string, .md-pdf .hljs-doctag, .md-pdf .hljs-regexp { color: #0a3069; }
.md-pdf .hljs-comment, .md-pdf .hljs-quote { color: #6e7781; font-style: italic; }
.md-pdf .hljs-number, .md-pdf .hljs-meta, .md-pdf .hljs-built_in, .md-pdf .hljs-symbol { color: #0550ae; }
.md-pdf .hljs-title, .md-pdf .hljs-name, .md-pdf .hljs-section { color: #8250df; }
.md-pdf .hljs-attr, .md-pdf .hljs-attribute, .md-pdf .hljs-variable, .md-pdf .hljs-type,
.md-pdf .hljs-params, .md-pdf .hljs-selector-class, .md-pdf .hljs-selector-id { color: #953800; }
.md-pdf .hljs-addition { color: #116329; }
.md-pdf .hljs-deletion { color: #82071e; }
`.trim();

function paperKeyword(paper: MarkdownPdfPaper): "A4" | "letter" {
  return paper === "letter" ? "letter" : "A4";
}

function htmlLang(lang: string): string {
  return /^[a-z]{2}(?:-[A-Za-z0-9]+)?$/.test(lang) ? lang : "en";
}

/**
 * Insets that keep Chromium's print header off the sheet. The dialog draws
 * the date and the document title in the top margin, and the page URL plus
 * its own page number along the bottom, once the margin is about 9mm tall
 * or about 14mm wide. These values stay under that slot. The CSS page
 * number still fits in the bottom margin. A wider margin brings the date back.
 */
const MARKDOWN_PDF_PAGE_MARGIN = "6mm 12mm 7mm";

/**
 * Standalone HTML page the browser prints to PDF. `bodyHtml` is the sanitized,
 * highlighted article (original heading levels). Paper size, orientation and
 * code wrapping are applied here; line numbers are already in the HTML.
 */
export function markdownPdfDocument(bodyHtml: string, options: MarkdownPdfOptions): string {
  const paper = paperKeyword(options.paper);
  const orientation = options.orientation === "landscape" ? "landscape" : "portrait";
  const wrap = options.wrapCode ? " is-wrap" : "";
  const title = escapeHtmlText(markdownPdfTitle(options.title, "Markdown"));
  const lang = htmlLang(options.lang);
  const body = neutralizeMarkupClosers(bodyHtml);
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<title>${title}</title>
<style>
@page { size: ${paper} ${orientation}; margin: ${MARKDOWN_PDF_PAGE_MARGIN}; @bottom-center { content: counter(page); font-family: ui-sans-serif, system-ui, sans-serif; font-size: 9pt; color: #57606a; } }
html, body { margin: 0; background: #fff; }
${MARKDOWN_PDF_CONTENT_CSS}
</style>
</head>
<body class="md-pdf${wrap}">
${body}
</body>
</html>
`;
}
