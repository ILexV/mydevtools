/**
 * PDF Compressor client controller. PDFs picked via file dialog (multiple)
 * or drag-drop (`bindDropzone`) accumulate in a list (legacy parity).
 * Non-PDF files are rejected with a localized message. "Compress PDFs"
 * processes every not-yet-compressed file sequentially via the pdf WASM
 * module (`compressPdf`) at the selected level, with a per-row spinner and a batch progress bar;
 * work runs in the pdf Web Worker, so the page stays responsive; Cancel
 * aborts the current file (terminates the worker) and stops the batch. Each result row shows original →
 * compressed size and a "Saved N%" badge — shown even when negative (legacy
 * parity) — and downloads as `compressed_<original name>` (legacy parity).
 * A corrupted or password-protected PDF gets an error badge and a localized
 * message naming the file; the rest of the batch still runs. A headline
 * above the list sums the batch: total "−N%" with original → compressed sizes.
 */
import { readBlobBytes } from "@/scripts/blob-chunks";
import { attachResultOpenWith } from "@/scripts/result-open-with";
import { oversizedFileMessage } from "@/scripts/whole-file-message";
import { compressPdf, pdfModuleReady } from "@/scripts/wasm/pdf-client";
import { startToolOperation, type ToolOperation } from "@/scripts/analytics/instrumentation";
import { localizeResourceError, WasmError } from "@/scripts/wasm/worker-protocol";
import { rememberZoneFiles } from "@/scripts/page-files";
import { bindDropzone, engineLost, revealOutput, separateWasmLoad, setFileProgressVisible } from "@/scripts/tool-ui";
import { formatBytes } from "@/lib/format";
import { paintByteJob } from "@/tools/byte-job-progress";
import { classifyPdfError, compressedFileName, isPdfFile, parseCompressLevel, savingsPercent, type PdfCompressLevel } from "@/tools/pdf-files";
import { PDF_WHOLE_FILE_MAX_BYTES } from "@/tools/whole-file-limits";
import { appendMeta, badge, buildFileRow, downloadLink, iconButton, PDF_ICONS, spinner } from "@/tools/pdf-file-ui";

interface Strings {
  tableOriginalSize: string;
  tableCompressedSize: string;
  statusReady: string;
  savedPercent: string;
  compress: string;
  processing: string;
  download: string;
  removeFile: string;
  errorNotPdf: string;
  errorInvalidPdf: string;
  errorEncrypted: string;
  error: string;
  preparing: string;
  processingFailed: string;
  jobProgress: string;
  memoryExhausted: string;
  storageQuota: string;
  resourceExhausted: string;
  invalidFormat: string;
  corruptInput: string;
}

interface FileItem {
  file: File;
  compressedSize: number | null;
  url: string | null;
  /** Compressed PDF. The Open with menu reads it when opened. */
  blob: Blob | null;
  processing: boolean;
  error: string | null;
}

/** Last chosen compression level. The PDF itself is never stored. */
const LEVEL_STORAGE_KEY = "mdt.pdf-compressor.v1";

function readStoredLevel(): PdfCompressLevel {
  try {
    const raw = localStorage.getItem(LEVEL_STORAGE_KEY);
    if (!raw) return "balanced";
    const parsed = JSON.parse(raw) as { level?: unknown };
    return parseCompressLevel(parsed?.level);
  } catch {
    return "balanced";
  }
}

function writeStoredLevel(level: PdfCompressLevel): void {
  try {
    localStorage.setItem(LEVEL_STORAGE_KEY, JSON.stringify({ v: 1, level }));
  } catch {
    /* The level still applies for this visit when storage is blocked. */
  }
}

function readStrings(): Strings | null {
  const el = document.querySelector<HTMLScriptElement>("[data-pdfc-strings]");
  if (!el) return null;
  try {
    return JSON.parse(el.textContent || "{}") as Strings;
  } catch {
    return null;
  }
}

