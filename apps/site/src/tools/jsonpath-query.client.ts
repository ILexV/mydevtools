/**
 * JSONPath controller. Query is the analytics event. The list shows the first
 * 200 matches; Copy includes every match the query returned.
 */
import { startToolOperation } from "@/scripts/analytics/instrumentation";
import { bindDropzone, copyWithFeedback, setDropzoneHasFile, syncEmptyState } from "@/scripts/tool-ui";
import { LocalToolError } from "@/tools/local-tool-error";
import { queryJsonPath, type JsonPathMatch } from "@/tools/jsonpath";

interface Strings {
  copied: string;
  copyFailed: string;
  empty: string;
  tooLong: string;
  invalidJson: string;
  invalidPath: string;
  readError: string;
  summary: string;
  shown: string;
  noMatches: string;
}

const SHOWN = 200;

function readStrings(): Strings | null {
  const el = document.querySelector<HTMLScriptElement>("[data-jsonpath-strings]");
  if (!el?.textContent) return null;
  try {
    return JSON.parse(el.textContent) as Strings;
  } catch {
    return null;
  }
}

function formatValue(value: unknown): string {
  if (typeof value === "string") return JSON.stringify(value);
  const text = JSON.stringify(value, null, 2);
  return text ?? "null";
}

function init() {
  const root = document.querySelector<HTMLElement>("[data-jsonpath-tool]");
  if (!root || root.dataset.initialized) return;
  const strings = readStrings();
  const expression = root.querySelector<HTMLInputElement>("[data-jsonpath-expression]");
  const documentInput = root.querySelector<HTMLTextAreaElement>("[data-jsonpath-document]");
  const query = root.querySelector<HTMLButtonElement>("[data-jsonpath-query]");
  const error = root.querySelector<HTMLElement>("[data-jsonpath-error]");
  const panel = root.querySelector<HTMLElement>("[data-jsonpath-panel]");
  const summary = root.querySelector<HTMLElement>("[data-jsonpath-summary]");
  const results = root.querySelector<HTMLElement>("[data-jsonpath-results]");
  const copy = root.querySelector<HTMLButtonElement>("[data-jsonpath-copy]");
  const zone = root.querySelector<HTMLElement>("[data-jsonpath-drop]");
  const file = root.querySelector<HTMLInputElement>("[data-jsonpath-file]");
  if (!strings || !expression || !documentInput || !query || !error || !panel || !summary || !results || !copy || !zone || !file) return;
  root.dataset.initialized = "1";

  let clipboard = "";
  // The rendered list is capped; hand off the same complete result as Copy.
  results.addEventListener("mdt:transfer-read", (event) => {
    const detail = (event as CustomEvent<{ length?: number; value?: string; includeValue?: boolean }>).detail;
    detail.length = clipboard.length;
    if (detail.includeValue) detail.value = clipboard;
  });
  const showError = (value: string) => {
    error.textContent = value;
    error.hidden = value.length === 0;
  };
  const clearResults = () => {
    clipboard = "";
    results.replaceChildren();
    summary.textContent = "";
    syncEmptyState(panel, true);
  };
  const failText = (caught: unknown): string => {
    const code = caught instanceof LocalToolError ? caught.code : "invalid-path";
    if (code === "too-long") return strings.tooLong;
    if (code === "invalid-json") return strings.invalidJson;
    if (code === "empty") return strings.empty;
    return strings.invalidPath;
  };

  query.addEventListener("click", () => {
    showError("");
    if (!documentInput.value.trim() || !expression.value.trim()) {
      clearResults();
      showError(strings.empty);
      return;
    }
    if (documentInput.value.length > 1_000_000 || expression.value.length > 2000) {
      clearResults();
      showError(strings.tooLong);
      return;
    }
    const operation = startToolOperation("jsonpath-query");
    try {
      const matches = queryJsonPath(documentInput.value, expression.value);
      paint(matches);
      operation.complete();
    } catch (caught) {
      operation.fail("invalid_input");
      clearResults();
      showError(failText(caught));
    }
  });

  const paint = (matches: JsonPathMatch[]) => {
    clipboard = JSON.stringify(matches.map((match) => ({ path: match.path, value: match.value })), null, 2);
    const visible = matches.slice(0, SHOWN);
    results.replaceChildren(...visible.map((match) => {
      const el = document.createElement("div");
      el.className = "ds-result-row ds-result-row-info";
      const key = document.createElement("span");
      key.className = "ds-result-key";
      key.textContent = match.path;
      const value = document.createElement("span");
      value.className = "ds-result-value";
      value.textContent = formatValue(match.value);
      el.append(key, value);
      return el;
    }));
    summary.textContent = matches.length === 0
      ? strings.noMatches
      : matches.length > SHOWN
        ? strings.shown.replace("{shown}", String(SHOWN)).replace("{total}", String(matches.length))
        : strings.summary.replace("{count}", String(matches.length));
    syncEmptyState(panel, false);
  };

  copy.addEventListener("click", () => {
    void copyWithFeedback(copy, clipboard, strings.copied, 1500, { failedLabel: strings.copyFailed });
  });
  bindDropzone(zone, file, (files) => {
    const chosen = files[0];
    if (!chosen) return;
    if (chosen.size > 1_000_000) {
      showError(strings.tooLong);
      return;
    }
    void chosen.text().then((text) => {
      documentInput.value = text;
      setDropzoneHasFile(zone, true);
      showError("");
    }).catch(() => showError(strings.readError));
  });
  syncEmptyState(panel, true);
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
else init();
