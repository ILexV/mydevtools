/**
 * HMAC and TOTP on one page. HMAC still uses the cryptography WASM module
 * and reports an operation only for an explicit Calculate click. TOTP
 * (RFC 6238) is Web Crypto: the Base32 secret, digits, period and algorithm
 * stay in the DOM. The countdown is not an analytics event. Copying a code
 * is the explicit TOTP action.
 */
import { hmacCompute, type HmacAlgorithm } from "@/scripts/wasm/crypto-client";
import { startToolOperation } from "@/scripts/analytics/instrumentation";
import {
  bindEmptyState,
  bindLoadExample,
  copyWithFeedback,
  revealOutput,
  setFieldValue,
  syncEmptyState,
  withPreparing,
} from "@/scripts/tool-ui";
import { decodeBase32, totpAt, totpRemaining, type TotpHash } from "@/tools/totp";

const EXAMPLE_KEY = "demo-secret-key-not-for-production";
const EXAMPLE_MESSAGE = '{"event":"order.created","id":1042,"amount":"19.99"}';

interface Strings {
  copy: string;
  copied: string;
  copyFailed: string;
  error: string;
  preparing?: string;
  totpRemaining: string;
  totpEmpty: string;
  totpInvalid: string;
  totpCopy: string;
}

function readStrings(): Strings | null {
  const island = document.querySelector<HTMLScriptElement>("[data-hmac-strings]");
  if (!island) return null;
  try {
    return JSON.parse(island.textContent || "{}") as Strings;
  } catch {
    return null;
  }
}

