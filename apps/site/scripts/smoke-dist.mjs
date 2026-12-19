// Static dist smoke test: verifies built artifacts exist and contain the
// expected content. Run AFTER `astro build` (+ build-sw). No server needed —
// reads `dist/` directly, so it's fast and zero-dependency.
//
// Invoked by `npm run test:smoke` and the `npm run verify` chain.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

const DIST = new URL("../dist/", import.meta.url);
const present = existsSync(DIST);
const skip = present ? false : "no dist — run `npm run build` first";
const has = (p) => existsSync(new URL(p, DIST));
const read = (p) => readFileSync(new URL(p, DIST), "utf8");

const LANGS = ["en", "ru", "es", "de", "pt", "zh", "fr", "ja", "ko", "hi"];

test("dist: every locale home + offline + 404 + manifest + sw + icons", { skip }, () => {
  for (const lang of LANGS) assert.ok(has(`${lang}/index.html`), `home ${lang}`);
  assert.ok(has("en/hash-calculator/index.html"), "tool route");
  for (const lang of LANGS) assert.ok(has(`${lang}/local-agent/index.html`), `local agent route ${lang}`);
  assert.ok(has("offline/index.html"), "offline page");
  assert.ok(has("404.html"), "404 page");
  assert.ok(has("manifest.webmanifest"), "manifest");
  assert.ok(has("sw.js"), "service worker");
  assert.ok(has("icons/icon-192.png"), "icon 192");
  assert.ok(has("icons/icon-512.png"), "icon 512");
  assert.equal(read("CNAME").trim(), "mydevtools.app", "custom domain CNAME");
  const key = readdirSync(DIST).find((f) => /^[0-9a-f]{32}\.txt$/.test(f));
  assert.ok(key && read(key).trim() === key.slice(0, 32), "IndexNow key file");
});

