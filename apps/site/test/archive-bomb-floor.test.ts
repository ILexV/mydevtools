import assert from "node:assert/strict";
import test from "node:test";
import {
  ARCHIVE_BOMB_MIN_BYTES,
  ArchiveError,
  archiveBombOutputPastFloor,
  checkBombRatio,
} from "../src/tools/archive-format.ts";

test("an expansion of exactly 64 MiB stays under the bomb floor and one extra byte can be a bomb", () => {
  assert.equal(ARCHIVE_BOMB_MIN_BYTES, 64 * 1024 * 1024);
  assert.equal(archiveBombOutputPastFloor(ARCHIVE_BOMB_MIN_BYTES), false);
  assert.equal(archiveBombOutputPastFloor(ARCHIVE_BOMB_MIN_BYTES + 1), true);
  assert.equal(archiveBombOutputPastFloor(ARCHIVE_BOMB_MIN_BYTES + 0.5), true);
  assert.equal(archiveBombOutputPastFloor(0), false);
  assert.equal(archiveBombOutputPastFloor(-1), false);

  assert.doesNotThrow(() => checkBombRatio(ARCHIVE_BOMB_MIN_BYTES, 1));
  assert.throws(
    () => checkBombRatio(ARCHIVE_BOMB_MIN_BYTES + 1, 1),
    (error: unknown) => error instanceof ArchiveError && error.code === "bomb",
  );
  assert.doesNotThrow(() => checkBombRatio(ARCHIVE_BOMB_MIN_BYTES + 1, ARCHIVE_BOMB_MIN_BYTES + 1));
});
