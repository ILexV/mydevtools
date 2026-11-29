import { test } from "node:test";
import assert from "node:assert/strict";
import { COOKIE_VALUE_PREVIEW_CHARS, cookieValuePreview, cookieValuePreviewTruncated } from "../src/tools/http-cookies.ts";

test("a cookie value of exactly 160 characters is shown and one more is cut", () => {
  assert.equal(COOKIE_VALUE_PREVIEW_CHARS, 160);
  const whole = `${"a".repeat(COOKIE_VALUE_PREVIEW_CHARS - 1)}☃`;
  assert.equal(whole.length, COOKIE_VALUE_PREVIEW_CHARS);
  assert.equal(cookieValuePreview(whole), whole);
  assert.equal(cookieValuePreviewTruncated(whole), false);

  const over = `${whole}b`;
  const cut = cookieValuePreview(over);
  assert.equal(cut.length, COOKIE_VALUE_PREVIEW_CHARS + 1);
  assert.equal(cut.endsWith("…"), true);
  assert.equal(cut.includes("b"), false);
  assert.equal(cookieValuePreviewTruncated(over), true);

  const split = `${"a".repeat(COOKIE_VALUE_PREVIEW_CHARS - 1)}😀`;
  assert.equal(split.length, COOKIE_VALUE_PREVIEW_CHARS + 1);
  const torn = cookieValuePreview(split);
  assert.equal(torn.includes("\uD83D"), true);
  assert.equal(torn.includes("\uDE00"), false);
  assert.equal(torn.endsWith("…"), true);

  assert.equal(cookieValuePreview(""), "");
  assert.equal(cookieValuePreviewTruncated(""), false);
});
