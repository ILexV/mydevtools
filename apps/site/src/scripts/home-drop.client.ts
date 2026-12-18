/**
 * Home-page file drop. The same routing table as the desktop "Open with" menu
 * lists tools for the dropped files. Choosing one parks the file for this
 * session and opens that tool. Handles are stored when the browser provides
 * them, so a large file is not copied; otherwise the bytes are parked only
 * under the hand-off cap. The choose-file button uses showOpenFilePicker when
 * it exists, so that path keeps a handle too. A drop without a handle is still
 * refused past the cap.
 */

import { openWithVisibleCount, toolsForFileList } from "@/desktop/file-routes";
import { TOOLS } from "@/registry/tools";
import { HANDOFF_MAX_BLOB_BYTES, handoffBlobTooLarge, parkHandoff } from "@/scripts/file-handoff";
import { formatBytes, formatString } from "@/lib/format";
import { detectPaste } from "@/scripts/palette-search";

interface DropStrings {
  pasteLimit: string;
  tooLarge: string;
  none: string;
  failed: string;
}

interface CatalogEntry {
  title: string;
  href: string;
}

const AVAILABLE = new Set(TOOLS.map((tool) => tool.slug));

function readStrings(): DropStrings | null {
  const el = document.querySelector<HTMLScriptElement>("[data-home-drop-strings]");
  if (!el) return null;
  try {
    return JSON.parse(el.textContent || "{}") as DropStrings;
  } catch {
    return null;
  }
}

function catalog(): Record<string, CatalogEntry> {
  const el = document.querySelector<HTMLScriptElement>("[data-catalog-json]");
  if (!el) return {};
  try {
    return JSON.parse(el.textContent || "{}") as Record<string, CatalogEntry>;
  } catch {
    return {};
  }
}

/** File-system handles from a drop, when every item yields one. Otherwise none, and the bytes are used. */
async function handlesFrom(transfer: DataTransfer | null): Promise<FileSystemFileHandle[]> {
  const items = transfer ? [...transfer.items] : [];
  if (items.length === 0) return [];
  // Request all handles during the drop event, before the data store is protected.
  const pending = items.map((item) => (item as DataTransferItem & {
    getAsFileSystemHandle?: () => Promise<FileSystemHandle | null>;
  }).getAsFileSystemHandle?.());
  const handles = await Promise.allSettled(pending);
  const files: FileSystemFileHandle[] = [];
  for (const result of handles) {
    if (result.status !== "fulfilled" || result.value?.kind !== "file") return [];
    files.push(result.value as FileSystemFileHandle);
  }
  return files;
}

