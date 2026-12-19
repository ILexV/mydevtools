import { test, expect, type Page } from "@playwright/test";

/**
 * Desktop shell behaviour (`/{lang}/desktop/`), Chromium only. Covers the
 * scenarios that were checked by hand when the shell shipped: windows keep
 * input while hidden, closing asks before discarding input, geometry survives
 * a reload, hotkeys reach the shell from inside a tool iframe, hidden windows
 * load lazily, settings follow another tab, and a broken frame offers a retry.
 */

const DESK = "/en/desktop/";
const LAYOUT_KEY = "mdt.desktop.layout.v1";
const PREFS_KEY = "mdt.desktop.prefs.v1";
const ALT = process.platform === "darwin" ? "Control" : "Alt";

async function openDesk(page: Page, errors: string[] = []): Promise<void> {
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`console: ${message.text()}`);
  });
  await page.goto(DESK, { waitUntil: "domcontentloaded" });
  await expect(page.locator("[data-desk-icons] .desk-icon").first()).toBeVisible();
}

/** Opens a tool through the launcher and waits until its page is live inside the frame. */
async function launch(page: Page, query: string, slug: string): Promise<void> {
  await page.keyboard.press("ControlOrMeta+k");
  const input = page.locator("[data-catalog-input]");
  await expect(input).toBeFocused();
  await input.fill(query);
  await input.press("Enter");
  await expect(page.locator("[data-catalog-dialog]")).not.toBeVisible();
  await expect(page.frameLocator(`iframe[data-tool-slug="${slug}"]`).locator("main.tool")).toBeAttached();
  // The shell tracks input once the page's scripts run, which is before `load`.
  await expect(page.locator(`iframe[data-tool-slug="${slug}"][data-attached]`)).toBeAttached();
}

const visibleWindows = (page: Page) => page.locator(".desk-window:not([hidden])");

/** Windows may overlap and the first click on a background frame only raises it: use the taskbar. */
async function activate(page: Page, slug: string): Promise<void> {
  const frame = page.locator(`iframe[data-tool-slug="${slug}"]`);
  const title = (await frame.getAttribute("title")) ?? slug;
  await page.locator(".desk-task.is-running", { hasText: title }).click();
  await expect(page.locator(".desk-window.is-active iframe")).toHaveAttribute("data-tool-slug", slug);
}

