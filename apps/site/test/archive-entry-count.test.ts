import assert from "node:assert/strict";
import test from "node:test";
import {
  ARCHIVE_MAX_ENTRIES,
  ArchiveError,
  archiveDeclaredEntryCountTooLarge,
  readZipDirectory,
} from "../src/tools/archive-format.ts";

/** Empty ZIP64 end records. The declared count is a header field, so a million entries are not stored. */
function zip64DeclaredCount(entryCount: number): Uint8Array {
  const bytes = new Uint8Array(56 + 20 + 22);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, 0x06064b50, true);
  view.setBigUint64(32, BigInt(entryCount), true);
  view.setUint32(56, 0x07064b50, true);
  view.setUint32(76, 0x06054b50, true);
  view.setUint16(86, 0xffff, true);
  view.setUint32(88, 0xffffffff, true);
  view.setUint32(92, 0xffffffff, true);
  return bytes;
}

function reader(bytes: Uint8Array) {
  return async (offset: number, length: number) => bytes.subarray(offset, offset + length);
}

test("a ZIP end record of exactly 1000000 entries stays and one more is refused", async () => {
  assert.equal(ARCHIVE_MAX_ENTRIES, 1_000_000);
  assert.equal(archiveDeclaredEntryCountTooLarge(ARCHIVE_MAX_ENTRIES), false);
  assert.equal(archiveDeclaredEntryCountTooLarge(ARCHIVE_MAX_ENTRIES + 1), true);
  assert.equal(archiveDeclaredEntryCountTooLarge(ARCHIVE_MAX_ENTRIES + 0.5), true);
  assert.equal(archiveDeclaredEntryCountTooLarge(0), false);
  assert.equal(archiveDeclaredEntryCountTooLarge(-1), false);

  const over = zip64DeclaredCount(ARCHIVE_MAX_ENTRIES + 1);
  await assert.rejects(readZipDirectory(over.length, reader(over)), (error: unknown) => {
    return error instanceof ArchiveError && error.code === "too-many-entries";
  });

  const exact = zip64DeclaredCount(ARCHIVE_MAX_ENTRIES);
  await assert.rejects(readZipDirectory(exact.length, reader(exact)), (error: unknown) => {
    return error instanceof ArchiveError && error.code === "corrupt";
  });

  const empty = zip64DeclaredCount(0);
  const listed = await readZipDirectory(empty.length, reader(empty));
  assert.equal(listed.zip64, true);
  assert.equal(listed.entries.length, 0);
});
