/**
 * Image Converter client controller. Image picked via the drop zone
 * (`bindDropzone`); converted by the image-tools WASM worker (`convertImage`,
 * cancellable via AbortController). Quality slider (1-100, default 90) is
 * only shown for lossy targets (jpeg/webp — legacy parity). WebP uses the
 * browser's lossy encoder; without one the worker falls back to lossless
 * WASM WebP and a note says quality wasn't applied. Result is
 * previewed with its byte size (formats the browser can't display, e.g.
 * TIFF/TGA, hide the preview) and downloaded under the original name with the
 * new extension (jpeg → jpg). A before/after ImageCompare slider
 * (`bindImageCompare`) shows source vs. result; reset on new file/result/clear.
 * Undecodable input gets a localized "not a supported image or damaged"
 * error (no raw decoder text); a thumbnail the browser can't show (TIFF,
 * TGA, damaged file) falls back to the generic image icon.
 */
import { convertImage, imageModuleReady } from "@/scripts/wasm/image-tools-client";
import { startToolOperation, type ToolOperation } from "@/scripts/analytics/instrumentation";
import { localizeResourceError, WasmError } from "@/scripts/wasm/worker-protocol";
import { bindDropzone, engineLost, revealOutput, separateWasmLoad, setDropzoneHasFile, setFileProgressVisible } from "@/scripts/tool-ui";
import { formatBytes } from "@/lib/format";
import { readBlobBytes } from "@/scripts/blob-chunks";
import { attachResultOpenWith } from "@/scripts/result-open-with";
import { oversizedFileMessage } from "@/scripts/whole-file-message";
import { startWallClockJob } from "@/lib/job-status";
import { bindImageCompare } from "@/scripts/image-compare";
import { convertedName, isDecodableImage, isImageDecodeError, isImageFile, mimeFor } from "@/tools/image-tools";
import { IMAGE_WHOLE_FILE_MAX_BYTES } from "@/tools/whole-file-limits";
import { showImageError } from "@/tools/image-error-ui";

interface Strings {
  convert: string;
  processing: string;
  errorNotImage: string;
  errorUnsupported: string;
  errorConversion: string;
  errorDamaged: string;
  webpLosslessNote: string;
  jobProgress: string;
  memoryExhausted: string;
  storageQuota: string;
  resourceExhausted: string;
  invalidFormat: string;
  corruptInput: string;
  /** `Common_Preparing` — first-run WASM load feedback. */
  preparing?: string;
}

function readStrings(): Strings | null {
  const el = document.querySelector<HTMLScriptElement>("[data-imgv-strings]");
  if (!el) return null;
  try {
    return JSON.parse(el.textContent || "{}") as Strings;
  } catch {
    return null;
  }
}

