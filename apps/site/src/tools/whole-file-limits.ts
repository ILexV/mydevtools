/**
 * Tools that assemble a PDF or decode an image keep the whole file in memory.
 * The check runs on the file size before that read, so a file one byte over
 * the cap never allocates the buffer.
 */

/** lopdf and the PDF.js thumbnail renderer both hold the assembled PDF. */
export const PDF_WHOLE_FILE_MAX_BYTES = 256 * 1024 * 1024;

/**
 * The image decoder holds the bitmap, which is larger than the compressed file.
 * 64 MiB is the compressed-file ceiling; the 64-megapixel cap still applies after decode.
 */
export const IMAGE_WHOLE_FILE_MAX_BYTES = 64 * 1024 * 1024;

/** Text dropped into a textarea. Larger text belongs in the log analyzer or the large-file diff. */
export const TEXT_OPEN_MAX_BYTES = 2 * 1024 * 1024;

/**
 * Blob copies parked for one navigation. File-system handles are references
 * and are not measured against this cap. Exactly this size still fits.
 */
export const HANDOFF_MAX_BLOB_BYTES = 64 * 1024 * 1024;

/** True when `size` is past `max`. A size equal to the cap still fits. */
export function wholeFileTooLarge(size: number, max: number): boolean {
  return size > max;
}

/** True when copying these files into the one-shot hand-off would pass the cap. An empty set does not. */
export function handoffBlobTooLarge(totalBytes: number): boolean {
  return totalBytes > HANDOFF_MAX_BLOB_BYTES;
}
