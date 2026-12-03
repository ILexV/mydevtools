/**
 * Image Compressor client controller. Image picked via the drop zone
 * (`bindDropzone`: drag-drop, zone click, keyboard-reachable file button);
 * compressed by the image-tools WASM worker (`compressImage`, cancellable via
 * AbortController). Quality slider (1-100, default 80) is passed through
 * as-is (legacy parity); for WebP output the browser's lossy encoder applies
 * it, and when the browser can't encode WebP the worker falls back to
 * lossless WASM WebP and a note says quality wasn't applied. Output format "original" maps from the source MIME
 * type (jpeg → jpeg, png → png, anything else → webp — legacy parity).
 * Result leads with the size change as a headline ("−N %", "+N %" when the
 * output grew) over original → compressed sizes,
 * and downloaded as `<name>_min.<ext>` (jpeg → jpg — legacy parity).
 * A before/after ImageCompare slider (`bindImageCompare`) shows source vs.
 * result; it is reset (and old object URLs revoked) on new file/result/clear.
 * A file that can't be decoded gets a localized "not a supported image or
 * damaged" error (no raw decoder text) and its thumbnail falls back to the
 * generic image icon instead of the browser's broken-image glyph.
 */
import { compressImage, imageModuleReady } from "@/scripts/wasm/image-tools-client";
import { startToolOperation, type ToolOperation } from "@/scripts/analytics/instrumentation";
import { localizeResourceError, WasmError } from "@/scripts/wasm/worker-protocol";
import { bindDropzone, engineLost, revealOutput, separateWasmLoad, setDropzoneHasFile, setFileProgressVisible } from "@/scripts/tool-ui";
import { formatBytes } from "@/lib/format";
import { readBlobBytes } from "@/scripts/blob-chunks";
import { attachResultOpenWith } from "@/scripts/result-open-with";
import { oversizedFileMessage } from "@/scripts/whole-file-message";
import { startWallClockJob } from "@/lib/job-status";
import { bindImageCompare } from "@/scripts/image-compare";
import {
  compressedName,
  formatSizeChange,
  isDecodableImage,
  isImageDecodeError,
  isImageFile,
  mimeFor,
  resolveCompressFormat,
  savingsPercent,
} from "@/tools/image-tools";
import { IMAGE_WHOLE_FILE_MAX_BYTES } from "@/tools/whole-file-limits";
import { showImageError } from "@/tools/image-error-ui";

interface Strings {
  compress: string;
  compressing: string;
  done: string;
  errorNotImage: string;
  errorUnsupported: string;
  errorCompression: string;
  errorDamaged: string;
  webpLosslessNote: string;
  jobProgress: string;
  memoryExhausted: string;
  storageQuota: string;
  resourceExhausted: string;
  invalidFormat: string;
  corruptInput: string;
  preparing: string;
}

function readStrings(): Strings | null {
  const el = document.querySelector<HTMLScriptElement>("[data-imgc-strings]");
  if (!el) return null;
  try {
    return JSON.parse(el.textContent || "{}") as Strings;
  } catch {
    return null;
  }
}

