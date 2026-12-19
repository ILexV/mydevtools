import { formatBytes, formatString } from "@/lib/format";
import { isPdfFile } from "@/tools/pdf-files";
import { openThumbnails } from "@/tools/pdf-thumbnails";
import { sanitizeEntryPath } from "@/tools/archive-format";
import { IMAGE_WHOLE_FILE_MAX_BYTES, PDF_WHOLE_FILE_MAX_BYTES } from "@/tools/whole-file-limits";

export interface ShelfFile {
  file: File;
  result: boolean;
  source: string;
  history: string[];
  row: HTMLElement;
}

export function fileKind(file: File) {
  if (file.type.startsWith("image/") || /\.(?:png|gif|webp|bmp|svg|ico|avif|jpe?g)$/i.test(file.name)) return "image";
  if (file.type.startsWith("text/") || isPdfFile(file) || /\.(?:txt|md|csv|tsv|html?|log|xml|jsonl?|ya?ml|js|ts|css|sql|toml|b64|sha256|docx?|rtf|xlsx?|pptx?)$/i.test(file.name)) return "document";
  return "binary";
}

/** Never embed arbitrary markup or load a document in the origin of the desk. */
export async function renderPreview(file: File, content: HTMLElement, signal: AbortSignal, text: (key: string) => string) {
  if (fileKind(file) === "image" && file.size <= IMAGE_WHOLE_FILE_MAX_BYTES) {
    const image = new Image();
    image.alt = file.name;
    const url = URL.createObjectURL(file);
    signal.addEventListener("abort", () => { image.removeAttribute("src"); URL.revokeObjectURL(url); }, { once: true });
    image.src = url;
    await image.decode();
    if (!signal.aborted) content.append(image);
    return;
  }
  if (isPdfFile(file) && file.size <= PDF_WHOLE_FILE_MAX_BYTES) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (signal.aborted) return;
    const source = await openThumbnails(bytes);
    try {
      if (signal.aborted) return;
      const canvas = document.createElement("canvas");
      await source.render(0, canvas, 480);
      if (!signal.aborted) content.append(canvas);
    } finally {
      source.destroy();
    }
    return;
  }
  const bytes = new Uint8Array(await file.slice(0, 16 * 1024).arrayBuffer());
  if (signal.aborted) return;
  const pre = document.createElement("pre");
  const excerpt = new TextDecoder().decode(bytes, { stream: file.size > bytes.length });
  const binary = /[\u0000-\u0008\u000e-\u001f\ufffd]/.test(excerpt);
  const shown = binary ? Math.min(bytes.length, 512) : bytes.length;
  if (binary) {
    const lines: string[] = [];
    for (let offset = 0; offset < shown; offset += 16) {
      lines.push(Array.from(bytes.subarray(offset, offset + 16), (byte) => byte.toString(16).padStart(2, "0")).join(" "));
    }
    pre.textContent = lines.join("\n");
  } else pre.textContent = excerpt;
  content.append(pre);
  if (file.size > shown) content.append(formatString(text("ShelfExcerpt"), formatBytes(shown)));
}

export function createShelfPreview(panel: HTMLElement, text: (key: string) => string, rename: (item: ShelfFile, name: string) => void) {
  const detail = panel.querySelector<HTMLElement>("[data-shelf-detail]")!;
  const title = detail.querySelector<HTMLElement>("[data-preview-name]")!;
  const content = detail.querySelector<HTMLElement>("[data-file-content]")!;
  const history = detail.querySelector<HTMLElement>("[data-file-history]")!;
  const form = detail.querySelector<HTMLFormElement>("[data-file-rename]")!;
  const name = form.querySelector<HTMLInputElement>("[data-file-name]")!;
  let current: ShelfFile | null = null;
  let controller: AbortController | undefined;
  function close(item?: ShelfFile) {
    if (!current || (item && item !== current)) return false;
    controller?.abort();
    controller = undefined;
    current = null;
    content.replaceChildren();
    history.replaceChildren();
    name.value = title.textContent = "";
    detail.hidden = true;
    return true;
  }
  function metadata(item: ShelfFile) {
    title.textContent = `${item.file.name} · ${formatBytes(item.file.size)}`;
    form.hidden = !item.result;
    name.value = item.file.name;
    name.setCustomValidity("");
    history.replaceChildren();
    for (const line of item.history) {
      const row = document.createElement("li");
      row.textContent = line;
      history.append(row);
    }
  }
  function open(item: ShelfFile) {
    close();
    current = item;
    controller = new AbortController();
    const { signal } = controller;
    detail.hidden = false;
    metadata(item);
    title.focus();
    void renderPreview(item.file, content, signal, text).catch(() => {
      if (!signal.aborted) content.textContent = text("ShelfUnavailable");
    });
  }
  detail.querySelector("[data-preview-close]")!.addEventListener("click", () => {
    const row = current?.row;
    close();
    row?.querySelector<HTMLButtonElement>("[data-file-preview]")?.focus();
  });
  name.addEventListener("input", () => name.setCustomValidity(""));
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!current) return;
    const next = name.value.trim();
    if (/[\\/]/.test(next) || sanitizeEntryPath(next).issue) {
      name.setCustomValidity(text("ShelfInvalidName"));
      name.reportValidity();
      return;
    }
    if (next !== current.file.name) {
      rename(current, next);
      metadata(current);
    }
  });
  return { open, close };
}
