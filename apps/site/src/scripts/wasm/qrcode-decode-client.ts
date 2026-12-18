/**
 * QR decode client: decodes uploaded images and live camera frames in the
 * `qrcode.worker` Web Worker (rxing on a multi-megapixel photo takes ~1 s and
 * used to freeze the page). Aborting a call terminates the worker; the next
 * call spawns a fresh one. Frame decoding is meant to be called by a loop that
 * skips frames while a previous decode is still running (no queueing).
 */
import { createJobWorker, transferableCopy } from "@/scripts/wasm/job-worker";
import type { QrDecodeRequest } from "@/scripts/wasm/qrcode-protocol";

type Req = QrDecodeRequest extends infer R ? (R extends unknown ? Omit<R, "id"> : never) : never;

const decoder = createJobWorker<Req, { text: string }>(
  () => new Worker(new URL("../../workers/qrcode.worker.ts", import.meta.url), { type: "module" }),
  { idleMs: 60_000 },
);

/** True when the live QR worker has already compiled rxing. */
export function qrModuleReady(): boolean {
  return decoder.moduleReady();
}

/**
 * Decode a QR code from image bytes (PNG/JPEG/WebP) in the worker. Rejects
 * with WasmError ("aborted" when `signal` fires; otherwise the decoder's
 * message, e.g. no code found).
 */
export async function qrDecode(imageBytes: Uint8Array, signal?: AbortSignal, onModuleReady?: () => void): Promise<string> {
  const input = transferableCopy(imageBytes);
  const res = await decoder.run({ kind: "image", input }, [input], signal, undefined, onModuleReady);
  return res.text;
}

/** Decode one camera frame (ImageBitmap, transferred and always released). */
export async function qrDecodeBitmap(bitmap: ImageBitmap, signal?: AbortSignal, onModuleReady?: () => void): Promise<string> {
  try {
    const res = await decoder.run({ kind: "bitmap", bitmap }, [bitmap], signal, undefined, onModuleReady);
    return res.text;
  } finally {
    // Safe after transfer and essential when worker construction/posting fails.
    bitmap.close();
  }
}

/** Decode one camera frame from raw RGBA pixels (fallback without OffscreenCanvas). */
export async function qrDecodeImageData(frame: ImageData, signal?: AbortSignal, onModuleReady?: () => void): Promise<string> {
  const rgba = frame.data.buffer as ArrayBuffer;
  const res = await decoder.run({ kind: "rgba", rgba, width: frame.width, height: frame.height }, [rgba], signal, undefined, onModuleReady);
  return res.text;
}