function init() {
  const root = document.querySelector<HTMLElement>("[data-pdfc-tool]");
  if (!root || root.dataset.initialized) return;
  const raw = readStrings();
  if (!raw) return;
  const strings: Strings = raw;

  const zone = root.querySelector<HTMLElement>("[data-pdfc-dropzone]");
  const input = root.querySelector<HTMLInputElement>("[data-pdfc-file]");
  const listEl = root.querySelector<HTMLElement>("[data-pdfc-list]");
  const itemsEl = root.querySelector<HTMLUListElement>("[data-pdfc-items]");
  const compressEl = root.querySelector<HTMLButtonElement>("[data-pdfc-compress]");
  const compressLabel = root.querySelector<HTMLElement>("[data-pdfc-compress-label]");
  const progress = root.querySelector<HTMLElement>("[data-pdfc-progress]");
  const progressBar = root.querySelector<HTMLElement>("[data-pdfc-progress-bar]");
  const progressFill = root.querySelector<HTMLElement>("[data-pdfc-progress-fill]");
  const progressLabel = root.querySelector<HTMLElement>("[data-pdfc-progress-label]");
  const cancelBtn = root.querySelector<HTMLButtonElement>("[data-pdfc-cancel]");
  const errorBox = root.querySelector<HTMLElement>("[data-pdfc-error]");
  const levelEl = root.querySelector<HTMLSelectElement>("[data-pdfc-level]");
  const summaryEl = root.querySelector<HTMLElement>("[data-pdfc-summary]");
  const totalEl = root.querySelector<HTMLElement>("[data-pdfc-total]");
  const totalBeforeEl = root.querySelector<HTMLElement>("[data-pdfc-total-before]");
  const totalAfterEl = root.querySelector<HTMLElement>("[data-pdfc-total-after]");
  if (!zone || !input || !listEl || !itemsEl || !compressEl) return;
  const compress: HTMLButtonElement = compressEl;
  root.dataset.initialized = "true";

  const files: FileItem[] = [];
  let compressing = false;
  let level: PdfCompressLevel = levelEl ? parseCompressLevel(levelEl.value) : "balanced";
  if (levelEl) {
    level = readStoredLevel();
    levelEl.value = level;
  }
  let job: AbortController | null = null;
  let activeOperation: ToolOperation | null = null;

  function showError(msg: string) {
    if (!errorBox) return;
    errorBox.textContent = msg;
    errorBox.hidden = false;
  }
  function clearError() {
    if (errorBox) errorBox.hidden = true;
  }

  function errorMessage(e: unknown, name: string): string {
    if (e instanceof WasmError && (e.code === "worker-failed" || e.code === "init-failed")) {
      return `${name}: ${strings.processingFailed}`;
    }
    const message = e instanceof Error ? e.message : "";
    const { kind } = classifyPdfError(message);
    if (kind === "encrypted") return strings.errorEncrypted.replace("{name}", name);
    if (kind === "invalid") return strings.errorInvalidPdf.replace("{name}", name);
    const resourceError = localizeResourceError(e, strings);
    return `${name}: ${resourceError ?? (message || strings.error)}`;
  }

  function setBusy(on: boolean) {
    compressing = on;
    compress.disabled = on;
    compress.setAttribute("aria-busy", String(on));
    if (compressLabel) compressLabel.textContent = on ? strings.processing : strings.compress;
    zone!.setAttribute("aria-disabled", String(on));
    input!.disabled = on;
    if (levelEl) levelEl.disabled = on;
    if (on) setFileProgressVisible(progress, true);
    else if (progress) progress.hidden = true;
    if (cancelBtn) cancelBtn.disabled = false;
  }

  /** Batch headline over all compressed rows; hidden until one is done. */
  function renderSummary() {
    if (!summaryEl || !totalEl) return;
    const doneItems = files.filter((f) => f.compressedSize !== null);
    summaryEl.hidden = doneItems.length === 0;
    if (doneItems.length === 0) return;
    const before = doneItems.reduce((sum, f) => sum + f.file.size, 0);
    const after = doneItems.reduce((sum, f) => sum + (f.compressedSize ?? 0), 0);
    const pct = savingsPercent(before, after);
    totalEl.textContent = pct > 0 ? `−${pct}%` : pct < 0 ? `+${-pct}%` : "0%";
    totalEl.classList.toggle("is-smaller", pct > 0);
    if (totalBeforeEl) totalBeforeEl.textContent = formatBytes(before, 2);
    if (totalAfterEl) totalAfterEl.textContent = formatBytes(after, 2);
  }

  function render() {
    renderSummary();
    itemsEl!.replaceChildren();
    listEl!.hidden = files.length === 0;

    files.forEach((item, index) => {
      const { li, meta, actions } = buildFileRow(item.file.name, index);
      appendMeta(meta, formatBytes(item.file.size, 2), strings.tableOriginalSize);

      if (item.compressedSize !== null) {
        appendMeta(meta, formatBytes(item.compressedSize, 2), strings.tableCompressedSize);
        // Legacy parity: rounded savings %, shown even when negative.
        const pct = savingsPercent(item.file.size, item.compressedSize);
        actions.append(badge(strings.savedPercent.replace("{pct}", String(pct)), pct > 0 ? "success" : "warning"));
      }
      if (item.url) {
        actions.append(downloadLink(item.url, compressedFileName(item.file.name), `${strings.download}: ${item.file.name}`));
        if (item.blob) {
          const blob = item.blob;
          attachResultOpenWith(actions, compressedFileName(item.file.name), "application/pdf", () => blob);
        }
      } else if (item.processing) {
        actions.append(spinner(strings.processing));
      } else if (item.error) {
        actions.append(badge(strings.error, "danger", item.error));
      } else {
        actions.append(badge(strings.statusReady));
      }

      const remove = iconButton(PDF_ICONS.close, `${strings.removeFile}: ${item.file.name}`);
      remove.disabled = compressing;
      remove.addEventListener("click", () => {
        if (compressing) return;
        if (item.url) URL.revokeObjectURL(item.url);
        files.splice(files.indexOf(item), 1);
        render();
        // Keep keyboard focus in the list (or on the picker when it empties).
        const next = itemsEl!.querySelectorAll<HTMLButtonElement>(".ds-file-item-actions button")[Math.min(index, files.length - 1)];
        (next ?? zone!.querySelector<HTMLElement>("input"))?.focus();
      });
      actions.append(remove);
      itemsEl!.append(li);
    });
    compress.disabled = compressing || !files.some((f) => f.compressedSize === null);
    rememberZoneFiles(zone!, files.map((item) => item.file));
  }

  function addFiles(incoming: File[]) {
    clearError();
    if (compressing) {
      rememberZoneFiles(zone!, files.map((item) => item.file));
      return;
    }
    const pdfs = incoming.filter(isPdfFile);
    const notes: string[] = [];
    if (pdfs.length < incoming.length) notes.push(strings.errorNotPdf);
    let oversized = "";
    const accepted = pdfs.filter((file) => {
      // lopdf holds the whole PDF. A file past the cap is not added, and earlier rows stay.
      const tooBig = oversizedFileMessage(file.size, PDF_WHOLE_FILE_MAX_BYTES);
      if (!tooBig) return true;
      oversized = tooBig;
      return false;
    });
    if (oversized) notes.push(oversized);
    if (notes.length) showError(notes.join("\n"));
    if (accepted.length === 0) {
      rememberZoneFiles(zone!, files.map((item) => item.file));
      return;
    }
    for (const file of accepted) {
      files.push({ file, compressedSize: null, url: null, blob: null, processing: false, error: null });
    }
    render();
  }

  async function handleCompress() {
    if (compressing) return;
    const queue = files.filter((f) => f.compressedSize === null); // Legacy: skip already compressed.
    if (queue.length === 0) return;
    const huge = queue.find((item) => oversizedFileMessage(item.file.size, PDF_WHOLE_FILE_MAX_BYTES));
    if (huge) {
      showError(oversizedFileMessage(huge.file.size, PDF_WHOLE_FILE_MAX_BYTES) ?? "");
      return;
    }

    const operation = startToolOperation("pdf-compressor");
    clearError();
    const ctrl = new AbortController();
    job = ctrl;
    activeOperation = operation;
    setBusy(true);
    const errors: string[] = [];
    const started = performance.now();
    const totalBytes = queue.reduce((sum, item) => sum + item.file.size, 0);
    let shownBytes = 0;
    let opaque = false;
    const paint = () => paintByteJob(
      progressBar, progressFill, progressLabel, strings.jobProgress, strings.processing,
      shownBytes, totalBytes, performance.now() - started, opaque,
    );
    paint();
    const timer = setInterval(paint, 250);

    try {
    for (const item of queue) {
      if (ctrl.signal.aborted) break;
      if (!files.includes(item)) continue;
      item.processing = true;
      item.error = null;
      render();
      opaque = false;
      const base = shownBytes;
      try {
        const tooBig = oversizedFileMessage(item.file.size, PDF_WHOLE_FILE_MAX_BYTES);
        if (tooBig) throw new Error(tooBig);
        const bytes = await readBlobBytes(item.file, {
          signal: ctrl.signal,
          onProgress: (loaded) => {
            shownBytes = base + loaded;
            paint();
          },
        });
        shownBytes = base + item.file.size;
        opaque = true;
        const split = separateWasmLoad("pdf", {
          host: compress.closest<HTMLElement>(".ds-action-row"),
          label: strings.preparing,
          alreadyReady: pdfModuleReady(),
          showFileWork(visible) {
            setFileProgressVisible(progress, visible);
            if (visible) paint();
          },
        });
        try {
          const compressed = await compressPdf(bytes, ctrl.signal, split.onModuleReady, level);
          item.compressedSize = compressed.length;
          const blob = new Blob([compressed.slice()], { type: "application/pdf" });
          item.blob = blob;
          item.url = URL.createObjectURL(blob);
        } catch (e) {
          if (engineLost(e)) split.drop();
          throw e;
        } finally {
          split.finish();
        }
      } catch (e) {
        if (ctrl.signal.aborted || (e instanceof WasmError && e.code === "aborted") || (e instanceof DOMException && e.name === "AbortError")) {
          // Cancelled mid-file: the row goes back to "ready".
          item.processing = false;
          break;
        }
        item.error = errorMessage(e, item.file.name);
        errors.push(item.error);
        shownBytes = base + item.file.size;
      }
      item.processing = false;
      opaque = false;
    }
    } finally {
      clearInterval(timer);
    }

    job = null;
    setBusy(false);
    render();
    if (errors.length > 0) showError(errors.join("\n"));
    if (summaryEl && !summaryEl.hidden) revealOutput(summaryEl);
    if (!ctrl.signal.aborted) {
      if (errors.length > 0) operation.fail("processing_error");
      else operation.complete();
    }
    if (activeOperation === operation) activeOperation = null;
  }

  function invalidateResults() {
    for (const item of files) {
      if (item.url) URL.revokeObjectURL(item.url);
      item.url = null;
      item.blob = null;
      item.compressedSize = null;
      item.error = null;
      item.processing = false;
    }
    clearError();
    render();
  }

  bindDropzone(zone, input, addFiles);
  if (levelEl) {
    levelEl.addEventListener("change", (event) => {
      const next = parseCompressLevel(levelEl.value);
      levelEl.value = next;
      if (compressing || next === level) return;
      level = next;
      if (event.isTrusted) writeStoredLevel(next);
      // Rows that already have a size are skipped, so drop them before the next run.
      invalidateResults();
    });
  }
  compress.addEventListener("click", () => void handleCompress());
  cancelBtn?.addEventListener("click", () => {
    cancelBtn.disabled = true;
    activeOperation?.cancel();
    job?.abort();
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init, { once: true });
} else {
  init();
}
