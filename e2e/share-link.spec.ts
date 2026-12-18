import { expect, test } from "@playwright/test";

test("copy link carries the encoding settings, not the input or previous URL parameters", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/ru/base64-encoder/?token=private-query#private-fragment");
  await page.locator("[data-b64-input]").fill("private-input");
  await page.locator("[data-b64-alphabet]").selectOption("urlsafe");
  await page.locator("[data-b64-padding]").selectOption("none");
  await page.locator("[data-b64-allow-whitespace]").uncheck();
  const share = page.locator("[data-share]");
  await share.click();
  await expect(share).toHaveAttribute("data-copied", "1");
  const url = new URL(await page.evaluate(() => navigator.clipboard.readText()));
  expect(url.pathname).toBe("/ru/base64-encoder/");
  expect(url.search).toBe("");
  expect(url.hash).not.toContain("private");

  await page.goto(url.href);
  await expect(page.locator("[data-b64-input]")).toHaveValue("");
  await expect(page.locator("[data-b64-alphabet]")).toHaveValue("urlsafe");
  await expect(page.locator("[data-b64-padding]")).toHaveValue("none");
  await expect(page.locator("[data-b64-allow-whitespace]")).not.toBeChecked();
});

test("a link cannot set arbitrary fields or override the recipient’s saved preferences", async ({ page }) => {
  const tool = "/en/cron-parser/";
  await page.goto(tool);
  const format = page.locator("[data-cronp-date-format]");
  await format.press("End");
  await expect(format).toHaveValue("verbose");
  await page.goto("about:blank");
  await page.goto(`${tool}#settings=1&cronp-date-format=0&cronp-input=private`);
  await expect(format).toHaveValue("locale");
  await expect(page.locator("[data-cronp-input]")).not.toHaveValue("private");
  await page.goto("about:blank");
  await page.goto(`${tool}#settings=1&cronp-date-format=99999`);
  await expect(format).toHaveValue("verbose");
});
