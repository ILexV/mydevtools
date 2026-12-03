/**
 * Reads a text file into a tool textarea. The size is checked before the
 * read, so a file one byte over the cap never becomes a string. Larger text
 * belongs in the log analyzer or the large-file diff.
 */

import { textFileLimitMessage } from "@/scripts/whole-file-message";
import { TEXT_OPEN_MAX_BYTES, wholeFileTooLarge } from "@/tools/whole-file-limits";

export async function readOpenText(file: File): Promise<{ text: string } | { error: string }> {
  if (wholeFileTooLarge(file.size, TEXT_OPEN_MAX_BYTES)) {
    return { error: textFileLimitMessage(TEXT_OPEN_MAX_BYTES) };
  }
  return { text: await file.text() };
}
