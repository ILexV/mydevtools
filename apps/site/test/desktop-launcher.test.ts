import { test } from "node:test";
import assert from "node:assert/strict";
import { detectLauncherDate, launcherResult, launcherTimestamp } from "../src/desktop/launcher.ts";

test("launcher respects precedence, unary signs, decimal separators and right-associative powers", () => {
  assert.equal(launcherResult("= 1024 * 1024"), "1048576");
  assert.equal(launcherResult("= -2^2 + (2,5 + .5) × 4"), "8");
  assert.equal(launcherResult("= 2 ** 3 ^ 2"), "512");
  assert.equal(launcherResult("= 1e-1 + 0.2"), "0.3");
  assert.equal(launcherResult("= 2^-3"), "0.125");
});

test("malformed, unbounded and non-finite expressions never produce a copyable answer", () => {
  for (const input of ["=", "=1 2", "=1+", "=1e", "=(1+2", "=1)", "=1/0", "=(1/0)^0", "=1e500", "=2;3", "=Math.sqrt(9)", `=${"(".repeat(5000)}1${")".repeat(5000)}`]) {
    assert.equal(launcherResult(input), null, input);
  }
});

test("launcher distinguishes decimal bytes, binary bytes, offsets and incompatible units", () => {
  assert.equal(launcherResult("10 MB to KB"), "10000 KB");
  assert.equal(launcherResult("10 MiB в KiB"), "10240 KiB");
  assert.equal(launcherResult("32°F → °C"), "0 °C");
  assert.equal(launcherResult("1,5 km en m"), "1500 m");
  assert.equal(launcherResult("1 kg to m"), null);
  assert.equal(launcherResult("-1 K to C"), null);
  assert.equal(launcherResult("1 constructor to m"), null);
});

test("date actions reject calendar rollovers and convert instants without losing milliseconds", () => {
  assert.equal(detectLauncherDate("2025-02-29"), null);
  assert.equal(detectLauncherDate("2024-02-29T27:00Z"), null);
  assert.equal(detectLauncherDate("JSON 2024"), null);
  const date = detectLauncherDate("2024-02-29 01:00:00.125+01:00");
  assert.ok(date);
  assert.equal(launcherTimestamp(date.payload), "1709164800.125");
  assert.equal(launcherTimestamp("1709164800125"), "2024-02-29T00:00:00.125Z");
  assert.equal(launcherTimestamp("1709164800.125"), "2024-02-29T00:00:00.125Z");
});
