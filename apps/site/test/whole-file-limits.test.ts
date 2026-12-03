import assert from "node:assert/strict";
import { test } from "node:test";
import {
  HANDOFF_MAX_BLOB_BYTES,
  IMAGE_WHOLE_FILE_MAX_BYTES,
  PDF_WHOLE_FILE_MAX_BYTES,
  TEXT_OPEN_MAX_BYTES,
  handoffBlobTooLarge,
  wholeFileTooLarge,
} from "../src/tools/whole-file-limits.ts";

test("a file at the whole-file cap still fits and one byte over does not", () => {
  assert.equal(PDF_WHOLE_FILE_MAX_BYTES, 256 * 1024 * 1024);
  assert.equal(IMAGE_WHOLE_FILE_MAX_BYTES, 64 * 1024 * 1024);
  assert.equal(TEXT_OPEN_MAX_BYTES, 2 * 1024 * 1024);
  assert.equal(wholeFileTooLarge(PDF_WHOLE_FILE_MAX_BYTES, PDF_WHOLE_FILE_MAX_BYTES), false);
  assert.equal(wholeFileTooLarge(PDF_WHOLE_FILE_MAX_BYTES + 1, PDF_WHOLE_FILE_MAX_BYTES), true);
  assert.equal(wholeFileTooLarge(IMAGE_WHOLE_FILE_MAX_BYTES, IMAGE_WHOLE_FILE_MAX_BYTES), false);
  assert.equal(wholeFileTooLarge(TEXT_OPEN_MAX_BYTES + 1, TEXT_OPEN_MAX_BYTES), true);
  assert.equal(wholeFileTooLarge(0, IMAGE_WHOLE_FILE_MAX_BYTES), false);
  assert.equal(handoffBlobTooLarge(HANDOFF_MAX_BLOB_BYTES), false);
  assert.equal(handoffBlobTooLarge(HANDOFF_MAX_BLOB_BYTES + 1), true);
  assert.equal(handoffBlobTooLarge(0), false);
});
