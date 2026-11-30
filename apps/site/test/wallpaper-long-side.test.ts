import assert from "node:assert/strict";
import test from "node:test";
import { WALLPAPER_MAX_LONG, fittedSize, wallpaperLongSideTooLarge } from "../src/desktop/wallpaper.ts";

test("a wallpaper long side of exactly 2560 stays and one pixel more is scaled", () => {
  assert.equal(WALLPAPER_MAX_LONG, 2560);
  assert.equal(wallpaperLongSideTooLarge(WALLPAPER_MAX_LONG), false);
  assert.equal(wallpaperLongSideTooLarge(WALLPAPER_MAX_LONG + 1), true);
  assert.equal(wallpaperLongSideTooLarge(WALLPAPER_MAX_LONG + 0.5), true);
  assert.equal(wallpaperLongSideTooLarge(0), false);
  assert.equal(wallpaperLongSideTooLarge(-1), false);

  assert.deepEqual(fittedSize(WALLPAPER_MAX_LONG, 1500), { width: 2560, height: 1500 });
  assert.deepEqual(fittedSize(WALLPAPER_MAX_LONG + 1, 1500), { width: 2560, height: 1499 });
  assert.deepEqual(fittedSize(1500, WALLPAPER_MAX_LONG), { width: 1500, height: 2560 });
  assert.deepEqual(fittedSize(1500, WALLPAPER_MAX_LONG + 1), { width: 1499, height: 2560 });
});
