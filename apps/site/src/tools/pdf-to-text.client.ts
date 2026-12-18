/**
 * PDF to Text client controller. PDFs picked via file dialog or drag-drop
 * (`bindDropzone`) are appended to a batch list (legacy parity: multi-file;
 * non-PDF entries are rejected with a localized message). "Extract Text"
 * runs every pending file through the pdf WASM module (`extractText`) with a
 * per-row spinner and a batch progress bar. Extraction runs in the pdf Web
 * Worker (page stays responsive); Cancel aborts the current file
 * (terminates the worker) and stops the batch. Each finished row
 * gets a download link for `<name>.txt` (legacy filename pattern). A
 * corrupted or password-protected PDF gets an error badge and a localized
 * message naming the file; the rest of the batch still runs. Already
 * extracted files are skipped on re-extract (legacy parity); object URLs are
 * revoked on remove. After a run the result panel shows the batch summary
 * (files · pages · characters), a preview of one file's text (first ~2,000
 * characters, picker when several), Copy / Download TXT, is revealed on
 * mobile (`revealOutput`) and the summary is announced politely.
 */
import { readBlobBytes } from "@/scripts/blob-chunks";
import { attachResultOpenWith } from "@/scripts/result-open-with";
import { oversizedFileMessage } from "@/scripts/whole-file-message";
import { extractText, pdfModuleReady } from "@/scripts/wasm/pdf-client";
import { startToolOperation, type ToolOperation } from "@/scripts/analytics/instrumentation";
import { localizeResourceError, WasmError } from "@/scripts/wasm/worker-protocol";
import { rememberZoneFiles } from "@/scripts/page-files";
import { announce, bindDropzone, copyWithFeedback, engineLost, revealOutput, separateWasmLoad, setFileProgressVisible } from "@/scripts/tool-ui";
import { formatBytes, formatPlural, formatString } from "@/lib/format";
import { paintByteJob } from "@/tools/byte-job-progress";
import { classifyPdfError, countExtractedPages, isPdfFile, previewText, textFileName } from "@/tools/pdf-files";
import { PDF_WHOLE_FILE_MAX_BYTES } from "@/tools/whole-file-limits";
import { appendMeta, badge, buildFileRow, downloadLink, iconButton, PDF_ICONS, spinner } from "@/tools/pdf-file-ui";

interface Strings {
  colSize: string;
  ready: string;
  extract: string;
  processing: string;
  downloadTxt: string;
  removeFile: string;
  errorNotPdf: string;
  errorInvalidPdf: string;
  errorEncrypted: string;
  errorExtraction: string;
  error: string;
  /** `Common_Preparing` — first-run WASM load feedback. */
  preparing?: string;
  processingFailed: string;
  jobProgress: string;
  memoryExhausted: string;
  storageQuota: string;
  resourceExhausted: string;
  invalidFormat: string;
  corruptInput: string;
  lang: string;
  previewTruncated: string;
  previewEmpty: string;
  summaryFiles: string;
  summaryPages: string;
  summaryChars: string;
  resultAnnounce: string;
  copied: string;
  /** Plural variants (`summaryFiles_one`, `summaryChars_few`, …). */
  [key: string]: string | undefined;
}

interface PdfItem {
  file: File;
  url: string | null;
  /** Extracted text (kept for the preview / Copy); null until extracted. */
  text: string | null;
  processing: boolean;
  error: string | null;
}

function readStrings(): Strings | null {
  const el = document.querySelector<HTMLScriptElement>("[data-pdft-strings]");
  if (!el) return null;
  try {
    return JSON.parse(el.textContent || "{}") as Strings;
  } catch {
    return null;
  }
}

