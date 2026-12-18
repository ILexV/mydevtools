/**
 * "Open with" beside a file result. The menu lists tools that accept the file.
 * Choosing one hands the file to that tool for this session: a desktop window
 * asks the shell to open it, a full page parks the file and navigates there.
 * The file is not written to localStorage.
 */

import { resultHandoffKind, type FrameFileOffer } from "@/desktop/frame-bridge";
import { fileExtension, openWithVisibleCount, PEM_ARMOR_PEEK_BYTES, pemArmorKind, toolsForFiles, type PemArmor } from "@/desktop/file-routes";
import { TOOLS } from "@/registry/tools";
import { HANDOFF_MAX_BLOB_BYTES, handoffBlobTooLarge, parkHandoff } from "@/scripts/file-handoff";
import { openWithLabel, wholeFileLimitMessage } from "@/scripts/whole-file-message";

const AVAILABLE = new Set(TOOLS.map((tool) => tool.slug));

interface CatalogEntry {
  title: string;
  href: string;
}

function catalog(): Record<string, CatalogEntry> {
  const island = document.querySelector<HTMLScriptElement>("[data-catalog-json]");
  if (!island) return {};
  try {
    const parsed = JSON.parse(island.textContent || "{}") as Record<string, CatalogEntry>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function toolHref(slug: string): string {
  const fromCatalog = catalog()[slug]?.href;
  if (fromCatalog) return fromCatalog;
  const lang = document.documentElement.lang?.slice(0, 2) || "en";
  return `/${lang}/${slug}/`;
}

function toolTitle(slug: string): string {
  return catalog()[slug]?.title || slug;
}

type ResultSource = Omit<FrameFileOffer, "host">;

const sources = new WeakMap<HTMLDetailsElement, ResultSource>();
const menuGeneration = new WeakMap<HTMLDetailsElement, number>();

/**
 * Fills an Open with menu. A saved .pem is classified from its first 4 KiB
 * (a file-picker handle is read the same way) so a certificate offers X.509
 * and a private key stays on OpenSSH keys. Other names are not read.
 */
async function fillResultMenu(host: HTMLDetailsElement, list: HTMLElement, source: ResultSource, generation: number): Promise<void> {
  let pemArmor: PemArmor | null | undefined;
  if (fileExtension(source.name) === ".pem") {
    try {
      const handle = source.getHandle?.() ?? null;
      const blob = handle ? await handle.getFile() : source.getBlob();
      pemArmor = pemArmorKind(await blob.slice(0, PEM_ARMOR_PEEK_BYTES).text());
    } catch {
      pemArmor = null;
    }
  }
  if (!host.open || menuGeneration.get(host) !== generation) return;
  const matches = toolsForFiles([{ name: source.name, type: source.type, pemArmor }], AVAILABLE)
    .filter((slug) => slug !== currentSlug());
  const slugs = matches.slice(0, openWithVisibleCount(matches.length));
  list.replaceChildren();
  for (const slug of slugs) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "mdt-transfer-option";
    button.textContent = toolTitle(slug);
    button.addEventListener("click", () => {
      host.open = false;
      void openResultIn(slug, source, list);
    });
    list.append(button);
  }
  // Keep the list on screen: a result near the bottom opens upward, and a
  // left-aligned control on a phone is shifted back inside the viewport.
  placeResultMenu(host, list);
}

/**
 * Puts an "Open with" menu in `container`. The menu is filled from the file
 * name and type, and the bytes are read only when a tool is chosen. Pass
 * `getHandle` when the result is already a file-system handle (a saved archive):
 * the hand-off then stores that handle and does not copy the bytes. A later
 * result replaces the previous one without a second button.
 */
export function attachResultOpenWith(
  container: HTMLElement,
  name: string,
  type: string,
  getBlob: () => Blob,
  options?: Pick<FrameFileOffer, "getHandle" | "buildOnDemand">,
): void {
  let details = container.querySelector<HTMLDetailsElement>("[data-result-open-with]");
  let menu = details?.querySelector<HTMLElement>(".mdt-transfer-menu") ?? null;
  if (!details || !menu) {
    details = document.createElement("details");
    details.className = "mdt-transfer";
    details.dataset.resultOpenWith = "";
    const summary = document.createElement("summary");
    summary.className = "ds-btn ds-btn-small ds-btn-ghost";
    summary.textContent = openWithLabel();
    menu = document.createElement("div");
    menu.className = "mdt-transfer-menu";
    details.append(summary, menu);
    container.append(details);
    const host = details;
    const list = menu;
    if (window.parent !== window && document.documentElement.classList.contains("is-embed")) {
      // The parent may attach after the first offer (e.g. an initial QR code).
      host.addEventListener("mdt:collect-result", () => {
        const source = sources.get(host);
        if (source) document.dispatchEvent(new CustomEvent<FrameFileOffer>("mdt:file-result", { detail: { host, ...source } }));
      });
    }
    host.addEventListener("toggle", () => {
      if (!host.open) return;
      const source = sources.get(host);
      if (!source) return;
      const generation = (menuGeneration.get(host) ?? 0) + 1;
      menuGeneration.set(host, generation);
      list.replaceChildren();
      void fillResultMenu(host, list, source, generation);
    });
  }
  sources.set(details, { name, type, getBlob, ...options });
  if (window.parent !== window) details.dispatchEvent(new Event("mdt:collect-result"));
}

/**
 * Drops a previous file offer so a failed or canceled streamed save does not
 * keep the old file. The file itself is not deleted and is not stored.
 */
export function clearResultOpenWith(host: HTMLElement | null): void {
  host?.querySelector("[data-result-open-with]")?.remove();
}

/**
 * Offers a streamed export in other tools. A file-picker handle is handed off
 * as a handle; the in-memory download keeps its blob. Nothing is written to
 * localStorage. Call after the save succeeds.
 */
export function offerSavedFile(
  host: HTMLElement | null,
  name: string,
  type: string,
  saved: { handle?: FileSystemFileHandle | null; blob?: Blob | null },
): void {
  if (!host) return;
  if (saved.handle) {
    const handle = saved.handle;
    attachResultOpenWith(host, name, type, () => new Blob([], { type }), { getHandle: () => handle });
    return;
  }
  if (saved.blob) {
    const blob = saved.blob;
    attachResultOpenWith(host, name, type, () => blob);
  }
}

/** Opens the result menu on the side that has room and keeps it inside the viewport. */
function placeResultMenu(host: HTMLDetailsElement, menu: HTMLElement): void {
  host.classList.remove("is-above");
  menu.style.removeProperty("max-height");
  menu.style.removeProperty("transform");
  const anchor = host.getBoundingClientRect();
  const roomBelow = window.innerHeight - anchor.bottom;
  const roomAbove = anchor.top;
  const cap = Math.min(menu.scrollHeight, Math.round(window.innerHeight * 0.65));
  const openAbove = roomBelow < cap && roomAbove > roomBelow;
  if (openAbove) host.classList.add("is-above");
  const available = Math.max(8, (openAbove ? roomAbove : roomBelow) - 12);
  menu.style.maxHeight = `${Math.min(cap, available)}px`;
  const rect = menu.getBoundingClientRect();
  const margin = 8;
  if (rect.left < margin) menu.style.transform = `translateX(${Math.ceil(margin - rect.left)}px)`;
  else if (rect.right > window.innerWidth - margin) {
    menu.style.transform = `translateX(${Math.floor(window.innerWidth - margin - rect.right)}px)`;
  }
}

function currentSlug(): string {
  return document.querySelector("[data-visit-slug]")?.getAttribute("data-slug") ?? "";
}

function showHandoffLimit(menu: HTMLElement, size: number): void {
  menu.replaceChildren();
  const note = document.createElement("p");
  note.className = "mdt-transfer-option";
  note.textContent = wholeFileLimitMessage(size, HANDOFF_MAX_BLOB_BYTES);
  menu.append(note);
  const details = menu.closest("details");
  if (details) details.open = true;
}

function goToTool(slug: string, key: string): void {
  const href = toolHref(slug);
  const url = new URL(href, location.origin);
  url.searchParams.set("handoff", key);
  location.assign(`${url.pathname}${url.search}`);
}

/**
 * Hands the result to another tool. A full page parks a saved file handle.
 * A desktop window posts that handle to the shell, which reads it later, so
 * the 64 MiB IndexedDB copy is skipped. Bytes are copied only when there is
 * no handle, and only under the hand-off cap.
 */
async function openResultIn(slug: string, source: ResultSource, menu: HTMLElement): Promise<void> {
  const embedded = window.parent !== window && new URLSearchParams(location.search).get("embed") === "1";
  const handle = source.getHandle?.() ?? null;
  const kind = resultHandoffKind(Boolean(handle), embedded);
  if (kind === "post-handle" && handle) {
    try {
      window.parent.postMessage({ type: "mdt:open-with-handles", slug, handles: [handle] }, location.origin);
      return;
    } catch {
      // A browser that cannot clone the handle falls through to the byte copy, still under the cap.
    }
  }
  if (kind === "park-handle" && handle) {
    const key = await parkHandoff({ handles: [handle] });
    goToTool(slug, key);
    return;
  }
  const blob = handle ? await handle.getFile() : source.getBlob();
  if (handoffBlobTooLarge(blob.size)) {
    showHandoffLimit(menu, blob.size);
    return;
  }
  const file = blob instanceof File
    ? blob
    : new File([blob], source.name, { type: source.type || blob.type || "application/octet-stream" });
  if (embedded) {
    window.parent.postMessage({ type: "mdt:open-with-files", slug, files: [file] }, location.origin);
    return;
  }
  const key = await parkHandoff({ files: [file] });
  goToTool(slug, key);
}
