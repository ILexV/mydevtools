/**
 * Which tool pages fill a desktop window instead of scrolling like a document.
 * The indexed page is unchanged: `is-fill` only takes effect under `html.is-embed`
 * (see embed.css). Short forms stay out so the shell can still shrink the frame
 * to their content. HTTP has its own workbench rules and is not in this set.
 */

const EMBED_FILL_SLUGS: ReadonlySet<string> = new Set([
  "hex-viewer",
  "archive-explorer",
  "compression-benchmark",
  "json-beautifier",
  "json-to-typescript",
  "json-explorer",
  "csv-explorer",
  "log-analyzer",
  "parquet-explorer",
  "local-data-playground",
  "sqlite-explorer",
  "data-format-converter",
  "xml-beautifier",
  "yaml-beautifier-validator",
  "text-diff-viewer",
  "large-file-diff",
  "markdown-preview",
  "markdown-to-pdf",
  "regex-tester",
  "pdf-organizer",
  "image-batch",
  "file-signature",
]);

/** True when this slug should lay out as a window workspace in `?embed=1`. */
export function embedsAsWorkspace(slug: string): boolean {
  return EMBED_FILL_SLUGS.has(slug);
}

/**
 * Indexed pages whose work area uses the viewport width. The tool header,
 * the browser-limits note, the SEO block and related tools stay inside
 * `--mdt-content-max`. Canonical URLs are unchanged.
 */
const WIDE_PAGE_SLUGS: ReadonlySet<string> = new Set([
  "hex-viewer",
  "csv-explorer",
  "json-explorer",
  "parquet-explorer",
  "sqlite-explorer",
  "log-analyzer",
  "local-data-playground",
  "large-file-diff",
  "archive-explorer",
]);

/** True when the tool work area should span the viewport on the indexed page. */
export function pageUsesFullWidth(slug: string): boolean {
  return WIDE_PAGE_SLUGS.has(slug);
}
