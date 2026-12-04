/**
 * "Open with" routing for files dropped on the desk or launched from the OS
 * (PWA file handler): which tools can take a file, best match first.
 * The same table feeds the manifest's `file_handlers`, so the OS offers
 * MyDevTools only for types some tool really opens.
 * A tool stays off the menu when the dropped set is larger than what that
 * page actually reads. Registry `file: "multi"` also covers archive creation,
 * and `optional` covers both the hash list and a one-file Base64 drop.
 */
import { checksumManifestName } from "../tools/hash-manifest.ts";

/**
 * Pages that put every dropped file into one input.
 * Hash is optional in the registry because it also takes text, but the file
 * side is a real list. Archive creation is multi too, yet opening an archive
 * still reads one file, so it is not listed here.
 */
const BATCH_OPEN_SLUGS = new Set([
  "image-batch",
  "pdf-compressor",
  "pdf-merger",
  "pdf-to-text",
  "hash-calculator",
]);

/** Two-sided compare pages. Offered only when exactly two files were dropped. */
const PAIR_OPEN_SLUGS = new Set(["large-file-diff", "text-diff-viewer"]);

/**
 * Whether Open with should list this tool for this many files.
 * One file keeps every match. More files stay only for a batch tool, or for
 * a two-sided diff when there are exactly two. Base64, JSON beautify and
 * opening an archive would otherwise keep just the first file.
 */
export function openWithOffersTool(slug: string, fileCount: number): boolean {
  if (fileCount <= 1) return true;
  if (BATCH_OPEN_SLUGS.has(slug)) return true;
  return fileCount === 2 && PAIR_OPEN_SLUGS.has(slug);
}

export interface FileRoute {
  /** Lower-case extensions with the dot. */
  extensions: readonly string[];
  /** MIME types for the manifest; the first one also matches `File.type`. */
  mimeTypes: readonly string[];
  /** Tools that open this kind of file, best first. */
  slugs: readonly string[];
}

export const FILE_ROUTES: readonly FileRoute[] = [
  { extensions: [".pdf"], mimeTypes: ["application/pdf"], slugs: ["pdf-organizer", "pdf-to-text", "pdf-compressor", "pdf-merger"] },
  {
    extensions: [".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp", ".tif", ".tiff", ".ico", ".tga", ".avif"],
    mimeTypes: ["image/png", "image/jpeg", "image/webp", "image/gif", "image/bmp", "image/tiff"],
    slugs: ["image-batch", "image-compressor", "image-converter", "image-resizer", "qr-scanner"],
  },
  { extensions: [".json"], mimeTypes: ["application/json"], slugs: ["json-explorer", "json-beautifier", "data-format-converter", "local-data-playground"] },
  { extensions: [".jsonl", ".ndjson"], mimeTypes: ["application/x-ndjson"], slugs: ["json-explorer", "log-analyzer", "local-data-playground", "data-format-converter"] },
  { extensions: [".csv", ".tsv"], mimeTypes: ["text/csv", "text/tab-separated-values"], slugs: ["csv-explorer", "data-format-converter", "local-data-playground"] },
  { extensions: [".parquet"], mimeTypes: ["application/vnd.apache.parquet"], slugs: ["parquet-explorer", "local-data-playground", "data-format-converter"] },
  {
    extensions: [".sqlite", ".sqlite3", ".db", ".db3", ".s3db", ".sl3"],
    mimeTypes: ["application/vnd.sqlite3", "application/x-sqlite3"],
    slugs: ["sqlite-explorer"],
  },
  { extensions: [".xml"], mimeTypes: ["application/xml", "text/xml"], slugs: ["xml-beautifier"] },
  { extensions: [".log", ".clef"], mimeTypes: ["text/x-log"], slugs: ["log-analyzer", "large-file-diff"] },
  { extensions: [".md", ".markdown"], mimeTypes: ["text/markdown"], slugs: ["markdown-to-pdf", "markdown-preview", "word-counter"] },
  // Before .txt so a browser that reports text/plain for notes.yaml still lists the YAML tool first.
  { extensions: [".yaml", ".yml"], mimeTypes: ["application/yaml", "text/yaml"], slugs: ["yaml-beautifier-validator"] },
  { extensions: [".txt"], mimeTypes: ["text/plain"], slugs: ["log-analyzer", "word-counter", "text-case-converter", "text-diff-viewer", "large-file-diff"] },
  {
    extensions: [".zip", ".tar", ".gz", ".tgz", ".zst"],
    mimeTypes: ["application/zip", "application/x-tar", "application/gzip", "application/zstd"],
    slugs: ["archive-explorer", "compression-benchmark"],
  },
  // Brotli has no magic number; the archive explorer trusts the .br name. A benchmark save uses this route.
  { extensions: [".br"], mimeTypes: ["application/x-brotli"], slugs: ["archive-explorer", "compression-benchmark"] },
  { extensions: [".pub", ".pem", ".key"], mimeTypes: ["application/x-pem-file"], slugs: ["openssh-keys"] },
  { extensions: [".aead"], mimeTypes: ["application/x-mdt-aead"], slugs: ["aead-file"] },
];

/** Tools that take any file: checksums, signatures, raw bytes, encryption. */
export const ANY_FILE_SLUGS: readonly string[] = ["hash-calculator", "file-signature", "hex-viewer", "aead-file", "base64-encoder"];

/**
 * Tools listed in the desk Open with menu.
 * Exactly 8 are kept. One more is left off the menu.
 */
export const OPEN_WITH_LIMIT = 8;

/** How many tools the Open with menu shows. Exactly 8 are kept. One more is cut back to 8. */
export function openWithVisibleCount(count: number): number {
  return Math.min(count, OPEN_WITH_LIMIT);
}

export function fileExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot).toLowerCase() : "";
}

/**
 * Ranked tools for a set of files: tools that fit every file come first in table
 * order, then the generic any-file tools. Unknown slugs are dropped.
 */
export function toolsForFiles(files: readonly { name: string; type: string }[], available: ReadonlySet<string>): string[] {
  if (files.length === 0) return [];
  const perFile = files.map((file) => {
    const extension = fileExtension(file.name);
    const type = file.type.toLowerCase();
    const slugs: string[] = [];
    // SHA256SUMS / *.sha256 open the hash tool first. A name that only mentions
    // an algorithm (readme-sha256.txt) stays on its normal route.
    if (checksumManifestName(file.name)) slugs.push("hash-calculator");
    for (const route of FILE_ROUTES) {
      if (route.extensions.includes(extension) || (type && route.mimeTypes.includes(type))) slugs.push(...route.slugs);
    }
    if (slugs.length === 0 && type.startsWith("image/")) slugs.push(...FILE_ROUTES[1]!.slugs);
    return slugs;
  });
  const shared = perFile[0]!.filter((slug) => perFile.every((slugs) => slugs.includes(slug)));
  const result: string[] = [];
  for (const slug of [...shared, ...ANY_FILE_SLUGS]) {
    if (available.has(slug) && !result.includes(slug) && openWithOffersTool(slug, files.length)) result.push(slug);
  }
  return result;
}

/** `file_handlers[0].accept` for the web app manifest: each route's main MIME type → its extensions. */
export function manifestAccept(): Record<string, string[]> {
  const accept: Record<string, string[]> = {};
  for (const route of FILE_ROUTES) accept[route.mimeTypes[0]!] = [...route.extensions];
  return accept;
}
