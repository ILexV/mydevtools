/**
 * Image Resizer client controller. Image picked via the drop zone
 * (`bindDropzone`); original dimensions are read with an `Image` probe
 * (formats the browser can't display — TIFF, TGA — are first decoded to a
 * PNG preview by the image-tools worker), the
 * aspect-ratio lock auto-computes the opposite dimension on input (legacy
 * parity: only when locked and the edited value is > 0), and `resizeImage`
 * (image-tools WASM worker, cancellable) produces the result. Dimensions are
 * validated before WASM (positive integers within the WASM limits — a
 * negative value would otherwise wrap to a huge u32). Output format is
 * guessed from the source extension (jpg→jpeg, unknown→png). Download name:
 * `<base>_<w>x<h>.<ext>` (jpeg→jpg). Object URLs are revoked on replace/clear.
 * Result is shown in a before/after ImageCompare slider (`bindImageCompare`);
 * the headline carries result dimensions + size, the comparison the original's
 * and the signed size change. A file neither the browser nor WASM can decode
 * stays listed in an error state (generic icon, localized "not a supported
 * image or damaged" under the row, Resize hint switched to that error) — never
 * the raw decoder text and never a contradicting "Choose an image first".
 */
import { convertImage, imageModuleReady, resizeImage } from "@/scripts/wasm/image-tools-client";
import { startToolOperation, type ToolOperation } from "@/scripts/analytics/instrumentation";
import { localizeResourceError, WasmError } from "@/scripts/wasm/worker-protocol";
import { bindDropzone, engineLost, revealOutput, separateWasmLoad, setDropzoneHasFile, setFileProgressVisible, syncEmptyState } from "@/scripts/tool-ui";
import { formatBytes } from "@/lib/format";
import { readBlobBytes } from "@/scripts/blob-chunks";
import { attachResultOpenWith } from "@/scripts/result-open-with";
import { oversizedFileMessage } from "@/scripts/whole-file-message";
import { startWallClockJob } from "@/lib/job-status";
import { bindImageCompare } from "@/scripts/image-compare";
import {
  guessResizeFormat,
  isDecodableImage,
  isImageDecodeError,
  isImageFile,
  lockedDimension,
  mimeFor,
  parseResizeDimensions,
  resizedName,
} from "@/tools/image-tools";
import { IMAGE_WHOLE_FILE_MAX_BYTES } from "@/tools/whole-file-limits";
import { showImageError } from "@/tools/image-error-ui";

interface Strings {
  resize: string;
  resizing: string;
  errorNotImage: string;
  errorUnsupported: string;
  errorInvalidDimensions: string;
  errorTooLarge: string;
  errorResizeFailed: string;
  errorDamaged: string;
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
  const el = document.querySelector<HTMLScriptElement>("[data-imgr-strings]");
  if (!el) return null;
  try {
    return JSON.parse(el.textContent || "{}") as Strings;
  } catch {
    return null;
  }
}

