/**
 * Command palette client behavior (Stage 8). Loaded once per page via
 * BaseLayout; markup + data island come from `components/Palette.astro`.
 *
 * Open:  header search button [data-search-open], Ctrl/Cmd+K, or "/" outside
 *        editable elements. On the home page "/" stays with the inline catalog
 *        search (it owns that shortcut there); Ctrl+K/button still work.
 * Close: Esc, backdrop click, selecting a result.
 * Empty query: favorites + recent + popular (via window.MDT, storage-safe;
 *        popular is a fixed editorial list carried over from the legacy site).
 * SSR-safe: binds after DOM readiness, no storage access of its own.
 */
import { paletteVisibleCount } from "./palette-results";

import { bindPalettePaste, paletteMatcher } from "./palette-search.ts";
import { openTransferWindow } from "./transfer-window.ts";

interface PaletteEntry {
  t: string; // title
  h: string; // href (locale + base aware, build-time)
  c: string; // category label
  k: string; // keywords (space-separated)
  g: string; // category id (drives icon tile + accent color)
}
interface PaletteItem {
  slug: string;
  e: PaletteEntry;
}

/** Editorial popular set for the empty-query view (legacy commandPalette.js). */
const POPULAR_SLUGS = [
  "hash-calculator",
  "base64-encoder",
  "json-beautifier",
  "password-generator",
  "qr-code-generator",
];

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string,
  );
}

function isEditable(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return !!el?.closest?.('input, textarea, select, [contenteditable="true"]');
}