test("local agent: release metadata matches the downloadable executables", { skip }, () => {
  const manifest = JSON.parse(read("downloads/local-agent.json"));
  assert.match(manifest.version, /^\d+\.\d+\.\d+(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/);
  assert.ok(Array.isArray(manifest.artifacts));
  const byPlatform = Object.fromEntries(manifest.artifacts.map((item) => [item.platform, item]));
  assert.equal(byPlatform["windows-x64"]?.file, "mydevtools-agent-windows-x64-setup.exe");
  assert.equal(byPlatform["linux-x64"]?.file, "mydevtools-agent-linux-x64");
  for (const artifact of manifest.artifacts) {
    assert.match(artifact.sha256, /^[0-9a-f]{64}$/);
    const executable = readFileSync(new URL(`downloads/${artifact.file}`, DIST));
    assert.equal(executable.length, artifact.size, artifact.file);
    assert.equal(createHash("sha256").update(executable).digest("hex"), artifact.sha256, artifact.file);
  }
});

test("seo: root and sitemap pages have one head description and no meta refresh", { skip }, () => {
  const paths = [
    "index.html",
    ...Array.from(read("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g), ([, loc]) =>
      `${new URL(loc).pathname.slice(1)}index.html`),
  ];
  for (const path of paths) {
    const head = read(path).match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1];
    assert.ok(head, `${path}: head exists`);
    const metaTags = [...head.matchAll(/<meta\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi)].map(([tag]) => tag);
    const descriptions = metaTags.filter((tag) => /\bname=(["'])description\1/i.test(tag));
    assert.equal(descriptions.length, 1, `${path}: exactly one meta description in head`);
    const content = descriptions[0].match(/\bcontent=(["'])(.*?)\1/is)?.[2] ?? "";
    assert.ok(content.trim(), `${path}: description is not blank`);
    assert.ok(!metaTags.some((tag) => /\bhttp-equiv=(["'])refresh\1/i.test(tag)), `${path}: no meta refresh`);
  }
});

test("seo: sitemap routes have distinct titles within each locale", { skip }, () => {
  const seen = new Map();
  for (const [, loc] of read("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)) {
    const path = new URL(loc).pathname;
    const title = read(`${path.slice(1)}index.html`).match(/<title>([^<]*)<\/title>/)?.[1] ?? "";
    const lang = path.split("/")[1];
    assert.ok(!seen.has(`${lang}|${title}`), `unique title in ${lang}: ${title}`);
    seen.set(`${lang}|${title}`, path);
  }
});

test("custom domain: assets, canonical and sitemap use the mydevtools.app root", { skip }, () => {
  const html = read("ru/index.html");
  assert.match(html, /href="\/_astro\/[^"]+\.css"/, "root-relative stylesheet");
  assert.ok(!html.includes("/mydevtools/"), "no stale /mydevtools/ subpath");
  assert.ok(html.includes('rel="canonical" href="https://mydevtools.app/ru/"'), "canonical on custom domain");
  assert.ok(read("sitemap.xml").includes("<loc>https://mydevtools.app/en/</loc>"), "sitemap on custom domain");
});

test("manifest: valid, base-aware, has 192 + 512 icons", { skip }, () => {
  const m = JSON.parse(read("manifest.webmanifest"));
  assert.equal(m.id, "/?source=pwa", "existing installations retain their app id");
  assert.equal(m.start_url, "/launch/?source=pwa");
  assert.ok(has("launch/index.html"), "installed app entry point");
  assert.equal(m.scope, "/");
  assert.ok(m.icons.length >= 2, ">= 2 icons");
  assert.ok(m.icons.some((i) => i.sizes === "192x192"), "has 192");
  assert.ok(m.icons.some((i) => i.sizes === "512x512"), "has 512");
});

test("offline downloads cover the desktop, all tools, editor and emitted WASM, not private pages", { skip }, () => {
  const wasm = readdirSync(new URL("_astro/", DIST)).filter((path) => path.endsWith(".wasm"));
  for (const lang of LANGS) {
    const { files } = JSON.parse(read(`${lang}/desktop/offline.json`));
    const html = read(`${lang}/desktop/index.html`);
    const { tools } = JSON.parse(html.match(/<script[^>]*id="desk-data"[^>]*>([^<]+)<\/script>/)[1]);
    assert.ok(files["/launch/"] && files[`/${lang}/desktop/`]);
    for (const { href } of tools) assert.ok(files[href], `${lang}: ${href}`);
    for (const file of wasm) assert.ok(files[`/_astro/${file}`], `${lang}: ${file}`);
    assert.ok(Object.keys(files).some((path) => path.startsWith("/_astro/codemirror-kit.")));
    assert.ok(!Object.keys(files).some((path) => /^\/(?:admin|api|cdn-cgi|downloads)\//.test(path)));
  }
});

test("sw.js: no leftover placeholders, versioned precache, base-prefixed", { skip }, () => {
  const sw = read("sw.js");
  assert.ok(!sw.includes("__PRECACHE_MANIFEST__"), "no PRECACHE placeholder");
  assert.ok(!sw.includes("__CACHE_VERSION__"), "no VERSION placeholder");
  assert.ok(!sw.includes("__OFFLINE_URL__"), "no OFFLINE placeholder");
  assert.ok(sw.includes("mdt-sw-precache-"), "versioned precache cache name");
  assert.ok(sw.includes('"/offline/"'), "root-based offline URL");
  assert.ok(!sw.includes("/mydevtools/"), "no stale GitHub Pages subpath");
});

test("JSON-LD: WebSite on home, SoftwareApplication on tool", { skip }, () => {
  const home = read("en/index.html");
  const tool = read("en/hash-calculator/index.html");
  assert.match(home, /application\/ld\+json/);
  assert.match(home, /"WebSite"/);
  assert.match(tool, /application\/ld\+json/);
  assert.match(tool, /"SoftwareApplication"/);
});

test("offline page: fallback copy present", { skip }, () => {
  assert.match(read("offline/index.html"), /offline/i);
});

test("og:image: tool page card is a 1200×630 PNG ≤ 80 KB, not precached", { skip }, () => {
  const ogPath = (html) => {
    const m = html.match(/<meta property="og:image" content="https:\/\/mydevtools\.app\/([^"]+)"/);
    assert.ok(m, "og:image meta with an absolute mydevtools.app URL");
    return m[1];
  };
  const rel = ogPath(read("ru/hash-calculator/index.html"));
  assert.equal(rel, "og/ru/hash-calculator.png");
  // CJK/Devanagari locales get their own cards (build-only Noto fonts).
  assert.equal(ogPath(read("ja/hash-calculator/index.html")), "og/ja/hash-calculator.png");
  assert.ok(has("og/en/home.png"), "home card");
  assert.ok(has("og/hi/home.png"), "Devanagari home card");
  const png = readFileSync(new URL(rel, DIST));
  assert.equal(png.subarray(1, 4).toString("latin1"), "PNG", "PNG signature");
  assert.equal(png.readUInt32BE(16), 1200, "width");
  assert.equal(png.readUInt32BE(20), 630, "height");
  assert.ok(png.length <= 80 * 1024, `card size ${png.length} B ≤ 80 KB`);
  assert.ok(!read("sw.js").includes("/og/"), "share cards are not precached");
});
