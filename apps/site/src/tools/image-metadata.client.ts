/**
 * Image metadata controller. Choosing a JPEG, PNG or WebP is the operation.
 * The download is the stripped copy and is offered only when bytes changed.
 */
import { startToolOperation } from "@/scripts/analytics/instrumentation";
import { bindDropzone, copyWithFeedback, setDropzoneHasFile, syncEmptyState } from "@/scripts/tool-ui";
import { cleanImageName, detectImageFormat, IMAGE_META_MAX_BYTES, inspectImage, type ImageInspection } from "@/tools/image-metadata";
import { LocalToolError } from "@/tools/local-tool-error";

interface Strings {
  copied: string;
  copyFailed: string;
  unsupported: string;
  tooLarge: string;
  readError: string;
  summary: string;
  summaryNoSize: string;
  noMetadata: string;
  gps: string;
  latitude: string;
  longitude: string;
  xmp: string;
  iptc: string;
  comment: string;
  pngText: string;
  compressed: string;
  time: string;
  jpeg: string;
  png: string;
  webp: string;
  fields: Record<string, string>;
  orientations: Record<string, string>;
}

function readStrings(): Strings | null {
  const el = document.querySelector<HTMLScriptElement>("[data-image-strings]");
  if (!el?.textContent) return null;
  try {
    return JSON.parse(el.textContent) as Strings;
  } catch {
    return null;
  }
}

function row(label: string, value: string): HTMLDivElement {
  const el = document.createElement("div");
  el.className = "ds-result-row ds-result-row-info";
  const key = document.createElement("span");
  key.className = "ds-result-key";
  key.textContent = label;
  const val = document.createElement("span");
  val.className = "ds-result-value";
  val.textContent = value;
  el.append(key, val);
  return el;
}

function init() {
  const root = document.querySelector<HTMLElement>("[data-image-meta]");
  if (!root || root.dataset.initialized) return;
  const strings = readStrings();
  const zone = root.querySelector<HTMLElement>("[data-image-drop]");
  const file = root.querySelector<HTMLInputElement>("[data-image-file]");
  const download = root.querySelector<HTMLButtonElement>("[data-image-download]");
  const error = root.querySelector<HTMLElement>("[data-image-error]");
  const panel = root.querySelector<HTMLElement>("[data-image-panel]");
  const summary = root.querySelector<HTMLElement>("[data-image-summary]");
  const none = root.querySelector<HTMLElement>("[data-image-none]");
  const results = root.querySelector<HTMLElement>("[data-image-results]");
  const copy = root.querySelector<HTMLButtonElement>("[data-image-copy]");
  if (!strings || !zone || !file || !download || !error || !panel || !summary || !none || !results || !copy) return;
  root.dataset.initialized = "1";

  let generation = 0;
  let clipboard = "";
  let stripped: Uint8Array | null = null;
  let downloadName = "";
  let mime = "application/octet-stream";
  const showError = (value: string) => {
    error.textContent = value;
    error.hidden = value.length === 0;
  };
  const paint = (report: ImageInspection, name: string) => {
    const format = report.format === "jpeg" ? strings.jpeg : report.format === "png" ? strings.png : strings.webp;
    summary.textContent = report.width !== null && report.height !== null
      ? strings.summary.replace("{name}", name).replace("{format}", format).replace("{width}", String(report.width)).replace("{height}", String(report.height))
      : strings.summaryNoSize.replace("{name}", name).replace("{format}", format);
    const lines: [string, string][] = [];
    for (const field of report.fields) {
      const label = strings.fields[field.id] || field.id;
      const gloss = field.id === "orientation" ? strings.orientations[field.value] : "";
      const value = gloss ? `${field.value} — ${gloss}` : field.value;
      lines.push([label, value]);
    }
    if (report.gps) {
      lines.push([strings.latitude, report.gps.latitude], [strings.longitude, report.gps.longitude]);
    }
    for (const note of report.notes) {
      if (note.id === "xmp") lines.push([strings.xmp, note.detail]);
      else if (note.id === "iptc") lines.push([strings.iptc, note.detail]);
      else if (note.id === "comment") lines.push([strings.comment, note.detail]);
      else if (note.id === "png-text") lines.push([strings.pngText, note.detail]);
      else if (note.id === "png-compressed") lines.push([strings.pngText, `${note.detail}: ${strings.compressed}`]);
      else if (note.id === "time") lines.push([strings.time, note.detail]);
    }
    results.replaceChildren(...lines.map(([label, value]) => row(label, value)));
    none.hidden = lines.length > 0;
    clipboard = [summary.textContent, ...lines.map(([label, value]) => `${label}: ${value}`)].filter(Boolean).join("\n");
    stripped = report.changed ? report.stripped : null;
    downloadName = cleanImageName(name, report.format);
    mime = report.format === "jpeg" ? "image/jpeg" : report.format === "png" ? "image/png" : "image/webp";
    download.hidden = !report.changed;
    syncEmptyState(panel, false);
  };
  const clearResult = () => {
    clipboard = "";
    stripped = null;
    download.hidden = true;
    summary.textContent = "";
    results.replaceChildren();
    none.hidden = true;
    syncEmptyState(panel, true);
  };

  bindDropzone(zone, file, (files) => {
    const chosen = files[0];
    if (!chosen) return;
    const token = ++generation;
    clearResult();
    showError("");
    if (chosen.size > IMAGE_META_MAX_BYTES) {
      setDropzoneHasFile(zone, false);
      showError(strings.tooLarge);
      return;
    }
    void chosen.arrayBuffer().then((buffer) => {
      if (token !== generation) return;
      const bytes = new Uint8Array(buffer);
      if (!detectImageFormat(bytes)) {
        setDropzoneHasFile(zone, false);
        showError(strings.unsupported);
        return;
      }
      const operation = startToolOperation("image-metadata");
      try {
        const report = inspectImage(bytes);
        paint(report, chosen.name || "image");
        setDropzoneHasFile(zone, true);
        operation.complete();
      } catch (caught) {
        const code = caught instanceof LocalToolError ? caught.code : "unsupported";
        operation.fail(code === "unsupported" ? "unsupported_format" : "invalid_input");
        clearResult();
        setDropzoneHasFile(zone, false);
        showError(code === "too-large" ? strings.tooLarge : strings.unsupported);
      }
    }).catch(() => {
      if (token !== generation) return;
      clearResult();
      setDropzoneHasFile(zone, false);
      showError(strings.readError);
    });
  });

  download.addEventListener("click", () => {
    if (!stripped) return;
    const blob = new Blob([stripped.slice()], { type: mime });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = downloadName;
    anchor.click();
    URL.revokeObjectURL(url);
  });
  copy.addEventListener("click", () => {
    void copyWithFeedback(copy, clipboard, strings.copied, 1500, { failedLabel: strings.copyFailed });
  });
  syncEmptyState(panel, true);
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
else init();
