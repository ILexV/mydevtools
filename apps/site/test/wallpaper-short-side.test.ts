import assert from "node:assert/strict";
import test from "node:test";
import { WALLPAPER_MAX_SHORT, fittedSize, wallpaperShortSideTooLarge } from "../src/desktop/wallpaper.ts";

test("a wallpaper short side of exactly 1920 stays and one pixel more is scaled", () => {
  assert.equal(WALLPAPER_MAX_SHORT, 1920);
  assert.equal(wallpaperShortSideTooLarge(WALLPAPER_MAX_SHORT), false);
  assert.equal(wallpaperShortSideTooLarge(WALLPAPER_MAX_SHORT + 1), true);
  assert.equal(wallpaperShortSideTooLarge(WALLPAPER_MAX_SHORT + 0.5), true);
  assert.equal(wallpaperShortSideTooLarge(0), false);
  assert.equal(wallpaperShortSideTooLarge(-1), false);

  assert.deepEqual(fittedSize(2000, WALLPAPER_MAX_SHORT), { width: 2000, height: 1920 });
  assert.deepEqual(fittedSize(2000, WALLPAPER_MAX_SHORT + 1), { width: 1999, height: 1920 });
  assert.deepEqual(fittedSize(WALLPAPER_MAX_SHORT, 2000), { width: 1920, height: 2000 });
  assert.deepEqual(fittedSize(WALLPAPER_MAX_SHORT + 1, 2000), { width: 1920, height: 1999 });
});
