/**
 * Markdown to PDF. Parses GitHub Flavored Markdown with the vendored `marked`
 * build, sanitizes it, colors fenced code with vendored highlight.js, and
 * asks the browser to print a paper sheet (Save as PDF). The PDF is not built
 * in the pdf WASM crate: lopdf does not lay out text, tables or code.
 * Headings in the on-page preview are demoted so the tool title stays the
 * only h1; the printed sheet keeps the original levels. Remote images are
 * dropped so printing does not fetch them. A ```mermaid fence is drawn on the
 * white sheet (light Mermaid theme) before print; math stays source text.
 */
import { demoteHeadings, sanitizeHtml } from "@/tools/markdown-sanitize";
import { drawMermaidFences } from "@/tools/mermaid-draw";
import {
  MARKDOWN_PDF_MAX_BYTES,
  codeLanguage,
  escapeHtmlText,
  looksBinary,
  markdownPdfDocument,
  markdownPdfTitle,
  markdownTooLarge,
  numberCodeLines,
  type MarkdownPdfOptions,
} from "@/tools/markdown-pdf";
import { forgetZoneFiles, rememberZoneFiles } from "@/scripts/page-files";
import { bindDropzone, bindEmptyState, bindLoadExample, setFieldValue, syncEmptyState } from "@/scripts/tool-ui";
import { createAutomaticToolUse } from "@/scripts/analytics/automatic-use";

interface MarkedGlobal {
  parse(src: string, options?: Record<string, unknown>): string;
}

interface Hljs {
  getLanguage(name: string): unknown;
  highlight(code: string, options: { language: string }): { value: string };
}

declare global {
  interface Window {
    marked?: MarkedGlobal;
    hljs?: Hljs;
  }
}

interface Strings {
  example: string;
  renderError: string;
  markedLoadFailed: string;
  highlightLoadFailed: string;
  errorTooLarge: string;
  errorBinary: string;
  errorRead: string;
  printFailed: string;
  mermaidKept: string;
  defaultTitle: string;
  printFrame: string;
}

const MARKED_OPTIONS = { breaks: true, gfm: true, headerIds: true, mangle: false };
const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

let markedLoading: Promise<void> | null = null;
let highlightLoading: Promise<void> | null = null;

/** Load a classic script once. A failed tag is removed so the next call can retry. */
function loadScript(src: string, ready: () => boolean): Promise<void> {
  if (ready()) return Promise.resolve();
  const existing = document.querySelector<HTMLScriptElement>(`script[src="${src}"]`);
  if (existing) {
    if (existing.dataset.loaded === "true" || ready()) return Promise.resolve();
    return new Promise<void>((resolve, reject) => {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error(`Failed to load ${src}`)), { once: true });
    });
  }
  return new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.async = false;
    script.addEventListener("load", () => {
      script.dataset.loaded = "true";
      resolve();
    }, { once: true });
    script.addEventListener("error", () => {
      script.remove();
      reject(new Error(`Failed to load ${src}`));
    }, { once: true });
    document.body.appendChild(script);
  });
}

function ensureMarked(): Promise<void> {
  if (window.marked) return Promise.resolve();
  if (!markedLoading) {
    markedLoading = loadScript(`${BASE}/lib/marked.min.js`, () => Boolean(window.marked)).catch((err: unknown) => {
      markedLoading = null;
      throw err;
    });
  }
  return markedLoading;
}

function ensureHighlight(): Promise<void> {
  if (window.hljs) return Promise.resolve();
  if (!highlightLoading) {
    highlightLoading = loadScript(`${BASE}/lib/highlight.min.js`, () => Boolean(window.hljs)).catch((err: unknown) => {
      highlightLoading = null;
      throw err;
    });
  }
  return highlightLoading;
}

/**
 * Replace fenced code with highlighted HTML (or escaped plain text) and an
 * optional line-number gutter. `textContent` is the source, so a second pass
 * does not color the spans themselves.
 */
