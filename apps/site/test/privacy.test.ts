import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { offlinePageWriter } from "../scripts/offline-assets.mjs";
import { webStorageItems } from "../src/lib/privacy-storage.ts";
import { validOfflinePlan } from "../src/lib/offline-storage.ts";

test("deleting migrated favorites does not let the old list reappear or clear unrelated data", async () => {
  sessionStorage.setItem("mydevtools_favorites", '["hash-calculator"]');
  sessionStorage.setItem("mdt.favorites.v1", '{"v":1,"items":[]}');
  sessionStorage.setItem("mdt.http-workspace.v1", "private draft");
  sessionStorage.setItem("unrelated", "keep");
  try {
    const items = webStorageItems(sessionStorage);
    assert.ok(!items.some((item) => item.name === "unrelated"));
    assert.ok(!JSON.stringify(items).includes("private draft"));
    await items.find((item) => item.label === "Favorites")!.remove();
    assert.equal(sessionStorage.getItem("mydevtools_favorites"), null);
    assert.equal(sessionStorage.getItem("mdt.favorites.v1"), null);
    assert.equal(sessionStorage.getItem("mdt.http-workspace.v1"), "private draft");
    assert.equal(sessionStorage.getItem("unrelated"), "keep");
  } finally {
    for (const key of ["mydevtools_favorites", "mdt.favorites.v1", "mdt.http-workspace.v1", "unrelated"]) sessionStorage.removeItem(key);
  }
});

test("an incomplete or non-public offline plan cannot replace the working download", () => {
  const base = "/site/";
  const pages = new Set(["/site/launch/", "/site/ru/desktop/", "/site/ru/hash-calculator/"]);
  const digest = `sha256-${"a".repeat(43)}=`;
  const files = Object.fromEntries([...pages, "/site/_astro/hash.wasm"].map((path) => [path, digest]));
  const accepted = (entries: Record<string, string>) => validOfflinePlan({ bytes: 2048, files: entries }, base, pages);
  assert.ok(accepted(files));
  for (const url of ["/site/admin/analytics/", "/site/downloads/client.exe", "/site/_astro/../private.js", "https://example.org/a.js", "/_astro/hash.wasm"]) {
    assert.ok(!accepted({ ...files, [url]: digest }), url);
  }
  assert.ok(!accepted({ ...files, "/site/_astro/hash.wasm": "" }));
  for (const required of Object.keys(files)) {
    const partial = { ...files };
    delete partial[required];
    assert.ok(!accepted(partial), required);
  }
});

test("offline preparation includes lazy worker WASM and vendored scripts, not unrelated tools", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "mdt-offline-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(join(dir, "_astro"));
  await mkdir(join(dir, "lib"));
  const page = join(dir, "index.html");
  await writeFile(page, '<link href="/site/_astro/base.css"><script src="/site/_astro/a.js"></script><span data-offline-assets="pending"></span>');
  await writeFile(join(dir, "_astro/base.css"), "@font-face{src:url(/site/_astro/font.woff2)}");
  await writeFile(join(dir, "_astro/font.woff2"), new Uint8Array(8));
  await writeFile(join(dir, "_astro/a.js"), 'import(`./lazy.js`); script.src = `${prefix}/lib/library.js`;');
  await writeFile(join(dir, "_astro/lazy.js"), 'import "./a.js";new Worker(new URL(`/site/_astro/worker.js`,import.meta.url))');
  await writeFile(join(dir, "_astro/worker.js"), 'new URL("/site/_astro/module.wasm",import.meta.url)');
  await writeFile(join(dir, "_astro/module.wasm"), new Uint8Array(16));
  await writeFile(join(dir, "_astro/unrelated.wasm"), new Uint8Array(4));
  await writeFile(join(dir, "lib/library.js"), "function lib(){}");
  const prepare = await offlinePageWriter(dir, "/site/");
  await prepare(page);
  const result = await readFile(page, "utf8");
  const files = result.match(/data-offline-assets="([^"]+)"/)![1].split(" ");
  assert.ok(files.includes("/site/_astro/module.wasm:16"));
  assert.deepEqual(files.map((entry) => entry.split(":")[0]).sort(), [
    "/site/_astro/a.js", "/site/_astro/base.css", "/site/_astro/font.woff2", "/site/_astro/lazy.js", "/site/_astro/module.wasm", "/site/_astro/worker.js", "/site/lib/library.js",
  ]);
});
