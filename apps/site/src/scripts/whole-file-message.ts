/**
 * Localized sentences for the whole-file and text-file ceilings.
 * The templates live on the page as meta tags so every tool shares one translation.
 */

import { formatBytes, formatString } from "@/lib/format";
import { wholeFileTooLarge } from "@/tools/whole-file-limits";

function template(name: string, fallback: string): string {
  if (typeof document === "undefined") return fallback;
  return document.querySelector(`meta[name="${name}"]`)?.getAttribute("content") || fallback;
}

/** "{0}" is the file size and "{1}" is the ceiling, both already formatted. */
export function wholeFileLimitMessage(size: number, max: number): string {
  const text = template("mdt-whole-file-limit", "This file is {0}. This tool keeps the whole file in memory and stops at {1}.");
  return formatString(text, formatBytes(size), formatBytes(max));
}

/** "{0}" is the text-file ceiling. */
export function textFileLimitMessage(max: number): string {
  const text = template(
    "mdt-text-file-limit",
    "This text file is larger than {0}. Open it in the log analyzer or the large-file diff instead.",
  );
  return formatString(text, formatBytes(max));
}

/** Label of the file-result menu. It names the file so it is not the text "Open in…" menu. */
export function openWithLabel(): string {
  return template("mdt-open-with", "Open file with");
}

/** Localized refusal when `size` is past `max`, or null when the file still fits. */
export function oversizedFileMessage(size: number, max: number): string | null {
  if (!wholeFileTooLarge(size, max)) return null;
  return wholeFileLimitMessage(size, max);
}
