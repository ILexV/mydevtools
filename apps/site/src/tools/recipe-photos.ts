import { readBlobBytes } from "@/scripts/blob-chunks";
import { createImageWorkerPool } from "@/scripts/wasm/image-tools-client";
import { ARCHIVE_EXPORT_FALLBACK_BYTES, crc32, sanitizeEntryPath, storedZip } from "./archive-format";
import { batchOutputName } from "./image-batch";
import { detectImageFormat, IMAGE_META_MAX_BYTES, inspectImage } from "./image-metadata";
import { convertedName, mimeFor } from "./image-tools";
import { LocalToolError } from "./local-tool-error";
import type { RecipeStep } from "./recipes";

export interface RecipeFile {
  name: string;
  blob: Blob;
  dimensions?: string;
}

export interface PhotoPreview extends RecipeFile {
  entries?: Array<{ name: string; size: number; blob?: Blob }>;
}

/** Process one file at a time; keep intermediate previews only for the first photo. */
export async function runPhotos(
  files: readonly File[],
  steps: readonly RecipeStep[],
  signal: AbortSignal,
  progress: (file: number, stage: number) => void,
): Promise<PhotoPreview[]> {
  const pool = createImageWorkerPool(1);
  const previews: PhotoPreview[] = [];
  const used = new Set<string>();
  const entries: NonNullable<PhotoPreview["entries"]> = [];
  const zip = steps.at(-1)?.op === "zip";
  const archive: Array<{ name: string; bytes: Uint8Array; crc: number }> = [];
  const stageCount = steps.length - Number(zip);
  let outputBytes = 0;
  try {
    for (const [index, file] of files.entries()) {
      progress(index, 0);
      if (file.size > IMAGE_META_MAX_BYTES) throw new LocalToolError("PhotoLimit");
      let bytes = await readBlobBytes(file, { signal });
      let format = detectImageFormat(bytes);
      if (!format) throw new LocalToolError("PhotoError");
      const original = sanitizeEntryPath(file.name.replace(/[/\\]/g, "_")).path || "image";
      for (let i = 0; i < stageCount; i++) {
        signal.throwIfAborted();
        progress(index, i);
        const step = steps[i];
        const next = steps[i + 1];
        let width: number | null = null;
        let height: number | null = null;
        if (step.op === "strip") {
          // A following encode already applies orientation and removes metadata.
          if (index && (next?.op === "resize" || next?.op === "webp")) continue;
          const info = inspectImage(bytes);
          const orientation = info.fields.find((field) => field.id === "orientation");
          if (orientation && Number(orientation.value) > 1) {
            // Removing the tag without rotating the pixels turns phone photos sideways.
            const result = await pool.process(0, bytes, { maxWidth: 0, maxHeight: 0, format, quality: 100 }, signal);
            ({ bytes, width, height } = result);
          } else {
            bytes = info.stripped;
            ({ width, height } = info);
          }
        } else if (step.op === "resize" || step.op === "webp") {
          const side = step.op === "resize" ? step.side : 0;
          let quality = step.op === "webp" ? step.quality : 100;
          if (step.op === "webp") format = "webp";
          if (step.op === "resize" && next?.op === "webp") {
            // For the preview produce a lossless intermediate. Fuse the rest of the
            // batch into a single worker decode / fit / WebP encode per photo.
            if (index === 0) format = "png";
            else {
              format = "webp";
              quality = next.quality;
              i++;
            }
          }
          const result = await pool.process(0, bytes, { maxWidth: side, maxHeight: side, format, quality }, signal);
          ({ bytes, width, height } = result);
        } else throw new LocalToolError("InvalidRecipe");
        if (index === 0) {
          previews.push({
            name: convertedName(original, format),
            dimensions: width && height ? `${width} × ${height}` : undefined,
            blob: new Blob([bytes as BlobPart], { type: mimeFor(format) }),
          });
        }
      }
      signal.throwIfAborted();
      outputBytes += bytes.length;
      if (outputBytes > ARCHIVE_EXPORT_FALLBACK_BYTES) throw new LocalToolError("BatchLimit");
      const name = batchOutputName(original, format, used);
      if (zip) {
        progress(index, stageCount);
        archive.push({ name, bytes, crc: crc32(bytes) });
        entries.push({ name, size: bytes.length });
      } else {
        const blob = index === 0 ? previews[stageCount - 1].blob : new Blob([bytes as BlobPart], { type: mimeFor(format) });
        entries.push({ name, size: bytes.length, blob });
      }
    }
    if (zip) previews.push({ name: "photos.zip", blob: storedZip(archive), entries });
    else previews[stageCount - 1].entries = entries;
    return previews;
  } finally {
    pool.terminate();
  }
}
