import { formatBytes, formatString } from "../lib/format.ts";
import { actions, detectPaste, MAX_PASTE } from "../scripts/palette-search.ts";
import { STRUCTURED_TARGETS } from "../scripts/transfer-specs.ts";
import { PALETTE_INPUT } from "../scripts/transfer-window.ts";
import { openWithVisibleCount, toolsForFileList } from "./file-routes.ts";
import { detectLauncherDate } from "./launcher.ts";
import type { DeskPrefs } from "./persistence.ts";

export const USAGE_KEY = "mdt.desktop.usage.v1";
export type SurfaceSort = "name" | "category" | "frequency";

/** Only catalog slugs and counters, never project names, file names or inputs. */
export function readUsage(raw: string | null, slugs: ReadonlySet<string>): Record<string, number> {
  const counts: Record<string, number> = Object.create(null);
  if (!raw) return counts;
  let saved: unknown;
  try { saved = JSON.parse(raw); } catch { return counts; }
  if (!saved || typeof saved !== "object") return counts;
  for (const slug of slugs) {
    const value = (saved as Record<string, unknown>)[slug];
    if (typeof value === "number" && Number.isSafeInteger(value) && value > 0) counts[slug] = value;
  }
  return counts;
}

/** Recompute folder totals from current membership, including tools opened via the launcher. */
export function sortedShortcuts(
  by: SurfaceSort,
  prefs: Pick<DeskPrefs, "shortcuts" | "folders">,
  counts: Record<string, number>,
  catalog: {
    tools: ReadonlyMap<string, { category: string }>;
    categories: ReadonlyMap<string, { label: string }>;
    info: (id: string) => { label: string; category: string };
    folderLabel: string;
    lang: string;
  },
): string[] {
  const { tools, categories, info, folderLabel, lang } = catalog;
  const totals = new Map<string, number>();
  if (by === "frequency") {
    for (const [slug, tool] of tools) {
      const count = counts[slug];
      if (!count) continue;
      totals.set(`tool:${slug}`, count);
      const id = `cat:${tool.category}`;
      totals.set(id, (totals.get(id) ?? 0) + count);
    }
    for (const folder of prefs.folders) {
      totals.set(`folder:${folder.id}`, folder.items.reduce((sum, id) => sum + (totals.get(id) ?? 0), 0));
    }
  }
  const { compare } = new Intl.Collator(lang, { numeric: true, sensitivity: "base" });
  return prefs.shortcuts.map((id) => {
    const { label, category } = info(id);
    const group = id.startsWith("folder:") ? folderLabel : categories.get(category)?.label ?? category;
    return { id, label, group, count: totals.get(id) ?? 0 };
  }).sort((a, b) => {
    if (by === "frequency" && a.count !== b.count) return b.count - a.count;
    if (by === "category") {
      const group = compare(a.group, b.group) || Number(b.id.startsWith("cat:")) - Number(a.id.startsWith("cat:"));
      if (group) return group;
    }
    return compare(a.label, b.label);
  }).map(({ id }) => id);
}

interface PasteHost {
  text(key: string): string;
  palette: Record<string, string>;
  slugs: ReadonlySet<string>;
  title(slug: string): string;
  show(dialog: HTMLDialogElement): void;
  send(slug: string, mediaType: string, value: string): void;
  openFiles(slug: string, files: File[]): void;
  addFiles(files: File[]): void;
}

type PasteData = { value: string; html: boolean } | { files: File[] };

/** Called only from the explicit Paste command. Prefer a copied image over its HTML wrapper. */
async function readClipboard(): Promise<PasteData | null> {
  const api = navigator.clipboard;
  if (!api?.read) return api?.readText ? { value: await api.readText(), html: false } : null;
  const items = await api.read();
  const files: File[] = [];
  for (const item of items) {
    const type = item.types.find((mime) => mime.startsWith("image/"));
    if (!type) continue;
    const blob = await item.getType(type);
    files.push(new File([blob], `clipboard-${files.length + 1}.${type.slice(6).split("+")[0]}`, { type }));
  }
  if (files.length) return { files };
  for (const type of ["text/plain", "text/html"]) {
    const item = items.find((entry) => entry.types.includes(type));
    if (item) return { value: await (await item.getType(type)).text(), html: type === "text/html" };
  }
  return null;
}

