/**
 * Radix converter controller. Convert runs only from the button, after the
 * field is non-empty and within the length cap, then reports one operation.
 */
import { startToolOperation } from "@/scripts/analytics/instrumentation";
import { copyWithFeedback, syncEmptyState } from "@/scripts/tool-ui";
import { LocalToolError } from "@/tools/local-tool-error";
import { convertRadix, type RadixWidth } from "@/tools/radix";

interface Strings {
  copied: string;
  copyFailed: string;
  empty: string;
  badDigit: string;
  badBase: string;
  overflow: string;
  tooLong: string;
  decimal: string;
  binary: string;
  octal: string;
  hex: string;
  target: string;
}

const WIDTHS: readonly RadixWidth[] = [0, 8, 16, 32, 64];

function readStrings(): Strings | null {
  const el = document.querySelector<HTMLScriptElement>("[data-radix-strings]");
  if (!el?.textContent) return null;
  try {
    return JSON.parse(el.textContent) as Strings;
  } catch {
    return null;
  }
}

function message(strings: Strings, error: unknown): string {
  const code = error instanceof LocalToolError ? error.code : "bad-digit";
  if (code === "empty") return strings.empty;
  if (code === "bad-base") return strings.badBase;
  if (code === "overflow") return strings.overflow;
  if (code === "too-long") return strings.tooLong;
  return strings.badDigit;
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
  const root = document.querySelector<HTMLElement>("[data-radix-tool]");
  if (!root || root.dataset.initialized) return;
  const strings = readStrings();
  const input = root.querySelector<HTMLInputElement>("[data-radix-input]");
  const from = root.querySelector<HTMLSelectElement>("[data-radix-from]");
  const to = root.querySelector<HTMLSelectElement>("[data-radix-to]");
  const width = root.querySelector<HTMLSelectElement>("[data-radix-width]");
  const signed = root.querySelector<HTMLInputElement>("[data-radix-signed]");
  const convert = root.querySelector<HTMLButtonElement>("[data-radix-convert]");
  const clear = root.querySelector<HTMLButtonElement>("[data-radix-clear]");
  const error = root.querySelector<HTMLElement>("[data-radix-error]");
  const panel = root.querySelector<HTMLElement>("[data-radix-panel]");
  const results = root.querySelector<HTMLElement>("[data-radix-results]");
  const copy = root.querySelector<HTMLButtonElement>("[data-radix-copy]");
  if (!strings || !input || !from || !to || !width || !signed || !convert || !panel || !results || !copy || !error) return;
  root.dataset.initialized = "1";

  let text = "";
  const showError = (value: string) => {
    error.textContent = value;
    error.hidden = value.length === 0;
  };
  const clearResults = () => {
    results.replaceChildren();
    text = "";
    syncEmptyState(panel, true);
  };

  convert.addEventListener("click", () => {
    showError("");
    const raw = input.value;
    if (!raw.trim()) {
      clearResults();
      showError(strings.empty);
      return;
    }
    if (raw.length > 4096) {
      clearResults();
      showError(strings.tooLong);
      return;
    }
    const fromBase = Number(from.value);
    const toBase = Number(to.value);
    const word = Number(width.value);
    if (!WIDTHS.includes(word as RadixWidth)) return;
    const operation = startToolOperation("radix-converter");
    try {
      const result = convertRadix(raw, fromBase, toBase, word as RadixWidth, signed.checked);
      const lines: [string, string][] = [
        [strings.decimal, result.decimal],
        [strings.binary, result.binary],
        [strings.octal, result.octal],
        [strings.hex, result.hex],
      ];
      if (![2, 8, 10, 16].includes(toBase)) lines.push([strings.target.replace("{base}", String(toBase)), result.target]);
      results.replaceChildren(...lines.map(([label, value]) => row(label, value)));
      text = lines.map(([label, value]) => `${label}: ${value}`).join("\n");
      syncEmptyState(panel, false);
      operation.complete();
    } catch (caught) {
      operation.fail("invalid_input");
      clearResults();
      showError(message(strings, caught));
    }
  });

  clear?.addEventListener("click", () => {
    input.value = "";
    clearResults();
    showError("");
  });

  copy.addEventListener("click", () => {
    void copyWithFeedback(copy, text, strings.copied, 1500, { failedLabel: strings.copyFailed });
  });

  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") convert.click();
  });
  syncEmptyState(panel, true);
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
else init();
