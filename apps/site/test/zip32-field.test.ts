import assert from "node:assert/strict";
import test from "node:test";
import { ZIP32_FIELD_SENTINEL, zip32FieldOverflows, zipCentralHeader, zipEnd, type ZipWriteEntry } from "../src/tools/archive-format.ts";

function entry(fields: Partial<ZipWriteEntry>): ZipWriteEntry {
  return {
    name: new TextEncoder().encode("a.txt"),
    mtime: 0,
    method: 0,
    zip64: false,
    offset: 0,
    crc: 0,
    packed: 0,
    size: 0,
    ...fields,
  };
}

test("a ZIP field of exactly 0xffffffff overflows and one less stays in 32 bits", () => {
  assert.equal(ZIP32_FIELD_SENTINEL, 0xffffffff);
  assert.equal(zip32FieldOverflows(ZIP32_FIELD_SENTINEL), true);
  assert.equal(zip32FieldOverflows(ZIP32_FIELD_SENTINEL - 1), false);
  assert.equal(zip32FieldOverflows(ZIP32_FIELD_SENTINEL - 0.5), false);
  assert.equal(zip32FieldOverflows(ZIP32_FIELD_SENTINEL + 0.5), true);
  assert.equal(zip32FieldOverflows(0), false);
  assert.equal(zip32FieldOverflows(-1), false);

  const under = zipCentralHeader(entry({ size: ZIP32_FIELD_SENTINEL - 1 }));
  const atSize = zipCentralHeader(entry({ size: ZIP32_FIELD_SENTINEL }));
  assert.equal(atSize.length, under.length + 12);
  assert.equal(atSize[24], 0xff);
  assert.equal(under[24], 0xfe);

  const atPacked = zipCentralHeader(entry({ packed: ZIP32_FIELD_SENTINEL }));
  const atOffset = zipCentralHeader(entry({ offset: ZIP32_FIELD_SENTINEL }));
  assert.equal(atPacked.length, under.length + 12);
  assert.equal(atOffset.length, under.length + 12);

  assert.equal(zipEnd(1, 0, ZIP32_FIELD_SENTINEL - 1).length, 22);
  assert.equal(zipEnd(1, 0, ZIP32_FIELD_SENTINEL).length, 98);
  assert.equal(zipEnd(1, ZIP32_FIELD_SENTINEL, 0).length, 98);
});
