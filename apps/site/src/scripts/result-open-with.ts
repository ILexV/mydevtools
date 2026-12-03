/**
 * "Open with" beside a file result. The menu lists tools that accept the file.
 * Choosing one hands the file to that tool for this session: a desktop window
 * asks the shell to open it, a full page parks the file and navigates there.
 * The file is not written to localStorage.
 */

import { openWithVisibleCount, toolsForFiles } from "@/desktop/file-routes";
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

interface ResultSource {
  name: string;
  type: string;
  getBlob: () => Blob;
}

const sources = new WeakMap<HTMLDetailsElement, ResultSource>();

/**
 * Puts an "Open with" menu in `container`. The blob is read when the menu
 * opens, so a later result replaces the previous one without a second button.
 */
export function attachResultOpenWith(container: HTMLElement, name: string, type: string, getBlob: () => Blob): void {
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
    host.addEventListener("toggle", () => {
      if (!host.open) return;
      const source = sources.get(host);
      if (!source) return;
      list.replaceChildren();
      const blob = source.getBlob();
      const file = new File([blob], source.name, { type: source.type || blob.type || "application/octet-stream" });
      const matches = toolsForFiles([file], AVAILABLE).filter((slug) => slug !== currentSlug());
      const slugs = matches.slice(0, openWithVisibleCount(matches.length));
      for (const slug of slugs) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "mdt-transfer-option";
        button.textContent = toolTitle(slug);
        button.addEventListener("click", () => {
          host.open = false;
          void openResultIn(slug, file, list);
        });
        list.append(button);
      }
      // Keep the list on screen: a result near the bottom opens upward, and a
      // left-aligned control on a phone is shifted back inside the viewport.
      placeResultMenu(host, list);
    });
  }
  sources.set(details, { name, type, getBlob });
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

async function openResultIn(slug: string, file: File, menu: HTMLElement): Promise<void> {
  const embedded = window.parent !== window && new URLSearchParams(location.search).get("embed") === "1";
  if (handoffBlobTooLarge(file.size)) {
    menu.replaceChildren();
    const note = document.createElement("p");
    note.className = "mdt-transfer-option";
    note.textContent = wholeFileLimitMessage(file.size, HANDOFF_MAX_BLOB_BYTES);
    menu.append(note);
    const details = menu.closest("details");
    if (details) details.open = true;
    return;
  }
  if (embedded) {
    window.parent.postMessage({ type: "mdt:open-with-files", slug, files: [file] }, location.origin);
    return;
  }
  const key = await parkHandoff({ files: [file] });
  const href = toolHref(slug);
  const url = new URL(href, location.origin);
  url.searchParams.set("handoff", key);
  location.assign(`${url.pathname}${url.search}`);
}
