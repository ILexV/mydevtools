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

export interface DeskFileLaunch {
  /** Known tool slug. Null when `open` is absent or names no tool. */
  slug: string | null;
  /**
   * One-shot handoff key, only when the address also names a known tool.
   * A handoff without a valid slug is dropped and does not open a window.
   */
  handoff: string | null;
  /** True when `open` or `handoff` was present and both should leave the address. */
  consumed: boolean;
  /** Remaining query without a leading `?`. */
  search: string;
}

/**
 * `?open=<slug>&handoff=<key>` on the desk. The shell opens that tool and,
 * when the key is present, delivers the parked files. Both parameters leave
 * the address before the files are read, so the desk URL stays `/{lang}/desktop/`.
 */
export function deskFileLaunch(search: string, knownSlugs: ReadonlySet<string>): DeskFileLaunch {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const handoffRaw = params.get("handoff");
  const requested = deskOpenRequest(search, knownSlugs);
  const rest = new URLSearchParams(requested.search);
  const hadHandoff = rest.has("handoff");
  rest.delete("handoff");
  return {
    slug: requested.slug,
    handoff: requested.slug && handoffRaw ? handoffRaw : null,
    consumed: requested.consumed || hadHandoff,
    search: rest.toString(),
  };
}

/** Reads a desk launch request from a page search string (`?open=uuid-generator`). */
export function deskOpenRequest(search: string, knownSlugs: ReadonlySet<string>): DeskOpenRequest {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  if (!params.has("open")) return { slug: null, consumed: false, search: params.toString() };
  const raw = params.get("open") ?? "";
  params.delete("open");
  return { slug: knownSlugs.has(raw) ? raw : null, consumed: true, search: params.toString() };
}
