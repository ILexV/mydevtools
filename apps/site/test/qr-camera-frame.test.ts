import { test } from "node:test";
import assert from "node:assert/strict";
import { CAMERA_FRAME_MAX, cameraFrameSize } from "../src/tools/qr-code.ts";

test("a camera frame whose longest side is exactly 1024 stays and one extra pixel is scaled down", () => {
  assert.equal(CAMERA_FRAME_MAX, 1024);
  assert.deepEqual(cameraFrameSize(1024, 1024), { width: 1024, height: 1024 });
  assert.deepEqual(cameraFrameSize(1025, 1025), { width: 1024, height: 1024 });
  assert.deepEqual(cameraFrameSize(1024, 100), { width: 1024, height: 100 });
  assert.deepEqual(cameraFrameSize(100, 100), { width: 100, height: 100 });
  assert.equal(cameraFrameSize(0, 1024), null);
});
