import { test } from "node:test";
import assert from "node:assert/strict";
import { REGEX_RENDER_LIMIT, regexHiddenMatchCount, regexVisibleMatchCount } from "../src/tools/regex-tester-core.ts";

test("a regex result lists exactly 50 matches and leaves one more off the list", () => {
  assert.equal(REGEX_RENDER_LIMIT, 50);
  assert.equal(regexVisibleMatchCount(50), 50);
  assert.equal(regexVisibleMatchCount(51), 50);
  assert.equal(regexVisibleMatchCount(0), 0);
  assert.equal(regexHiddenMatchCount(50), 0);
  assert.equal(regexHiddenMatchCount(51), 1);
  assert.equal(regexHiddenMatchCount(0), 0);
});