/** The dialog owns the payload only until dismissal. Never preview or put it into a searchable input. */
export async function openSurfacePaste(host: PasteHost): Promise<void> {
  const { text, palette, slugs } = host;
  const dialog = document.createElement("dialog");
  dialog.className = "desk-dialog";
  dialog.dataset.surfacePaste = "";
  dialog.setAttribute("aria-labelledby", "surface-paste-title");
  const head = document.createElement("div");
  head.className = "desk-dialog-head";
  const title = document.createElement("h2");
  title.id = "surface-paste-title";
  title.textContent = text("SurfacePaste");
  const close = document.createElement("button");
  close.className = "ds-btn ds-btn-small";
  close.textContent = text("Close");
  close.addEventListener("click", () => dialog.close());
  head.append(title, close);
  const body = document.createElement("div");
  body.className = "desk-dialog-body";
  const notice = document.createElement("p");
  notice.role = "status";
  notice.className = "desk-muted";
  notice.textContent = text("SurfaceReading");
  const choices = document.createElement("div");
  choices.className = "desk-paste-choices";
  body.append(notice, choices);
  dialog.append(head, body);
  document.body.append(dialog);
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  host.show(dialog);

  function offer(slug: string, label: string, run: () => void): void {
    const button = document.createElement("button");
    button.className = "ds-btn";
    button.dataset.pasteTarget = slug;
    button.textContent = label;
    button.addEventListener("click", () => { dialog.close(); run(); });
    choices.append(button);
  }

  async function suggest(data: PasteData | null): Promise<void> {
    if (!dialog.open) return;
    if (!data || ("value" in data && !data.value)) {
      notice.textContent = text("SurfaceEmpty");
      return;
    }
    if ("files" in data) {
      const { files } = data;
      const matches = await toolsForFileList(files, slugs);
      if (!dialog.open) return;
      const size = files.reduce((total, file) => total + file.size, 0);
      notice.textContent = formatString(palette.Detected, files.length === 1 ? files[0]!.type || text("ShelfDocuments") : text("ShelfMemory"), formatBytes(size));
      for (const slug of matches.slice(0, openWithVisibleCount(matches.length))) {
        offer(slug, host.title(slug), () => host.openFiles(slug, files));
      }
      offer("desktop", text("SurfaceAddFiles"), () => host.addFiles(files));
    } else {
      const { value, html } = data;
      if (value.length > MAX_PASTE) {
        notice.textContent = palette.TooLarge;
        return;
      }
      const detected = html ? null : detectLauncherDate(value) ?? detectPaste(value);
      const kind = detected?.kind ?? (html ? "HTML" : text("ClipText"));
      notice.textContent = formatString(palette.Detected, kind, formatBytes(new Blob([value]).size));
      const mediaType = html ? "text/html" : "text/plain";
      const targets = detected ? ("slugs" in detected ? detected.slugs : actions[detected.kind]) : STRUCTURED_TARGETS[mediaType];
      for (const slug of targets) {
        if (!slugs.has(slug)) continue;
        const label = detected ? (slug === "date-converter" ? text("LauncherDate") : palette[slug]) : host.title(slug);
        offer(slug, label, () => host.send(slug, detected ? PALETTE_INPUT : mediaType, detected?.payload ?? value));
      }
    }
    choices.querySelector("button")?.focus();
  }

  let data: PasteData | null;
  try {
    data = await readClipboard();
  } catch (error) {
    if (!(error instanceof DOMException)) throw error;
    data = null;
  }
  if (!dialog.open) return;
  if (data) return suggest(data);
  // A native paste event still works without permission to use the async clipboard API.
  notice.textContent = text("SurfaceManual");
  const input = document.createElement("textarea");
  input.className = "ds-field";
  input.spellcheck = false;
  input.autocomplete = "off";
  input.setAttribute("aria-label", text("SurfacePaste"));
  input.addEventListener("beforeinput", (event) => event.preventDefault());
  input.addEventListener("paste", (event) => {
    event.preventDefault();
    const clipboard = event.clipboardData;
    if (!clipboard) return;
    input.remove();
    const value = clipboard.getData("text/plain");
    void suggest(clipboard.files.length ? { files: [...clipboard.files] } : { value: value || clipboard.getData("text/html"), html: !value });
  });
  body.append(input);
  input.focus();
}
