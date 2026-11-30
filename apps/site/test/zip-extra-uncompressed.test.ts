import assert from "node:assert/strict";
import test from "node:test";
import {
  ZIP32_FIELD_SENTINEL,
  readZipDirectory,
  zipReadExtraUncompressedSentinel,
} from "../src/tools/archive-format.ts";

/** One central-directory entry named "a", then a classic end record. Only the uncompressed size and the ZIP64 extra payload vary. */
function zipWithExtraSize(uncompressed: number, extraPayload: Uint8Array): Uint8Array {
  const name = new Uint8Array([0x61]);
  const extra = new Uint8Array(4 + extraPayload.length);
  const extraView = new DataView(extra.buffer);
  extraView.setUint16(0, 0x0001, true);
  extraView.setUint16(2, extraPayload.length, true);
  extra.set(extraPayload, 4);

  const entryLength = 46 + name.length + extra.length;
  const bytes = new Uint8Array(entryLength + 22);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, 0x02014b50, true);
  view.setUint32(24, uncompressed, true);
  view.setUint16(28, name.length, true);
  view.setUint16(30, extra.length, true);
  bytes.set(name, 46);
  bytes.set(extra, 47);

  view.setUint32(entryLength, 0x06054b50, true);
  view.setUint16(entryLength + 10, 1, true);
  view.setUint32(entryLength + 12, entryLength, true);
  return bytes;
}

function eightByteSize(value: number): Uint8Array {
  const payload = new Uint8Array(8);
  new DataView(payload.buffer).setUint32(0, value, true);
  return payload;
}

function reader(bytes: Uint8Array) {
  return async (offset: number, length: number) => {
    if (length > bytes.length) throw new Error("a huge field was read");
    return bytes.subarray(offset, offset + length);
  };
}

test("a ZIP extra uncompressed size of exactly 0xffffffff reads eight more bytes and one less stays in 32 bits", async () => {
  assert.equal(zipReadExtraUncompressedSentinel(ZIP32_FIELD_SENTINEL), true);
  assert.equal(zipReadExtraUncompressedSentinel(ZIP32_FIELD_SENTINEL - 1), false);
  assert.equal(zipReadExtraUncompressedSentinel(ZIP32_FIELD_SENTINEL + 1), false);
  assert.equal(zipReadExtraUncompressedSentinel(ZIP32_FIELD_SENTINEL - 0.5), false);
  assert.equal(zipReadExtraUncompressedSentinel(ZIP32_FIELD_SENTINEL + 0.5), false);
  assert.equal(zipReadExtraUncompressedSentinel(0), false);
  assert.equal(zipReadExtraUncompressedSentinel(-1), false);

  const replaced = zipWithExtraSize(ZIP32_FIELD_SENTINEL, eightByteSize(7));
  const found = await readZipDirectory(replaced.length, reader(replaced));
  assert.equal(found.zip64, false);
  assert.equal(found.entries.length, 1);
  assert.equal(found.entries[0].name, "a");
  assert.equal(found.entries[0].size, 7);
  assert.equal(found.entries[0].packed, 0);
  assert.equal(found.entries[0].offset, 0);

  const kept = zipWithExtraSize(ZIP32_FIELD_SENTINEL - 1, eightByteSize(7));
  const below = await readZipDirectory(kept.length, reader(kept));
  assert.equal(below.entries.length, 1);
  assert.equal(below.entries[0].size, ZIP32_FIELD_SENTINEL - 1);
  assert.equal(below.entries[0].packed, 0);
  assert.equal(below.entries[0].offset, 0);

  const shortPayload = new Uint8Array(7);
  shortPayload[0] = 0x11;
  const short = zipWithExtraSize(ZIP32_FIELD_SENTINEL, shortPayload);
  const unread = await readZipDirectory(short.length, reader(short));
  assert.equal(unread.entries.length, 1);
  assert.equal(unread.entries[0].size, ZIP32_FIELD_SENTINEL);
  assert.equal(unread.entries[0].packed, 0);
  assert.equal(unread.entries[0].offset, 0);
});