test("two tools side by side keep input across minimize and show desktop", async ({ page }) => {
  const errors: string[] = [];
  await openDesk(page, errors);
  await launch(page, "Base64", "base64-encoder");
  await launch(page, "UUID", "uuid-generator");
  await expect(visibleWindows(page)).toHaveCount(2);

  const input = page.frameLocator('iframe[data-tool-slug="base64-encoder"]').locator("textarea.enc-input");
  await activate(page, "base64-encoder");
  await input.fill("hello desk");

  await page.locator("[data-desk-show]").click();
  await expect(visibleWindows(page)).toHaveCount(0);
  await page.locator("[data-desk-show]").click();
  await expect(visibleWindows(page)).toHaveCount(2);
  await expect(input).toHaveValue("hello desk");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("taskbar previews switch copies and middle-click only closes the chosen window", async ({ page }) => {
  await openDesk(page);
  await launch(page, "Base64", "base64-encoder");
  const first = await page.locator("iframe[data-tool-id]").getAttribute("data-tool-id");
  const original = page.locator(`iframe[data-tool-id="${first}"]`);
  const input = original.contentFrame().locator("textarea.enc-input");
  await input.fill("keep this copy");
  await page.locator(".desk-window.is-active .desk-window-title").click({ button: "right", position: { x: 120, y: 12 } });
  await page.locator(".desk-menu-item", { hasText: "Open another window" }).click();
  await expect(page.locator('iframe[data-tool-slug="base64-encoder"][data-attached]')).toHaveCount(2);
  const task = page.locator('.desk-task[data-task-key="tool:base64-encoder"]');
  const cards = page.locator(".desk-task-preview-item");
  await expect(task.locator(".desk-task-count")).toHaveText("2");
  await task.hover();
  await expect(cards.locator(".desk-window-thumbnail")).toHaveCount(2);
  const originalCard = page.locator(`.desk-task-preview-item[data-task-window="${first}"]`);
  await originalCard.click({ button: "middle" });
  await expect(page.locator("[data-discard-dialog]")).toBeVisible();
  await page.locator("[data-discard-stay]").click();
  await task.click();
  await originalCard.locator(".desk-task-visual").click();
  await expect(page.locator(".desk-window.is-active iframe")).toHaveAttribute("data-tool-id", first!);
  await task.hover();
  await cards.filter({ hasText: "Window open" }).getByRole("button", { name: "Close" }).click();
  await expect(page.locator('iframe[data-tool-slug="base64-encoder"]')).toHaveCount(1);
  await expect(input).toHaveValue("keep this copy");
  await task.click({ button: "middle" });
  await page.locator("[data-discard-close]").click();
  await expect(task).toHaveCount(0);
});

test("a background frame failure stays marked through preview until its window is activated", async ({ page }) => {
  const { promise: pending, resolve: release } = Promise.withResolvers<void>();
  await page.route("**/en/uuid-generator/?embed=1", async (route) => {
    await pending;
    await route.fulfill({ status: 404, contentType: "text/html", body: "<!doctype html><title>Not found</title>" });
  });
  await openDesk(page);
  await launch(page, "Base64", "base64-encoder");
  await page.keyboard.press("ControlOrMeta+k");
  await page.locator("[data-catalog-input]").fill("UUID");
  await page.locator("[data-catalog-input]").press("Enter");
  const task = page.locator('.desk-task[data-task-key="tool:uuid-generator"]');
  try {
    await expect(task).toHaveAttribute("aria-pressed", "true");
    await activate(page, "base64-encoder");
  } finally {
    release();
  }
  await expect(task).toHaveAttribute("data-unread", "error");
  await task.hover();
  await expect(page.locator('.desk-task-preview-details [data-unread="error"]')).toBeVisible();
  await task.click();
  await expect(page.locator(".desk-window.is-active .desk-frame-error")).toBeVisible();
  await expect(task).not.toHaveAttribute("data-unread", /./);
});

test("dragging task icons preserves the active window and the order survives auto-hide and reload", async ({ page }) => {
  await openDesk(page);
  await launch(page, "Base64", "base64-encoder");
  await launch(page, "UUID", "uuid-generator");
  const running = page.locator(".desk-tasks .desk-task.is-running");
  await running.last().dragTo(running.first());
  await expect(running.first()).toHaveAttribute("data-task-key", "tool:uuid-generator");
  await expect(page.locator(".desk-window.is-active iframe")).toHaveAttribute("data-tool-slug", "uuid-generator");
  await page.locator("[data-desk-settings]").click();
  await page.locator("[data-taskbar-autohide]").check();
  await page.locator("[data-settings-apply]").click();
  await page.mouse.move(0, 0);
  await page.reload({ waitUntil: "domcontentloaded" });
  const bar = page.locator(".desk-taskbar");
  const { width, height } = page.viewportSize()!;
  await expect(running.first()).toHaveAttribute("data-task-key", "tool:uuid-generator");
  await expect.poll(async () => (await bar.boundingBox())!.y).toBeGreaterThan(height - 10);
  await page.mouse.move(width / 2, height - 2);
  await expect.poll(async () => (await bar.boundingBox())!.y).toBeLessThan(height - 30);
  await running.last().click();
  await expect(page.locator(".desk-window.is-active iframe")).toHaveAttribute("data-tool-slug", "base64-encoder");
});

test("a shared divider resizes both neighbours without starting desktop selection", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 960 });
  await openDesk(page);
  await launch(page, "UUID", "uuid-generator");
  await launch(page, "JSON Beautifier", "json-beautifier");
  await launch(page, "Base64", "base64-encoder");
  await page.locator(".desk-window.is-active [data-layout-picker]").click();
  await page.locator('[data-desk-menu] [data-scheme="SplitPrimary"]').click();
  const divider = page.locator('[data-divider="x"]');
  const left = page.locator(".desk-window.is-active");
  const before = (await left.boundingBox())!;
  const box = (await divider.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 3;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 90, y, { steps: 6 });
  await page.mouse.up();
  await expect.poll(async () => (await left.boundingBox())!.width).toBeCloseTo(before.width - 90, 0);
  const right = page.locator('.desk-window:has(iframe[data-tool-slug="uuid-generator"])');
  expect((await right.boundingBox())!.x).toBeCloseTo(box.x + box.width - 90, 0);
  await divider.dblclick();
  await expect.poll(async () => Math.abs((await left.boundingBox())!.width - (await right.boundingBox())!.width)).toBeLessThanOrEqual(1);
});