function paintCodeBlocks(root: ParentNode, hljs: Hljs | undefined, lineNumbers: boolean): void {
  for (const code of root.querySelectorAll("pre code")) {
    const text = code.textContent ?? "";
    const lang = codeLanguage(code.className);
    const pre = code.parentElement;
    if (pre) {
      if (lang) pre.setAttribute("data-lang", lang);
      else pre.removeAttribute("data-lang");
    }
    let html = hljs && lang && hljs.getLanguage(lang)
      ? hljs.highlight(text, { language: lang }).value
      : escapeHtmlText(text);
    if (hljs && lang && hljs.getLanguage(lang)) code.classList.add("hljs");
    if (lineNumbers) html = numberCodeLines(html);
    code.innerHTML = html;
  }
}

/** Drop http(s) and relative images. A raster data URL is already allowed by the sanitizer. */
function omitRemoteImages(root: ParentNode, doc: Document): void {
  for (const img of Array.from(root.querySelectorAll("img"))) {
    const src = img.getAttribute("src") ?? "";
    if (/^data:image\/(?:png|jpe?g|gif|webp|avif|bmp);base64,/i.test(src)) continue;
    const note = doc.createElement("span");
    note.className = "md-img-omit";
    note.textContent = img.getAttribute("alt") || "";
    img.replaceWith(note);
  }
}

/**
 * Print `html` from a same-origin frame so the dialog saves that sheet, not
 * the tool page. The frame sits off-screen at a real size: a 0×0 frame lays
 * the sheet out in a sliver, and some browsers then print a blank page.
 */
function printHtml(html: string, frameTitle: string): void {
  const iframe = document.createElement("iframe");
  iframe.title = frameTitle;
  iframe.setAttribute("aria-hidden", "true");
  iframe.style.cssText = "position:fixed;left:-10000px;top:0;width:800px;height:1100px;border:0";
  document.body.appendChild(iframe);
  const win = iframe.contentWindow;
  const doc = win?.document;
  if (!win || !doc) {
    iframe.remove();
    throw new Error("print-frame");
  }
  const cleanup = () => iframe.remove();
  win.addEventListener("afterprint", cleanup, { once: true });
  doc.open();
  doc.write(html);
  doc.close();
  window.setTimeout(() => {
    win.focus();
    win.print();
  }, 0);
}

function readStrings(): Strings | null {
  const el = document.querySelector<HTMLScriptElement>("[data-md-pdf-strings]");
  if (!el) return null;
  try {
    return JSON.parse(el.textContent || "{}") as Strings;
  } catch {
    return null;
  }
}

