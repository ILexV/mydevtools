/**
 * Playground input caps, shared by the DuckDB engine and host tests.
 *
 * A file one byte over the cap is refused before DuckDB reads it or before a
 * non-UTF-8 transcode starts. A file of exactly the cap is still accepted.
 * Zero bytes are a separate empty-file error, not this check.
 */
export const DATA_INPUT_MAX_BYTES = 1024 * 1024 * 1024;
export const DATA_TRANSCODE_MAX_BYTES = 128 * 1024 * 1024;

/** True when `byteLength` is past `maxBytes`. Equal to the cap is allowed. */
export function dataFileTooLarge(byteLength: number, maxBytes: number): boolean {
  return byteLength > maxBytes;
}

/**
 * In-memory fallback for a data-format converter download.
 * A sum equal to 256 MiB is kept. One extra byte is refused.
 * This is not the playground text or Parquet export cap.
 */
export const DATA_FORMAT_EXPORT_FALLBACK_BYTES = 256 * 1024 * 1024;

/**
 * In-memory fallback for a streamed playground text export (CSV, JSON, or JSONL).
 * A sum equal to 512 MiB is kept. One extra byte is refused.
 * When a sink is present the engine skips its own text-byte check and this fallback decides.
 */
export const DATA_TEXT_EXPORT_FALLBACK_BYTES = 512 * 1024 * 1024;

/**
 * In-memory fallback for a playground Parquet export, and the engine cap on the assembled file.
 * A sum equal to 512 MiB is kept. One extra byte is refused.
 * The engine also refuses an assembled Parquet buffer one byte over this cap before it is written.
 */
export const DATA_PARQUET_EXPORT_FALLBACK_BYTES = 512 * 1024 * 1024;

/**
 * Rows returned for one playground page.
 * Exactly 500 are kept. One more is floored and clamped back to 500.
 * A value of 10.9 becomes 10. Zero and negatives become 1. A non-finite value becomes 100.
 * The engine is not started here.
 */
export const DATA_PAGE_ROWS = 500;

/** Page size used when the requested count is not a finite number. */
export const DATA_PAGE_ROWS_FALLBACK = 100;

/** How many rows one playground page returns. Exactly 500 are kept. One more is clamped back to 500. */
export function clampDataPageRows(count: number): number {
  if (!Number.isFinite(count)) return DATA_PAGE_ROWS_FALLBACK;
  return Math.max(1, Math.min(DATA_PAGE_ROWS, Math.floor(count)));
}
