import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { parseArgs } from "../scripts/validate-processing-core.mjs";

test("processing-core hash benchmark defaults to 10, 100, 1024 and 5120 MiB", () => {
  assert.deepEqual(parseArgs([]).hashSizesMiB, [10, 100, 1024, 5120]);
  assert.deepEqual(parseArgs(["--hash-sizes", "10,100,1024,5120"]).hashSizesMiB, [10, 100, 1024, 5120]);
  assert.deepEqual(parseArgs(["--hash-sizes=10"]).hashSizesMiB, [10]);
  assert.equal(parseArgs(["--help"]).help, true);
  assert.equal(parseArgs([]).browser, "chromium");
});

test("processing-core rejects an empty, zero, negative or repeated hash size before a browser starts", () => {
  for (const args of [["--hash-sizes", "0"], ["--hash-sizes", "-1"], ["--hash-sizes", "10,10"], ["--hash-sizes="]]) {
    assert.throws(() => parseArgs(args), Error, args.join(" "));
  }
});

test("processing-core --help names the acceptance sizes and does not launch a browser", () => {
  const script = fileURLToPath(new URL("../scripts/validate-processing-core.mjs", import.meta.url));
  const help = spawnSync(process.execPath, [script, "--help"], { encoding: "utf8" });
  assert.equal(help.status, 0);
  assert.match(help.stdout, /default: 10,100,1024,5120/);
  assert.equal(help.stderr, "");
});
