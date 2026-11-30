import assert from "node:assert/strict";
import test from "node:test";
import {
  ARCHIVE_MAX_ENTRIES,
  ArchiveError,
  TarReader,
  archiveTarEntryListFull,
  tarHeader,
} from "../src/tools/archive-format.ts";

test("a TAR listing of exactly 1000000 entries is full and one fewer still accepts another", async () => {
  assert.equal(ARCHIVE_MAX_ENTRIES, 1_000_000);
  assert.equal(archiveTarEntryListFull(ARCHIVE_MAX_ENTRIES), true);
  assert.equal(archiveTarEntryListFull(ARCHIVE_MAX_ENTRIES - 1), false);
  assert.equal(archiveTarEntryListFull(ARCHIVE_MAX_ENTRIES + 1), true);
  assert.equal(archiveTarEntryListFull(ARCHIVE_MAX_ENTRIES - 0.5), false);
  assert.equal(archiveTarEntryListFull(ARCHIVE_MAX_ENTRIES + 0.5), true);
  assert.equal(archiveTarEntryListFull(0), false);
  assert.equal(archiveTarEntryListFull(-1), false);

  const header = tarHeader("a.txt", 0, 0);
  const full = new TarReader({ entry: () => false });
  full.count = ARCHIVE_MAX_ENTRIES;
  await assert.rejects(full.push(header), (error: unknown) => error instanceof ArchiveError && error.code === "too-many-entries");
  assert.equal(full.count, ARCHIVE_MAX_ENTRIES);

  const names: string[] = [];
  const room = new TarReader({
    entry: (item) => {
      names.push(item.name);
      return false;
    },
  });
  room.count = ARCHIVE_MAX_ENTRIES - 1;
  await room.push(header);
  assert.deepEqual(names, ["a.txt"]);
  assert.equal(room.count, ARCHIVE_MAX_ENTRIES);

  const first = new TarReader({ entry: () => false });
  await first.push(header);
  assert.equal(first.count, 1);
});
