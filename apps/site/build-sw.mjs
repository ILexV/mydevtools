#!/usr/bin/env node
/**
 * build-sw.mjs — generate dist/sw.js for the MyDevTools PWA.
 *
 * Run AFTER `astro build`, from apps/site/ (cwd = apps/site):
 *   node build-sw.mjs
 *
 * Walks dist/, builds a precache manifest (static root files, the offline
 * page, locale home pages, all non-_astro images except social share cards,
 * and every _astro asset referenced by the precached HTML), injects it into
 * scripts/sw-template.js and writes dist/sw.js. Idempotent, deterministic, no dependencies.
 */
import { createHash } from "node:crypto";
import { readFile, writeFile, readdir, stat } from "node:fs/promises";
import { existsSync } from "node:fs";
import { resolve, join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { offlinePageWriter } from "./scripts/offline-assets.mjs";

const LOCALES = ["en", "ru", "es", "de", "pt", "zh", "fr", "ja", "ko", "hi"];
const IMG_EXT = new Set([".png", ".svg", ".ico", ".webp"]);

const ROOT = fileURLToPath(new URL("./", import.meta.url));
const DIST = resolve(ROOT, "dist");

// 1. Verify dist exists.
if (!existsSync(DIST)) {
  console.error(`build-sw: dist not found at ${DIST} — run \`astro build\` first.`);
  process.exit(1);
}

// 2. Read `base` from astro.config.mjs via regex (no Astro import); default "/" (custom domain root).
let base = "/";
try {
  const cfg = await readFile(resolve(ROOT, "astro.config.mjs"), "utf8");
  const m = cfg.match(/base\s*:\s*["']([^"']+)["']/);
  if (m && m[1]) base = m[1];
} catch {
  /* fall back to default */
}
// Normalize to leading + trailing slash.
if (!base.startsWith("/")) base = "/" + base;
if (!base.endsWith("/")) base = base + "/";

/** Convert a dist-relative platform path to a posix path (URL-safe). */
function toPosix(p) {
  return p.split(sep).join("/");
}

/** Absolute path for a dist-relative posix path. */
function distAbs(posixRel) {
  return join(DIST, ...posixRel.split("/"));
}

// 3. Build the set of dist-relative posix precache paths.
const precachePaths = new Set();

/** Add a dist-relative posix path if its file exists. */
async function addIfExists(posixRel) {
  try {
    const s = await stat(distAbs(posixRel));
    if (s.isFile()) precachePaths.add(posixRel);
  } catch {
    /* missing file — skip gracefully */
  }
}

/** Walk a directory recursively, yielding absolute file paths. */
async function* walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const abs = join(dir, entry.name);
    if (entry.isDirectory()) {
      yield* walk(abs);
    } else if (entry.isFile()) {
      yield abs;
    }
  }
}

// Explicit root files.
await addIfExists("manifest.webmanifest");
await addIfExists("index.html");
await addIfExists("launch/index.html");
await addIfExists("offline/index.html");
for (const l of LOCALES) await addIfExists(`${l}/index.html`);

// Attach each tool's lazy dependency list without precaching those assets.
const writeOfflinePage = await offlinePageWriter(DIST, base);
const launchAssets = await writeOfflinePage(distAbs("launch/index.html"), true);
for (const asset of launchAssets) precachePaths.add(asset);
const packs = new Map(LOCALES.map((lang) => [lang, new Set(["launch/index.html", ...launchAssets])]));
for await (const abs of walk(DIST)) {
  const rel = toPosix(abs.slice(DIST.length + 1)); // dist-relative posix
  if (rel.startsWith("admin/") || rel.startsWith("downloads/")) continue;
  // Some upstream loaders resolve their companion binary dynamically, without
  // a literal extension in the importing chunk. Include every emitted WASM.
  if (rel.startsWith("_astro/") && rel.endsWith(".wasm")) {
    for (const pack of packs.values()) pack.add(rel);
    continue;
  }
  const [lang, slug, file] = rel.split("/");
  const pack = packs.get(lang);
  if (pack && file === "index.html" && rel === `${lang}/${slug}/${file}`) {
    const assets = await writeOfflinePage(abs, slug === "desktop");
    if (assets) {
      pack.add(rel);
      for (const asset of assets) pack.add(asset);
    }
    continue;
  }
  // All non-_astro images anywhere in dist.
  if (rel.startsWith("_astro/")) continue;
  // Social share cards (og/<lang>/<slug>.png, ~240 × ~45 KB, plus the static
  // fallback) are fetched by crawlers, never by the app offline — don't precache.
  if (rel.startsWith("og/") || rel === "icons/og-image.png") continue;
  const dot = rel.lastIndexOf(".");
  if (dot === -1) continue;
  if (IMG_EXT.has(rel.slice(dot).toLowerCase())) precachePaths.add(rel);
}

