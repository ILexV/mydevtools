import { test } from "node:test";
import assert from "node:assert/strict";
import { BENCH_MAX_LEVELS, benchLevelListTooLong, LevelListError, parseLevels } from "../src/tools/compression-benchmark.ts";

test("a compression benchmark keeps exactly 12 levels and refuses one more", () => {
  assert.equal(BENCH_MAX_LEVELS, 12);
  assert.equal(benchLevelListTooLong(12), false);
  assert.equal(benchLevelListTooLong(13), true);
  assert.equal(benchLevelListTooLong(0), false);
  const kept = parseLevels("zstd", "1-12");
  assert.equal(kept.length, 12);
  assert.equal(kept[0], 1);
  assert.equal(kept[11], 12);
  assert.throws(
    () => parseLevels("zstd", "1-13"),
    (error: unknown) => error instanceof LevelListError,
  );
});
