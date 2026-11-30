import assert from "node:assert/strict";
import test from "node:test";
import { QR_MIN_PX_PER_MODULE, pixelsPerModule, qrModuleTooSmall } from "../src/tools/qr-code.ts";

test("a QR module of exactly 4 pixels stays and one pixel fewer is too small", () => {
  assert.equal(QR_MIN_PX_PER_MODULE, 4);
  assert.equal(qrModuleTooSmall(QR_MIN_PX_PER_MODULE), false);
  assert.equal(qrModuleTooSmall(QR_MIN_PX_PER_MODULE - 1), true);
  assert.equal(qrModuleTooSmall(QR_MIN_PX_PER_MODULE + 0.5), false);
  assert.equal(qrModuleTooSmall(QR_MIN_PX_PER_MODULE - 0.5), true);
  assert.equal(qrModuleTooSmall(0), true);
  assert.equal(qrModuleTooSmall(-1), true);

  assert.equal(pixelsPerModule(116, 21), QR_MIN_PX_PER_MODULE);
  assert.equal(pixelsPerModule(115, 21), QR_MIN_PX_PER_MODULE - 1);
  assert.equal(qrModuleTooSmall(pixelsPerModule(116, 21)), false);
  assert.equal(qrModuleTooSmall(pixelsPerModule(115, 21)), true);
});
