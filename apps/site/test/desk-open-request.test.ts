import { test } from "node:test";
import assert from "node:assert/strict";
import { deskOpenRequest } from "../src/desktop/open-request.ts";

const known = new Set(["uuid-generator", "markdown-to-pdf"]);

test("a known ?open= slug launches that tool and drops the parameter", () => {
  const request = deskOpenRequest("?open=uuid-generator", known);
  assert.equal(request.slug, "uuid-generator");
  assert.equal(request.consumed, true);
  assert.equal(request.search, "");
});

test("an unknown, empty, or decorative ?open= opens nothing and still drops the parameter", () => {
  for (const search of ["?open=not-a-tool", "?open=", "?open=%E2%98%83", "open=../desktop"]) {
    const request = deskOpenRequest(search, known);
    assert.equal(request.slug, null, search);
    assert.equal(request.consumed, true, search);
    assert.equal(request.search.includes("open="), false, search);
  }
  assert.equal(deskOpenRequest("?open=not-a-tool&launch=abc", known).search, "launch=abc");
  assert.equal(deskOpenRequest("?launch=abc&open=markdown-to-pdf", known).slug, "markdown-to-pdf");
  assert.equal(deskOpenRequest("?launch=abc&open=markdown-to-pdf", known).search, "launch=abc");
});

test("a desk address without ?open= stays untouched", () => {
  const request = deskOpenRequest("?launch=abc", known);
  assert.equal(request.slug, null);
  assert.equal(request.consumed, false);
  assert.equal(request.search, "launch=abc");
  assert.deepEqual(deskOpenRequest("", known), { slug: null, consumed: false, search: "" });
});
