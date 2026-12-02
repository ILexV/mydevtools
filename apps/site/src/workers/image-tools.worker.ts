/// <reference lib="webworker" />
/**
 * Image tools Web Worker: runs compress/convert/resize/batch process (image_tools WASM) off
 * the main thread so large images don't freeze the page. One job at a time;
 * cancellation is done by the client terminating the worker (WASM calls are
 * synchronous and can't be interrupted cooperatively). The result buffer is
 * transferred back, not copied.
 *
 * Lossy WebP: the browser encoder (`OffscreenCanvas.convertToBlob`) is used
 * when it really returns `image/webp`. Otherwise WASM encodes lossy VP8 below
 * quality 100 (Safari) and lossless VP8L at quality 100. `webpLossy` is true
 * when the bytes are lossy, so the "quality was not applied" note stays hidden.
 */
import init, { compress_image, convert_image, process_image, resize_image } from "@/generated/wasm/image_tools/image_tools.js";
import { classifyWorkerError } from "@/scripts/wasm/worker-protocol";
import { isImageDecodeError } from "@/tools/image-tools";
import type { ImageDimensions, ImageWorkerRequest, ImageWorkerResponse } from "@/scripts/wasm/image-tools-protocol";

/** Fixed WebP quality for the resizer (no slider; matches its JPEG quality 90). */
const RESIZE_WEBP_QUALITY = 90;

let ready: Promise<void> | null = null;
function ensureReady(): Promise<void> {
  if (!ready) ready = init().then(() => undefined);
  return ready;
}

let webpProbe: Promise<boolean> | null = null;
/** True when this browser's canvas encoder produces real (lossy) WebP. */
function canEncodeLossyWebp(): Promise<boolean> {
  if (!webpProbe) {
    webpProbe = (async () => {
      if (typeof OffscreenCanvas === "undefined") return false;
      try {
        const c = new OffscreenCanvas(2, 2);
        c.getContext("2d")?.fillRect(0, 0, 1, 1);
        const blob = await c.convertToBlob({ type: "image/webp", quality: 0.5 });
        return blob.type === "image/webp";
      } catch {
        return false;
      }
    })();
  }
  return webpProbe;
}

/**
 * Encode `source` as lossy WebP via the browser (quality 1-100). Images the
 * browser can't decode (TIFF/TGA/…) go through a lossless PNG from WASM
 * first. Returns null when the browser can't produce WebP (caller falls back).
 */
async function browserWebp(source: Uint8Array, quality: number, sourceIsPng = false): Promise<ArrayBuffer | null> {
  if (!(await canEncodeLossyWebp())) return null;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(new Blob([source as BlobPart], sourceIsPng ? { type: "image/png" } : {}));
  } catch {
    if (sourceIsPng) return null;
    const png = convert_image(source, "png", 100);
    bitmap = await createImageBitmap(new Blob([png as BlobPart], { type: "image/png" }));
  }
  try {
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(bitmap, 0, 0);
    const q = Math.min(100, Math.max(1, quality)) / 100;
    const blob = await canvas.convertToBlob({ type: "image/webp", quality: q });
    return blob.type === "image/webp" ? await blob.arrayBuffer() : null;
  } catch {
    return null; // canvas too large or WebP refused → the WASM encoder applies the same quality
  } finally {
    bitmap.close();
  }
}

/** Raw RGBA8 pixels → lossy WebP via the browser encoder; null when it can't. */
async function rgbaToWebp(rgba: Uint8Array, width: number, height: number, quality: number): Promise<ArrayBuffer | null> {
  try {
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba.buffer as ArrayBuffer, rgba.byteOffset, rgba.byteLength), width, height), 0, 0);
    const blob = await canvas.convertToBlob({ type: "image/webp", quality: Math.min(100, Math.max(1, quality)) / 100 });
    return blob.type === "image/webp" ? await blob.arrayBuffer() : null;
  } catch {
    return null;
  }
}

/**
 * Batch op: one WASM decode + fit-inside resize + encode. WebP goes through
 * raw RGBA pixels to the browser's lossy encoder (no PNG round trip). If the
 * browser cannot encode WebP, WASM applies the same quality (lossy below 100).
 */
async function processJob(req: Extract<ImageWorkerRequest, { op: "process" }>): Promise<{ buf: ArrayBuffer; webpLossy: boolean; dims: ImageDimensions }> {
  const input = new Uint8Array(req.input);
  const run = (format: string) => {
    const r = process_image(input, req.maxWidth, req.maxHeight, format, req.quality);
    try {
      const dims = { sourceWidth: r.source_width, sourceHeight: r.source_height, width: r.width, height: r.height };
      return { bytes: r.take_bytes(), dims };
    } finally {
      r.free();
    }
  };
  if (req.format.toLowerCase() === "webp" && (await canEncodeLossyWebp())) {
    const { bytes, dims } = run("rgba");
    const lossy = await rgbaToWebp(bytes, dims.width, dims.height, req.quality);
    if (lossy) return { buf: lossy, webpLossy: true, dims };
  }
  const { bytes, dims } = run(req.format);
  const webpLossy = req.format.toLowerCase() === "webp" && req.quality < 100;
  return { buf: bytes.buffer as ArrayBuffer, webpLossy, dims };
}

function post(msg: ImageWorkerResponse, transfer: Transferable[] = []): void {
  (self as DedicatedWorkerGlobalScope).postMessage(msg, transfer);
}

async function runJob(req: ImageWorkerRequest): Promise<{ buf: ArrayBuffer; webpLossy: boolean; dims?: ImageDimensions }> {
  if (req.op === "process") return processJob(req);
  const input = new Uint8Array(req.input);
  const webp = req.format.toLowerCase() === "webp";
  if (req.op === "resize") {
    if (webp && (await canEncodeLossyWebp())) {
      // Lanczos3 resize in WASM to lossless PNG, then lossy WebP in the browser.
      const png = resize_image(input, req.width, req.height, "png");
      const lossy = await browserWebp(png, RESIZE_WEBP_QUALITY, true);
      if (lossy) return { buf: lossy, webpLossy: true };
    }
    return {
      buf: resize_image(input, req.width, req.height, req.format).buffer as ArrayBuffer,
      webpLossy: webp,
    };
  }
  if (webp) {
    const lossy = await browserWebp(input, req.quality);
    if (lossy) return { buf: lossy, webpLossy: true };
  }
  const out = req.op === "convert" ? convert_image(input, req.format, req.quality) : compress_image(input, req.format, req.quality);
  return { buf: out.buffer as ArrayBuffer, webpLossy: webp && req.quality < 100 };
}

self.addEventListener("message", async (ev: MessageEvent<ImageWorkerRequest>) => {
  const req = ev.data;
  try {
    await ensureReady();
    (self as DedicatedWorkerGlobalScope).postMessage({ id: req.id, type: "module-ready" });
    const { buf, webpLossy, dims } = await runJob(req);
    post({ id: req.id, ok: true, output: buf, webpLossy, dims }, [buf]);
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    const error = classifyWorkerError(e, isImageDecodeError(message) ? "corrupt-input" : "unknown");
    post({ id: req.id, ok: false, message: error.message, code: error.code });
  }
});