function init() {
  const root = document.querySelector<HTMLElement>("[data-hmac-tool]");
  if (!root) return;
  const raw = readStrings();
  if (!raw) return;
  const strings: Strings = raw;

  const key = root.querySelector<HTMLTextAreaElement>("[data-hmac-key]");
  const message = root.querySelector<HTMLTextAreaElement>("[data-hmac-message]");
  const algorithm = root.querySelector<HTMLSelectElement>("[data-hmac-algorithm]");
  const output = root.querySelector<HTMLTextAreaElement>("[data-hmac-output]");
  const calculateBtn = root.querySelector<HTMLButtonElement>("[data-hmac-calculate]");
  const clearBtn = root.querySelector<HTMLButtonElement>("[data-hmac-clear]");
  const copyBtn = root.querySelector<HTMLButtonElement>("[data-hmac-copy]");
  const errorBox = root.querySelector<HTMLElement>("[data-hmac-error]");
  const outputPanel = root.querySelector<HTMLElement>("[data-hmac-output-panel]");
  const messageHost = root.querySelector<HTMLElement>("[data-hmac-message-host]");
  const exampleBtn = root.querySelector<HTMLButtonElement>("[data-hmac-example]");
  const hmacPanel = root.querySelector<HTMLElement>("[data-hmac-panel]");
  const totpPanel = root.querySelector<HTMLElement>("[data-totp-panel]");
  const totpOutput = root.querySelector<HTMLElement>("[data-totp-output-panel]");
  const secret = root.querySelector<HTMLTextAreaElement>("[data-totp-secret]");
  const totpAlgorithm = root.querySelector<HTMLSelectElement>("[data-totp-algorithm]");
  const digits = root.querySelector<HTMLSelectElement>("[data-totp-digits]");
  const period = root.querySelector<HTMLSelectElement>("[data-totp-period]");
  const code = root.querySelector<HTMLTextAreaElement>("[data-totp-code]");
  const remaining = root.querySelector<HTMLElement>("[data-totp-remaining]");
  const totpCopy = root.querySelector<HTMLButtonElement>("[data-totp-copy]");
  const totpError = root.querySelector<HTMLElement>("[data-totp-error]");
  const modeButtons = [...root.querySelectorAll<HTMLButtonElement>("[data-hmac-mode]")];

  if (!key || !message || !output || !secret || !code || !hmacPanel || !totpPanel || !totpOutput) return;
  const keyArea: HTMLTextAreaElement = key;
  const messageArea: HTMLTextAreaElement = message;
  const outputArea: HTMLTextAreaElement = output;
  const secretArea: HTMLTextAreaElement = secret;
  const codeArea: HTMLTextAreaElement = code;
  const hmacFields: HTMLElement = hmacPanel;
  const totpFields: HTMLElement = totpPanel;
  const totpOutputPanel: HTMLElement = totpOutput;

  let mode: "hmac" | "totp" = "hmac";
  let runId = 0;
  let totpRun = 0;
  let timer = 0;

  function showError(msg: string) {
    if (errorBox) {
      errorBox.textContent = msg;
      errorBox.hidden = false;
    }
  }

  function clearError() {
    if (errorBox) errorBox.hidden = true;
  }

  function showTotpError(msg: string) {
    if (totpError) {
      totpError.textContent = msg;
      totpError.hidden = false;
    }
  }

  function clearTotpError() {
    if (totpError) totpError.hidden = true;
  }

  function setCopyVisible(visible: boolean) {
    if (copyBtn) copyBtn.hidden = !visible;
    if (outputPanel) syncEmptyState(outputPanel, !visible);
  }

  /** The code panel can be empty while Copy stays available. Copy is the explicit TOTP action, including an invalid secret. */
  function setTotpCopy(hasCode: boolean) {
    syncEmptyState(totpOutputPanel, !hasCode);
    if (!totpCopy) return;
    totpCopy.hidden = false;
    totpCopy.disabled = false;
    delete totpCopy.dataset.dsEmptyDisabled;
  }

  const syncMessage = messageHost ? bindEmptyState(messageHost, messageArea) : () => {};
  if (exampleBtn) {
    bindLoadExample(exampleBtn, () => {
      keyArea.value = EXAMPLE_KEY;
      setFieldValue(messageArea, EXAMPLE_MESSAGE);
    });
  }

  async function calculate(explicit = false): Promise<boolean> {
    if (mode !== "hmac") return false;
    const run = ++runId;
    const keyVal = keyArea.value;
    const msgVal = messageArea.value;
    if (!keyVal) {
      clearError();
      outputArea.value = "";
      setCopyVisible(false);
      return false;
    }
    const operation = explicit ? startToolOperation("hmac-calculator") : null;
    try {
      const alg = (algorithm?.value ?? "sha256") as HmacAlgorithm;
      const hex = await withPreparing("cryptography", hmacCompute(alg, keyVal, msgVal, "text", "hex"), {
        host: calculateBtn?.closest<HTMLElement>(".ds-action-row") ?? outputPanel,
        label: strings.preparing,
      });
      if (run !== runId) return false;
      outputArea.value = hex;
      clearError();
      setCopyVisible(true);
      operation?.complete();
      return true;
    } catch (e) {
      if (run !== runId) return false;
      outputArea.value = "";
      setCopyVisible(false);
      showError(e instanceof Error ? e.message : strings.error);
      operation?.fail("processing_error");
      return false;
    }
  }

  function stopTotp() {
    if (timer) window.clearInterval(timer);
    timer = 0;
  }

  async function refreshTotp(): Promise<boolean> {
    const run = ++totpRun;
    if (!secretArea.value.trim()) {
      codeArea.value = "";
      if (remaining) remaining.textContent = "";
      setTotpCopy(false);
      clearTotpError();
      return false;
    }
    try {
      const keyBytes = decodeBase32(secretArea.value);
      const now = Math.floor(Date.now() / 1000);
      const step = Number(period?.value ?? 30);
      const size = Number(digits?.value ?? 6);
      const hash = (totpAlgorithm?.value ?? "SHA-1") as TotpHash;
      const next = await totpAt(keyBytes, now, step, size, hash);
      if (run !== totpRun || mode !== "totp") return false;
      codeArea.value = next;
      if (remaining) remaining.textContent = strings.totpRemaining.replace("{seconds}", String(totpRemaining(now, step)));
      clearTotpError();
      setTotpCopy(true);
      return true;
    } catch {
      if (run !== totpRun) return false;
      codeArea.value = "";
      if (remaining) remaining.textContent = "";
      setTotpCopy(false);
      return false;
    }
  }

  function syncTotp() {
    const active = mode === "totp" && secretArea.value.trim().length > 0;
    if (!active) stopTotp();
    void refreshTotp();
    if (active && !timer) timer = window.setInterval(() => void refreshTotp(), 1000);
  }

  function setMode(next: "hmac" | "totp") {
    mode = next;
    for (const button of modeButtons) {
      button.setAttribute("aria-pressed", button.dataset.hmacMode === next ? "true" : "false");
    }
    hmacFields.hidden = next !== "hmac";
    totpFields.hidden = next !== "totp";
    if (outputPanel) outputPanel.hidden = next !== "hmac";
    totpOutputPanel.hidden = next !== "totp";
    if (next === "hmac") {
      stopTotp();
      void calculate();
    } else syncTotp();
  }

  keyArea.addEventListener("input", () => void calculate());
  messageArea.addEventListener("input", () => void calculate());
  algorithm?.addEventListener("change", () => void calculate());
  calculateBtn?.addEventListener("click", async () => {
    calculateBtn.setAttribute("aria-busy", "true");
    try {
      if (await calculate(true)) revealOutput(outputPanel);
    } finally {
      calculateBtn.removeAttribute("aria-busy");
    }
  });
  secretArea.addEventListener("input", syncTotp);
  totpAlgorithm?.addEventListener("change", syncTotp);
  digits?.addEventListener("change", syncTotp);
  period?.addEventListener("change", syncTotp);
  for (const button of modeButtons) {
    button.addEventListener("click", () => {
      const next = button.dataset.hmacMode === "totp" ? "totp" : "hmac";
      setMode(next);
    });
  }

  clearBtn?.addEventListener("click", () => {
    if (mode === "totp") {
      totpRun++;
      secretArea.value = "";
      codeArea.value = "";
      if (remaining) remaining.textContent = "";
      setTotpCopy(false);
      clearTotpError();
      stopTotp();
      secretArea.focus();
      return;
    }
    runId++;
    keyArea.value = "";
    messageArea.value = "";
    syncMessage();
    outputArea.value = "";
    setCopyVisible(false);
    clearError();
    keyArea.focus();
  });

  copyBtn?.addEventListener("click", () => {
    if (!copyBtn || !outputArea.value) return;
    void copyWithFeedback(copyBtn, outputArea.value, strings.copied, undefined, { failedLabel: strings.copyFailed });
  });

  totpCopy?.addEventListener("click", () => {
    if (!totpCopy) return;
    if (!secretArea.value.trim()) {
      showTotpError(strings.totpEmpty);
      return;
    }
    if (!codeArea.value) {
      const operation = startToolOperation("hmac-calculator");
      operation.fail("invalid_input");
      showTotpError(strings.totpInvalid);
      return;
    }
    const operation = startToolOperation("hmac-calculator");
    operation.complete();
    void copyWithFeedback(totpCopy, codeArea.value, strings.copied, undefined, { failedLabel: strings.copyFailed });
  });

  const stop = () => stopTotp();
  window.addEventListener("pagehide", stop, { once: true });
  document.addEventListener("astro:before-swap", stop, { once: true });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init, { once: true });
} else {
  init();
}
