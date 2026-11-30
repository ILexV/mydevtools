import assert from "node:assert/strict";
import test from "node:test";
import {
  ARCHIVE_MAX_DIRECTORY_BYTES,
  ArchiveError,
  archiveDirectoryTooLarge,
  readZipDirectory,
} from "../src/tools/archive-format.ts";

/** A 22-byte end record. The directory size is a header field, so the directory body is not stored. */
function zipEndRecord(directoryBytes: number): Uint8Array {
  const bytes = new Uint8Array(22);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, 0x06054b50, true);
  view.setUint32(12, directoryBytes, true);
  return bytes;
}

function reader(bytes: Uint8Array) {
  return async (offset: number, length: number) => {
    if (length > bytes.length) throw new Error("directory body was read");
    return bytes.subarray(offset, offset + length);
  };
}

test("a ZIP central directory of exactly 256 MiB stays and one extra byte is refused", async () => {
  assert.equal(ARCHIVE_MAX_DIRECTORY_BYTES, 256 * 1024 * 1024);
  assert.equal(archiveDirectoryTooLarge(ARCHIVE_MAX_DIRECTORY_BYTES), false);
  assert.equal(archiveDirectoryTooLarge(ARCHIVE_MAX_DIRECTORY_BYTES + 1), true);
  assert.equal(archiveDirectoryTooLarge(ARCHIVE_MAX_DIRECTORY_BYTES + 0.5), true);
  assert.equal(archiveDirectoryTooLarge(0), false);
  assert.equal(archiveDirectoryTooLarge(-1), false);

  const over = zipEndRecord(ARCHIVE_MAX_DIRECTORY_BYTES + 1);
  await assert.rejects(readZipDirectory(over.length, reader(over)), (error: unknown) => {
    return error instanceof ArchiveError && error.code === "too-many-entries" && error.message.includes("too large");
  });

  const exact = zipEndRecord(ARCHIVE_MAX_DIRECTORY_BYTES);
  await assert.rejects(readZipDirectory(exact.length, reader(exact)), (error: unknown) => {
    return error instanceof ArchiveError && error.code === "corrupt" && error.message.includes("outside");
  });
});