test("closing a window with input asks first; staying keeps the text", async ({ page }) => {
  // A slow image keeps the frame's `load` far behind its markup, as on a real network:
  // text typed before `load` must still count as input.
  await page.route("**/base64-encoder/?embed=1", async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace("</body>", '<img src="/__slow-load.png" alt=""></body>');
    await route.fulfill({ response, body });
  });
  await page.route("**/__slow-load.png", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 5000));
    await route.fulfill({ status: 404 });
  });
  await openDesk(page);
  await launch(page, "Base64", "base64-encoder");
  const input = page.frameLocator('iframe[data-tool-slug="base64-encoder"]').locator("textarea.enc-input");
  await input.fill("keep me");
  // The fonts are still on their way: this input was typed before the frame's `load`.
  expect(await page.frameLocator('iframe[data-tool-slug="base64-encoder"]').locator("html").evaluate(() => document.readyState)).not.toBe("complete");

  const close = page.locator(".desk-window:not([hidden]) [data-close]");
  await close.click();
  await expect(page.locator("[data-discard-dialog]")).toBeVisible();
  await page.locator("[data-discard-stay]").click();
  await expect(input).toHaveValue("keep me");

  await close.click();
  await page.locator("[data-discard-close]").click();
  await expect(page.locator('iframe[data-tool-slug="base64-encoder"]')).toHaveCount(0);
});

test("window geometry survives a reload; a minimized window loads only when restored", async ({ page }) => {
  await openDesk(page);
  await launch(page, "Base64", "base64-encoder");
  await launch(page, "UUID", "uuid-generator");

  // Dock UUID left from the title bar (outside any text field), then minimize Base64.
  const uuidTitle = page.locator(".desk-window:not([hidden])", { has: page.locator('iframe[data-tool-slug="uuid-generator"]') }).locator(".desk-window-title");
  await uuidTitle.focus();
  await page.keyboard.press("Alt+Shift+ArrowLeft");
  const base64Id = await page.locator('iframe[data-tool-slug="base64-encoder"]').getAttribute("data-tool-id");
  expect(base64Id).toBeTruthy();
  await page.locator(`.desk-window[data-window-id="${base64Id}"] .desk-window-title`).focus();
  await page.keyboard.press("Alt+Shift+ArrowDown");

  await page.waitForFunction((key) => {
    const layout = JSON.parse(localStorage.getItem(key) ?? "null");
    return layout?.windows?.some((record: { slug: string; mode: string }) => record.slug === "base64-encoder" && record.mode === "minimized")
      && layout.windows.some((record: { slug: string; dock?: string }) => record.slug === "uuid-generator" && record.dock === "left");
  }, LAYOUT_KEY);

  await page.reload({ waitUntil: "domcontentloaded" });
  const uuidFrame = page.locator('iframe[data-tool-slug="uuid-generator"]');
  await expect(uuidFrame).toHaveAttribute("src", /uuid-generator\/\?embed=1$/);
  const box = await uuidFrame.locator("xpath=ancestor::article[contains(@class,'desk-window')]").boundingBox();
  // Docked left: flush with the stage edge, give or take the dock gutter.
  expect(box?.x ?? -1).toBeLessThanOrEqual(12);

  const base64Frame = page.locator('iframe[data-tool-slug="base64-encoder"]');
  await expect(base64Frame).toBeAttached();
  await expect(base64Frame).not.toHaveAttribute("src", /./);
  await page.locator(".desk-task.is-running", { hasText: "Base64" }).click();
  await expect(base64Frame).toHaveAttribute("src", /base64-encoder\/\?embed=1$/);
  await expect(page.frameLocator('iframe[data-tool-slug="base64-encoder"]').locator("main.tool")).toBeAttached();
});

test("desktop editor keeps unsaved changes across tabs, compare and a cancelled close", async ({ page }) => {
  const errors: string[] = [];
  await openDesk(page, errors);
  const entry = page.locator("[data-open-desk-editor]");
  await entry.click();
  const editor = page.locator("[data-desk-editor]");
  const content = editor.locator(".cm-content");
  await content.focus();
  await page.keyboard.insertText('{"id":9007199254740993}');
  await expect(content.locator(".tok-number")).toHaveText("9007199254740993");
  await editor.locator("[data-editor-files]").setInputFiles({
    name: "changed.json", mimeType: "application/json", buffer: Buffer.from('{"id":2}'),
  });
  await expect(content).toHaveText('{"id":2}');
  await editor.locator('[data-editor-select="DeskEditCompare"]').selectOption("0");
  const diff = page.frameLocator('iframe[data-tool-slug="text-diff-viewer"]');
  await expect(diff.locator('[data-diff-text="original"]')).toHaveValue('{"id":9007199254740993}');
  await expect(diff.locator('[data-diff-text="modified"]')).toHaveValue('{"id":2}');
  await entry.click();
  await editor.getByRole("tab").first().click();
  await editor.locator('[data-editor-action="CloseTab"]').first().click();
  await page.locator("[data-discard-stay]").click();
  await expect(content).toHaveText('{"id":9007199254740993}');
  await editor.locator('[data-editor-select="DeskEditSend"]').selectOption("base64-encoder");
  await expect(page.frameLocator('iframe[data-tool-slug="base64-encoder"]').locator("textarea.enc-input")).toHaveValue('{"id":9007199254740993}');
  expect(errors, errors.join("\n")).toEqual([]);
});

