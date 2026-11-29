import { test } from "node:test";
import assert from "node:assert/strict";
import {
  REGEX_CAPTURE_HIGHLIGHT_LIMIT,
  regexCaptureHighlight,
  regexCaptureHighlightCapped,
} from "../src/tools/regex-tester-core.ts";

test("regex capture colours stay through index 999 and turn plain at 1000", () => {
  assert.equal(REGEX_CAPTURE_HIGHLIGHT_LIMIT, 1000);
  assert.equal(regexCaptureHighlight(0), true);
  assert.equal(regexCaptureHighlight(999), true);
  assert.equal(regexCaptureHighlight(1000), false);
  assert.equal(regexCaptureHighlight(1000, Infinity), true);
  assert.equal(regexCaptureHighlightCapped(1000), false);
  assert.equal(regexCaptureHighlightCapped(1001), true);
  assert.equal(regexCaptureHighlightCapped(0), false);
});
