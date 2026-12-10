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
  // QR scanner reads only PNG, JPEG and WebP. .avif is omitted: the image tools and
  // the scanner both reject it. An image MIME that matches no route (HEIC, SVG,
  // JPEG XL) stays on the any-file tools, the same as AVIF.
  {
    extensions: [".png", ".jpg", ".jpeg", ".webp"],
    mimeTypes: ["image/png", "image/jpeg", "image/webp"],
    slugs: ["image-batch", "image-compressor", "image-converter", "image-resizer", "image-metadata", "qr-scanner"],
  },
  // The same decoders as the PNG route, without the QR scanner.
  {
    extensions: [".gif", ".bmp", ".tif", ".tiff", ".ico", ".tga"],
    mimeTypes: ["image/gif", "image/bmp", "image/x-ms-bmp", "image/tiff", "image/x-icon", "image/vnd.microsoft.icon", "image/x-tga", "image/x-targa"],
    slugs: ["image-batch", "image-compressor", "image-converter", "image-resizer"],
  },
  // Before .json. A browser that reports application/json for a HAR still lists the HTTP client first.
  // The MIME is not application/json: manifestAccept keys each route by mimeTypes[0].
  { extensions: [".har"], mimeTypes: ["application/har+json"], slugs: ["http-client"] },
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
  { extensions: [".md", ".markdown"], mimeTypes: ["text/markdown"], slugs: ["markdown-preview", "markdown-to-pdf", "word-counter"] },
  // Before .txt so a browser that reports text/plain for notes.yaml still lists the YAML tool first.
  // text/x-yaml is the page's MIME for an extensionless YAML file. application/yaml stays
  // first because manifestAccept keys the PWA file handler by mimeTypes[0].
  { extensions: [".yaml", ".yml"], mimeTypes: ["application/yaml", "text/yaml", "text/x-yaml"], slugs: ["yaml-beautifier-validator"] },
  // Before .txt so notes.toml reported as text/plain still lists the TOML tool first.
  // application/toml stays first because manifestAccept keys the handler by mimeTypes[0].
  { extensions: [".toml"], mimeTypes: ["application/toml"], slugs: ["toml-formatter"] },
  { extensions: [".txt"], mimeTypes: ["text/plain"], slugs: ["log-analyzer", "word-counter", "text-case-converter", "text-diff-viewer", "large-file-diff"] },
  // .gzip, .zstd and .tzst are names detectArchive and innerStreamName already open,
  // the same containers as .gz, .zst and a zstd tar. application/zip stays first:
  // manifestAccept keys the PWA file handler by mimeTypes[0]. .z, .taz, Office and
  // Java packages, 7z and xz stay off this route. bzip2 has its own route below.
  {
    extensions: [".zip", ".tar", ".gz", ".gzip", ".tgz", ".zst", ".zstd", ".tzst"],
    mimeTypes: ["application/zip", "application/x-tar", "application/gzip", "application/zstd"],
    slugs: ["archive-explorer", "compression-benchmark"],
  },
  // Brotli has no magic number; the archive explorer trusts the name. .tbr is the
  // short tar+brotli name, the same container as .br. application/x-brotli stays first.
  { extensions: [".br", ".tbr"], mimeTypes: ["application/x-brotli"], slugs: ["archive-explorer", "compression-benchmark"] },
  // bzip2 is decode-only: archive explorer, not the compression benchmark.
  // .tbz2, .tbz and .tb2 are short names for a bzip2 tar. application/x-bzip2 stays first.
  { extensions: [".bz2", ".tbz2", ".tbz", ".tb2"], mimeTypes: ["application/x-bzip2"], slugs: ["archive-explorer"] },
  // .crt/.cer/.der are certificates. .csr is a PKCS#10 request with its own MIME: putting it on
  // pkix-cert would label the PWA file handler wrong. .pem stays on OpenSSH unless its first armor
  // line is a certificate or a request. A .csr is not sniffed.
  // application/x-x509-ca-cert and application/x-x509-user-cert match an extensionless certificate
  // the page already accepts. application/pkix-cert stays first. application/x-pem-file stays on OpenSSH.
  { extensions: [".crt", ".cer", ".der"], mimeTypes: ["application/pkix-cert", "application/x-x509-ca-cert", "application/x-x509-user-cert"], slugs: ["x509"] },
  { extensions: [".csr"], mimeTypes: ["application/pkcs10"], slugs: ["x509"] },
  { extensions: [".pub", ".pem", ".key"], mimeTypes: ["application/x-pem-file"], slugs: ["openssh-keys"] },
  { extensions: [".aead"], mimeTypes: ["application/x-mdt-aead"], slugs: ["aead-file"] },
];

/**
 * Tools that open any dropped file: checksums, signatures, the hex dump,
 * password encryption, then Base64, hex, Base32 and Base58 encoders.
 * The three encoders follow Base64. A PNG menu fills its 8 slots by the
 * file signature, and a .txt or .md menu by the hex viewer or Base64, so
 * those encoders stay off those menus.
 */
export const ANY_FILE_SLUGS: readonly string[] = [
  "hash-calculator",
  "file-signature",
  "hex-viewer",
  "aead-file",
  "base64-encoder",
  "hex-encoder",
  "base32-encoder",
  "base58-encoder",
];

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

/** First PEM armor label: certificate and CSR open in X.509; a private key stays on OpenSSH. */
export type PemArmor = "certificate" | "request" | "key";

