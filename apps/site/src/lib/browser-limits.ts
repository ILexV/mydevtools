/**
 * Which browser limits a tool page should explain.
 * CORS, whole-file memory, a save dialog, and a single worker thread are
 * named only where they change what the user can do. Small local tools stay quiet.
 */
import type { Tool } from "@/registry/tools";

export type BrowserLimitId =
  | "cors"
  | "memory-chunked"
  | "memory-whole"
  | "filesystem-picker"
  | "filesystem-download"
  | "single-thread";

/** The page cannot fetch the target; the local companion sends the request. */
const AGENT_TOOLS = new Set([
  "http-client",
  "path-trace",
  "dns-lookup",
  "tcp-connect",
  "tls-inspect",
  "whois-lookup",
  "asn-lookup",
  "port-scanner",
  "network-scanner",
]);

/**
 * The library keeps the whole input: lopdf, a decoded image, a SQLite file,
 * a QR frame, or Base58 (capped, still buffered).
 */
const WHOLE_FILE_TOOLS = new Set([
  "image-compressor",
  "image-converter",
  "image-resizer",
  "image-batch",
  "pdf-compressor",
  "pdf-merger",
  "pdf-organizer",
  "pdf-to-text",
  "sqlite-explorer",
  "qr-scanner",
  "base58-encoder",
]);

/** `showSaveFilePicker` when the browser has it; otherwise a size-capped download. */
const SAVE_PICKER_TOOLS = new Set([
  "json-explorer",
  "csv-explorer",
  "log-analyzer",
  "parquet-explorer",
  "local-data-playground",
  "data-format-converter",
  "sqlite-explorer",
  "compression-benchmark",
  "large-file-diff",
  "archive-explorer",
]);

/** The processed file itself is a blob download and can be as large as the input. */
const LARGE_DOWNLOAD_TOOLS = new Set([
  "image-compressor",
  "image-converter",
  "image-resizer",
  "image-batch",
  "pdf-compressor",
  "pdf-merger",
  "pdf-organizer",
  "pdf-to-text",
  "aead-file",
]);

/** A worker, without a file pipeline and without the local agent. */
const EXTRA_THREAD_TOOLS = new Set(["regex-tester", "openssh-keys"]);

const MESSAGE_KEYS: Record<BrowserLimitId, { short: string; long: string }> = {
  cors: { short: "Limit_CorsShort", long: "Limit_Cors" },
  "memory-chunked": { short: "Limit_MemoryChunkedShort", long: "Limit_MemoryChunked" },
  "memory-whole": { short: "Limit_MemoryWholeShort", long: "Limit_MemoryWhole" },
  "filesystem-picker": { short: "Limit_SavePickerShort", long: "Limit_SavePicker" },
  "filesystem-download": { short: "Limit_DownloadShort", long: "Limit_Download" },
  "single-thread": { short: "Limit_ThreadShort", long: "Limit_Thread" },
};

/** Limits to show, in reading order. Empty for tools that do not hit these bounds. */
export function browserLimits(tool: Tool): BrowserLimitId[] {
  const ids: BrowserLimitId[] = [];
  if (AGENT_TOOLS.has(tool.slug)) ids.push("cors");
  if (WHOLE_FILE_TOOLS.has(tool.slug)) ids.push("memory-whole");
  else if (tool.capabilities.chunked) ids.push("memory-chunked");
  const threaded = !AGENT_TOOLS.has(tool.slug) && (
    tool.capabilities.chunked === true
    || WHOLE_FILE_TOOLS.has(tool.slug)
    || EXTRA_THREAD_TOOLS.has(tool.slug)
  );
  if (threaded) ids.push("single-thread");
  if (SAVE_PICKER_TOOLS.has(tool.slug)) ids.push("filesystem-picker");
  else if (LARGE_DOWNLOAD_TOOLS.has(tool.slug)) ids.push("filesystem-download");
  return ids;
}

/** Locale key in `common.json` for the one-line summary or the expanded sentence. */
export function browserLimitMessageKey(id: BrowserLimitId, kind: "short" | "long"): string {
  return MESSAGE_KEYS[id][kind];
}
