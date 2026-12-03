/**
 * AEAD file crypto client controller. Drives `aead-file-client` (Argon2id +
 * chunked streaming WASM in a Web Worker) for encrypt/decrypt with progress + cancel, header hex
 * output, and blob download (1 MiB chunks, Argon2id, `<name>.aead` /
 * strip-`.aead`-or-append-`.dec` download names). Encryption writes MDT3 and
 * uses the password exactly as typed (a hint flags edge whitespace);
 * decryption also reads legacy MDT2 and falls back to the trimmed password
 * (the old site trimmed), with a note when either legacy path was used.
 * Wrong password / tampered or truncated file / non-.aead input surface as
 * localized errors (AeadError.failure), not raw WASM strings.
 */
import { startToolOperation, type ToolOperation } from "@/scripts/analytics/instrumentation";
import {
  aeadEncryptFile,
  aeadDecryptFile,
  AeadError,
  type AeadAlgorithm,
  type AeadProgress,
} from "@/scripts/wasm/aead-file-client";
import { localizeResourceError, WasmError } from "@/scripts/wasm/worker-protocol";
import { formatBytes, formatString } from "@/lib/format";
import { attachResultOpenWith } from "@/scripts/result-open-with";
import { revealOutput, separateWasmLoad, setFileProgressVisible, syncEmptyState } from "@/scripts/tool-ui";
import {
  AEAD_KDF_LIMITS,
  AEAD_KDF_PRESETS,
  aeadProgressView,
  decryptedName,
  encryptedName,
  isDefaultKdf,
  isWeakKdf,
  kdfLabel,
  parseKdfCustom,
} from "@/tools/aead-file-helpers";
import type { AeadKdfParams } from "@/scripts/wasm/aead-file-protocol";
import { hasEdgeWhitespace, passwordCandidates } from "@/tools/crypto-password";

interface Strings {
  fileProgressTitle: string;
  cancel: string;
  errorSelectFileToEncrypt: string;
  errorSelectFileToDecrypt: string;
  errorPasswordRequired: string;
  errorOperationCanceled: string;
  errorDecryptFailed: string;
  errorInvalidContainer: string;
  noteTrimmedPassword: string;
  noteLegacyFormat: string;
  noteCustomKdf: string;
  kdfMemory: string;
  kdfIterations: string;
  kdfParallelism: string;
  kdfInvalid: string;
  /** `Common_Preparing` — first-run WASM load feedback. */
  preparing?: string;
  processingFailed: string;
  memoryExhausted: string;
  storageQuota: string;
  resourceExhausted: string;
  invalidFormat: string;
  corruptInput: string;
}

function readStrings(): Strings | null {
  const el = document.querySelector<HTMLScriptElement>("[data-aead-strings]");
  if (!el) return null;
  try {
    return JSON.parse(el.textContent || "{}") as Strings;
  } catch {
    return null;
  }
}