function init() {
  const root = document.querySelector<HTMLElement>("[data-imgc-tool]");
  if (!root || root.dataset.initialized) return;
  const strings = readStrings();
  if (!strings) return;
  const q = <T extends Element>(sel: string) => root.querySelector<T>(sel);

  const zone = q<HTMLElement>("[data-imgc-dropzone]");
  const input = q<HTMLInputElement>("[data-imgc-file]");
  const selectedEl = q<HTMLElement>("[data-imgc-selected]");
  const preview = q<HTMLImageElement>("[data-imgc-preview]");
  const thumbIcon = q<HTMLElement>("[data-imgc-thumb-icon]");
  const nameEl = q<HTMLElement>("[data-imgc-filename]");
  const sizeEl = q<HTMLElement>("[data-imgc-filesize]");
  const clearBtn = q<HTMLButtonElement>("[data-imgc-clear]");
  const qualityRange = q<HTMLInputElement>("[data-imgc-quality]");
  const qualityValue = q<HTMLElement>("[data-imgc-quality-value]");
  const formatSel = q<HTMLSelectElement>("[data-imgc-format]");
  const compressBtn = q<HTMLButtonElement>("[data-imgc-compress]");
  const compressLabel = q<HTMLElement>("[data-imgc-compress-label]");
  const progressEl = q<HTMLElement>("[data-imgc-progress]");
  const cancelBtn = q<HTMLButtonElement>("[data-imgc-cancel]");
  const errorBox = q<HTMLElement>("[data-imgc-error]");
  const resultEl = q<HTMLElement>("[data-imgc-result]");
  const badgeEl = q<HTMLElement>("[data-imgc-badge]");
  const compareEl = q<HTMLElement>("[data-imgc-compare]");
  const originalSizeEl = q<HTMLElement>("[data-imgc-original-size]");
  const compressedSizeEl = q<HTMLElement>("[data-imgc-compressed-size]");
  const downloadBtn = q<HTMLButtonElement>("[data-imgc-download]");
  const webpNote = q<HTMLElement>("[data-imgc-webp-note]");
  if (
    !zone || !input || !selectedEl || !preview || !qualityRange || !formatSel ||
    !compressBtn || !progressEl || !errorBox || !resultEl || !compareEl || !downloadBtn
  ) return;
  root.dataset.initialized = "true";
  // Headline already shows both sizes and the change: comparison adds dimensions.
  const compare = bindImageCompare(compareEl, { originalDims: true, resultDims: true });

  let currentFile: File | null = null;
  let previewUrl: string | null = null;
  let resultUrl: string | null = null;
  let resultName: string | null = null;
  let job: AbortController | null = null;
  let activeOperation: ToolOperation | null = null;
  let stopClock: (() => void) | null = null;

  function showError(msg: string, detail?: string) {
    showImageError(errorBox!, msg, detail);
  }
  /** Thumbnail ↔ generic icon (undecodable file or no file). */
  function showThumb(on: boolean) {
    preview!.hidden = !on;
    if (thumbIcon) thumbIcon.hidden = on;
  }
  function clearError() {
    errorBox!.hidden = true;
    errorBox!.textContent = "";
  }

  function hideResult() {
    resultEl!.hidden = true;
    if (webpNote) webpNote.hidden = true;
    compare.reset();
    if (resultUrl) URL.revokeObjectURL(resultUrl);
    resultUrl = null;
    resultName = null;
  }

  function setBusy(busy: boolean) {
    compressBtn!.disabled = busy || !currentFile;
    compressBtn!.setAttribute("aria-busy", String(busy));
    if (compressLabel) compressLabel.textContent = busy ? strings!.compressing : strings!.compress;
    if (!busy) progressEl!.hidden = true;
    zone!.setAttribute("aria-disabled", String(busy));
    input!.disabled = busy;
    if (clearBtn) clearBtn.disabled = busy;
    if (!busy) {
      stopClock?.();
      stopClock = null;
    }
  }

  /** File byte line. Hidden while the image module is still compiling. */
  function showFileLine() {
    setFileProgressVisible(progressEl, true);
    if (stopClock || !currentFile || !strings) return;
    const label = progressEl!.querySelector<HTMLElement>(".ds-progress-label");
    if (!label) return;
    stopClock = startWallClockJob(strings.jobProgress, strings.compressing, currentFile.size, (text) => {
      label.textContent = text;
    });
  }

  function clearSelection() {
    job?.abort();
    currentFile = null;
    input!.value = "";
    selectedEl!.hidden = true;
    setDropzoneHasFile(zone!, false);
    if (nameEl) nameEl.textContent = "";
    if (sizeEl) sizeEl.textContent = "";
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = null;
    preview!.removeAttribute("src");
    showThumb(true);
    compressBtn!.disabled = true;
  }

  function handleFiles(files: File[]) {
    const file = files[0];
    if (!file || job) return;
    clearError();
    hideResult();
    if (!isDecodableImage(file)) {
      clearSelection();
      showError(isImageFile(file) ? strings!.errorUnsupported : strings!.errorNotImage);
      return;
    }
    const tooBig = oversizedFileMessage(file.size, IMAGE_WHOLE_FILE_MAX_BYTES);
    if (tooBig) {
      clearSelection();
      showError(tooBig);
      return;
    }
    currentFile = file;
    selectedEl!.hidden = false;
    setDropzoneHasFile(zone!, true);
    if (nameEl) {
      nameEl.textContent = file.name;
      nameEl.title = file.name;
    }
    if (sizeEl) sizeEl.textContent = formatBytes(file.size, 2);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = URL.createObjectURL(file);
    showThumb(true);
    preview!.src = previewUrl;
    compressBtn!.disabled = false;
  }

  async function handleCompress() {
    if (!currentFile || job) return;
    const file = currentFile;
    const tooBig = oversizedFileMessage(file.size, IMAGE_WHOLE_FILE_MAX_BYTES);
    if (tooBig) {
      showError(tooBig);
      return;
    }
    const quality = Number.parseInt(qualityRange!.value || "80", 10);
    const targetFormat = resolveCompressFormat(formatSel!.value, file.type);

    clearError();
    hideResult();
    const operation = startToolOperation("image-compressor");
    const ctrl = new AbortController();
    job = ctrl;
    activeOperation = operation;
    setBusy(true);
    // Preparing covers the image-tools download. The byte line starts after module-ready.
    const split = separateWasmLoad("image_tools", {
      host: compressBtn!.closest<HTMLElement>(".ds-action-row"),
      label: strings!.preparing,
      alreadyReady: imageModuleReady(),
      showFileWork(visible) {
        if (visible) showFileLine();
        else setFileProgressVisible(progressEl, false);
      },
    });
    try {
      // 1 MiB slices: cancel drops the partial buffer. image-rs still decodes the whole file.
      const bytes = await readBlobBytes(file, { signal: ctrl.signal });
      const { bytes: resultBytes, webpLossy } = await compressImage(bytes, targetFormat, quality, ctrl.signal, split.onModuleReady);
      if (ctrl.signal.aborted || currentFile !== file) return;

      const blob = new Blob([resultBytes as BlobPart], { type: mimeFor(targetFormat) });
      resultUrl = URL.createObjectURL(blob);
      if (originalSizeEl) originalSizeEl.textContent = formatBytes(file.size, 2);
      if (compressedSizeEl) compressedSizeEl.textContent = formatBytes(blob.size, 2);

      // Headline: "−N %" when smaller, "+N %" when the output grew.
      if (badgeEl) {
        badgeEl.textContent = formatSizeChange(file.size, blob.size);
        badgeEl.classList.toggle("is-smaller", savingsPercent(file.size, blob.size) > 0);
      }
      if (webpNote) webpNote.hidden = !(targetFormat === "webp" && !webpLossy && quality < 100);
      resultName = compressedName(file.name, targetFormat);
      const host = downloadBtn?.parentElement;
      if (host) attachResultOpenWith(host, resultName, blob.type, () => blob);
      // Decode both images before revealing, so the panel doesn't jump.
      if (previewUrl) await compare.show({ url: previewUrl, size: file.size }, { url: resultUrl, size: blob.size });
      if (ctrl.signal.aborted || currentFile !== file) return;
      resultEl!.hidden = false;
      revealOutput(resultEl);
      operation.complete();
    } catch (e) {
      if (engineLost(e)) split.drop();
      if (ctrl.signal.aborted || (e instanceof WasmError && e.code === "aborted")) return;
      operation.fail(
        e instanceof WasmError && (e.code === "worker-failed" || e.code === "init-failed")
          ? "wasm_unavailable"
          : isImageDecodeError(e instanceof Error ? e.message : "") ? "unsupported_format" : "processing_error",
      );
      const detail = e instanceof Error ? e.message : "";
      const resourceError = localizeResourceError(e, strings!);
      // Undecodable input keeps its tool-specific copy; resource failures hide runtime text.
      if (isImageDecodeError(detail)) showError(strings!.errorDamaged);
      else if (resourceError) showError(resourceError);
      else showError(strings!.errorCompression, detail);
    } finally {
      split.finish();
      if (job === ctrl) job = null;
      if (activeOperation === operation) activeOperation = null;
      setBusy(false);
    }
  }

  bindDropzone(zone, input, handleFiles);

  // Show the source dimensions once the preview has decoded.
  preview.addEventListener("load", () => {
    if (!currentFile || !sizeEl || !preview.naturalWidth) return;
    sizeEl.textContent = `${formatBytes(currentFile.size, 2)} · ${preview.naturalWidth}×${preview.naturalHeight}`;
  });

  // Broken/undecodable file: generic icon instead of the broken-image glyph + spilled alt text.
  preview.addEventListener("error", () => {
    if (preview.getAttribute("src")) showThumb(false);
  });

  clearBtn?.addEventListener("click", () => {
    clearSelection();
    hideResult();
    clearError();
  });
  cancelBtn?.addEventListener("click", () => {
    activeOperation?.cancel();
    job?.abort();
  });

  qualityRange.addEventListener("input", () => {
    if (qualityValue) qualityValue.textContent = `${qualityRange.value}%`;
  });

  compressBtn.addEventListener("click", () => void handleCompress());

  downloadBtn.addEventListener("click", () => {
    if (!resultUrl || !resultName) return;
    const a = document.createElement("a");
    a.href = resultUrl;
    a.download = resultName;
    document.body.appendChild(a);
    a.click();
    a.remove();
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init, { once: true });
} else {
  init();
}
