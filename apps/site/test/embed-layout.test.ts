/**
 * Desktop embed layout: which tools fill the window, and the hex dump tracks
 * that drop the UTF-8 column so a normal window does not scroll sideways.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { embedsAsWorkspace, pageUsesFullWidth } from "../src/desktop/embed-layout.ts";
import { hexDumpTracks } from "../src/tools/hex-viewer.ts";

test("workspace tools fill a desktop window and short tools do not", () => {
  assert.equal(embedsAsWorkspace("hex-viewer"), true);
  assert.equal(embedsAsWorkspace("csv-explorer"), true);
  assert.equal(embedsAsWorkspace("markdown-preview"), true);
  assert.equal(embedsAsWorkspace("markdown-to-pdf"), true);
  assert.equal(embedsAsWorkspace("json-beautifier"), true);
  assert.equal(embedsAsWorkspace("text-diff-viewer"), true);
  assert.equal(embedsAsWorkspace("uuid-generator"), false);
  assert.equal(embedsAsWorkspace("password-generator"), false);
  assert.equal(embedsAsWorkspace("base64-encoder"), false);
  assert.equal(embedsAsWorkspace("http-client"), false);
});

test("explorer and hex pages use the viewport width on the indexed page", () => {
  for (const slug of [
    "hex-viewer",
    "csv-explorer",
    "json-explorer",
    "parquet-explorer",
    "sqlite-explorer",
    "log-analyzer",
    "local-data-playground",
    "large-file-diff",
    "archive-explorer",
  ]) {
    assert.equal(pageUsesFullWidth(slug), true, slug);
  }
  assert.equal(pageUsesFullWidth("markdown-preview"), false);
  assert.equal(pageUsesFullWidth("pdf-organizer"), false);
  assert.equal(pageUsesFullWidth("uuid-generator"), false);
});

test("hex dump tracks omit UTF-8 unless the column is requested", () => {
  const wide = hexDumpTracks(256, true);
  const fit = hexDumpTracks(256, false);
  assert.equal(wide.template.match(/16ch/g)?.length, 2);
  assert.equal(fit.template.match(/16ch/g)?.length, 1);
  assert.match(wide.minWidth, /88ch/);
  assert.match(fit.minWidth, /72ch/);
  assert.equal(fit.rowTrack, wide.rowTrack);
});
