import assert from "node:assert/strict";
import test from "node:test";
import { ARCHIVE_MAX_ENTRIES, archiveParsedEntryListFull } from "../src/tools/archive-format.ts";

test("a parsed ZIP list of exactly 1000000 entries is full and one fewer still accepts another", () => {
  assert.equal(ARCHIVE_MAX_ENTRIES, 1_000_000);
  assert.equal(archiveParsedEntryListFull(ARCHIVE_MAX_ENTRIES), true);
  assert.equal(archiveParsedEntryListFull(ARCHIVE_MAX_ENTRIES - 1), false);
  assert.equal(archiveParsedEntryListFull(ARCHIVE_MAX_ENTRIES + 1), true);
  assert.equal(archiveParsedEntryListFull(ARCHIVE_MAX_ENTRIES - 0.5), false);
  assert.equal(archiveParsedEntryListFull(ARCHIVE_MAX_ENTRIES + 0.5), true);
  assert.equal(archiveParsedEntryListFull(0), false);
  assert.equal(archiveParsedEntryListFull(-1), false);
});