function init() {
  const root = document.querySelector<HTMLElement>("[data-pdft-tool]");
  if (!root || root.dataset.initialized) return;
  const raw = readStrings();
  if (!raw) return;
  const strings: Strings = raw;

  const zone = root.querySelector<HTMLElement>("[data-pdft-dropzone]");
  const input = root.querySelector<HTMLInputElement>("[data-pdft-file]");
  const listEl = root.querySelector<HTMLElement>("[data-pdft-list]");
  const itemsEl = root.querySelector<HTMLUListElement>("[data-pdft-items]");
  const extractEl = root.querySelector<HTMLButtonElement>("[data-pdft-extract]");
  const extractLabel = root.querySelector<HTMLElement>("[data-pdft-extract-label]");
  const progress = root.querySelector<HTMLElement>("[data-pdft-progress]");
  const progressBar = root.querySelector<HTMLElement>("[data-pdft-progress-bar]");
  const progressFill = root.querySelector<HTMLElement>("[data-pdft-progress-fill]");
  const progressLabel = root.querySelector<HTMLElement>("[data-pdft-progress-label]");
  const cancelBtn = root.querySelector<HTMLButtonElement>("[data-pdft-cancel]");
  const errorBox = root.querySelector<HTMLElement>("[data-pdft-error]");
  const resultEl = root.querySelector<HTMLElement>("[data-pdft-result]");
  const summaryEl = root.querySelector<HTMLElement>("[data-pdft-summary]");
  const summaryFilesEl = root.querySelector<HTMLElement>("[data-pdft-summary-files]");
  const pickEl = root.querySelector<HTMLElement>("[data-pdft-preview-pick]");
  const pickSelect = root.querySelector<HTMLSelectElement>("[data-pdft-preview-file]");
  const previewEl = root.querySelector<HTMLTextAreaElement>("[data-pdft-preview]");
  const previewNote = root.querySelector<HTMLElement>("[data-pdft-preview-note]");
  const copyBtn = root.querySelector<HTMLButtonElement>("[data-pdft-copy]");
  const downloadBtn = root.querySelector<HTMLButtonElement>("[data-pdft-download]");
  if (!zone || !input || !listEl || !itemsEl || !extractEl) return;
  const extract: HTMLButtonElement = extractEl;
  root.dataset.initialized = "true";

  const files: PdfItem[] = [];
  let extracting = false;
  let job: AbortController | null = null;
  let activeOperation: ToolOperation | null = null;
  /** File shown in the result preview (Copy / Download act on it). */
  let previewItem: PdfItem | null = null;
  const num = (n: number) => n.toLocaleString(strings.lang);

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
    return `${name}: ${resourceError ?? strings.errorExtraction}${resourceError || !message ? "" : ` (${message})`}`;
  }

  function setBusy(on: boolean) {
    extracting = on;
    extract.disabled = on;
    extract.setAttribute("aria-busy", String(on));
    if (extractLabel) extractLabel.textContent = on ? strings.processing : strings.extract;
    zone!.setAttribute("aria-disabled", String(on));
    input!.disabled = on;
    if (on) setFileProgressVisible(progress, true);
    else if (progress) progress.hidden = true;
    if (cancelBtn) cancelBtn.disabled = false;
  }

  function render() {
    itemsEl!.replaceChildren();
    listEl!.hidden = files.length === 0;

    files.forEach((item, index) => {
      const { li, meta, actions } = buildFileRow(item.file.name, index);
      appendMeta(meta, formatBytes(item.file.size, 2), strings.colSize);

      if (item.url) {
        const name = textFileName(item.file.name);
        actions.append(downloadLink(item.url, name, `${strings.downloadTxt}: ${item.file.name}`));
        if (item.text !== null) {
          const text = item.text;
          attachResultOpenWith(actions, name, "text/plain", () => new Blob([text], { type: "text/plain;charset=utf-8" }));
        }
      } else if (item.processing) {
        actions.append(spinner(strings.processing));
      } else if (item.error) {
        actions.append(badge(strings.error, "danger", item.error));
      } else {
        actions.append(badge(strings.ready));
      }

      const remove = iconButton(PDF_ICONS.close, `${strings.removeFile}: ${item.file.name}`);
      remove.disabled = extracting;
      remove.addEventListener("click", () => {
        if (extracting) return;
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
    extract.disabled = extracting || !files.some((f) => !f.url);
    renderResult();
    rememberZoneFiles(zone!, files.map((item) => item.file));
  }

  /** Extracted files of the list (result panel input), in list order. */
  function extracted(): PdfItem[] {
    return files.filter((f) => f.text !== null);
  }

  /** Batch summary parts: "2 files", "3 pages · 1,204 characters". */
  function summaryParts(done: PdfItem[]) {
    const pages = done.reduce((n, f) => n + countExtractedPages(f.text ?? ""), 0);
    const chars = done.reduce((n, f) => n + (f.text ?? "").length, 0);
    return {
      files: formatPlural(strings, "summaryFiles", done.length, strings.lang, num(done.length)),
      pages: formatPlural(strings, "summaryPages", pages, strings.lang, num(pages)),
      chars: formatPlural(strings, "summaryChars", chars, strings.lang, num(chars)),
    };
  }

  /** Result panel: summary, preview picker (2+ files) and the previewed text. */
  function renderResult() {
    if (!resultEl) return;
    const done = extracted();
    resultEl.hidden = done.length === 0;
    if (done.length === 0) {
      previewItem = null;
      return;
    }
    if (!previewItem || !done.includes(previewItem)) previewItem = done[0] ?? null;
    const parts = summaryParts(done);
    if (summaryFilesEl) summaryFilesEl.textContent = parts.files;
    if (summaryEl) summaryEl.textContent = `${parts.pages} · ${parts.chars}`;
    if (pickEl && pickSelect) {
      pickEl.hidden = done.length < 2;
      pickSelect.replaceChildren(
        ...done.map((f, i) => {
          const opt = document.createElement("option");
          opt.value = String(i);
          opt.textContent = f.file.name;
          opt.selected = f === previewItem;
          return opt;
        }),
      );
    }
    renderPreview();
  }

  function renderPreview() {
    const text = previewItem?.text ?? "";
    const { text: shown, truncated } = previewText(text);
    if (previewEl) {
      previewEl.value = shown;
      // Fit short texts (no tall empty box), cap long ones; the user can resize.
      previewEl.rows = Math.min(14, Math.max(4, shown.split("\n").length + 1));
    }
    if (previewNote) {
      const note = text.trim() === ""
        ? strings.previewEmpty
        : truncated ? formatString(strings.previewTruncated, num(shown.length), num(text.length)) : "";
      previewNote.textContent = note;
      previewNote.hidden = note === "";
    }
    if (copyBtn) copyBtn.disabled = text === "";
    const host = downloadBtn?.parentElement;
    if (host && previewItem?.text != null) {
      const body = previewItem.text;
      const name = textFileName(previewItem.file.name);
      attachResultOpenWith(host, name, "text/plain", () => new Blob([body], { type: "text/plain;charset=utf-8" }));
    }
  }

  function addFiles(incoming: File[]) {
    clearError();
    if (extracting) {
      rememberZoneFiles(zone!, files.map((item) => item.file));
      return;
    }
    // Legacy parity: non-PDF entries are rejected (type or extension).
    const pdfs = incoming.filter(isPdfFile);
    const notes: string[] = [];
    if (pdfs.length < incoming.length) notes.push(strings.errorNotPdf);
    let oversized = "";
    const valid = pdfs.filter((file) => {
      // lopdf holds the whole PDF. A file past the cap is not added, and earlier rows stay.
      const tooBig = oversizedFileMessage(file.size, PDF_WHOLE_FILE_MAX_BYTES);
      if (!tooBig) return true;
      oversized = tooBig;
      return false;
    });
    if (oversized) notes.push(oversized);
    if (notes.length) showError(notes.join("\n"));
    if (valid.length === 0) {
      rememberZoneFiles(zone!, files.map((item) => item.file));
      return;
    }
    for (const file of valid) files.push({ file, url: null, text: null, processing: false, error: null });
    render();
  }

  async function handleExtract() {
    if (extracting) return;
    const queue = files.filter((f) => !f.url); // Legacy parity: skip already extracted.
    if (queue.length === 0) return;
    const huge = queue.find((item) => oversizedFileMessage(item.file.size, PDF_WHOLE_FILE_MAX_BYTES));
    if (huge) {
      showError(oversizedFileMessage(huge.file.size, PDF_WHOLE_FILE_MAX_BYTES) ?? "");
      return;
    }
    const operation = startToolOperation("pdf-to-text");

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
          host: extract.closest<HTMLElement>(".ds-action-row"),
          label: strings.preparing,
          alreadyReady: pdfModuleReady(),
          showFileWork(visible) {
            setFileProgressVisible(progress, visible);
            if (visible) paint();
          },
        });
        let text: string;
        try {
          text = await extractText(bytes, ctrl.signal, split.onModuleReady);
        } catch (e) {
          if (engineLost(e)) split.drop();
          throw e;
        } finally {
          split.finish();
        }
        item.url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
        item.text = text;
        previewItem = item; // Preview the newest result.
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
    const finished = extracted();
    if (finished.length > 0 && resultEl && !resultEl.hidden) {
      const parts = summaryParts(finished);
      announce(formatString(strings.resultAnnounce, `${parts.files}, ${parts.pages}, ${parts.chars}`));
      revealOutput(resultEl);
    }
    if (!ctrl.signal.aborted) {
      if (errors.length > 0) operation.fail("processing_error");
      else operation.complete();
    }
    if (activeOperation === operation) activeOperation = null;
  }

  // A pipeline needs the complete extraction, not the shortened preview.
  previewEl?.addEventListener("mdt:transfer-read", (event) => {
    const detail = (event as CustomEvent<{ length?: number; value?: string; includeValue?: boolean }>).detail;
    const text = previewItem?.text ?? "";
    detail.length = text.length;
    if (detail.includeValue) detail.value = text;
  });
  bindDropzone(zone, input, addFiles);
  pickSelect?.addEventListener("change", () => {
    previewItem = extracted()[Number(pickSelect.value)] ?? previewItem;
    renderPreview();
  });
  copyBtn?.addEventListener("click", () => {
    if (previewItem?.text) void copyWithFeedback(copyBtn, previewItem.text, strings.copied);
  });
  downloadBtn?.addEventListener("click", () => {
    if (!previewItem?.url) return;
    const a = document.createElement("a");
    a.href = previewItem.url;
    a.download = textFileName(previewItem.file.name);
    document.body.append(a);
    a.click();
    a.remove();
  });
  extract.addEventListener("click", () => void handleExtract());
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
