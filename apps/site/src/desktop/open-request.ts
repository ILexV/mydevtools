/**
 * `?open=<slug>` on `/{lang}/desktop/` launches that tool as soon as the desk
 * loads, then leaves the address. An unknown slug opens nothing. The parameter
 * is always dropped so the desk URL does not keep mirroring the active tool.
 */
export interface DeskOpenRequest {
  /** Known tool slug to launch. Null when the parameter is absent or names no tool. */
  slug: string | null;
  /** True when `open` was in the query and the address should drop it. */
  consumed: boolean;
  /** Remaining query without a leading `?`. */
  search: string;
}

/** Reads a desk launch request from a page search string (`?open=uuid-generator`). */
export function deskOpenRequest(search: string, knownSlugs: ReadonlySet<string>): DeskOpenRequest {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  if (!params.has("open")) return { slug: null, consumed: false, search: params.toString() };
  const raw = params.get("open") ?? "";
  params.delete("open");
  return { slug: knownSlugs.has(raw) ? raw : null, consumed: true, search: params.toString() };
}
