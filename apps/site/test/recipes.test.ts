import assert from "node:assert/strict";
import test from "node:test";
import { readRecipe, transformText } from "../src/tools/recipes.ts";

const recipe = {
  version: 1,
  name: "Report",
  mode: "text",
  steps: [{ op: "decode" }, { op: "format" }, { op: "select", fields: "id,name" }, { op: "csv" }],
};

test("recipe projection keeps integer IDs, column order and Unicode, and protects CSV strings", () => {
  const { steps } = readRecipe(recipe);
  const input = '[{"name":"李, Zoë","private":true,"id":9007199254740993},{"name":"=SUM(1)","id":-2}]';
  const output = steps.reduce((text, step, i) => transformText(text, step, steps[i - 1]), Buffer.from(input).toString("base64"));
  assert.equal(output, 'id,name\r\n9007199254740993,"李, Zoë"\r\n-2,\'=SUM(1)');
});

test("recipe import refuses embedded inputs, stage results, unknown operations and incompatible steps", () => {
  for (const extra of [
    { input: "private input" },
    { steps: [{ op: "select", fields: "id", result: "private output" }] },
    { steps: [{ op: "constructor" }] },
    { steps: [{ op: "webp", quality: 90 }] },
    { mode: "images", steps: [{ op: "resize", side: 0 }] },
    { mode: "images", steps: [{ op: "zip" }, { op: "strip" }] },
  ]) assert.throws(() => readRecipe({ ...recipe, ...extra }));
});

test("reordered and malformed recipes fail at the invalid operation instead of producing blank data", () => {
  assert.throws(() => transformText("====", { op: "decode" }));
  assert.throws(() => transformText('[]', { op: "csv" }));
  assert.throws(() => transformText('[{"id":1}]', { op: "select", fields: "id,toString" }));
  assert.throws(() => transformText('id,name\r\n1,Z', { op: "format" }));
});
