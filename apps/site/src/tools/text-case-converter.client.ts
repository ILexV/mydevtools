/**
 * Text Case Converter client. Case buttons write to the active result pane.
 * Clear empties; Copy writes to clipboard with
 * transient `.is-copied` feedback (localized error if the Clipboard API is
 * unavailable). All transforms come from `text-case.ts` (pure JS).
 * Empty textarea shows a hint + "Load example" (localized sample, on click only).
 */
import { convertCase, type CaseType } from "@/tools/text-case";
import { readOpenText } from "@/scripts/read-open-text";
import { bindTransformResult } from "@/scripts/transform-result";
import { forgetZoneFiles } from "@/scripts/page-files";
import { bindDropzone, bindEmptyState, bindLoadExample, copyWithFeedback, setFieldValue } from "@/scripts/tool-ui";
import { startToolOperation } from "@/scripts/analytics/instrumentation";

interface Strings {
  copied: string;
  copyFailed: string;
  copyFailedShort?: string;
  example?: string;
}

function readStrings(): Strings | null {
  const el = document.querySelector<HTMLScriptElement>("[data-tcc-strings]");
  if (!el) return null;
  try {
    return JSON.parse(el.textContent || "{}") as Strings;
  } catch {
    return null;
  }
}

function init(): void {
  const root = document.querySelector<HTMLElement>("[data-tcc-tool]");
  if (!root) return;
  const raw = readStrings();
  if (!raw) return;
  const strings: Strings = raw;

  const textarea = root.querySelector<HTMLTextAreaElement>("[data-tcc-textarea]");
  if (!textarea) return;
  const input = textarea;
  const errorEl = root.querySelector<HTMLElement>("[data-tcc-error]");
  const inputHost = root.querySelector<HTMLElement>("[data-tcc-input-host]");
  const exampleBtn = root.querySelector<HTMLButtonElement>("[data-tcc-example]");
  const fileDrop = root.querySelector<HTMLElement>("[data-tcc-drop]");
  const fileInput = root.querySelector<HTMLInputElement>("[data-tcc-file]");
  const syncInput = inputHost ? bindEmptyState(inputHost, input) : () => {};
  const result = bindTransformResult(root, input);
  input.addEventListener("input", result.invalidate);
  if (exampleBtn && strings.example) {
    const sample = strings.example;
    bindLoadExample(exampleBtn, () => {
      setFieldValue(input, sample);
      if (fileDrop) forgetZoneFiles(fileDrop);
    });
  }
  const showError = (message: string | null) => {
    if (!errorEl) return;
    errorEl.textContent = message ?? "";
    errorEl.hidden = message === null;
  };

  if (fileDrop && fileInput) {
    bindDropzone(fileDrop, fileInput, (files) => {
      const file = files[0];
      if (!file) return;
      void readOpenText(file).then((result) => {
        if ("error" in result) {
          forgetZoneFiles(fileDrop);
          showError(result.error);
          return;
        }
        showError(null);
        setFieldValue(input, result.text);
      });
    });
  }

  root.addEventListener("click", (e: MouseEvent) => {
    const target = e.target as HTMLElement;
    const caseBtn = target.closest<HTMLButtonElement>("[data-tcc-case]");
    if (caseBtn) {
      e.preventDefault();
      const type = caseBtn.dataset.tccCase as CaseType;
      const operation = startToolOperation("text-case-converter");
      try {
        result.write(convertCase(input.value, type));
        showError(null);
        operation.complete();
      } catch (error) {
        operation.fail("processing_error");
        throw error;
      }
      return;
    }
    if (target.closest("[data-tcc-clear]")) {
      e.preventDefault();
      input.value = "";
      syncInput();
      result.invalidate();
      showError(null);
      if (fileDrop) forgetZoneFiles(fileDrop);
      input.focus();
      return;
    }
    const copyBtn = target.closest<HTMLButtonElement>("[data-tcc-copy]");
    if (copyBtn) {
      e.preventDefault();
      void copyWithFeedback(copyBtn, result.read(), strings.copied, undefined, {
        failedLabel: strings.copyFailedShort,
      }).then((ok) => {
        showError(ok ? null : strings.copyFailed);
      });
    }
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init, { once: true });
} else {
  init();
}