function init() {
  const root = document.querySelector<HTMLElement>("[data-aead-tool]");
  if (!root) return;
  const raw = readStrings();
  if (!raw) return;
  const strings: Strings = raw;

  const encFile = root.querySelector<HTMLInputElement>("[data-aead-enc-file]");
  const encFileName = root.querySelector<HTMLElement>("[data-aead-enc-filename]");
  const decFile = root.querySelector<HTMLInputElement>("[data-aead-dec-file]");
  const decFileName = root.querySelector<HTMLElement>("[data-aead-dec-filename]");
  const algorithm = root.querySelector<HTMLSelectElement>("[data-aead-algorithm]");
  const password = root.querySelector<HTMLInputElement>("[data-aead-password]");
  const togglePassword = root.querySelector<HTMLButtonElement>("[data-aead-toggle-password]");
  const encryptBtn = root.querySelector<HTMLButtonElement>("[data-aead-encrypt]");
  const decryptBtn = root.querySelector<HTMLButtonElement>("[data-aead-decrypt]");
  const progress = root.querySelector<HTMLElement>("[data-aead-progress]");
  const progressBar = root.querySelector<HTMLElement>("[data-aead-progress-bar]");
  const progressFill = root.querySelector<HTMLElement>("[data-aead-progress-fill]");
  const progressStats = root.querySelector<HTMLElement>("[data-aead-progress-stats]");
  const cancelBtn = root.querySelector<HTMLButtonElement>("[data-aead-cancel]");
  const headerOut = root.querySelector<HTMLElement>("[data-aead-header]");
  const resultOut = root.querySelector<HTMLElement>("[data-aead-result]");
  const outputPanel = root.querySelector<HTMLElement>("[data-aead-output]");
  const downloadBtn = root.querySelector<HTMLButtonElement>("[data-aead-download]");
  const errorBox = root.querySelector<HTMLElement>("[data-aead-error]");
  const noteBox = root.querySelector<HTMLElement>("[data-aead-note]");
  const whitespaceHint = root.querySelector<HTMLElement>("[data-aead-password-ws]");
  const kdfSelect = root.querySelector<HTMLSelectElement>("[data-aead-kdf]");
  const kdfCustom = root.querySelector<HTMLElement>("[data-aead-kdf-custom]");
  const kdfMemory = root.querySelector<HTMLInputElement>("[data-aead-kdf-memory]");
  const kdfIterations = root.querySelector<HTMLInputElement>("[data-aead-kdf-iterations]");
  const kdfParallelism = root.querySelector<HTMLInputElement>("[data-aead-kdf-parallelism]");
  const kdfWeak = root.querySelector<HTMLElement>("[data-aead-kdf-weak]");
  const kdfRow = root.querySelector<HTMLElement>("[data-aead-kdf-row]");
  const kdfOut = root.querySelector<HTMLElement>("[data-aead-kdf-out]");

  if (
    !encFile || !encFileName || !decFile || !decFileName || !algorithm || !password ||
    !encryptBtn || !decryptBtn || !progress || !progressFill ||
    !progressStats || !cancelBtn || !headerOut || !resultOut || !downloadBtn || !errorBox
  ) return;

  const encFileInput: HTMLInputElement = encFile;
  const encFileLabel: HTMLElement = encFileName;
  const decFileInput: HTMLInputElement = decFile;
  const decFileLabel: HTMLElement = decFileName;
  const algorithmSelect: HTMLSelectElement = algorithm;
  const passwordInput: HTMLInputElement = password;
  const encryptButton: HTMLButtonElement = encryptBtn;
  const decryptButton: HTMLButtonElement = decryptBtn;
  const progressPanel: HTMLElement = progress;
  const progressFillEl: HTMLElement = progressFill;
  const progressStatsEl: HTMLElement = progressStats;
  const headerField: HTMLElement = headerOut;
  const resultField: HTMLElement = resultOut;
  const downloadButton: HTMLButtonElement = downloadBtn;
  const errorEl: HTMLElement = errorBox;

  let lastBlob: Blob | null = null;
  let lastName: string | null = null;
  let abortController: AbortController | null = null;
  let operationEpoch = 0;
  let activeOperation: ToolOperation | null = null;

  function showError(msg: string) {
    errorEl.textContent = msg;
    errorEl.hidden = false;
  }
  function clearError() {
    errorEl.hidden = true;
    passwordInput.removeAttribute("aria-invalid");
    if (noteBox) {
      noteBox.hidden = true;
      noteBox.textContent = "";
    }
  }

  function showNotes(notes: string[]) {
    if (!noteBox || notes.length === 0) return;
    noteBox.textContent = notes.join(" ");
    noteBox.hidden = false;
  }

  function updateWhitespaceHint() {
    if (whitespaceHint) whitespaceHint.hidden = !hasEdgeWhitespace(passwordInput.value);
  }

  function selectedFile(input: HTMLInputElement): File | null {
    return input.files && input.files.length > 0 ? input.files[0] : null;
  }

  function updateFileName(input: HTMLInputElement, label: HTMLElement) {
    const file = selectedFile(input);
    label.textContent = file ? `${file.name} (${formatBytes(file.size, 2)})` : "";
  }

  function setProgress(percent: number, text: string) {
    progressFillEl.style.width = `${percent}%`;
    progressBar?.setAttribute("aria-valuenow", String(Math.round(percent)));
    progressStatsEl.textContent = text;
  }

  function showProgress(file: File) {
    setFileProgressVisible(progressPanel, true);
    setProgress(0, `${file.name} • ${formatBytes(file.size, 2)}`);
  }

  function updateProgress({ processed, total, elapsedMs }: AeadProgress) {
    const view = aeadProgressView(processed, total, elapsedMs);
    setProgress(view.percent, view.text);
  }

  function setBusy(busy: boolean, active: HTMLButtonElement | null) {
    encryptButton.disabled = busy;
    decryptButton.disabled = busy;
    encFileInput.disabled = busy;
    decFileInput.disabled = busy;
    active?.setAttribute("aria-busy", String(busy));
    if (!busy) {
      encryptButton.removeAttribute("aria-busy");
      decryptButton.removeAttribute("aria-busy");
    }
    if (busy) downloadButton.disabled = true;
  }

  /** Selected Argon2id cost; custom fields are validated (null → error shown, field marked). */
  function readKdf(report: boolean): AeadKdfParams | null {
    const preset = kdfSelect?.value ?? "standard";
    const fields = { memory: kdfMemory, iterations: kdfIterations, parallelism: kdfParallelism };
    for (const el of Object.values(fields)) el?.removeAttribute("aria-invalid");
    if (preset !== "custom") return AEAD_KDF_PRESETS[preset] ?? AEAD_KDF_PRESETS.standard;
    const parsed = parseKdfCustom(kdfMemory?.value ?? "", kdfIterations?.value ?? "", kdfParallelism?.value ?? "");
    if (typeof parsed !== "string") return parsed;
    if (report) {
      const [label, limits] =
        parsed === "memory"
          ? [strings.kdfMemory, AEAD_KDF_LIMITS.memMib]
          : parsed === "iterations"
            ? [strings.kdfIterations, AEAD_KDF_LIMITS.iterations]
            : [strings.kdfParallelism, AEAD_KDF_LIMITS.parallelism];
      showError(formatString(strings.kdfInvalid, label, limits[0], limits[1]));
      fields[parsed]?.setAttribute("aria-invalid", "true");
      fields[parsed]?.focus();
    }
    return null;
  }

  function syncKdf() {
    if (kdfCustom) kdfCustom.hidden = kdfSelect?.value !== "custom";
    const kdf = readKdf(false);
    if (kdfWeak) kdfWeak.hidden = !(kdf && isWeakKdf(kdf));
  }

  function resetOutput() {
    if (kdfRow) kdfRow.hidden = true;
    lastBlob = null;
    lastName = null;
    headerField.textContent = "";
    resultField.textContent = "";
    downloadButton.disabled = true;
    downloadButton.parentElement?.querySelector("[data-result-open-with]")?.remove();
    if (outputPanel) syncEmptyState(outputPanel, true);
  }

  function handleError(e: unknown) {
    if (e instanceof DOMException && e.name === "AbortError") {
      showError(strings.errorOperationCanceled);
    } else if (e instanceof AeadError && e.failure === "auth") {
      passwordInput.setAttribute("aria-invalid", "true");
      showError(strings.errorDecryptFailed);
    } else if (e instanceof AeadError && e.failure === "header") {
      showError(strings.errorInvalidContainer);
    } else {
      showError(localizeResourceError(e, strings) ?? strings.processingFailed);
    }
  }

  /** The password exactly as typed (no trim); empty → localized error. */
  function readPassword(): string | null {
    const pw = passwordInput.value;
    if (!pw) {
      passwordInput.setAttribute("aria-invalid", "true");
      showError(strings.errorPasswordRequired);
      passwordInput.focus();
      return null;
    }
    return pw;
  }

  async function run(mode: "encrypt" | "decrypt") {
    clearError();
    const file = selectedFile(mode === "encrypt" ? encFileInput : decFileInput);
    if (!file) {
      showError(mode === "encrypt" ? strings.errorSelectFileToEncrypt : strings.errorSelectFileToDecrypt);
      return;
    }
    const kdf = mode === "encrypt" ? readKdf(true) : null;
    if (mode === "encrypt" && !kdf) return;
    const pw = readPassword();
    if (pw === null) return;
    const operation = startToolOperation("aead-file");

    // Programmatic or rapid reruns supersede the old operation immediately.
    // Its catch/finally paths are epoch-guarded so they cannot clear fresh UI.
    abortController?.abort();
    const mine = ++operationEpoch;
    const ctrl = new AbortController();
    abortController = ctrl;
    activeOperation = operation;
    resetOutput();
    const trigger = mode === "encrypt" ? encryptButton : decryptButton;
    setBusy(true, trigger);
    // Each AEAD job releases its worker, so the module may compile again. The byte line waits.
    const split = separateWasmLoad("cryptography:aead", {
      everyTime: true,
      host: trigger.closest<HTMLElement>(".ds-action-row"),
      label: strings.preparing,
      showFileWork(visible) {
        if (visible) showProgress(file);
        else setFileProgressVisible(progressPanel, false);
      },
    });
    try {
      const opts = {
        signal: ctrl.signal,
        onModuleReady: () => {
          if (mine === operationEpoch) split.onModuleReady();
        },
        onProgress: (info: AeadProgress) => {
          if (mine !== operationEpoch) return;
          split.onModuleReady();
          updateProgress(info);
        },
      };
      const notes: string[] = [];
      let blob: Blob;
      let headerHex: string;
      let usedKdf: AeadKdfParams | null;
      if (mode === "encrypt") {
        ({ blob, headerHex, kdf: usedKdf } = await aeadEncryptFile(file, pw, (algorithmSelect.value || "aes-256-gcm") as AeadAlgorithm, opts, kdf!));
        if (usedKdf && !isDefaultKdf(usedKdf)) notes.push(strings.noteCustomKdf);
      } else {
        const res = await aeadDecryptFile(file, passwordCandidates(pw), opts);
        ({ blob, headerHex, kdf: usedKdf } = res);
        if (res.passwordIndex > 0) notes.push(strings.noteTrimmedPassword);
        if (res.format === 2) notes.push(strings.noteLegacyFormat);
      }
      if (mine !== operationEpoch) return;
      const outName = mode === "encrypt" ? encryptedName(file.name) : decryptedName(file.name);
      lastBlob = blob;
      lastName = outName;
      headerField.textContent = headerHex;
      if (kdfRow && kdfOut) {
        kdfOut.textContent = usedKdf ? kdfLabel(usedKdf) : "";
        kdfRow.hidden = !usedKdf;
      }
      resultField.textContent = `${outName} • ${formatBytes(blob.size, 2)}`;
      downloadButton.disabled = false;
      const openHost = downloadButton.parentElement;
      if (openHost) attachResultOpenWith(openHost, outName, blob.type || "application/octet-stream", () => blob);
      if (outputPanel) syncEmptyState(outputPanel, false);
      showNotes(notes);
      revealOutput(outputPanel);
      operation.complete();
    } catch (e) {
      if (mine === operationEpoch) {
        handleError(e);
        if (!(e instanceof DOMException && e.name === "AbortError")) {
          operation.fail(
            e instanceof WasmError && (e.code === "init-failed" || e.code === "worker-failed")
              ? "wasm_unavailable"
              : e instanceof AeadError && (e.failure === "header" || e.failure === "auth")
                ? "invalid_input"
                : "processing_error",
          );
        }
      }
    } finally {
      split.finish();
      if (mine === operationEpoch) {
        progressPanel.hidden = true;
        setBusy(false, null);
        if (abortController === ctrl) abortController = null;
        if (activeOperation === operation) activeOperation = null;
      }
    }
  }

  encFileInput.addEventListener("change", () => updateFileName(encFileInput, encFileLabel));
  decFileInput.addEventListener("change", () => updateFileName(decFileInput, decFileLabel));
  kdfSelect?.addEventListener("change", syncKdf);
  for (const el of [kdfMemory, kdfIterations, kdfParallelism]) el?.addEventListener("input", syncKdf);
  syncKdf();
  encryptButton.addEventListener("click", () => void run("encrypt"));
  decryptButton.addEventListener("click", () => void run("decrypt"));
  cancelBtn.addEventListener("click", () => {
    activeOperation?.cancel();
    abortController?.abort();
  });
  passwordInput.addEventListener("input", () => {
    passwordInput.removeAttribute("aria-invalid");
    updateWhitespaceHint();
  });
  updateWhitespaceHint();

  togglePassword?.addEventListener("click", () => {
    const show = passwordInput.type === "password";
    passwordInput.type = show ? "text" : "password";
    // Constant label ("Show password") + aria-pressed conveys the state.
    togglePassword.setAttribute("aria-pressed", String(show));
  });

  downloadButton.addEventListener("click", () => {
    if (!lastBlob || !lastName) return;
    const url = URL.createObjectURL(lastBlob);
    const a = document.createElement("a");
    a.href = url;
    a.download = lastName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    // Revoke on the next tick: some browsers start the download asynchronously.
    setTimeout(() => URL.revokeObjectURL(url), 0);
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init, { once: true });
} else {
  init();
}
