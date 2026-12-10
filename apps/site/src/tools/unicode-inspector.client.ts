/**
 * Unicode inspector controller. Inspect is the only analytics event.
 * Note tokens from the report are replaced with the localized labels.
 */
import { startToolOperation } from "@/scripts/analytics/instrumentation";
import { copyWithFeedback } from "@/scripts/tool-ui";
import { LocalToolError } from "@/tools/local-tool-error";
import { inspectUnicode, type UnicodeReport } from "@/tools/unicode-inspect";

interface Strings {
  copied: string;
  copyFailed: string;
  empty: string;
  tooLong: string;
  changed: string;
  unchanged: string;
  graphemes: string;
  codePoints: string;
  truncated: string;
  nfc: string;
  nfd: string;
  nfkc: string;
  nfkd: string;
  escaped: string;
  notes: Record<string, string>;
}

function readStrings(): Strings | null {
  const el = document.querySelector<HTMLScriptElement>("[data-unicode-strings]");
  if (!el?.textContent) return null;
  try {
    return JSON.parse(el.textContent) as Strings;
  } catch {
    return null;
  }
}

function cell(text: string): HTMLTableCellElement {
  const td = document.createElement("td");
  td.textContent = text;
  return td;
}

function init() {
  const root = document.querySelector<HTMLElement>("[data-unicode-tool]");
  if (!root || root.dataset.initialized) return;
  const strings = readStrings();
  const input = root.querySelector<HTMLTextAreaElement>("[data-unicode-input]");
  const inspect = root.querySelector<HTMLButtonElement>("[data-unicode-inspect]");
  const error = root.querySelector<HTMLElement>("[data-unicode-error]");
  const empty = root.querySelector<HTMLElement>("[data-unicode-empty]");
  const body = root.querySelector<HTMLElement>("[data-unicode-body]");
  const summary = root.querySelector<HTMLElement>("[data-unicode-summary]");
  const forms = root.querySelector<HTMLElement>("[data-unicode-forms]");
  const escaped = root.querySelector<HTMLElement>("[data-unicode-escaped]");
  const rows = root.querySelector<HTMLElement>("[data-unicode-rows]");
  const copy = root.querySelector<HTMLButtonElement>("[data-unicode-copy]");
  if (!strings || !input || !inspect || !error || !empty || !body || !summary || !forms || !escaped || !rows || !copy) return;
  root.dataset.initialized = "1";

  const showError = (value: string) => {
    error.textContent = value;
    error.hidden = value.length === 0;
  };
  const formRow = (label: string, value: string, changed: boolean) => {
    const el = document.createElement("div");
    el.className = "ds-result-row ds-result-row-info";
    const key = document.createElement("span");
    key.className = "ds-result-key";
    key.textContent = label;
    const val = document.createElement("span");
    val.className = "ds-result-value";
    val.textContent = `${value} · ${changed ? strings.changed : strings.unchanged}`;
    el.append(key, val);
    return el;
  };
  const paint = (report: UnicodeReport) => {
    const count = strings.codePoints.replace("{count}", String(report.total));
    const graphs = strings.graphemes.replace("{count}", String(report.graphemes));
    summary.textContent = report.truncated ? `${count} · ${graphs} · ${strings.truncated}` : `${count} · ${graphs}`;
    forms.replaceChildren(
      formRow(strings.nfc, report.nfc, report.nfcChanged),
      formRow(strings.nfd, report.nfd, report.nfdChanged),
      formRow(strings.nfkc, report.nfkc, report.nfkcChanged),
      formRow(strings.nfkd, report.nfkd, report.nfkdChanged),
    );
    escaped.textContent = `${strings.escaped}: ${report.escaped}`;
    rows.replaceChildren(...report.rows.map((item) => {
      const tr = document.createElement("tr");
      const notes = item.notes.map((note) => strings.notes[note] || note).join(", ");
      tr.append(cell(item.char), cell(item.codePoint), cell(item.utf8), cell(item.utf16), cell(notes));
      return tr;
    }));
    empty.hidden = true;
    body.hidden = false;
  };
  const hideReport = () => {
    summary.textContent = "";
    forms.replaceChildren();
    escaped.textContent = "";
    rows.replaceChildren();
    body.hidden = true;
    empty.hidden = false;
  };

  inspect.addEventListener("click", () => {
    showError("");
    if (input.value.length === 0) {
      hideReport();
      showError(strings.empty);
      return;
    }
    if (input.value.length > 100_000) {
      hideReport();
      showError(strings.tooLong);
      return;
    }
    const operation = startToolOperation("unicode-inspector");
    try {
      paint(inspectUnicode(input.value));
      operation.complete();
    } catch (caught) {
      operation.fail("invalid_input");
      hideReport();
      showError(caught instanceof LocalToolError && caught.code === "too-long" ? strings.tooLong : strings.empty);
    }
  });

  copy.addEventListener("click", () => {
    const value = escaped.textContent ?? "";
    const prefix = `${strings.escaped}: `;
    void copyWithFeedback(copy, value.startsWith(prefix) ? value.slice(prefix.length) : value, strings.copied, 1500, { failedLabel: strings.copyFailed });
  });
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
else init();
