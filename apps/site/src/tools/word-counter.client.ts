/**
 * Word Counter client. Recomputes stats on every input (rules in
 * `word-stats.ts`). Text stays in the browser. Paste/copy use the Clipboard
 * API; failures surface a localized error instead of failing silently.
 * Empty textarea shows a hint + "Load example" (localized sample text, on click only).
 */
import { computeStats, readingMinutes } from "@/tools/word-stats";
import { readOpenText } from "@/scripts/read-open-text";
import { forgetZoneFiles } from "@/scripts/page-files";
import { bindDropzone, bindEmptyState, bindLoadExample, copyWithFeedback, setFieldValue } from "@/scripts/tool-ui";
import { createAutomaticToolUse } from "@/scripts/analytics/automatic-use";

interface Strings {
  copied: string;
  copyFailed: string;
  copyFailedShort?: string;
  pasteFailed: string;
  minutes: string;
  example?: string;
}

function readStrings(): Strings | null {
  const el = document.querySelector<HTMLScriptElement>("[data-wc-strings]");
  if (!el) return null;
  try {
    return JSON.parse(el.textContent || "{}") as Strings;
  } catch {
    return null;
  }
}

function init() {
  const root = document.querySelector<HTMLElement>("[data-wc-tool]");
  if (!root) return;
  const raw = readStrings();
  const textareaEl = root.querySelector<HTMLTextAreaElement>("[data-wc-textarea]");
  if (!raw || !textareaEl) return;
  const strings: Strings = raw;
  const textarea = textareaEl;
  const errorEl = root.querySelector<HTMLElement>("[data-wc-error]");

  const els = {
    words: root.querySelector<HTMLElement>("[data-wc-words]"),
    charsSpaces: root.querySelector<HTMLElement>("[data-wc-chars-spaces]"),
    charsNoSpaces: root.querySelector<HTMLElement>("[data-wc-chars-nospaces]"),
    lines: root.querySelector<HTMLElement>("[data-wc-lines]"),
    paragraphs: root.querySelector<HTMLElement>("[data-wc-paragraphs]"),
    sentences: root.querySelector<HTMLElement>("[data-wc-sentences]"),
    reading: root.querySelector<HTMLElement>("[data-wc-reading]"),
    speaking: root.querySelector<HTMLElement>("[data-wc-speaking]"),
  };
  const inputHost = root.querySelector<HTMLElement>("[data-wc-input-host]");
  const exampleBtn = root.querySelector<HTMLButtonElement>("[data-wc-example]");
  const fileDrop = root.querySelector<HTMLElement>("[data-wc-drop]");
  const fileInput = root.querySelector<HTMLInputElement>("[data-wc-file]");
  const syncInput = inputHost ? bindEmptyState(inputHost, textarea) : () => {};
  if (exampleBtn && strings.example) {
    const sample = strings.example;
    bindLoadExample(exampleBtn, () => {
      setFieldValue(textarea, sample);
      if (fileDrop) forgetZoneFiles(fileDrop);
    });
  }
  const nf = new Intl.NumberFormat(document.documentElement.lang || undefined);
  const telemetry = createAutomaticToolUse("word-counter");

  function showError(message: string | null) {
    if (!errorEl) return;
    errorEl.textContent = message ?? "";
    errorEl.hidden = message === null;
  }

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
        setFieldValue(textarea, result.text);
      });
    });
  }

  function render(track = false) {
    const operation = track && textarea.value.trim() ? telemetry.start() : null;
    const s = computeStats(textarea.value);
    if (els.words) els.words.textContent = nf.format(s.words);
    if (els.charsSpaces) els.charsSpaces.textContent = nf.format(s.charsSpaces);
    if (els.charsNoSpaces) els.charsNoSpaces.textContent = nf.format(s.charsNoSpaces);
    if (els.lines) els.lines.textContent = nf.format(s.lines);
    if (els.paragraphs) els.paragraphs.textContent = nf.format(s.paragraphs);
    if (els.sentences) els.sentences.textContent = nf.format(s.sentences);
    if (els.reading) els.reading.textContent = `${nf.format(readingMinutes(s.words, 200))} ${strings.minutes}`;
    if (els.speaking) els.speaking.textContent = `${nf.format(readingMinutes(s.words, 130))} ${strings.minutes}`;
    operation?.complete();
  }

  textarea.addEventListener("input", (event) => {
    showError(null);
    if (event.isTrusted) telemetry.changed();
    render(event.isTrusted);
  });

  root.querySelector<HTMLButtonElement>("[data-wc-clear]")?.addEventListener("click", () => {
    textarea.value = "";
    syncInput();
    showError(null);
    render();
    if (fileDrop) forgetZoneFiles(fileDrop);
    textarea.focus();
  });

  const copyBtn = root.querySelector<HTMLButtonElement>("[data-wc-copy]");
  copyBtn?.addEventListener("click", async () => {
    const ok = await copyWithFeedback(copyBtn, textarea.value, strings.copied, undefined, {
      failedLabel: strings.copyFailedShort,
    });
    showError(ok ? null : strings.copyFailed);
  });

  root.querySelector<HTMLButtonElement>("[data-wc-paste]")?.addEventListener("click", async () => {
    try {
      textarea.value = await navigator.clipboard.readText();
      syncInput();
      showError(null);
      telemetry.changed();
      render(true);
    } catch {
      showError(strings.pasteFailed);
    }
  });

  render();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init, { once: true });
} else {
  init();
}
