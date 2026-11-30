import assert from "node:assert/strict";
import test from "node:test";
import {
  ARCHIVE_BOMB_MIN_BYTES,
  ARCHIVE_BOMB_RATIO,
  ARCHIVE_MAX_OUTPUT_BYTES,
  ArchiveError,
  archiveBombRatioExceeded,
  checkBombRatio,
} from "../src/tools/archive-format.ts";

test("an expansion of exactly 1000 times the input stays and one extra byte is a bomb", () => {
  const input = 128 * 1024;
  const exact = input * ARCHIVE_BOMB_RATIO;
  assert.equal(ARCHIVE_BOMB_RATIO, 1000);
  assert.equal(archiveBombRatioExceeded(exact, input), false);
  assert.equal(archiveBombRatioExceeded(exact + 1, input), true);
  assert.equal(archiveBombRatioExceeded(exact + 0.5, input), true);
  assert.equal(archiveBombRatioExceeded(0, input), false);
  assert.equal(archiveBombRatioExceeded(-1, input), false);
  assert.equal(archiveBombRatioExceeded(ARCHIVE_BOMB_RATIO, 0), false);
  assert.equal(archiveBombRatioExceeded(ARCHIVE_BOMB_RATIO + 1, 0), true);

  assert.ok(exact > ARCHIVE_BOMB_MIN_BYTES);
  assert.ok(exact + 1 < ARCHIVE_MAX_OUTPUT_BYTES);
  assert.doesNotThrow(() => checkBombRatio(exact, input));
  assert.throws(
    () => checkBombRatio(exact + 1, input),
    (error: unknown) => error instanceof ArchiveError && error.code === "bomb",
  );
});