function init(): void {
  const root = document.querySelector<HTMLElement>("[data-md-pdf-tool]");
  if (!root || root.dataset.mdPdfBound === "1") return;
  root.dataset.mdPdfBound = "1";
  const strings = readStrings();
  if (!strings) return;

  const input = root.querySelector<HTMLTextAreaElement>("[data-md-pdf-input]");
  const output = root.querySelector<HTMLElement>("[data-md-pdf-output]");
  const outputPanel = root.querySelector<HTMLElement>("[data-md-pdf-output-panel]");
  const inputHost = root.querySelector<HTMLElement>("[data-md-pdf-input-host]");
  const errorEl = root.querySelector<HTMLElement>("[data-md-pdf-error]");
  const warnEl = root.querySelector<HTMLElement>("[data-md-pdf-warn]");
  const printBtn = root.querySelector<HTMLButtonElement>("[data-md-pdf-print]");
  const fileInput = root.querySelector<HTMLInputElement>("[data-md-pdf-file]");
  const fileName = root.querySelector<HTMLElement>("[data-md-pdf-file-name]");
  const paper = root.querySelector<HTMLSelectElement>("[data-md-pdf-paper]");
  const orientation = root.querySelector<HTMLSelectElement>("[data-md-pdf-orientation]");
  const wrap = root.querySelector<HTMLInputElement>("[data-md-pdf-wrap]");
  const lines = root.querySelector<HTMLInputElement>("[data-md-pdf-lines]");
  const exampleBtn = root.querySelector<HTMLButtonElement>("[data-md-pdf-example]");
  const clearBtn = root.querySelector<HTMLButtonElement>("[data-md-pdf-clear]");
  if (!input || !output || !errorEl || !printBtn || !paper || !orientation || !wrap || !lines) return;

  const lang = root.dataset.lang || "en";
  let exportHtml = "";
  let docTitle = strings.defaultTitle;
  let renderTimer = 0;
  /** A failed diagram leaves the fence. The warning says the PDF keeps the source. */
  let mermaidWarn = false;
  /** Drops a diagram render that finished after a newer preview. */
  let diagramGeneration = 0;
  /** A second Save as PDF cancels the sheet that is still drawing. */
  let printTicket = 0;
  let printing = false;
  const telemetry = createAutomaticToolUse("markdown-to-pdf");
  const syncInput = inputHost ? bindEmptyState(inputHost, input) : () => {};

  function showError(message: string): void {
    errorEl!.textContent = message;
    errorEl!.hidden = false;
  }

  function clearError(): void {
    errorEl!.hidden = true;
    errorEl!.textContent = "";
  }

  function syncPrint(): void {
    printBtn!.disabled = printing || exportHtml.trim() === "";
  }

  function syncWarn(): void {
    if (!warnEl) return;
    if (mermaidWarn) {
      warnEl.textContent = strings!.mermaidKept;
      warnEl.hidden = false;
      return;
    }
    const missingHighlight = !window.hljs;
    warnEl.textContent = missingHighlight ? strings!.highlightLoadFailed : "";
    warnEl.hidden = !missingHighlight;
  }

  function applyWrap(): void {
    output!.classList.toggle("is-wrap", wrap!.checked);
  }

  function sheetOptions(): MarkdownPdfOptions {
    return {
      paper: paper!.value === "letter" ? "letter" : "a4",
      orientation: orientation!.value === "landscape" ? "landscape" : "portrait",
      wrapCode: wrap!.checked,
      title: docTitle,
      lang,
    };
  }

  async function render(track = false): Promise<void> {
    const generation = ++diagramGeneration;
    mermaidWarn = false;
    syncInput();
    if (outputPanel) syncEmptyState(outputPanel, input!.value.length === 0);
    applyWrap();
    const source = input!.value;
    if (source.trim() === "") {
      exportHtml = "";
      output!.replaceChildren();
      clearError();
      syncWarn();
      syncPrint();
      return;
    }
    if (markdownTooLarge(source)) {
      exportHtml = "";
      output!.replaceChildren();
      showError(strings!.errorTooLarge);
      syncWarn();
      syncPrint();
      if (track) telemetry.start()?.fail("invalid_input");
      return;
    }
    if (looksBinary(source)) {
      exportHtml = "";
      output!.replaceChildren();
      showError(strings!.errorBinary);
      syncWarn();
      syncPrint();
      if (track) telemetry.start()?.fail("invalid_input");
      return;
    }

    const operation = track ? telemetry.start() : null;
    try {
      await ensureMarked();
    } catch {
      exportHtml = "";
      output!.textContent = "";
      showError(strings!.markedLoadFailed);
      syncPrint();
      operation?.fail("processing_error");
      return;
    }
    if (!window.hljs) {
      try {
        await ensureHighlight();
      } catch {
        /* Printing still works; code stays one color. */
      }
    }
    syncWarn();
    if (!window.marked) {
      exportHtml = "";
      showError(strings!.markedLoadFailed);
      syncPrint();
      operation?.fail("processing_error");
      return;
    }
    try {
      const fragment = sanitizeHtml(window.marked.parse(source, MARKED_OPTIONS));
      omitRemoteImages(fragment, document);
      paintCodeBlocks(fragment, window.hljs, lines!.checked);
      const holder = document.createElement("div");
      holder.append(fragment.cloneNode(true));
      exportHtml = holder.innerHTML;
      demoteHeadings(fragment);
      output!.replaceChildren(fragment);
      clearError();
      syncPrint();
      operation?.complete();
      if (generation !== diagramGeneration) return;
      // The paper preview is white, so diagrams use the light theme even when
      // the site is dark. Print redraws from exportHtml, which still has the fence.
      void paintSheetDiagrams(generation);
    } catch (error) {
      exportHtml = "";
      const message = error instanceof Error ? error.message : String(error);
      showError(strings!.renderError.replace("{message}", message));
      syncPrint();
      operation?.fail("invalid_input");
    }
  }

  function scheduleRender(track: boolean, delay: number): void {
    window.clearTimeout(renderTimer);
    renderTimer = window.setTimeout(() => {
      void render(track);
    }, delay);
  }

  input.addEventListener("input", (event) => {
    if (event.isTrusted) telemetry.changed();
    scheduleRender(event.isTrusted, event.isTrusted ? 150 : 0);
  });

  lines.addEventListener("change", () => {
    telemetry.changed();
    void render(false);
  });
  wrap.addEventListener("change", () => {
    telemetry.changed();
    applyWrap();
  });
  for (const select of [paper, orientation]) {
    select.addEventListener("change", () => telemetry.changed());
  }

  async function loadFile(file: File): Promise<void> {
    // Captured after the init guard. An async function does not keep that narrowing.
    const ui = strings!;
    const field = input!;
    telemetry.changed();
    if (file.size > MARKDOWN_PDF_MAX_BYTES) {
      showError(ui.errorTooLarge);
      rememberZoneFiles(root!, []);
      return;
    }
    let text: string;
    try {
      text = await file.text();
    } catch {
      showError(ui.errorRead);
      forgetZoneFiles(root!);
      return;
    }
    if (looksBinary(text)) {
      showError(ui.errorBinary);
      forgetZoneFiles(root!);
      return;
    }
    docTitle = markdownPdfTitle(file.name, ui.defaultTitle);
    if (fileName) fileName.textContent = file.name;
    setFieldValue(field, text);
  }

  bindDropzone(root, fileInput, (files) => {
    const file = files[0];
    if (file) void loadFile(file);
  }, { clickToOpen: false });

  /**
   * Draw ```mermaid fences into a copy of the sanitized HTML. The light theme
   * matches the white sheet. A fence that fails stays as source text.
   */
  async function diagramsForPrint(html: string, ticket: number): Promise<string> {
    if (!html.includes("language-mermaid")) {
      mermaidWarn = false;
      syncWarn();
      return html;
    }
    const holder = document.createElement("div");
    holder.hidden = true;
    holder.innerHTML = html;
    document.body.append(holder);
    try {
      const result = await drawMermaidFences(
        holder,
        "default",
        `md-pdf-print-${ticket}`,
        () => ticket === printTicket,
      );
      if (ticket !== printTicket) return html;
      mermaidWarn = result.loadFailed || result.failed.length > 0;
      syncWarn();
      return holder.innerHTML;
    } finally {
      holder.remove();
    }
  }

  async function paintSheetDiagrams(generation: number): Promise<void> {
    const result = await drawMermaidFences(
      output!,
      "default",
      `md-pdf-preview-${generation}`,
      () => generation === diagramGeneration,
    );
    if (generation !== diagramGeneration) return;
    mermaidWarn = result.loadFailed || result.failed.length > 0;
    syncWarn();
  }

  async function printSheet(): Promise<void> {
    const html = exportHtml;
    if (!html || printing) return;
    const ticket = ++printTicket;
    printing = true;
    syncPrint();
    try {
      const body = await diagramsForPrint(html, ticket);
      if (ticket !== printTicket) return;
      printHtml(markdownPdfDocument(body, sheetOptions()), strings!.printFrame);
      clearError();
    } catch {
      if (ticket === printTicket) showError(strings!.printFailed);
    } finally {
      if (ticket === printTicket) {
        printing = false;
        syncPrint();
      }
    }
  }

  printBtn.addEventListener("click", () => {
    void printSheet();
  });

  if (clearBtn) {
    clearBtn.addEventListener("click", () => {
      docTitle = strings.defaultTitle;
      if (fileName) fileName.textContent = "";
      setFieldValue(input, "");
      forgetZoneFiles(root);
    });
  }

  if (exampleBtn) {
    bindLoadExample(exampleBtn, () => {
      docTitle = strings.defaultTitle;
      if (fileName) fileName.textContent = "";
      setFieldValue(input, strings.example);
      forgetZoneFiles(root);
    });
  }

  applyWrap();
  syncPrint();
  void ensureMarked().catch(() => undefined);
  void ensureHighlight().catch(() => undefined);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init, { once: true });
} else {
  init();
}
