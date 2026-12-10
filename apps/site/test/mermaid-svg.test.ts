import { test } from "node:test";
import assert from "node:assert/strict";
import { mermaidSvgHasActiveContent, scrubMermaidSvg } from "../src/tools/mermaid-svg.ts";

test("mermaid svg scrub removes active content and keeps the drawing", () => {
  const raw = '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script><foreignObject><div onclick="x">t</div></foreignObject><a href="javascript:alert(1)">x</a><rect onload="no" /></svg>';
  const clean = scrubMermaidSvg(raw);
  assert.equal(mermaidSvgHasActiveContent(clean), false);
  assert.match(clean, /<rect/);
  assert.equal(clean.includes("script"), false);
  assert.equal(clean.includes("javascript:"), false);
  assert.equal(mermaidSvgHasActiveContent('<svg><text>javascript: is just a label</text></svg>'), false);
});
