import assert from "node:assert/strict";
import test from "node:test";
import { ArchiveError, ZIP_ENTRY_COUNT_SENTINEL, readZipDirectory, zipReadCountSentinel } from "../src/tools/archive-format.ts";

/** ZIP64 end record, locator, and a classic end record. Directory sizes stay 0, so only the count can be the sentinel. */
function zip64Stub(classicCount: number): Uint8Array {
  const bytes = new Uint8Array(56 + 20 + 22);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, 0x06064b50, true);
  view.setUint32(56, 0x07064b50, true);
  view.setUint32(76, 0x06054b50, true);
  view.setUint16(86, classicCount, true);
  return bytes;
}

function classicEnd(classicCount: number): Uint8Array {
  const bytes = new Uint8Array(22);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, 0x06054b50, true);
  view.setUint16(10, classicCount, true);
  return bytes;
}

function reader(bytes: Uint8Array) {
  return async (offset: number, length: number) => {
    if (length > bytes.length) throw new Error("directory body was read");
    return bytes.subarray(offset, offset + length);
  };
}

test("a read ZIP count of exactly 65535 is the ZIP64 sentinel and one less is a real count", async () => {
  assert.equal(zipReadCountSentinel(ZIP_ENTRY_COUNT_SENTINEL), true);
  assert.equal(zipReadCountSentinel(ZIP_ENTRY_COUNT_SENTINEL - 1), false);
  assert.equal(zipReadCountSentinel(ZIP_ENTRY_COUNT_SENTINEL + 1), false);
  assert.equal(zipReadCountSentinel(ZIP_ENTRY_COUNT_SENTINEL - 0.5), false);
  assert.equal(zipReadCountSentinel(ZIP_ENTRY_COUNT_SENTINEL + 0.5), false);
  assert.equal(zipReadCountSentinel(0), false);
  assert.equal(zipReadCountSentinel(-1), false);

  const located = zip64Stub(ZIP_ENTRY_COUNT_SENTINEL);
  const found = await readZipDirectory(located.length, reader(located));
  assert.equal(found.zip64, true);
  assert.equal(found.entries.length, 0);

  const below = zip64Stub(ZIP_ENTRY_COUNT_SENTINEL - 1);
  await assert.rejects(readZipDirectory(below.length, reader(below)), (error: unknown) => {
    return error instanceof ArchiveError && error.code === "corrupt" && error.message.includes(String(ZIP_ENTRY_COUNT_SENTINEL - 1));
  });

  const unmarked = classicEnd(ZIP_ENTRY_COUNT_SENTINEL);
  const kept = await readZipDirectory(unmarked.length, reader(unmarked));
  assert.equal(kept.zip64, false);
  assert.equal(kept.entries.length, 0);

  const real = classicEnd(ZIP_ENTRY_COUNT_SENTINEL - 1);
  await assert.rejects(readZipDirectory(real.length, reader(real)), (error: unknown) => {
    return error instanceof ArchiveError && error.code === "corrupt" && error.message.includes(String(ZIP_ENTRY_COUNT_SENTINEL - 1));
  });
});