/** Bytes read from the start of a .pem. The BEGIN line is near the top; the rest of the file is not read. */
export const PEM_ARMOR_PEEK_BYTES = 4096;

export interface RoutedFile {
  name: string;
  type: string;
  /**
   * Set after the first `-----BEGIN …-----` line of a .pem was read.
   * `certificate` and `request` list X.509 before OpenSSH. `key` and null
   * leave the .pem route as it is. Absent means the file was not sniffed.
   */
  pemArmor?: PemArmor | null;
}

/**
 * Classifies a PEM prefix. REQUEST is tested before CERTIFICATE because
 * `BEGIN CERTIFICATE REQUEST` contains `BEGIN CERTIFICATE`. A private key
 * (`PRIVATE KEY`, including OPENSSH, RSA, EC, ENCRYPTED and DSA) is `key`.
 * Public keys and text without an armor line are null.
 */
export function pemArmorKind(prefix: string): PemArmor | null {
  const match = /-----BEGIN ([A-Z0-9 ]+)-----/.exec(prefix);
  if (!match) return null;
  const label = match[1] ?? "";
  if (label.includes("PRIVATE KEY")) return "key";
  if (label.includes("CERTIFICATE REQUEST")) return "request";
  if (label.includes("CERTIFICATE")) return "certificate";
  return null;
}

/** Reads the first 4 KiB of a .pem and classifies its armor. Other callers should skip non-.pem files. */
export async function peekPemArmor(blob: Blob): Promise<PemArmor | null> {
  return pemArmorKind(await blob.slice(0, PEM_ARMOR_PEEK_BYTES).text());
}

/**
 * True for a .avif name or a browser that reports image/avif.
 * The image tools and the QR scanner do not decode AVIF, so it stays on the any-file tools.
 */
function isAvifFile(file: { name: string; type: string }): boolean {
  return fileExtension(file.name) === ".avif" || file.type.toLowerCase() === "image/avif";
}

/**
 * Ranked tools for a set of files: tools that fit every file come first in table
 * order, then the generic any-file tools. Exactly two files also offer Large
 * File Diff when the shared route did not already list it. Unknown slugs are dropped.
 * A .pem certificate or CSR (`pemArmor`) is listed in X.509 before OpenSSH.
 */
export function toolsForFiles(files: readonly RoutedFile[], available: ReadonlySet<string>): string[] {
  if (files.length === 0) return [];
  const perFile = files.map((file) => {
    const extension = fileExtension(file.name);
    const type = file.type.toLowerCase();
    const avif = isAvifFile(file);
    const slugs: string[] = [];
    // SHA256SUMS / *.sha256 open the hash tool first. A name that only mentions
    // an algorithm (readme-sha256.txt) stays on its normal route.
    if (checksumManifestName(file.name)) slugs.push("hash-calculator");
    // Only a sniffed .pem. .crt/.cer/.der and .csr already have their own route, and a private key stays on OpenSSH.
    if (extension === ".pem" && (file.pemArmor === "certificate" || file.pemArmor === "request")) slugs.push("x509");
    for (const route of FILE_ROUTES) {
      // A .avif file stays off every image route even if the browser also reports another image MIME.
      if (avif && route.mimeTypes[0]?.startsWith("image/")) continue;
      if (route.extensions.includes(extension) || (type && route.mimeTypes.includes(type))) slugs.push(...route.slugs);
    }
    return slugs;
  });
  const shared = perFile[0]!.filter((slug) => perFile.every((slugs) => slugs.includes(slug)));
  const result: string[] = [];
  for (const slug of [...shared, ...ANY_FILE_SLUGS]) {
    if (available.has(slug) && !result.includes(slug) && openWithOffersTool(slug, files.length)) result.push(slug);
  }
  // Large File Diff compares any two local files: both drops omit accept, so a
  // pair of bins, images or a mixed pair still belongs on that page. .txt and
  // .log already list it earlier. One file and three or more stay on their own
  // routes. Text Diff is not added here; its button accepts only .txt.
  if (files.length === 2 && available.has("large-file-diff") && !result.includes("large-file-diff")) {
    result.push("large-file-diff");
  }
  return result;
}

type PeekableFile = RoutedFile & { slice?: (start: number, end?: number) => Blob };

/**
 * `toolsForFiles` after reading the first 4 KiB of each .pem. Files that are
 * not .pem are not sniffed, so a checksum list or a HAR is never opened to
 * classify it. Home, the desktop and result menus share this so they agree.
 */
export async function toolsForFileList(files: readonly PeekableFile[], available: ReadonlySet<string>): Promise<string[]> {
  const described = await Promise.all(files.map(async (file) => {
    if (file.pemArmor !== undefined || fileExtension(file.name) !== ".pem" || typeof file.slice !== "function") return file;
    try {
      const pemArmor = pemArmorKind(await file.slice(0, PEM_ARMOR_PEEK_BYTES).text());
      return { name: file.name, type: file.type, pemArmor };
    } catch {
      return { name: file.name, type: file.type, pemArmor: null };
    }
  }));
  return toolsForFiles(described, available);
}

/** `file_handlers[0].accept` for the web app manifest: each route's main MIME type → its extensions. */
export function manifestAccept(): Record<string, string[]> {
  const accept: Record<string, string[]> = {};
  for (const route of FILE_ROUTES) accept[route.mimeTypes[0]!] = [...route.extensions];
  return accept;
}