function init() {
  const root = document.querySelector<HTMLElement>("[data-imgv-tool]");
  if (!root || root.dataset.initialized) return;
  const strings = readStrings();
  if (!strings) return;
  const q = <T extends Element>(sel: string) => root.querySelector<T>(sel);

  const zone = q<HTMLElement>("[data-imgv-dropzone]");
  const input = q<HTMLInputElement>("[data-imgv-file]");
  const selectedEl = q<HTMLElement>("[data-imgv-selected]");
  const preview = q<HTMLImageElement>("[data-imgv-preview]");
  const thumbIcon = q<HTMLElement>("[data-imgv-thumb-icon]");
  const nameEl = q<HTMLElement>("[data-imgv-filename]");
  const sizeEl = q<HTMLElement>("[data-imgv-filesize]");
  const clearBtn = q<HTMLButtonElement>("[data-imgv-clear]");
  const qualityRange = q<HTMLInputElement>("[data-imgv-quality]");
  const qualityValue = q<HTMLElement>("[data-imgv-quality-value]");
  const qualityBox = q<HTMLElement>("[data-imgv-quality-container]");
  const formatSel = q<HTMLSelectElement>("[data-imgv-format]");
  const actionBtn = q<HTMLButtonElement>("[data-imgv-convert]");
  const actionLabel = q<HTMLElement>("[data-imgv-convert-label]");
  const progressEl = q<HTMLElement>("[data-imgv-progress]");
  const cancelBtn = q<HTMLButtonElement>("[data-imgv-cancel]");
  const errorBox = q<HTMLElement>("[data-imgv-error]");
  const resultEl = q<HTMLElement>("[data-imgv-result]");
  const compareEl = q<HTMLElement>("[data-imgv-compare]");
  const outputSizeEl = q<HTMLElement>("[data-imgv-output-size]");
  const downloadBtn = q<HTMLButtonElement>("[data-imgv-download]");
  const webpNote = q<HTMLElement>("[data-imgv-webp-note]");
  if (
    !zone || !input || !selectedEl || !preview || !qualityRange || !formatSel ||
    !actionBtn || !progressEl || !errorBox || !resultEl || !compareEl || !downloadBtn
  ) return;
  root.dataset.initialized = "true";
  // Headline shows the output size; the comparison adds dimensions, the
  // original size and the signed change.
  const compare = bindImageCompare(compareEl, { originalDims: true, originalSize: true, resultDims: true, change: true });

  let currentFile: File | null = null;
  let previewUrl: string | null = null;
  let resultUrl: string | null = null;
  let resultName: string | null = null;
  let job: AbortController | null = null;
  let stopClock: (() => void) | null = null;
  let activeOperation: ToolOperation | null = null;

  function showError(msg: string, detail?: string) {
    showImageError(errorBox!, msg, detail);
  }
  /** Thumbnail ↔ generic icon (format the browser can't display, damaged file). */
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
    actionBtn!.disabled = busy || !currentFile;
    actionBtn!.setAttribute("aria-busy", String(busy));
    if (actionLabel) actionLabel.textContent = busy ? strings!.processing : strings!.convert;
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
    stopClock = startWallClockJob(strings.jobProgress, strings.processing, currentFile.size, (text) => {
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
    actionBtn!.disabled = true;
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
    actionBtn!.disabled = false;
  }

  function updateQualityVisibility() {
    const fmt = formatSel!.value;
    if (qualityBox) qualityBox.hidden = !(fmt === "jpeg" || fmt === "webp");
  }

  async function handleConvert() {
    if (!currentFile || job) return;
    const file = currentFile;
    const tooBig = oversizedFileMessage(file.size, IMAGE_WHOLE_FILE_MAX_BYTES);
    if (tooBig) {
      showError(tooBig);
      return;
    }
    const targetFormat = formatSel!.value;
    // The slider is only shown for jpeg/webp; a value left below 90 from an
    // earlier jpeg run must not silently palette-quantize "PNG (Lossless)".
    const quality = targetFormat === "jpeg" || targetFormat === "webp" ? Number.parseInt(qualityRange!.value || "90", 10) : 100;

    clearError();
    hideResult();
    const operation = startToolOperation("image-converter");
    const ctrl = new AbortController();
    job = ctrl;
    activeOperation = operation;
    setBusy(true);
    const split = separateWasmLoad("image_tools", {
      host: actionBtn!.closest<HTMLElement>(".ds-action-row"),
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
      const { bytes: resultBytes, webpLossy } = await convertImage(bytes, targetFormat, quality, ctrl.signal, split.onModuleReady);
      if (ctrl.signal.aborted || currentFile !== file) return;

      const blob = new Blob([resultBytes as BlobPart], { type: mimeFor(targetFormat) });
      resultUrl = URL.createObjectURL(blob);
      if (outputSizeEl) outputSizeEl.textContent = formatBytes(blob.size, 2);
      if (webpNote) webpNote.hidden = !(targetFormat === "webp" && !webpLossy && quality < 100);
      resultName = convertedName(file.name, targetFormat);
      const host = downloadBtn?.parentElement;
      if (host) attachResultOpenWith(host, resultName, blob.type, () => blob);
      // Decode before revealing; a result the browser can't display (TIFF,
      // TGA) keeps the comparison hidden, an undisplayable source shows result only.
      await compare.show(previewUrl ? { url: previewUrl, size: file.size } : null, { url: resultUrl, size: blob.size });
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
      else showError(strings!.errorConversion, detail);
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

  clearBtn?.addEventListener("click", () => {
    clearSelection();
    hideResult();
    clearError();
  });
  cancelBtn?.addEventListener("click", () => {
    activeOperation?.cancel();
    job?.abort();
  });

  // TIFF/TGA (and some ICO) can't be displayed by browsers: show the generic
  // icon instead of a broken image.
  preview.addEventListener("error", () => {
    if (preview.getAttribute("src")) showThumb(false);
  });

  qualityRange.addEventListener("input", () => {
    if (qualityValue) qualityValue.textContent = qualityRange.value;
  });
  formatSel.addEventListener("change", updateQualityVisibility);
  updateQualityVisibility();

  actionBtn.addEventListener("click", () => void handleConvert());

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
