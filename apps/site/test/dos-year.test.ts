import assert from "node:assert/strict";
import test from "node:test";
import { DOS_YEAR_MAX, DOS_YEAR_MIN, dosYear } from "../src/tools/archive-format.ts";

test("a DOS year of exactly 1980 or exactly 2107 stays and one year outside is clamped", () => {
  assert.equal(DOS_YEAR_MIN, 1980);
  assert.equal(DOS_YEAR_MAX, 2107);
  assert.equal(dosYear(DOS_YEAR_MIN), DOS_YEAR_MIN);
  assert.equal(dosYear(DOS_YEAR_MIN - 1), DOS_YEAR_MIN);
  assert.equal(dosYear(DOS_YEAR_MAX), DOS_YEAR_MAX);
  assert.equal(dosYear(DOS_YEAR_MAX + 1), DOS_YEAR_MAX);
  assert.equal(dosYear(2000), 2000);
  assert.equal(dosYear(DOS_YEAR_MIN + 0.5), DOS_YEAR_MIN + 0.5);
  assert.equal(dosYear(DOS_YEAR_MAX + 0.5), DOS_YEAR_MAX);
  assert.equal(dosYear(0), DOS_YEAR_MIN);
  assert.equal(dosYear(-1), DOS_YEAR_MIN);
});