test("desktop editor rejects binary files and preserves UTF-8 BOM and CRLF on download", async ({ page }) => {
  await openDesk(page);
  await page.locator("[data-open-desk-editor]").click();
  const editor = page.locator("[data-desk-editor]");
  const picker = editor.locator("[data-editor-files]");
  const file = { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("\uFEFFone\r\ntwo\r\n") };
  await picker.setInputFiles(file);
  await expect(editor.locator("[data-editor-name]")).toHaveValue(file.name);
  await picker.setInputFiles({ ...file, name: "bad.txt", buffer: Buffer.from([0, 255]) });
  await expect(editor.locator(".desk-edit-bar [role=status]")).toContainText("bad.txt");
  await editor.locator(".cm-content").press("ControlOrMeta+End");
  await page.keyboard.insertText("three");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    editor.locator('[data-editor-action="DeskEditDownload"]').click(),
  ]);
  expect(download.suggestedFilename()).toBe(file.name);
  const chunks: Buffer[] = [];
  for await (const chunk of await download.createReadStream()) chunks.push(chunk);
  expect(Buffer.concat(chunks)).toEqual(Buffer.from("\uFEFFone\r\ntwo\r\nthree"));
});

test("desktop hotkeys work while focus is inside a tool iframe", async ({ page }) => {
  await openDesk(page);
  await launch(page, "Base64", "base64-encoder");
  await launch(page, "UUID", "uuid-generator");

  const base64 = page.frameLocator('iframe[data-tool-slug="base64-encoder"]');
  await activate(page, "base64-encoder");
  await base64.locator("textarea.enc-input").focus();

  // Ctrl/⌘+K from a text field inside the frame opens the shell launcher.
  await page.keyboard.press("ControlOrMeta+k");
  await expect(page.locator("[data-catalog-dialog]")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-catalog-dialog]")).not.toBeVisible();

  // Window switching from inside the frame activates the other window.
  await base64.locator("textarea.enc-input").focus();
  await page.keyboard.press(`${ALT}+Backquote`);
  const active = page.locator(".desk-window.is-active iframe");
  await expect(active).toHaveAttribute("data-tool-slug", "uuid-generator");

  // Alt+Shift+arrows stay with the text field (word selection), and dock outside it.
  await page.keyboard.press(`${ALT}+Backquote`);
  await expect(active).toHaveAttribute("data-tool-slug", "base64-encoder");
  await base64.locator("textarea.enc-input").focus();
  await page.keyboard.press("Alt+Shift+ArrowUp");
  await expect(page.locator(".desk-window.is-active")).not.toHaveClass(/is-max/);
  // Leave the field: keyboard focus stays in the frame, on its body.
  await base64.locator("textarea.enc-input").evaluate((field: HTMLTextAreaElement) => field.blur());
  await page.keyboard.press("Alt+Shift+ArrowUp");
  await expect(page.locator(".desk-window.is-active")).toHaveClass(/is-max/);
});

test("shortcut changes saved in another tab reach this one", async ({ page, context }) => {
  await openDesk(page);
  const before = await page.locator("[data-desk-icons] .desk-icon").count();
  const other = await context.newPage();
  await openDesk(other);
  // A fresh desk writes its preferences on the first change; Apply in settings saves the defaults.
  await other.locator("[data-desk-settings]").click();
  await other.locator("[data-settings-apply]").click();
  await other.waitForFunction((key) => localStorage.getItem(key) !== null, PREFS_KEY);
  await other.evaluate((key) => {
    const prefs = JSON.parse(localStorage.getItem(key)!);
    prefs.shortcuts = prefs.shortcuts.slice(1);
    localStorage.setItem(key, JSON.stringify(prefs));
  }, PREFS_KEY);
  await expect(page.locator("[data-desk-icons] .desk-icon")).toHaveCount(before - 1);
});

