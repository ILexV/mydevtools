import { test } from "node:test";
import assert from "node:assert/strict";
import { deskFileLaunch, deskOpenRequest } from "../src/desktop/open-request.ts";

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

test("a file handoff opens only with a known tool and both parameters leave the address", () => {
  const key = "123e4567-e89b-12d3-a456-426614174000";
  const launch = deskFileLaunch(`?open=uuid-generator&handoff=${key}`, known);
  assert.equal(launch.slug, "uuid-generator");
  assert.equal(launch.handoff, key);
  assert.equal(launch.consumed, true);
  assert.equal(launch.search, "");
  const bare = deskFileLaunch(`?handoff=${key}`, known);
  assert.equal(bare.slug, null);
  assert.equal(bare.handoff, null);
  assert.equal(bare.consumed, true);
  assert.equal(bare.search, "");
  const unknown = deskFileLaunch(`?open=not-a-tool&handoff=${key}&launch=abc`, known);
  assert.equal(unknown.slug, null);
  assert.equal(unknown.handoff, null);
  assert.equal(unknown.search, "launch=abc");
  assert.deepEqual(deskFileLaunch("?open=markdown-to-pdf", known), {
    slug: "markdown-to-pdf",
    handoff: null,
    consumed: true,
    search: "",
  });
});

test("a desk address without ?open= stays untouched", () => {
  const request = deskOpenRequest("?launch=abc", known);
  assert.equal(request.slug, null);
  assert.equal(request.consumed, false);
  assert.equal(request.search, "launch=abc");
  assert.deepEqual(deskOpenRequest("", known), { slug: null, consumed: false, search: "" });
});
