import { test } from "node:test";
import assert from "node:assert/strict";
import { fallbackExportTooLarge } from "../src/scripts/stream-save.ts";
import { DATA_FORMAT_EXPORT_FALLBACK_BYTES, DATA_INPUT_MAX_BYTES, DATA_PARQUET_EXPORT_FALLBACK_BYTES, DATA_TEXT_EXPORT_FALLBACK_BYTES, DATA_TRANSCODE_MAX_BYTES, dataFileTooLarge } from "../src/tools/data-limits.ts";

test("a format conversion whose bytes sum to exactly 256 MiB is kept and one extra byte is refused", () => {
  const cap = DATA_FORMAT_EXPORT_FALLBACK_BYTES;
  assert.equal(cap, 256 * 1024 * 1024);
  assert.equal(fallbackExportTooLarge(0, cap, cap), false);
  assert.equal(fallbackExportTooLarge(cap - 1, 1, cap), false);
  assert.equal(fallbackExportTooLarge(cap, 1, cap), true);
});

test("a playground text export whose bytes sum to exactly 512 MiB is kept and one extra byte is refused", () => {
  const cap = DATA_TEXT_EXPORT_FALLBACK_BYTES;
  assert.equal(cap, 512 * 1024 * 1024);
  assert.equal(fallbackExportTooLarge(0, cap, cap), false);
  assert.equal(fallbackExportTooLarge(cap - 1, 1, cap), false);
  assert.equal(fallbackExportTooLarge(cap, 1, cap), true);
});

test("a playground Parquet export whose bytes sum to exactly 512 MiB is kept and one extra byte is refused", () => {
  const cap = DATA_PARQUET_EXPORT_FALLBACK_BYTES;
  assert.equal(cap, 512 * 1024 * 1024);
  assert.equal(fallbackExportTooLarge(0, cap, cap), false);
  assert.equal(fallbackExportTooLarge(cap - 1, 1, cap), false);
  assert.equal(fallbackExportTooLarge(cap, 1, cap), true);
  assert.equal(dataFileTooLarge(cap, cap), false);
  assert.equal(dataFileTooLarge(cap + 1, cap), true);
});

test("playground file caps accept the limit and reject one extra byte", () => {
  assert.equal(DATA_INPUT_MAX_BYTES, 1024 * 1024 * 1024);
  assert.equal(DATA_TRANSCODE_MAX_BYTES, 128 * 1024 * 1024);
  for (const cap of [DATA_INPUT_MAX_BYTES, DATA_TRANSCODE_MAX_BYTES, 8]) {
    assert.equal(dataFileTooLarge(0, cap), false);
    assert.equal(dataFileTooLarge(cap, cap), false);
    assert.equal(dataFileTooLarge(cap + 1, cap), true);
  }
});
