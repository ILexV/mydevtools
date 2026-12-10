/**
 * TOML formatter controller. Format and Check each start one operation after
 * the text is non-empty and within the cap. A dropped file only fills the box.
 */
import { startToolOperation } from "@/scripts/analytics/instrumentation";
import { bindDropzone, copyWithFeedback, setDropzoneHasFile, syncEmptyState } from "@/scripts/tool-ui";
import { LocalToolError } from "@/tools/local-tool-error";
import { formatToml } from "@/tools/toml-format";

interface Strings {
  copied: string;
  copyFailed: string;
  empty: string;
  tooLong: string;
  invalid: string;
  invalidAt: string;
  valid: string;
  readError: string;
}

function readStrings(): Strings | null {
  const el = document.querySelector<HTMLScriptElement>("[data-toml-strings]");
  if (!el?.textContent) return null;
  try {
    return JSON.parse(el.textContent) as Strings;
  } catch {
    return null;
  }
}

function init() {
  const root = document.querySelector<HTMLElement>("[data-toml-tool]");
  if (!root || root.dataset.initialized) return;
  const strings = readStrings();
  const input = root.querySelector<HTMLTextAreaElement>("[data-toml-input]");
  const output = root.querySelector<HTMLTextAreaElement>("[data-toml-output]");
  const format = root.querySelector<HTMLButtonElement>("[data-toml-format]");
  const check = root.querySelector<HTMLButtonElement>("[data-toml-check]");
  const error = root.querySelector<HTMLElement>("[data-toml-error]");
  const ok = root.querySelector<HTMLElement>("[data-toml-ok]");
  const panel = root.querySelector<HTMLElement>("[data-toml-panel]");
  const copy = root.querySelector<HTMLButtonElement>("[data-toml-copy]");
  const zone = root.querySelector<HTMLElement>("[data-toml-drop]");
  const file = root.querySelector<HTMLInputElement>("[data-toml-file]");
  if (!strings || !input || !output || !format || !check || !error || !ok || !panel || !copy || !zone || !file) return;
  root.dataset.initialized = "1";

  const show = (el: HTMLElement, value: string) => {
    el.textContent = value;
    el.hidden = value.length === 0;
  };
  const clearStatus = () => {
    show(error, "");
    show(ok, "");
  };
  const invalidText = (caught: unknown): string => {
    if (caught instanceof LocalToolError && caught.code === "too-long") return strings.tooLong;
    if (caught instanceof LocalToolError && caught.line) {
      return strings.invalidAt.replace("{line}", String(caught.line)).replace("{column}", String(caught.column ?? 1));
    }
    return strings.invalid;
  };
  const clearOutput = () => {
    output.value = "";
    syncEmptyState(panel, true);
  };
  const run = (mode: "format" | "check") => {
    clearStatus();
    if (!input.value.trim()) {
      clearOutput();
      show(error, strings.empty);
      return;
    }
    if (input.value.length > 1_000_000) {
      clearOutput();
      show(error, strings.tooLong);
      return;
    }
    const operation = startToolOperation("toml-formatter");
    try {
      const formatted = formatToml(input.value);
      if (mode === "format") {
        output.value = formatted;
        syncEmptyState(panel, false);
      }
      show(ok, strings.valid);
      operation.complete();
    } catch (caught) {
      operation.fail("invalid_input");
      clearOutput();
      show(error, invalidText(caught));
    }
  };

  format.addEventListener("click", () => run("format"));
  check.addEventListener("click", () => run("check"));
  copy.addEventListener("click", () => {
    void copyWithFeedback(copy, output.value, strings.copied, 1500, { failedLabel: strings.copyFailed });
  });
  bindDropzone(zone, file, (files) => {
    const chosen = files[0];
    if (!chosen) return;
    if (chosen.size > 1_000_000) {
      clearStatus();
      show(error, strings.tooLong);
      return;
    }
    void chosen.text().then((text) => {
      input.value = text;
      setDropzoneHasFile(zone, true);
      clearStatus();
    }).catch(() => {
      clearStatus();
      show(error, strings.readError);
    });
  });
  syncEmptyState(panel, true);
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
else init();