test("broken saved layout still opens the desk", async ({ page }) => {
  await page.addInitScript((key) => localStorage.setItem(key, "{not json"), LAYOUT_KEY);
  const errors: string[] = [];
  await openDesk(page, errors);
  await expect(visibleWindows(page)).toHaveCount(0);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("quiet mode keeps tool errors actionable without popping up or retaining input", async ({ page }) => {
  await openDesk(page);
  const bell = page.locator("[data-desk-alerts]");
  const panel = page.locator("[data-alert-panel]");
  const muted = panel.locator("[data-alert-dnd]");
  await bell.click();
  await muted.check();
  await muted.press("Escape");
  await expect(bell).toBeFocused();

  await launch(page, "Base64", "base64-encoder");
  const tool = page.frameLocator('iframe[data-tool-slug="base64-encoder"]');
  const input = tool.locator("[data-b64-input]");
  const invalid = "private!not!base64";
  await input.fill(invalid);
  await tool.locator("[data-b64-decode]").click();
  await expect(tool.locator("[data-b64-error]")).toBeVisible();
  await expect(bell.locator("[data-alert-count]")).toBeVisible();
  await expect(page.locator("[data-desk-toast]")).toBeHidden();

  await page.locator("[data-desk-show]").click();
  await expect(visibleWindows(page)).toHaveCount(0);
  await bell.click();
  await expect(panel).not.toContainText(invalid);
  await expect(bell.locator("[data-alert-count]")).toBeHidden();
  await panel.locator('[data-alert-kind="error"] [data-alert-window]').click();
  await expect(page.locator(".desk-window.is-active iframe")).toBeFocused();
  await expect(input).toHaveValue(invalid);
  await page.locator(".desk-window.is-active [data-close]").click();
  await page.locator("[data-discard-close]").click();
  await bell.click();
  await expect(panel.locator("[data-alert-window]")).toBeHidden();

  await page.reload();
  await bell.click();
  await expect(muted).toBeChecked();
  await expect(panel.locator("[data-alert-empty]")).toBeVisible();
});

test("a finished shelf job links back to the queue without exposing its file name in notifications", async ({ page }) => {
  await openDesk(page);
  await page.locator("[data-desk-shelf]").click();
  const name = "confidential-source.txt";
  await page.locator("[data-shelf-picker]").setInputFiles({ name, mimeType: "text/plain", buffer: Buffer.from("sample") });
  await page.locator("[data-shelf-all]").check();
  await page.locator("[data-shelf-operation]").selectOption("encode");
  await page.locator("[data-shelf-run]").click();
  await expect(page.locator("[data-task-history]")).toContainText(name);
  await page.locator("[data-desk-alerts]").click();
  const panel = page.locator("[data-alert-panel]");
  await expect(panel).not.toContainText(name);
  await panel.locator('[data-alert-kind="done"] [data-alert-action="tasks"]').click();
  await expect(page.locator("[data-task-history]")).toBeVisible();
  await page.locator("[data-desk-alerts]").click();
  await panel.locator("[data-alert-clear]").click();
  await expect(panel.locator("[data-alert-empty]")).toBeVisible();
  await expect(page.locator("[data-task-history]")).toContainText(name);
});

test("a tool page that fails to load offers a retry inside its window", async ({ page }) => {
  let fail = true;
  await page.route("**/en/uuid-generator/?embed=1", (route) =>
    fail ? route.fulfill({ status: 404, contentType: "text/html", body: "<!doctype html><title>Not found</title><p>Gone</p>" }) : route.fallback(),
  );
  await openDesk(page);
  await page.keyboard.press("ControlOrMeta+k");
  await page.locator("[data-catalog-input]").fill("UUID");
  await page.locator("[data-catalog-input]").press("Enter");
  const error = page.locator(".desk-window:not([hidden]) .desk-frame-error");
  await expect(error).toBeVisible();
  fail = false;
  await error.locator("button").click();
  await expect(error).toBeHidden();
  await expect(page.frameLocator('iframe[data-tool-slug="uuid-generator"]').locator("main.tool")).toBeAttached();
});

test("a link to another page opens a new tab and keeps the tool in its window", async ({ page }) => {
  const errors: string[] = [];
  await openDesk(page, errors);
  await launch(page, "HTTP Client", "http-client");
  const frame = page.frameLocator('iframe[data-tool-slug="http-client"]');
  const [popup] = await Promise.all([
    page.waitForEvent("popup"),
    frame.locator(".ds-agent-link").first().evaluate((link: HTMLAnchorElement) => link.click()),
  ]);
  await expect(popup).toHaveURL(/\/en\/local-agent\/$/);
  await expect(frame.locator("main.tool")).toBeAttached();
  await expect(page.locator(".desk-window:not([hidden]) .desk-frame-error")).toBeHidden();
  // With `serviceWorkers: "block"` the new tab's service worker registration throws; a real browser does not.
  expect(errors.filter((error) => !error.includes("'serviceWorker'"))).toEqual([]);
});
