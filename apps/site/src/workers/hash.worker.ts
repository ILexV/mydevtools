/// <reference lib="webworker" />
/**
 * Hash Web Worker. Imports the wasm-bindgen glue directly (the worker is its
 * own bundle), hashes files or UTF-8 text in 1 MiB chunks through `Hasher`,
 * and posts progress/result/error. The client terminates the worker on
 * cancellation or error, including during synchronous WASM calls.
 *
 * No SharedArrayBuffer; the `File` arrives via structured clone.
 */
import { readBlobChunks } from "@/scripts/blob-chunks";
import init, { Hasher } from "@/generated/wasm/hash/hash.js";
import { classifyWorkerError, type WorkerRequest, type WorkerResponse, type HashResult } from "@/scripts/wasm/worker-protocol";

const CHUNK_SIZE = 1024 * 1024; // 1 MiB

let ready: Promise<void> | null = null;
function ensureReady(): Promise<void> {
  if (!ready) ready = init().then(() => undefined);
  return ready;
}

function post(msg: WorkerResponse): void {
  (self as DedicatedWorkerGlobalScope).postMessage(msg);
}

/**
 * Drop a hasher that never reached finalize. finalize consumes the rust object;
 * free after that throws a null pointer. An update that throws must not leave
 * the hasher for the worker GC.
 */
function releaseUnfinished(hasher: Hasher): void {
  try {
    hasher.free();
  } catch (error) {
    if (!(error instanceof Error) || !/null pointer/i.test(error.message)) throw error;
  }
}

async function hashBlob(file: Blob, algorithms: string[], id: number): Promise<HashResult[]> {
  const hashers: { alg: string; h: Hasher }[] = [];
  const live = new Set<Hasher>();
  try {
    for (const alg of algorithms) {
      const h = new Hasher(alg);
      hashers.push({ alg, h });
      live.add(h);
    }
    const total = file.size;
    let processed = 0;
    const start = performance.now();
    post({ type: "progress", id, processed, total, elapsedMs: 0 });

    for await (const chunk of readBlobChunks(file, { chunkBytes: CHUNK_SIZE })) {
      for (const { h } of hashers) h.update(chunk.bytes);
      processed = chunk.end;
      post({ type: "progress", id, processed, total, elapsedMs: performance.now() - start });
    }
    return hashers.map(({ alg, h }) => {
      const result = { id: h.algorithm() ?? alg, hex: h.finalize() };
      live.delete(h);
      return result;
    });
  } finally {
    for (const h of live) releaseUnfinished(h);
  }
}

self.addEventListener("message", async (ev: MessageEvent<WorkerRequest>) => {
  const req = ev.data;
  const { id, algorithms } = req;
  try {
    await ensureReady();
    post({ id, type: "module-ready" });
    // Convert text once, inside the worker; every algorithm consumes the same bytes.
    const hashes = await hashBlob(req.file ?? new Blob([req.text ?? ""]), algorithms, id);
    post({ id, ok: true, hashes });
  } catch (e) {
    const classified = classifyWorkerError(e);
    const code = classified.code === "memory-exhausted"
      ? classified.code
      : /algorithm/iu.test(classified.message) ? "invalid-algorithm" : classified.code;
    post({ id, ok: false, code, message: classified.message });
  }
});

export {}; // module
