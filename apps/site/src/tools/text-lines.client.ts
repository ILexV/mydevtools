/**
 * Line editor controller. Apply is the analytics event. The result always
 * ends with the chosen line break when at least one line remains.
 */
import { startToolOperation } from "@/scripts/analytics/instrumentation";
import { copyWithFeedback, syncEmptyState } from "@/scripts/tool-ui";
import { transformLines, type LineEnding, type LineSort } from "@/tools/text-lines";

interface Strings {
  copied: string;
  copyFailed: string;
  tooLong: string;
  summary: string;
}

const SORTS: readonly LineSort[] = ["none", "asc", "desc", "numeric", "numeric-desc"];

function readStrings(): Strings | null {
  const el = document.querySelector<HTMLScriptElement>("[data-lines-strings]");
  if (!el?.textContent) return null;
  try {
    return JSON.parse(el.textContent) as Strings;
  } catch {
    return null;
  }
}

function init() {
  const root = document.querySelector<HTMLElement>("[data-lines-tool]");
  if (!root || root.dataset.initialized) return;
  const strings = readStrings();
  const input = root.querySelector<HTMLTextAreaElement>("[data-lines-input]");
  const output = root.querySelector<HTMLTextAreaElement>("[data-lines-output]");
  const apply = root.querySelector<HTMLButtonElement>("[data-lines-apply]");
  const error = root.querySelector<HTMLElement>("[data-lines-error]");
  const panel = root.querySelector<HTMLElement>("[data-lines-panel]");
  const summary = root.querySelector<HTMLElement>("[data-lines-summary]");
  const copy = root.querySelector<HTMLButtonElement>("[data-lines-copy]");
  const trim = root.querySelector<HTMLInputElement>("[data-lines-trim]");
  const unique = root.querySelector<HTMLInputElement>("[data-lines-unique]");
  const dropEmpty = root.querySelector<HTMLInputElement>("[data-lines-empty]");
  const caseSensitive = root.querySelector<HTMLInputElement>("[data-lines-case]");
  const sort = root.querySelector<HTMLSelectElement>("[data-lines-sort]");
  const ending = root.querySelector<HTMLSelectElement>("[data-lines-ending]");
  if (!strings || !input || !output || !apply || !error || !panel || !summary || !copy || !trim || !unique || !dropEmpty || !caseSensitive || !sort || !ending) return;
  root.dataset.initialized = "1";

  const showError = (value: string) => {
    error.textContent = value;
    error.hidden = value.length === 0;
  };
  const clearOutput = () => {
    output.value = "";
    summary.textContent = "";
    syncEmptyState(panel, true);
  };

  apply.addEventListener("click", () => {
    showError("");
    // Empty text is a local preflight: no analytics event and no leftover lines.
    if (input.value.length === 0) {
      clearOutput();
      return;
    }
    if (input.value.length > 1_000_000) {
      clearOutput();
      showError(strings.tooLong);
      return;
    }
    const mode = sort.value;
    if (!SORTS.includes(mode as LineSort)) return;
    const operation = startToolOperation("text-lines");
    try {
      const result = transformLines(input.value, {
        trim: trim.checked,
        unique: unique.checked,
        sort: mode as LineSort,
        caseSensitive: caseSensitive.checked,
        dropEmpty: dropEmpty.checked,
        ending: (ending.value === "crlf" ? "crlf" : "lf") as LineEnding,
      });
      output.value = result.text;
      summary.textContent = strings.summary.replace("{before}", String(result.before)).replace("{after}", String(result.after));
      syncEmptyState(panel, result.text.length === 0 && result.before === 0);
      operation.complete();
    } catch {
      operation.fail("invalid_input");
      clearOutput();
      showError(strings.tooLong);
    }
  });

  copy.addEventListener("click", () => {
    void copyWithFeedback(copy, output.value, strings.copied, 1500, { failedLabel: strings.copyFailed });
  });
  syncEmptyState(panel, true);
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
else init();
