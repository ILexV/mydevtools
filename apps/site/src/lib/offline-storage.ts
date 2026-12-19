// The service worker serves a complete language pack before falling back to
// opportunistically cached pages. Neither path uses the browser's HTTP cache.
export const OFFLINE_PAGES = "mdt-sw-pages";
export const OFFLINE_ASSETS = "mdt-sw-assets";

export function packName(lang: string): string {
  return `mdt-offline-${lang.split("-")[0]}`;
}

/** A cached agent UI is not a substitute for the companion app. */
export function usesLocalAgent(tool: { category: string; slug: string }): boolean {
  return tool.category === "networking" && tool.slug !== "ip-subnet-calculator";
}

export interface OfflinePlan {
  bytes: number;
  files: Record<string, string>;
}

/** Only the known public pages and built code assets may be downloaded. */
export function validOfflinePlan(plan: OfflinePlan, base: string, pages: ReadonlySet<string>): boolean {
  if (!Number.isSafeInteger(plan?.bytes) || plan.bytes <= 0 || !plan.files) return false;
  for (const page of pages) if (!Object.hasOwn(plan.files, page)) return false;
  let wasm = false;
  for (const [path, digest] of Object.entries(plan.files)) {
    if (!/^sha256-[A-Za-z0-9+/]{43}=$/.test(digest)) return false;
    if (pages.has(path)) continue;
    if (!path.startsWith(base) || !/^(?:_astro|lib)\/[\w.-]+\.(?:m?js|css|woff2|wasm)$/.test(path.slice(base.length))) return false;
    if (path.endsWith(".wasm")) wasm = true;
  }
  return wasm;
}
