import assert from "node:assert/strict";
import test from "node:test";
import { WALLPAPER_FITTED_MIN, fittedSize, wallpaperFittedSide } from "../src/desktop/wallpaper.ts";

test("a fitted wallpaper width of exactly 1 stays and a rounded width below 1 becomes 1", () => {
  assert.equal(WALLPAPER_FITTED_MIN, 1);
  assert.equal(wallpaperFittedSide(WALLPAPER_FITTED_MIN), 1);
  assert.equal(wallpaperFittedSide(0), 1);
  assert.equal(wallpaperFittedSide(0.4), 1);
  assert.equal(wallpaperFittedSide(0.5), 1);
  assert.equal(wallpaperFittedSide(1.4), 1);
  assert.equal(wallpaperFittedSide(1.5), 2);
  assert.equal(wallpaperFittedSide(2), 2);
  assert.equal(wallpaperFittedSide(-1), 1);
  assert.equal(wallpaperFittedSide(-1.5), 1);

  assert.deepEqual(fittedSize(1, 100), { width: 1, height: 100 });
  assert.deepEqual(fittedSize(0, 100), { width: 1, height: 100 });
  assert.deepEqual(fittedSize(0.4, 100), { width: 1, height: 100 });
  assert.deepEqual(fittedSize(1.5, 100), { width: 2, height: 100 });
  assert.deepEqual(fittedSize(-1, 100), { width: 1, height: 100 });
});
