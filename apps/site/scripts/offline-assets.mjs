import { readFile, readdir, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";

// Astro emits relative imports, worker URLs, Vite preload lists and ?url
// references. Follow those through the *built* chunks, not a second list of
// tools/WASM domains. Only actual public code assets in dist are eligible.
const assetRef = /(?:["'`(]|\$\{[\w$]+\})(?:\.\/|(?:\/[\w./-]*)?(_astro|lib)\/)?([\w.-]+\.(?:m?js|css|wasm|woff2))["'`)]/g;
const marker = /data-offline-assets="[^"]*"/;

export async function offlinePageWriter(dist, base) {
  const files = new Set();
  for (const dir of ["_astro", "lib"]) {
    for (const file of await readdir(join(dist, dir))) files.add(`${dir}/${file}`);
  }
  function references(text) {
    const result = new Set();
    for (const [, dir, name] of text.matchAll(assetRef)) {
      const path = `${dir ?? "_astro"}/${name}`;
      if (files.has(path)) result.add(path);
    }
    return result;
  }

  const graph = new Map();
  return async function writeOfflinePage(path, shell = false) {
    const html = await readFile(path, "utf8");
    // The pack includes the desktop editor and the UI of companion tools.
    // Only local tools advertise standalone offline availability.
    const local = marker.test(html);
    if (!shell && !local && !html.includes('data-processing="agent"')) return;
    const dependencies = references(html);
    const manifest = [];
    // Set iteration visits additions, including transitive/cyclic imports once.
    for (const file of dependencies) {
      // Non-editor tools share the loader's download helper but never load the kit.
      if (local && file.startsWith("_astro/codemirror-kit.") && !html.includes("data-offline-editor")) {
        dependencies.delete(file);
        continue;
      }
      let info = graph.get(file);
      if (!info) {
        const fullPath = join(dist, file);
        const children = file.startsWith("_astro/") && /\.(?:m?js|css)$/.test(file)
          ? references(await readFile(fullPath, "utf8")) : [];
        info = { bytes: (await stat(fullPath)).size, children };
        graph.set(file, info);
      }
      manifest.push(`${base}${file}:${info.bytes}`);
      for (const child of info.children) dependencies.add(child);
    }
    if (!manifest.length) throw new Error(`No offline assets found for ${path}`);
    if (local) {
      const updated = html.replace(marker, `data-offline-assets="${manifest.join(" ")}"`);
      if (updated !== html) await writeFile(path, updated);
    }
    return dependencies;
  };
}
