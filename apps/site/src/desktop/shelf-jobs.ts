import { createJobWorker, type JobProgress } from "@/scripts/wasm/job-worker";
import type { WorkerRequest, WorkerResponse } from "@/scripts/wasm/worker-protocol";
import type { EncodingWorkerRequest, EncodingWorkerResponse } from "@/scripts/wasm/encoding-file-protocol";
import { createArchiveWorker } from "@/tools/archive-explorer-worker-client";
import { ARCHIVE_EXPORT_FALLBACK_BYTES } from "@/tools/archive-format";
import { outputFileName } from "@/tools/encoding-ui";

export type ShelfOperation = "hash" | "encode" | "decode" | "zip";
export const ENCODING_MAX_BYTES = 64 * 1024 * 1024;

type Report = (progress: JobProgress) => void;

/** The queue can outlive the user gesture needed by the file-system picker.
 * Keep a bounded ZIP result in the tab, with the same worker and backpressure
 * as the archive explorer. Its writer sanitizes and disambiguates names. */
async function archive(files: File[], signal: AbortSignal, report: Report): Promise<File> {
  signal.throwIfAborted();
  const worker = createArchiveWorker();
  const { port1, port2 } = new MessageChannel();
  const parts: ArrayBuffer[] = [];
  let size = 0;
  const { promise, resolve, reject } = Promise.withResolvers<void>();
  port1.onmessage = ({ data }: MessageEvent<{ type: "chunk"; bytes: ArrayBuffer } | { type: "end" }>) => {
    if (data.type === "end") return resolve();
    size += data.bytes.byteLength;
    if (size > ARCHIVE_EXPORT_FALLBACK_BYTES) return reject(new RangeError());
    parts.push(data.bytes);
    port1.postMessage({ type: "ready" });
  };
  port1.onmessageerror = reject;
  try {
    await Promise.all([worker.create(files, [], "zip", 6, port2, signal, report), promise]);
    return new File(parts, "MyDevTools.zip", { type: "application/zip" });
  } finally {
    port1.close();
    worker.terminate();
  }
}

export async function runShelfJob(operation: ShelfOperation, files: File[], signal: AbortSignal, onProgress: Report): Promise<File> {
  if (operation === "zip") return archive(files, signal, onProgress);
  const file = files[0]!;
  // The tool-page clients replace their previous job on every call. Give
  // concurrent queue entries independent instances of the same workers instead.
  if (operation === "hash") {
    const worker = createJobWorker<Omit<WorkerRequest, "id">, Extract<WorkerResponse, { ok: true }>>(
      () => new Worker(new URL("../workers/hash.worker.ts", import.meta.url), { type: "module" }),
    );
    try {
      const { hashes } = await worker.run({ type: "start", algorithms: ["sha256"], file }, [], signal, onProgress);
      return new File([`${hashes[0]!.hex}  ${file.name.replace(/[\r\n]/g, "_")}\n`], outputFileName(file.name, "sha256"), { type: "text/plain" });
    } finally {
      worker.terminate();
    }
  }
  // Unlike streaming hashes, the encoder holds both input and output at once.
  if (file.size > ENCODING_MAX_BYTES) throw new RangeError();
  const options = { format: "base64", alphabet: "standard", padding: "required", lineWrap: null, allowWhitespace: true, charset: "utf-8" } as const;
  const worker = createJobWorker<Omit<EncodingWorkerRequest, "id">, Extract<EncodingWorkerResponse, { ok: true }>>(
    () => new Worker(new URL("../workers/encoding.worker.ts", import.meta.url), { type: "module" }),
  );
  try {
    const { text, bytes } = await worker.run({ type: "start", direction: operation, options, file }, [], signal, onProgress);
    if (operation === "encode") return new File([text], outputFileName(file.name, "b64"), { type: "text/plain" });
    const name = file.name.replace(/\.(?:b64|base64)$/i, "");
    return new File([bytes as BlobPart], name && name !== file.name ? name : outputFileName(file.name, "bin"), { type: "application/octet-stream" });
  } finally {
    worker.terminate();
  }
}
