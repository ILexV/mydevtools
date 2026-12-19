import { FLOW_ROOTS, isTransferMediaType, SOURCES, TARGETS, type TransferMediaType } from "../scripts/transfer-specs.ts";
import { isLikelyText } from "../tools/base64.ts";
import { TEXT_OPEN_MAX_BYTES, wholeFileTooLarge } from "../tools/whole-file-limits.ts";

export const FILE_DRAG = "application/x-mdt-shelf-file";
export const TEXT_DRAG = "application/x-mdt-transfer";
/** A deliberate drop may fill a flow input, but does not make it a live link target. */
export const DROP_INPUT = "application/x-mdt-drop";

export interface DraggedText {
  payload: string;
  mediaType: TransferMediaType;
  source?: string;
}

export function acceptsTextDrop(slug: string): boolean {
  return Object.hasOwn(TARGETS, slug) || Object.hasOwn(FLOW_ROOTS, slug);
}

export function setResultDrag(data: DataTransfer, sourceSlug: string, mediaType: TransferMediaType, payload: string): void {
  data.effectAllowed = "copy";
  data.setData("text/plain", payload);
  data.setData(TEXT_DRAG, JSON.stringify({ sourceSlug, mediaType }));
}

/** Never use a dragged URL, filename or HTML fragment as a file source. */
export function draggedText(payload: string, metadata: string): DraggedText | null {
  if (!payload) return null;
  if (metadata) {
    try {
      const meta = JSON.parse(metadata);
      const source = meta?.sourceSlug;
      if (typeof source === "string" && Object.hasOwn(SOURCES, source)) {
        return { payload, source, mediaType: SOURCES[source]!.mediaType };
      }
      if (source === "http-client" && typeof meta.mediaType === "string" && isTransferMediaType(meta.mediaType)) {
        return { payload, source, mediaType: meta.mediaType };
      }
    } catch {
      // Foreign metadata does not invalidate a plain text selection.
    }
  }
  return { payload, mediaType: "text/plain" };
}

export function temporaryFile({ source, mediaType, payload }: DraggedText): File {
  const extension = mediaType === "text/plain" ? "txt" : mediaType.slice(mediaType.indexOf("/") + 1);
  return new File([payload], `${source ?? "selection"}.${extension}`, { type: mediaType });
}

/** A text-only receiver can still open a small local file. Never replace
 * its input with binary bytes, a partial decode, or an empty document. */
export async function droppedFileText(file: File): Promise<string | null> {
  if (!file.size || wholeFileTooLarge(file.size, TEXT_OPEN_MAX_BYTES)) return null;
  if (file.type && file.type !== "application/octet-stream" && !file.type.startsWith("text/") &&
      !isTransferMediaType(file.type) && !file.type.endsWith("+json") && !file.type.endsWith("+xml")) return null;
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!isLikelyText(bytes) || bytes.includes(0)) return null;
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes) || null;
  } catch {
    // The underlying file was removed, or a later chunk was not valid UTF-8.
    return null;
  }
}

/** Full response bytes are offered separately when there is no complete text preview. */
export interface ResponseDrag {
  file?: File;
  text?: { value: string; mime: string };
}

export function responseMediaType(mime: string): TransferMediaType {
  if (mime.endsWith("+json")) return "application/json";
  if (mime === "application/xhtml+xml") return "text/html";
  if (mime === "text/xml" || mime.endsWith("+xml")) return "application/xml";
  if (mime === "text/yaml" || mime === "text/x-yaml") return "application/yaml";
  return isTransferMediaType(mime) ? mime : "text/plain";
}
