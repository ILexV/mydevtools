import assert from "node:assert/strict";
import test from "node:test";
import { QR_MIN_CONTRAST, assessQrContrast, qrContrastTooLow } from "../src/tools/qr-code.ts";

test("a QR contrast of exactly 4.5 stays acceptable and a smaller ratio is too low", () => {
  assert.equal(QR_MIN_CONTRAST, 4.5);
  assert.equal(qrContrastTooLow(QR_MIN_CONTRAST), false);
  assert.equal(qrContrastTooLow(QR_MIN_CONTRAST - 0.001), true);
  assert.equal(qrContrastTooLow(QR_MIN_CONTRAST + 0.001), false);
  assert.equal(qrContrastTooLow(4.4), true);
  assert.equal(qrContrastTooLow(21), false);
  assert.equal(qrContrastTooLow(1), true);
  assert.equal(qrContrastTooLow(0), true);
  assert.equal(qrContrastTooLow(-1), true);
  assert.equal(qrContrastTooLow(Number.POSITIVE_INFINITY), false);
  assert.equal(qrContrastTooLow(Number.NaN), false);

  assert.equal(assessQrContrast("#000000", "#FFFFFF")?.level, "ok");
  assert.equal(assessQrContrast("#777777", "#FFFFFF")?.level, "low");
  assert.equal(assessQrContrast("#FFFFFF", "#000000")?.level, "inverted");
});
