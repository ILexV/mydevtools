import { test } from "node:test";
import assert from "node:assert/strict";
import { readBlobBytes, readBlobChunks } from "../src/scripts/blob-chunks.ts";

test("readBlobChunks bounds reads and preserves absolute offsets", async () => {
  const blob = new Blob([new Uint8Array([0, 1, 2, 3, 4, 5])]);
  const chunks = [];
  for await (const chunk of readBlobChunks(blob, { chunkBytes: 2, start: 1, end: 5 })) {
    chunks.push({ bytes: [...chunk.bytes], offset: chunk.offset, end: chunk.end });
  }
  assert.deepEqual(chunks, [
    { bytes: [1, 2], offset: 1, end: 3 },
    { bytes: [3, 4], offset: 3, end: 5 },
  ]);
});

test("readBlobChunks stops before the next read after cancellation", async () => {
  const controller = new AbortController();
  const iterator = readBlobChunks(new Blob([new Uint8Array([0, 1, 2])]), {
    chunkBytes: 1,
    signal: controller.signal,
  });
  assert.deepEqual([...(await iterator.next()).value!.bytes], [0]);
  controller.abort();
  await assert.rejects(iterator.next(), (error: unknown) => error instanceof DOMException && error.name === "AbortError");
});

test("readBlobBytes copies the blob and reports each slice", async () => {
  const progress: Array<[number, number]> = [];
  const bytes = await readBlobBytes(new Blob([new Uint8Array([0, 1, 2, 3, 4])]), {
    chunkBytes: 2,
    onProgress: (loaded, total) => progress.push([loaded, total]),
  });
  assert.deepEqual([...bytes], [0, 1, 2, 3, 4]);
  assert.deepEqual(progress, [[0, 5], [2, 5], [4, 5], [5, 5]]);
});

test("1 MiB chunks cover hash-worker file sizes without a long piece", async () => {
  const mib = 1024 * 1024;
  const sizes = [0, 1, 1024, 64 * 1024, mib - 1, mib, mib + 1];
  for (const size of sizes) {
    const raw = new Uint8Array(size);
    for (let i = 0; i < size; i += 1) raw[i] = i % 251;
    const chunks = [];
    for await (const chunk of readBlobChunks(new Blob([raw]), { chunkBytes: mib })) chunks.push(chunk);
    const joined = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      assert.ok(chunk.bytes.length > 0 && chunk.bytes.length <= mib, `${size} chunk ${chunk.bytes.length}`);
      assert.equal(chunk.offset, offset);
      assert.equal(chunk.end, offset + chunk.bytes.length);
      joined.set(chunk.bytes, chunk.offset);
      offset = chunk.end;
    }
    assert.equal(offset, size);
    assert.equal(chunks.length, size === 0 ? 0 : Math.ceil(size / mib));
    assert.equal(Buffer.compare(joined, raw), 0);
  }
});

test("readBlobBytes drops the partial buffer when the read is aborted", async () => {
  const controller = new AbortController();
  let calls = 0;
  await assert.rejects(
    readBlobBytes(new Blob([new Uint8Array([0, 1, 2])]), {
      chunkBytes: 1,
      signal: controller.signal,
      onProgress: () => {
        calls += 1;
        if (calls === 2) controller.abort();
      },
    }),
    (error: unknown) => error instanceof DOMException && error.name === "AbortError",
  );
  assert.equal(calls, 2);
});
