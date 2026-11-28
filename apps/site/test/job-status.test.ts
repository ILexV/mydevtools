import { test } from "node:test";
import assert from "node:assert/strict";
import { formatByteJob, formatCountJob, startWallClockJob } from "../src/lib/job-status.ts";

const TEMPLATE = "{0} · {1} / {2} · {3}/s · {4}";

test("formatByteJob reports percent, bytes, speed and elapsed time", () => {
  const view = formatByteJob(TEMPLATE, "Merging", 2 * 1024 * 1024, 8 * 1024 * 1024, 1000);
  assert.equal(view.percent, 25);
  assert.equal(view.text, "Merging · 2.0 MB / 8.0 MB · 2.0 MB/s · 1.00 s");
});

test("formatByteJob treats a missing clock and bad totals as zero", () => {
  const view = formatByteJob(TEMPLATE, "Reading", -5, 0, Number.NaN);
  assert.equal(view.percent, 0);
  assert.equal(view.text, "Reading · 0 B / 0 B · 0 B/s · 0 ms");
});

test("formatCountJob uses the caller's count format and a per-second rate", () => {
  const view = formatCountJob(TEMPLATE, "Exporting", 50, 200, 2000, (value) => String(Math.round(value)));
  assert.equal(view.percent, 25);
  assert.equal(view.text, "Exporting · 50 / 200 · 25/s · 2.00 s");
});

test("formatCountJob keeps an unknown total visible instead of inventing a percent", () => {
  const view = formatCountJob(TEMPLATE, "Query", 3, 0, 500);
  assert.equal(view.percent, 0);
  assert.equal(view.text, "Query · 3 / 0 · 6/s · 500 ms");
});

test("startWallClockJob paints the known size immediately and stops", async () => {
  const texts: string[] = [];
  const stop = startWallClockJob(TEMPLATE, "Working", 1024, (text) => texts.push(text), 10_000);
  assert.equal(texts.length, 1);
  assert.match(texts[0]!, /^Working · 1\.0 KB \/ 1\.0 KB · /);
  stop();
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(texts.length, 1);
});
