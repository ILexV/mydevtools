import assert from "node:assert/strict";
import test from "node:test";
import {
  ArchiveError,
  ZIP32_FIELD_SENTINEL,
  readZipDirectory,
  zipReadDirectoryOffsetSentinel,
} from "../src/tools/archive-format.ts";

/** ZIP64 end record, locator, and a classic end record. Only the classic directory offset varies. */
function zip64Stub(directoryOffset: number): Uint8Array {
  const bytes = new Uint8Array(56 + 20 + 22);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, 0x06064b50, true);
  view.setUint32(56, 0x07064b50, true);
  view.setUint32(76, 0x06054b50, true);
  view.setUint32(92, directoryOffset, true);
  return bytes;
}

function reader(bytes: Uint8Array) {
  return async (offset: number, length: number) => {
    if (length > bytes.length) throw new Error("directory body was read");
    return bytes.subarray(offset, offset + length);
  };
}

test("a read ZIP directory offset of exactly 0xffffffff is the ZIP64 sentinel and one less is a real offset", async () => {
  assert.equal(zipReadDirectoryOffsetSentinel(ZIP32_FIELD_SENTINEL), true);
  assert.equal(zipReadDirectoryOffsetSentinel(ZIP32_FIELD_SENTINEL - 1), false);
  assert.equal(zipReadDirectoryOffsetSentinel(ZIP32_FIELD_SENTINEL + 1), false);
  assert.equal(zipReadDirectoryOffsetSentinel(ZIP32_FIELD_SENTINEL - 0.5), false);
  assert.equal(zipReadDirectoryOffsetSentinel(ZIP32_FIELD_SENTINEL + 0.5), false);
  assert.equal(zipReadDirectoryOffsetSentinel(0), false);
  assert.equal(zipReadDirectoryOffsetSentinel(-1), false);

  const located = zip64Stub(ZIP32_FIELD_SENTINEL);
  const found = await readZipDirectory(located.length, reader(located));
  assert.equal(found.zip64, true);
  assert.equal(found.entries.length, 0);

  const below = zip64Stub(ZIP32_FIELD_SENTINEL - 1);
  await assert.rejects(readZipDirectory(below.length, reader(below)), (error: unknown) => {
    return error instanceof ArchiveError && error.code === "corrupt" && error.message.includes("outside");
  });
});
