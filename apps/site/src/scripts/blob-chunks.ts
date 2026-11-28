export interface BlobChunk {
  bytes: Uint8Array;
  offset: number;
  end: number;
}

export interface BlobChunkOptions {
  chunkBytes: number;
  start?: number;
  end?: number;
  signal?: AbortSignal;
}

export interface ReadBlobBytesOptions {
  /** Abort before the next slice. The partial buffer is discarded. */
  signal?: AbortSignal;
  /** Called after each slice with bytes copied so far and the blob size. */
  onProgress?: (loaded: number, total: number) => void;
  /** Slice size. Default 1 MiB, matching the other file workers. */
  chunkBytes?: number;
}

/**
 * Read a whole blob into one buffer while reporting bytes. For tools that
 * must hold the file (PDF) this still shows progress and can stop before
 * the WASM call. Allocation failure propagates so the page can say the
 * browser ran out of memory.
 */
export async function readBlobBytes(blob: Blob, options: ReadBlobBytesOptions = {}): Promise<Uint8Array> {
  const total = blob.size;
  options.onProgress?.(0, total);
  if (total === 0) return new Uint8Array();
  const out = new Uint8Array(total);
  for await (const chunk of readBlobChunks(blob, {
    chunkBytes: options.chunkBytes ?? 1024 * 1024,
    signal: options.signal,
  })) {
    out.set(chunk.bytes, chunk.offset);
    options.onProgress?.(chunk.end, total);
  }
  return out;
}

/**
 * Read a Blob sequentially with one slice in flight. Consumers control
 * backpressure by awaiting each iteration; abort is checked around every read.
 */
export async function* readBlobChunks(blob: Blob, options: BlobChunkOptions): AsyncGenerator<BlobChunk> {
  if (!Number.isSafeInteger(options.chunkBytes) || options.chunkBytes <= 0) {
    throw new RangeError("chunkBytes must be a positive safe integer");
  }
  const start = options.start ?? 0;
  const end = options.end ?? blob.size;
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end < start || end > blob.size) {
    throw new RangeError("Blob chunk range is invalid");
  }

  for (let offset = start; offset < end;) {
    options.signal?.throwIfAborted();
    const chunkEnd = Math.min(offset + options.chunkBytes, end);
    const bytes = new Uint8Array(await blob.slice(offset, chunkEnd).arrayBuffer());
    options.signal?.throwIfAborted();
    yield { bytes, offset, end: chunkEnd };
    offset = chunkEnd;
  }
}
