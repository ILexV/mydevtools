import { expect, test } from "@playwright/test";

test("pasting JSON over a query keeps exact integers when opening the formatter", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/ru/");
  const search = page.locator("[data-home-search]");
  await search.fill("UUID");
  const raw = '{"id":90071992547409931234}';
  await page.evaluate((text) => navigator.clipboard.writeText(text), raw);
  await search.press("Control+v");
  await expect(search).toHaveValue("");
  await expect(page.locator("[data-lab-input]")).toHaveValue(raw);
  const popup = page.waitForEvent("popup");
  await page.locator('[data-lab-tool="json-beautifier"]').click();
  const tool = await popup;
  await expect(tool.locator("[data-json-editor] .cm-content")).toContainText("90071992547409931234");
  expect(tool.url()).not.toContain("90071992547409931234");
  await tool.locator("[data-json-format]").click();
  await expect(tool.locator("[data-json-editor] .cm-content")).toContainText('"id": 90071992547409931234');
});

test("the color demo exposes selectable shades independently of the command palette", async ({ page }) => {
  await page.goto("/en/");
  await page.locator("#desktop-demo").scrollIntoViewIfNeeded();
  const shade = page.locator("[data-demo-palette] button").first();
  await expect(shade).toBeVisible();
  const color = await shade.getAttribute("value");
  expect(color).toMatch(/^#[\da-f]{6}$/i);
  await shade.click();
  await expect(page.locator("[data-demo-hex]")).toHaveValue(color!);
  await page.keyboard.press("Control+k");
  await expect(page.locator("[data-palette-input]")).toBeFocused();
});

for (const [extension, content] of [["json", '{"id":42}'], ["xml", "<id>42</id>"], ["yaml", "id: 42"]]) {
  test(`${extension} file dropped on home reaches a late-loading editor`, async ({ page }) => {
    await page.goto("/en/");
    // Let the native file input receive the hand-off before CodeMirror can bind its listener.
    await page.route("**/codemirror-kit.*.js", async (route) => {
      await page.waitForFunction((ext) =>
        document.querySelector<HTMLInputElement>(`[data-${ext}-file]`)?.files?.length === 1, extension);
      await route.continue();
    });
    await page.locator("[data-home-drop]").drop({
      files: [{ name: `sample.${extension}`, mimeType: `application/${extension}`, buffer: Buffer.from(content) }],
    });
    await page.locator("[data-home-open-with-list]").getByRole("button", { name: new RegExp(`${extension} Beautifier`, "i") }).click();
    await expect(page.locator(".cm-content").first()).toHaveText(content);
    await expect(page).not.toHaveURL(/handoff=/);
  });
}

test("changing the input replaces file actions; only the catalog layout survives reload", async ({ page }) => {
  await page.goto("/en/");
  await page.locator('[data-catalog-view="list"]').click();
  await page.locator("[data-home-drop-input]").setInputFiles({
    name: "notes.json", mimeType: "application/json", buffer: Buffer.from('{"id":1}'),
  });
  await expect(page.locator("[data-home-open-with] button").filter({ hasText: /JSON/i }).first()).toBeVisible();
  const search = page.locator("[data-home-search]");
  await search.fill("no-such-tool-4278");
  await expect(page.locator("[data-home-open-with]")).toBeHidden();
  await expect(page.locator("[data-catalog-empty]")).toBeVisible();
  await page.reload();
  await expect(search).toHaveValue("");
  await expect(page.locator("[data-catalog-empty]")).toBeHidden();
  await expect(page.locator('[data-catalog-view="list"]')).toHaveAttribute("aria-pressed", "true");
});