function init() {
  const root = document.querySelector<HTMLElement>("[data-imgr-tool]");
  if (!root || root.dataset.initialized) return;
  const strings = readStrings();
  if (!strings) return;
  const q = <T extends Element>(sel: string) => root.querySelector<T>(sel);

  const errEl = q<HTMLElement>("[data-imgr-error]");
  const zone = q<HTMLElement>("[data-imgr-dropzone]");
  const input = q<HTMLInputElement>("[data-imgr-file]");
  const clearBtn = q<HTMLButtonElement>("[data-imgr-clear]");
  const selectedEl = q<HTMLElement>("[data-imgr-selected]");
  const preview = q<HTMLImageElement>("[data-imgr-preview]");
  const thumbIcon = q<HTMLElement>("[data-imgr-thumb-icon]");
  const needFileHint = q<HTMLElement>("[data-imgr-need-file]");
  const nameEl = q<HTMLElement>("[data-imgr-filename]");
  const sizeEl = q<HTMLElement>("[data-imgr-filesize]");
  const settingsEl = q<HTMLElement>("[data-imgr-settings]");
  const originalInfo = q<HTMLElement>("[data-imgr-original-info]");
  const widthEl = q<HTMLInputElement>("[data-imgr-width]");
  const heightEl = q<HTMLInputElement>("[data-imgr-height]");
  const lockEl = q<HTMLInputElement>("[data-imgr-lock-ratio]");
  const formatEl = q<HTMLSelectElement>("[data-imgr-format]");
  const actionBtn = q<HTMLButtonElement>("[data-imgr-resize]");
  const resizeLabel = q<HTMLElement>("[data-imgr-resize-label]");
  const progressEl = q<HTMLElement>("[data-imgr-progress]");
  const cancelBtn = q<HTMLButtonElement>("[data-imgr-cancel]");
  const outputEl = q<HTMLElement>("[data-imgr-output]");
  const compareEl = q<HTMLElement>("[data-imgr-compare]");
  const outputInfo = q<HTMLElement>("[data-imgr-output-info]");
  const dlBtn = q<HTMLButtonElement>("[data-imgr-download]");
  if (
    !errEl || !zone || !input || !selectedEl || !preview || !settingsEl || !widthEl ||
    !heightEl || !lockEl || !formatEl || !actionBtn || !progressEl || !outputEl ||
    !compareEl || !dlBtn
  ) return;
  root.dataset.initialized = "true";
  const compare = bindImageCompare(compareEl, { originalDims: true, originalSize: true, resultDims: false, change: true });

  let currentFile: File | null = null;
  let originalWidth = 0;
  let originalHeight = 0;
  let previewUrl: string | null = null;
  /** File whose preview already fell back to a WASM-decoded PNG. */
  let wasmPreviewFor: File | null = null;
  let resultUrl: string | null = null;
  let resultName: string | null = null;
  let job: AbortController | null = null;
  /** TIFF/TGA preview read. Separate from the resize job so picking a file stays possible. */
  let previewCtrl: AbortController | null = null;
  let stopClock: (() => void) | null = null;
  let activeOperation: ToolOperation | null = null;

  function showError(msg: string, detail?: string) {
    showImageError(errEl!, msg, detail);
  }
  /** Thumbnail ↔ generic icon (while undisplayable / undecodable). */
  function showThumb(on: boolean) {
    preview!.hidden = !on;
    if (thumbIcon) thumbIcon.hidden = on;
  }
  /**
   * Bad-file state: the listed file can't be decoded. The disabled Resize
   * button then points at the error instead of "Choose an image first".
   */
  function setFileBroken(broken: boolean) {
    if (needFileHint) needFileHint.hidden = broken;
    actionBtn!.setAttribute("aria-describedby", broken ? "imgr-error" : "imgr-need-file");
    if (broken) {
      showThumb(false);
      showError(strings!.errorDamaged);
    }
  }
  function clearError() {
    errEl!.hidden = true;
    errEl!.textContent = "";
    widthEl!.removeAttribute("aria-invalid");
    heightEl!.removeAttribute("aria-invalid");
  }

  function hideOutput() {
    syncEmptyState(outputEl!, true);
    compare.reset();
    if (outputInfo) outputInfo.textContent = "";
    if (resultUrl) URL.revokeObjectURL(resultUrl);
    resultUrl = null;
    resultName = null;
  }

  function setBusy(busy: boolean) {
    actionBtn!.disabled = busy || !currentFile || originalWidth === 0;
    actionBtn!.setAttribute("aria-busy", String(busy));
    if (resizeLabel) resizeLabel.textContent = busy ? strings!.resizing : strings!.resize;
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
    stopClock = startWallClockJob(strings.jobProgress, strings.resizing, currentFile.size, (text) => {
      label.textContent = text;
    });
  }

  function clearSelection() {
    job?.abort();
    previewCtrl?.abort();
    previewCtrl = null;
    input!.value = "";
    currentFile = null;
    originalWidth = 0;
    originalHeight = 0;
    selectedEl!.hidden = true;
    setDropzoneHasFile(zone!, false);
    settingsEl!.hidden = true;
    widthEl!.value = "";
    heightEl!.value = "";
    if (nameEl) nameEl.textContent = "";
    if (sizeEl) sizeEl.textContent = "";
    if (originalInfo) originalInfo.textContent = "";
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = null;
    preview!.removeAttribute("src");
    showThumb(true);
    setFileBroken(false);
    actionBtn!.disabled = true;
    hideOutput();
  }

  function handleFiles(files: File[]) {
    const file = files[0];
    if (!file || job) return;
    previewCtrl?.abort();
    clearError();
    hideOutput();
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
    originalWidth = 0;
    originalHeight = 0;
    actionBtn!.disabled = true;
    selectedEl!.hidden = false;
    setDropzoneHasFile(zone!, true);
    settingsEl!.hidden = true;
    if (nameEl) {
      nameEl.textContent = file.name;
      nameEl.title = file.name;
    }
    if (sizeEl) sizeEl.textContent = formatBytes(file.size, 2);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = URL.createObjectURL(file);
    setFileBroken(false);
    showThumb(true);
    // The preview doubles as the dimension probe (legacy used a separate Image).
    preview!.src = previewUrl;
  }

  preview.addEventListener("load", () => {
    const file = currentFile;
    if (!file || !preview.naturalWidth) return;
    showThumb(true);
    originalWidth = preview.naturalWidth;
    originalHeight = preview.naturalHeight;
    widthEl.value = String(originalWidth);
    heightEl.value = String(originalHeight);
    const info = `${originalWidth}×${originalHeight}, ${formatBytes(file.size, 2)}`;
    if (sizeEl) sizeEl.textContent = info;
    if (originalInfo) originalInfo.textContent = info;
    formatEl.value = guessResizeFormat(file.name);
    settingsEl.hidden = false;
    actionBtn.disabled = false;
  });
  preview.addEventListener("error", () => {
    const file = currentFile;
    if (!file || !preview.getAttribute("src")) return;
    // Generic icon meanwhile — no broken-image glyph or spilled alt text.
    showThumb(false);
    if (wasmPreviewFor !== file) {
      // The browser can't decode it (e.g. TIFF/TGA): decode to PNG in the
      // worker; the PNG preview then drives the usual dimension probe.
      wasmPreviewFor = file;
      void wasmPreview(file);
      return;
    }
    setFileBroken(true);
  });

  async function wasmPreview(file: File) {
    const tooBig = oversizedFileMessage(file.size, IMAGE_WHOLE_FILE_MAX_BYTES);
    if (tooBig) {
      showError(tooBig);
      return;
    }
    previewCtrl?.abort();
    const ctrl = new AbortController();
    previewCtrl = ctrl;
    try {
      // Preview of a format the browser cannot paint. Replacing the file aborts this read.
      const source = await readBlobBytes(file, { signal: ctrl.signal });
      const { bytes } = await convertImage(source, "png", 100, ctrl.signal);
      if (currentFile !== file) return;
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "image/png" }));
      preview!.src = previewUrl;
    } catch {
      if (ctrl.signal.aborted || currentFile !== file) return;
      setFileBroken(true);
    } finally {
      if (previewCtrl === ctrl) previewCtrl = null;
    }
  }

  // Aspect-ratio lock: editing one dimension recomputes the other from the
  // original ratio (legacy parity: only when locked, dims known, value > 0).
  function handleDimensionInput(changed: "width" | "height") {
    widthEl!.removeAttribute("aria-invalid");
    heightEl!.removeAttribute("aria-invalid");
    if (!lockEl!.checked) return;
    const edited = changed === "width" ? widthEl! : heightEl!;
    const other = changed === "width" ? heightEl! : widthEl!;
    const next = lockedDimension(changed, Number.parseInt(edited.value, 10), originalWidth, originalHeight);
    if (next !== null) other.value = String(next);
  }

  async function performResize() {
    if (!currentFile || job) return;
    const file = currentFile;
    const tooBig = oversizedFileMessage(file.size, IMAGE_WHOLE_FILE_MAX_BYTES);
    if (tooBig) {
      showError(tooBig);
      return;
    }
    const dims = parseResizeDimensions(widthEl!.value, heightEl!.value);
    if ("error" in dims) {
      clearError();
      showError(dims.error === "too-large" ? strings!.errorTooLarge : strings!.errorInvalidDimensions);
      widthEl!.setAttribute("aria-invalid", "true");
      heightEl!.setAttribute("aria-invalid", "true");
      hideOutput();
      return;
    }
    const { width, height } = dims;
    const format = formatEl!.value;

    clearError();
    const operation = startToolOperation("image-resizer");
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
      const { bytes: resultBytes } = await resizeImage(bytes, width, height, format, ctrl.signal, split.onModuleReady);
      if (ctrl.signal.aborted || currentFile !== file) return;

      const blob = new Blob([resultBytes as BlobPart], { type: mimeFor(format) });
      // New result: drop the previous comparison and its object URL first.
      hideOutput();
      resultUrl = URL.createObjectURL(blob);
      if (outputInfo) outputInfo.textContent = `${width}×${height}, ${formatBytes(blob.size, 2)}`;
      resultName = resizedName(file.name, width, height, format);
      const host = dlBtn?.parentElement;
      if (host) attachResultOpenWith(host, resultName, blob.type, () => blob);
      if (previewUrl) await compare.show({ url: previewUrl, size: file.size }, { url: resultUrl, size: blob.size });
      if (ctrl.signal.aborted || currentFile !== file) return;
      syncEmptyState(outputEl!, false);
      revealOutput(outputEl);
      operation.complete();
    } catch (e) {
      if (engineLost(e)) split.drop();
      if (ctrl.signal.aborted || (e instanceof WasmError && e.code === "aborted")) return;
      operation.fail(
        e instanceof WasmError && (e.code === "worker-failed" || e.code === "init-failed")
          ? "wasm_unavailable"
          : isImageDecodeError(e instanceof Error ? e.message : "") ? "unsupported_format" : "processing_error",
      );
      hideOutput();
      const detail = e instanceof Error ? e.message : "";
      const resourceError = localizeResourceError(e, strings!);
      // Undecodable input keeps its tool-specific copy; resource failures hide runtime text.
      if (isImageDecodeError(detail)) showError(strings!.errorDamaged);
      else if (resourceError) showError(resourceError);
      else showError(strings!.errorResizeFailed, detail);
    } finally {
      split.finish();
      if (job === ctrl) job = null;
      if (activeOperation === operation) activeOperation = null;
      setBusy(false);
    }
  }

  bindDropzone(zone, input, handleFiles);

  clearBtn?.addEventListener("click", () => {
    clearSelection();
    clearError();
  });
  cancelBtn?.addEventListener("click", () => {
    activeOperation?.cancel();
    job?.abort();
  });

  widthEl.addEventListener("input", () => handleDimensionInput("width"));
  heightEl.addEventListener("input", () => handleDimensionInput("height"));

  actionBtn.addEventListener("click", () => void performResize());

  dlBtn.addEventListener("click", () => {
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