// Only publish the download plan here. No tool or WASM enters the automatic
// precache. SRI pins every request (including HTML) to the same deployment.
const packHash = createHash("sha256");
const fingerprints = new Map();
for (const [lang, pack] of packs) {
  const files = {};
  let bytes = 0;
  for (const rel of [...pack].sort()) {
    let info = fingerprints.get(rel);
    if (!info) {
      const content = await readFile(distAbs(rel));
      info = { size: content.length, integrity: "sha256-" + createHash("sha256").update(content).digest("base64") };
      fingerprints.set(rel, info);
    }
    bytes += info.size;
    files[base + rel.replace(/index\.html$/, "")] = info.integrity;
  }
  const plan = JSON.stringify({ bytes, files });
  packHash.update(plan);
  await writeFile(distAbs(`${lang}/desktop/offline.json`), plan);
}

// 3b. Parse precached HTML files for _astro asset references.
const REF_RE = /(?:href|src)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

/** Resolve a possibly-relative/absolute ref to a dist-relative posix _astro path. */
function resolveAstroRef(rawValue, htmlDirPosix) {
  if (!rawValue) return null;
  let v = rawValue.split("#")[0].split("?")[0];
  if (!v.includes("_astro/")) return null;

  if (v.startsWith(base)) {
    // Absolute base-prefixed: /mydevtools/_astro/x → _astro/x
    v = v.slice(base.length);
  } else if (v.startsWith("/")) {
    // Absolute without/with base: slice from the _astro/ segment.
    v = v.slice(v.indexOf("_astro/"));
  } else {
    // Relative (./ , ../ , or bare): resolve against the HTML file's dir.
    v = posixResolve(htmlDirPosix, v);
    const idx = v.indexOf("_astro/");
    if (idx === -1) return null;
    v = v.slice(idx);
  }
  return v.startsWith("_astro/") ? v : null;
}

function posixResolve(dir, rel) {
  const parts = dir ? dir.split("/") : [];
  for (const seg of rel.split("/")) {
    if (seg === "" || seg === ".") continue;
    if (seg === "..") parts.pop();
    else parts.push(seg);
  }
  return parts.join("/");
}

for (const rel of [...precachePaths]) {
  if (!rel.endsWith(".html")) continue;
  const html = await readFile(distAbs(rel), "utf8").catch(() => "");
  if (!html) continue;
  const htmlDir = rel.includes("/") ? rel.slice(0, rel.lastIndexOf("/")) : "";
  let m;
  REF_RE.lastIndex = 0;
  while ((m = REF_RE.exec(html)) !== null) {
    const ref = resolveAstroRef(m[1] || m[2], htmlDir);
    if (ref) await addIfExists(ref);
  }
}

// 3c. Build entries (sorted by URL) and compute revisions + total bytes.
const sortedPaths = [...precachePaths].sort();
const entries = [];
let totalBytes = 0;
for (const rel of sortedPaths) {
  const bytes = await readFile(distAbs(rel));
  totalBytes += bytes.length;
  const revision = createHash("sha1").update(bytes).digest("hex").slice(0, 8);
  entries.push({ url: base + rel, revision });
}

// 4. OFFLINE_URL = base + "offline/". Ensure it is itself precache-matchable
//    (the SW's navigation fallback serves it from PRECACHE). If the offline
//    page exists, add its trailing-slash navigation URL alongside the file URL.
const OFFLINE_URL = base + "offline/";
if (precachePaths.has("offline/index.html")) {
  const bytes = await readFile(distAbs("offline/index.html"));
  const revision = createHash("sha1").update(bytes).digest("hex").slice(0, 8);
  entries.push({ url: OFFLINE_URL, revision });
}

// Deterministic version over both content and the worker's runtime behavior.
const template = await readFile(resolve(ROOT, "scripts", "sw-template.js"), "utf8");
entries.sort((a, b) => (a.url < b.url ? -1 : a.url > b.url ? 1 : 0));
const CACHE_VERSION = createHash("sha1").update(JSON.stringify(entries)).update(packHash.digest()).update(template).digest("hex").slice(0, 8);

// 5. Inject placeholders into the template and write dist/sw.js.
const sw = template
  .split("__PRECACHE_MANIFEST__").join(JSON.stringify(entries))
  .split("__CACHE_VERSION__").join(JSON.stringify(CACHE_VERSION))
  .split("__OFFLINE_URL__").join(JSON.stringify(OFFLINE_URL));

// Guard: no placeholder may survive.
const leftover = sw.match(/__[A-Z_]+__/);
if (leftover) {
  console.error(`build-sw: unreplaced placeholder in sw.js: ${leftover[0]}`);
  process.exit(1);
}

await writeFile(resolve(DIST, "sw.js"), sw, "utf8");

const swBytes = Buffer.byteLength(sw, "utf8");
console.log(
  `build-sw: precached ${entries.length} files (${totalBytes} bytes), ` +
    `wrote dist/sw.js (${swBytes} bytes), version ${CACHE_VERSION}, base ${base}`
);
