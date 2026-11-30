import assert from "node:assert/strict";
import test from "node:test";
import {
  ARCHIVE_MAX_OUTPUT_BYTES,
  ArchiveError,
  archiveOutputTooLarge,
  checkBombRatio,
} from "../src/tools/archive-format.ts";

test("an extraction of exactly 64 GiB stays and one extra byte is refused", () => {
  assert.equal(ARCHIVE_MAX_OUTPUT_BYTES, 64 * 1024 ** 3);
  assert.equal(archiveOutputTooLarge(ARCHIVE_MAX_OUTPUT_BYTES), false);
  assert.equal(archiveOutputTooLarge(ARCHIVE_MAX_OUTPUT_BYTES + 1), true);
  assert.equal(archiveOutputTooLarge(ARCHIVE_MAX_OUTPUT_BYTES + 0.5), true);
  assert.equal(archiveOutputTooLarge(0), false);
  assert.equal(archiveOutputTooLarge(-1), false);
  assert.doesNotThrow(() => checkBombRatio(ARCHIVE_MAX_OUTPUT_BYTES, ARCHIVE_MAX_OUTPUT_BYTES));
  assert.throws(
    () => checkBombRatio(ARCHIVE_MAX_OUTPUT_BYTES + 1, ARCHIVE_MAX_OUTPUT_BYTES),
    (error: unknown) => error instanceof ArchiveError && error.code === "too-large",
  );
});
