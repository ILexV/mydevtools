import assert from "node:assert/strict";
import test from "node:test";
import { ARCHIVE_MAX_ENTRIES, archiveCreateFileListTooLarge } from "../src/tools/archive-format.ts";

test("a new archive of exactly 1000000 files stays and one more is refused", () => {
  assert.equal(ARCHIVE_MAX_ENTRIES, 1_000_000);
  assert.equal(archiveCreateFileListTooLarge(ARCHIVE_MAX_ENTRIES), false);
  assert.equal(archiveCreateFileListTooLarge(ARCHIVE_MAX_ENTRIES + 1), true);
  assert.equal(archiveCreateFileListTooLarge(ARCHIVE_MAX_ENTRIES + 0.5), true);
  assert.equal(archiveCreateFileListTooLarge(0), false);
  assert.equal(archiveCreateFileListTooLarge(-1), false);
});