function init(): void {
  const root = document.querySelector<HTMLElement>("[data-home-drop]");
  const strings = readStrings();
  if (!root || !strings) return;
  const input = root.querySelector<HTMLInputElement>("[data-home-drop-input]");
  const menu = root.querySelector<HTMLElement>("[data-home-open-with]");
  const list = root.querySelector<HTMLElement>("[data-home-open-with-list]");
  const error = root.querySelector<HTMLElement>("[data-home-drop-error]");
  if (!input || !menu || !list || !error) return;
  const titles = catalog();
  let handles: FileSystemFileHandle[] = [];
  let files: File[] = [];
  let menuGeneration = 0;

  const reset = () => {
    menuGeneration++;
    files = [];
    handles = [];
    menu.hidden = true;
    error.hidden = true;
  };

  const search = root.querySelector<HTMLInputElement>("[data-home-search]");
  const lab = document.querySelector<HTMLTextAreaElement>("[data-lab-input]");
  root.querySelector("[data-home-drop-close]")?.addEventListener("click", () => {
    reset();
    search?.focus();
  });
  search?.addEventListener("input", reset);
  search?.addEventListener("paste", (event) => {
    const text = event.clipboardData?.getData("text/plain");
    if (!text || !lab) return;
    if (text.length > lab.maxLength) {
      event.preventDefault();
      reset();
      showError(strings.pasteLimit);
      return;
    }
    if (!detectPaste(text)) return;
    event.preventDefault();
    search.value = "";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    lab.value = text;
    lab.dispatchEvent(new Event("input", { bubbles: true }));
    lab.focus({ preventScroll: true });
    lab.scrollIntoView({ block: "nearest" });
  });

  const showError = (message: string) => {
    error.textContent = message;
    error.hidden = false;
    menu.hidden = true;
  };

  const showMenu = (next: File[]) => {
    const generation = ++menuGeneration;
    files = next;
    error.hidden = true;
    list.replaceChildren();
    // A .pem is classified from its first armor line before the menu is filled.
    void toolsForFileList(next, AVAILABLE).then((matches) => {
      if (generation !== menuGeneration) return;
      const slugs = matches.slice(0, openWithVisibleCount(matches.length));
      if (slugs.length === 0) {
        showError(strings.none);
        return;
      }
      for (const slug of slugs) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "ds-btn ds-btn-small";
        button.textContent = titles[slug]?.title || slug;
        button.addEventListener("click", () => {
          void openIn(titles[slug]?.href || `/${document.documentElement.lang.slice(0, 2)}/${slug}/`);
        });
        list.append(button);
      }
      menu.hidden = false;
    }).catch(() => {
      if (generation !== menuGeneration) return;
      showError(strings.failed);
    });
  };

  const openIn = async (href: string) => {
    try {
      const total = files.reduce((sum, file) => sum + file.size, 0);
      if (handles.length !== files.length && handoffBlobTooLarge(total)) {
        showError(formatString(strings.tooLarge, formatBytes(HANDOFF_MAX_BLOB_BYTES)));
        return;
      }
      const key = handles.length === files.length
        ? await parkHandoff({ handles })
        : await parkHandoff({ files });
      const url = new URL(href, location.origin);
      url.searchParams.set("handoff", key);
      location.assign(`${url.pathname}${url.search}`);
    } catch {
      showError(strings.failed);
    }
  };

  const take = async (next: File[], transfer: DataTransfer | null) => {
    if (next.length === 0) return;
    reset();
    const generation = menuGeneration;
    const nextHandles = await handlesFrom(transfer);
    if (generation !== menuGeneration) return;
    handles = nextHandles;
    const total = next.reduce((sum, file) => sum + file.size, 0);
    // Without a file-system handle the bytes would be copied. Past the cap, say so before listing tools.
    if (handles.length !== next.length && handoffBlobTooLarge(total)) {
      files = next;
      showError(formatString(strings.tooLarge, formatBytes(HANDOFF_MAX_BLOB_BYTES)));
      return;
    }
    showMenu(next);
  };

  bindSystemFilePicker();

  input.addEventListener("change", () => {
    void take([...(input.files ?? [])], null);
    input.value = "";
  });
  root.addEventListener("dragover", (event) => {
    if (!event.dataTransfer?.types.includes("Files")) return;
    event.preventDefault();
    root.classList.add("is-dragover");
  });
  root.addEventListener("dragleave", (event) => {
    if (!(event.relatedTarget instanceof Node && root.contains(event.relatedTarget))) root.classList.remove("is-dragover");
  });
  /**
   * Choose-file uses the system file picker when the browser has one.
   * The picker must start in this click, before any await, so the large file
   * stays a handle and is not copied. Without the API the native file input
   * remains, and a file past the cap is still refused.
   */
  function bindSystemFilePicker(): void {
    // The function declaration is hoisted, so the init guards are not visible here.
    if (!input || !strings) return;
    const picker = (window as Window & {
      showOpenFilePicker?: (options?: { multiple?: boolean }) => Promise<FileSystemFileHandle[]>;
    }).showOpenFilePicker;
    const label = input.closest("label");
    if (!picker || !label) return;
    label.addEventListener("click", (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      const pending = picker.call(window, { multiple: true });
      void pending.then(async (picked) => {
        if (!picked.length) return;
        reset();
        const generation = menuGeneration;
        const next = await Promise.all(picked.map((handle) => handle.getFile()));
        if (generation !== menuGeneration) return;
        handles = picked;
        showMenu(next);
      }).catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        showError(strings.failed);
      });
    }, true);
  }

  root.addEventListener("drop", (event) => {
    if (!event.dataTransfer?.types.includes("Files")) return;
    event.preventDefault();
    root.classList.remove("is-dragover");
    void take([...(event.dataTransfer.files ?? [])], event.dataTransfer);
  });
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
else init();
