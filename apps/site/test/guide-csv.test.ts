import assert from "node:assert/strict";
import { test } from "node:test";
import { previewCsvSample } from "../src/lib/guide-csv.ts";

const encoder = new TextEncoder();

test("a large CSV preview never mistakes the end of a sample for the end of a row", () => {
  const bytes = encoder.encode('id;note\r\n1;"a;\nb"\r\n2;€');
  const sample = previewCsvSample(bytes.subarray(0, -1), false, "auto");
  assert.deepEqual(sample.rows, [["id", "note"], ["1", "a;\nb"]]);
  assert.deepEqual(previewCsvSample(bytes, true, "auto").rows.at(-1), ["2", "€"]);
});

test("an open quote at the cutoff is incomplete, but at EOF is malformed", () => {
  const bytes = encoder.encode('a,b\n1,"first\nsecond');
  assert.deepEqual(previewCsvSample(bytes, false, ",").rows, [["a", "b"]]);
  assert.throws(() => previewCsvSample(bytes, true, ","), { code: "malformed-csv" });
});