function boot(): void {
  // A tool frame inside the desktop must not open a second command palette.
  if (document.documentElement.classList.contains("is-embed")) return;
  const paletteRoot = document.querySelector<HTMLElement>("[data-palette]");
  const paletteInput = paletteRoot?.querySelector<HTMLInputElement>("[data-palette-input]");
  const paletteResults = paletteRoot?.querySelector<HTMLElement>("[data-palette-results]");
  if (!paletteRoot || !paletteInput || !paletteResults) return;
  const root: HTMLElement = paletteRoot;
  const input: HTMLInputElement = paletteInput;
  const results: HTMLElement = paletteResults;

  let index: Record<string, PaletteEntry> = {};
  try {
    index = JSON.parse(
      document.querySelector("[data-palette-json]")?.textContent || "{}",
    ) as Record<string, PaletteEntry>;
  } catch {
    return; // corrupt island — palette stays inert
  }
  const all: PaletteItem[] = Object.entries(index).map(([slug, e]) => ({ slug, e }));

  /** Category icon SVG bodies (build-time constants from the Prism family). */
  let icons: Record<string, string> = {};
  try {
    icons = JSON.parse(root.getAttribute("data-icons") || "{}") as Record<string, string>;
  } catch {
    icons = {};
  }
  function iconTile(categoryId: string): string {
    const body = icons[categoryId] || icons["generators"] || "";
    return (
      `<span class="palette-opt-icon" style="--mdt-cat: var(--mdt-cat-${categoryId})">` +
      `<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" fill="none" ` +
      `stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${body}</svg></span>`
    );
  }

  const labels = {
    noResults: root.getAttribute("data-label-noresults") || "No results",
    hint: root.getAttribute("data-label-hint") || "Type to search",
    favorites: root.getAttribute("data-label-favorites") || "Favorites",
    recent: root.getAttribute("data-label-recent") || "Recent",
    popular: root.getAttribute("data-label-popular") || "Popular",
  };

  const strings = JSON.parse(root.dataset.paletteStrings!) as Record<string, string>;
  const warning = root.querySelector<HTMLElement>("[data-palette-warning]")!;
  const paste = bindPalettePaste(input, strings, render);
  let isOpen = false;
  let active = -1;
  let current: PaletteItem[] = [];
  let lastFocus: HTMLElement | null = null;

  /** Current trimmed query; drives the match highlight in result titles. */
  let query = "";

  /**
   * Title with the first query match wrapped in <mark> (search-hit highlight).
   * Skipped when lowercasing changes string length (index mapping would drift).
   */
  function titleHtml(title: string): string {
    const lower = title.toLowerCase();
    const at = query ? lower.indexOf(query) : -1;
    if (at < 0 || lower.length !== title.length) return escapeHtml(title);
    const end = at + query.length;
    return (
      escapeHtml(title.slice(0, at)) +
      `<mark>${escapeHtml(title.slice(at, end))}</mark>` +
      escapeHtml(title.slice(end))
    );
  }

  /** One listbox option: category icon tile, title, quiet category label. */
  function optionHtml(i: number): string {
    const { e } = current[i];
    return (
      `<div class="palette-option" role="option" id="palette-opt-${i}" data-index="${i}" ` +
      `data-active="false" aria-selected="false" style="--mdt-cat: var(--mdt-cat-${e.g})">` +
      iconTile(e.g) +
      `<span class="palette-opt-title">${titleHtml(paste.current ? strings[current[i].slug] : e.t)}</span>` +
      `<span class="palette-opt-cat">${escapeHtml(e.c)}</span></div>`
    );
  }

  function markActive(): void {
    if (active < 0) input.removeAttribute("aria-activedescendant");
    results.querySelectorAll<HTMLElement>(".palette-option").forEach((opt) => {
      const on = Number(opt.getAttribute("data-index")) === active;
      opt.setAttribute("data-active", String(on));
      opt.setAttribute("aria-selected", String(on));
      if (on) {
        input.setAttribute("aria-activedescendant", opt.id);
        opt.scrollIntoView({ block: "nearest" });
      }
    });
  }

  /** Empty-query section (favorites/recent/popular) as an ARIA group of options. */
  function renderGroup(key: string, label: string, items: PaletteItem[], offset: number): string {
    if (items.length === 0) return "";
    const id = `palette-grp-${key}`;
    let html =
      `<div role="group" aria-labelledby="${id}">` +
      `<div class="palette-group" id="${id}" role="presentation">${escapeHtml(label)}</div>`;
    for (let i = 0; i < items.length; i++) html += optionHtml(offset + i);
    return html + "</div>";
  }

  function render(): void {
    warning.hidden = true;
    const pasted = paste.current;
    const q = pasted ? "" : input.value.trim().toLowerCase();
    query = q;
    active = -1;
    markActive();
    if (pasted) {
      current = pasted.slugs.map((slug) => ({ slug, e: index[slug] }));
      results.innerHTML = current.length
        ? renderGroup("paste", pasted.title, current, 0)
        : `<div class="palette-empty" role="status">${escapeHtml(pasted.title)}</div>`;
    } else if (q === "") {
      const favSlugs = window.MDT?.favorites.list() ?? [];
      const recentSlugs = (window.MDT?.recent.list() ?? []).map((r) => r.slug);
      const favs = favSlugs.filter((s) => index[s]).map((slug) => ({ slug, e: index[slug] }));
      const recent = recentSlugs
        .filter((s) => index[s] && !favSlugs.includes(s))
        .map((slug) => ({ slug, e: index[slug] }));
      const popular = POPULAR_SLUGS.filter((s) => index[s] && !favSlugs.includes(s) && !recentSlugs.includes(s))
        .map((slug) => ({ slug, e: index[slug] }));
      current = [...favs, ...recent, ...popular];
      if (current.length === 0) {
        results.innerHTML = `<div class="palette-empty">${escapeHtml(labels.hint)}</div>`;
        return;
      }
      results.innerHTML =
        renderGroup("fav", labels.favorites, favs, 0) +
        renderGroup("recent", labels.recent, recent, favs.length) +
        renderGroup("popular", labels.popular, popular, favs.length + recent.length);
    } else {
      const matchesTask = paletteMatcher(strings, q);
      const matches = all.filter(({ slug, e }) => matchesTask(slug, `${e.t} ${e.c} ${e.k}`));
      current = matches.slice(0, paletteVisibleCount(matches.length));
      if (current.length === 0) {
        results.innerHTML = `<div class="palette-empty">${escapeHtml(labels.noResults)}</div>`;
        return;
      }
      results.innerHTML = current.map((_, i) => optionHtml(i)).join("");
    }
    if (current.length > 0) {
      active = 0;
      markActive();
    }
  }

  function openPalette(): void {
    if (isOpen) return;
    isOpen = true;
    lastFocus = document.activeElement as HTMLElement | null;
    root.showPopover();
    document.body.style.overflow = "hidden";
    input.value = "";
    render();
    input.focus();
  }

  function closePalette(): void {
    if (!isOpen) return;
    isOpen = false;
    paste.clear();
    input.value = "";
    root.hidePopover();
    document.body.style.overflow = "";
    lastFocus?.focus?.();
  }

  function go(i: number): void {
    const item = current[i];
    if (!item) return;
    const delivery = paste.delivery(item.slug);
    if (delivery && !openTransferWindow(item.e.h, delivery)) {
      warning.textContent = root.dataset.popupBlocked!;
      warning.hidden = false;
      return;
    }
    closePalette();
    if (!delivery) window.location.href = item.e.h;
  }

  input.addEventListener("input", render);
  input.addEventListener("keydown", (e) => {
    if (e.isComposing) return;
    if (e.key === "ArrowDown" && current.length > 0) {
      e.preventDefault();
      active = (active + 1) % current.length;
      markActive();
    } else if (e.key === "ArrowUp" && current.length > 0) {
      e.preventDefault();
      active = (active - 1 + current.length) % current.length;
      markActive();
    } else if (e.key === "Enter" && active >= 0) {
      e.preventDefault();
      go(active);
    }
  });
  results.addEventListener("click", (e) => {
    const opt = (e.target as HTMLElement).closest<HTMLElement>(".palette-option");
    if (opt) go(Number(opt.getAttribute("data-index")));
  });
  results.addEventListener("mousemove", (e) => {
    const opt = (e.target as HTMLElement).closest<HTMLElement>(".palette-option");
    if (!opt) return;
    const i = Number(opt.getAttribute("data-index"));
    if (i !== active) {
      active = i;
      markActive();
    }
  });

  // Capture phase on window: run before browser defaults (Ctrl+K address-bar
  // focus on some browsers) and before any sibling listeners. `e.code` is
  // layout-independent, so Ctrl+K works regardless of keyboard layout.
  window.addEventListener(
    "keydown",
    (e) => {
      if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === "k" || e.code === "KeyK")) {
        e.preventDefault();
        if (isOpen) closePalette();
        else openPalette();
        return;
      }
      if (e.key === "Escape" && isOpen) {
        closePalette();
        return;
      }
      if (e.key === "/" && !isOpen && !isEditable(e.target)) {
        e.preventDefault();
        openPalette();
      }
    },
    true,
  );

  document.querySelector("[data-search-open]")?.addEventListener("click", openPalette);
  root.querySelector("[data-palette-close]")?.addEventListener("click", closePalette);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot, { once: true });
} else {
  boot();
}
