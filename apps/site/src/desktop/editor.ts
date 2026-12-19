import type { EditorState, Text } from "@codemirror/state";
import { loadEditorKit, type EditorLanguage } from "@/scripts/codemirror-loader";
import { STRUCTURED_TARGETS, TEXT_TARGETS } from "@/scripts/transfer-specs";
import { acceptsTextDrop, DROP_INPUT, FILE_DRAG, responseMediaType } from "./drop-data.ts";
import { isLikelyText } from "@/tools/base64";
import { fileExtension, pemArmorKind, toolsForFiles } from "./file-routes.ts";
import "@/styles/codemirror.css";
import "./editor.css";

interface EditorHost {
  text(key: string): string;
  phrases: Record<string, string>;
  slugs: ReadonlySet<string>;
  title(slug: string): string;
  button: HTMLButtonElement;
  show(dialog: HTMLDialogElement): void;
  discard(name: string): Promise<boolean>;
  save(original: File | undefined, next: File): void;
  download(file: File): void;
  send(slug: string, value: string | File[], mediaType: string): boolean;
  takeDrag(data: DataTransfer): File[] | null;
}

export interface DeskEditor {
  open(file?: File): void;
  resume(): void;
}

interface DocumentTab {
  original?: File;
  sourceType: string;
  name: string;
  savedName: string;
  saved: Text;
  state: EditorState;
  scroll: number;
  mode: EditorLanguage | "auto";
  bom: boolean;
  newline: string;
  button: HTMLButtonElement;
  close: HTMLButtonElement;
}

const FORMATS: Record<EditorLanguage, { label: string; mime: string; extensions: string[] }> = {
  text: { label: "", mime: "text/plain", extensions: [".txt"] },
  json: { label: "JSON", mime: "application/json", extensions: [".json", ".jsonc", ".jsonl", ".ndjson", ".har", ".geojson"] },
  xml: { label: "XML", mime: "application/xml", extensions: [".xml", ".svg", ".xsd", ".xsl", ".rss"] },
  html: { label: "HTML", mime: "text/html", extensions: [".html", ".htm"] },
  yaml: { label: "YAML", mime: "application/yaml", extensions: [".yaml", ".yml"] },
  javascript: { label: "JavaScript", mime: "text/javascript", extensions: [".js", ".mjs", ".cjs", ".jsx"] },
  typescript: { label: "TypeScript", mime: "text/typescript", extensions: [".ts", ".mts", ".cts", ".tsx"] },
  sql: { label: "SQL", mime: "application/sql", extensions: [".sql"] },
};
const languages = Object.keys(FORMATS) as EditorLanguage[];

/** Content sniffing is bounded even for a very long, single-line document. */
function detectLanguage(name: string, mime: string, doc: Text): EditorLanguage {
  const ext = fileExtension(name);
  const byName = languages.find((lang) => lang !== "text" && FORMATS[lang].extensions.includes(ext));
  if (byName) return byName;
  const type = responseMediaType(mime);
  const byType = languages.find((lang) => lang !== "text" && (FORMATS[lang].mime === mime || FORMATS[lang].mime === type));
  if (byType) return byType;
  const head = doc.sliceString(0, 2048).trimStart();
  if (/^<(?:!doctype\s+html|html|head|body|div|p|span|script|section|main|article|form|table|h[1-6])\b/i.test(head)) return "html";
  if (/^<(?:\?xml|!--|[\w:.-]+[\s/>])/i.test(head)) return "xml";
  if (/^(?:\{\s*["}]|\[\s*(?:[\[\]{"\d-]|true|false|null))/.test(head)) return "json";
  if (/^(?:---(?:\s|$)|(?:-\s+)?[\w.-]+:(?:\s|$))/.test(head)) return "yaml";
  if (/^(?:select|with|insert into|update|delete from|create (?:table|view|index)|alter table|drop table)\s/im.test(head)) return "sql";
  if (/^(?:export\s+)?(?:interface|type|enum|namespace)\s+\w+|\b(?:const|let|var)\s+\w+\s*:/m.test(head)) return "typescript";
  if (/^(?:export\s+)?(?:async\s+)?(?:const|let|var|function|class|import)\s+|=>|^console\./m.test(head)) return "javascript";
  return "text";
}

/** One CodeMirror view. Inactive documents retain immutable state, not a hidden editor tree. */
export async function createDeskEditor(host: EditorHost): Promise<DeskEditor> {
  const { text } = host;
  const kit = await loadEditorKit();
  const dialog = document.createElement("dialog");
  dialog.className = "desk-dialog desk-file-editor";
  dialog.dataset.deskEditor = "";
  dialog.setAttribute("aria-labelledby", "desk-editor-title");
  const head = document.createElement("div");
  head.className = "desk-dialog-head";
  const title = document.createElement("h2");
  title.id = "desk-editor-title";
  title.textContent = text("DeskEditTitle");
  const action = (key: string, run: () => void): HTMLButtonElement => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "ds-btn ds-btn-small";
    button.dataset.editorAction = key;
    button.textContent = text(key);
    button.addEventListener("click", run);
    return button;
  };
  const picker = document.createElement("input");
  picker.type = "file";
  picker.hidden = true;
  picker.multiple = true;
  picker.dataset.editorFiles = "";
  picker.addEventListener("change", () => {
    for (const file of picker.files ?? []) open(file);
    picker.value = "";
  });
  head.append(title, action("DeskEditNew", () => open()), action("Open", () => picker.click()), picker,
    action("DeskEditHide", () => dialog.close()));
  const tabs = document.createElement("div");
  tabs.className = "desk-edit-tabs";
  tabs.setAttribute("role", "tablist");
  tabs.setAttribute("aria-label", text("DeskEditTitle"));
  const toolbar = document.createElement("div");
  toolbar.className = "desk-edit-bar";
  const filename = document.createElement("input");
  filename.className = "ds-field";
  filename.setAttribute("aria-label", text("DeskEditName"));
  filename.dataset.editorName = "";
  filename.autocomplete = "off";
  filename.spellcheck = false;
  const select = (key: string): HTMLSelectElement => {
    const node = document.createElement("select");
    node.className = "ds-field-select";
    node.dataset.editorSelect = key;
    node.setAttribute("aria-label", text(key));
    return node;
  };
  const mode = select("DeskEditLanguage");
  const automatic = new Option(text("DeskEditAuto"), "auto");
  mode.add(automatic);
  for (const lang of languages) mode.add(new Option(FORMATS[lang].label || text("DeskEditPlain"), lang));
  const saveButton = action("DeskEditSave", save);
  saveButton.classList.add("ds-btn-primary");
  saveButton.setAttribute("aria-keyshortcuts", "Control+S Meta+S");
  const download = action("DeskEditDownload", () => {
    if (validName()) host.download(documentFile(active));
  });
  const panel = document.createElement("div");
  panel.id = "desk-edit-panel";
  panel.className = "mdt-cm";
  panel.setAttribute("role", "tabpanel");
  const editor = await kit.createEditor(panel, {
    language: "text", label: text("DeskEditTitle"), phrases: host.phrases,
    onChange() {
      updateDirty(active);
      if (notice.textContent) notice.textContent = "";
      if (active.mode === "auto" || fileExtension(active.name) === ".pem") {
        clearTimeout(detectionTimer);
        detectionTimer = window.setTimeout(() => updateLanguage(false), 200);
      }
    },
  });
  toolbar.append(filename, mode, saveButton, download, action("DeskEditFind", editor.openSearch));
  const footer = document.createElement("div");
  footer.className = "desk-edit-bar";
  const compare = select("DeskEditCompare");
  const send = select("DeskEditSend");
  const notice = document.createElement("span");
  notice.className = "desk-muted";
  notice.setAttribute("role", "status");
  footer.append(compare, send, notice);
  dialog.append(head, tabs, toolbar, panel, footer);
  document.body.append(dialog);

  const documents: DocumentTab[] = [];
  const { view } = editor;
  let active: DocumentTab;
  let language: EditorLanguage = "text";
  let detectionTimer = 0;
  let sequence = 0;
  let queue = Promise.resolve();
  const textTargets = [...host.slugs].filter(acceptsTextDrop);
  let targetsKey = "";

  /** A pristine file keeps its bytes, including mixed line endings. Edited files use the first EOL. */
  function documentFile(tab: DocumentTab): File {
    if (tab === active) updateLanguage(false);
    const type = tab === active ? mediaType() : "text/plain";
    const doc = tab === active ? view.state.doc : tab.state.doc;
    if (tab.original && tab.saved.eq(doc)) {
      if (tab.name === tab.original.name && type === tab.original.type) return tab.original;
      return new File([tab.original], tab.name, { type });
    }
    const value = doc.sliceString(0, undefined, tab.newline);
    return new File(tab.bom ? ["\uFEFF", value] : [value], tab.name, { type });
  }

  function mediaType(): string {
    if (language === "text" && active.original?.name === active.name && active.sourceType) return active.sourceType;
    return FORMATS[language].mime;
  }

  function validName(): boolean {
    if (active.name.trim() && !/[\\/\u0000-\u001F]/.test(active.name) && !/^\.{1,2}$/.test(active.name)) return true;
    notice.textContent = text("DeskEditInvalidName");
    filename.focus();
    return false;
  }

  function save(): void {
    if (!validName()) return;
    const next = documentFile(active);
    host.save(active.original, next);
    if (active.original?.name !== active.name) active.sourceType = "";
    active.original = next;
    active.savedName = next.name;
    active.saved = view.state.doc;
    updateDirty(active);
    notice.textContent = text("DeskEditSaved");
  }

  function updateDirty(tab: DocumentTab): void {
    const dirty = tab.name !== tab.savedName || !tab.saved.eq(view.state.doc);
    const label = tab.name || text("DeskEditName");
    if (tab.button.hasAttribute("data-dirty") !== dirty || tab.button.textContent !== label) {
      tab.button.toggleAttribute("data-dirty", dirty);
      tab.button.textContent = label;
      tab.button.setAttribute("aria-label", dirty ? `${label} · ${text("DeskEditUnsaved")}` : label);
      tab.close.setAttribute("aria-label", `${text("CloseTab")}: ${label}`);
    }
    const anyDirty = dirty || documents.some((item) => item.button.hasAttribute("data-dirty"));
    if (dialog.hasAttribute("data-dirty") === anyDirty) return;
    dialog.toggleAttribute("data-dirty", anyDirty);
    host.button.toggleAttribute("data-dirty", anyDirty);
    host.button.title = anyDirty ? `${text("DeskEditTitle")} · ${text("DeskEditUnsaved")}` : text("DeskEditTitle");
    host.button.setAttribute("aria-label", host.button.title);
  }

  function updateLanguage(switched: boolean): void {
    clearTimeout(detectionTimer);
    const mime = active.original?.name === active.name ? active.sourceType : "";
    const next = active.mode === "auto" ? detectLanguage(active.name, mime, view.state.doc) : active.mode;
    if (switched || next !== language) {
      language = next;
      void editor.setLanguage(next).catch(() => {
        if (language === next) notice.textContent = text("DeskEditLoadError");
      });
    }
    const label = active.mode === "auto" ? `${text("DeskEditAuto")} · ${FORMATS[next].label || text("DeskEditPlain")}` : text("DeskEditAuto");
    if (automatic.text !== label) automatic.text = label;
    updateTargets();
  }

  function updateTargets(): void {
    const { name } = active;
    const type = mediaType();
    const pemArmor = fileExtension(name) === ".pem" ? pemArmorKind(view.state.doc.sliceString(0, 4096)) : null;
    const key = `${name}:${type}:${pemArmor}`;
    if (key === targetsKey) return;
    targetsKey = key;
    const choices = new Set([
      ...STRUCTURED_TARGETS[responseMediaType(type)], ...TEXT_TARGETS,
      ...toolsForFiles([{ name, type, pemArmor }], host.slugs), ...textTargets,
    ]);
    send.replaceChildren(new Option(text("DeskEditSend"), ""));
    for (const slug of choices) if (host.slugs.has(slug)) send.add(new Option(host.title(slug), slug));
  }

  function updateCompare(): void {
    compare.replaceChildren(new Option(text("DeskEditCompare"), ""));
    documents.forEach((tab, index) => {
      if (tab !== active) compare.add(new Option(`${index + 1} · ${tab.name}`, String(index)));
    });
    compare.disabled = documents.length < 2;
  }

  function activate(tab: DocumentTab): void {
    clearTimeout(detectionTimer);
    if (active && active !== tab) {
      active.state = view.state;
      active.scroll = view.scrollDOM.scrollTop;
    }
    if (active !== tab) {
      view.setState(tab.state);
      view.scrollDOM.scrollTop = tab.scroll;
    }
    active = tab;
    for (const item of documents) {
      item.button.tabIndex = item === active ? 0 : -1;
      item.button.setAttribute("aria-selected", String(item === active));
    }
    filename.value = tab.name;
    mode.value = tab.mode;
    panel.setAttribute("aria-labelledby", tab.button.id);
    notice.textContent = "";
    updateLanguage(true);
    updateCompare();
    updateDirty(tab);
    if (!dialog.open) host.show(dialog);
    tab.button.scrollIntoView({ block: "nearest", inline: "nearest" });
    editor.focus();
  }

  async function closeTab(tab: DocumentTab): Promise<void> {
    if (tab.button.hasAttribute("data-dirty") && !await host.discard(tab.name)) return;
    const index = documents.indexOf(tab);
    documents.splice(index, 1);
    tab.button.parentElement?.remove();
    if (!documents.length) {
      createTab("");
      dialog.close();
    } else activate(tab === active ? documents[Math.min(index, documents.length - 1)]! : active);
  }

  function createTab(value: string, original?: File, bom = false): void {
    const id = ++sequence;
    const name = original?.name ?? `${text("DeskEditUntitled")}-${id}.txt`;
    const wrap = document.createElement("div");
    wrap.setAttribute("role", "presentation");
    const button = document.createElement("button");
    button.type = "button";
    button.id = `desk-edit-tab-${id}`;
    button.setAttribute("role", "tab");
    button.setAttribute("aria-controls", panel.id);
    const close = action("CloseTab", () => void closeTab(tab));
    close.className = "desk-win-btn";
    close.textContent = "×";
    const state = editor.createState(value);
    const tab: DocumentTab = {
      original, sourceType: original?.type ?? "", name, savedName: name, saved: state.doc, state, scroll: 0, mode: "auto", bom,
      newline: /\r\n?|\n/.exec(value)?.[0] ?? "\n", button, close,
    };
    button.addEventListener("click", () => activate(tab));
    button.addEventListener("keydown", (event) => {
      if (event.key === "Delete") { event.preventDefault(); void closeTab(tab); return; }
      const n = documents.length;
      const i = documents.indexOf(tab);
      const target = event.key === "ArrowRight" ? (i + 1) % n : event.key === "ArrowLeft" ? (i + n - 1) % n
        : event.key === "Home" ? 0 : event.key === "End" ? n - 1 : -1;
      if (target < 0) return;
      event.preventDefault();
      activate(documents[target]!);
      active.button.focus();
    });
    wrap.append(button, close);
    tabs.append(wrap);
    documents.push(tab);
    activate(tab);
  }

  async function loadFile(file: File): Promise<void> {
    const existing = documents.find((tab) => tab.original === file);
    if (existing) return activate(existing);
    let value: string;
    let bom: boolean;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (!isLikelyText(bytes) || bytes.includes(0)) throw new TypeError();
      bom = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
      value = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      if (!documents.length) createTab("");
      else if (!dialog.open) host.show(dialog);
      notice.textContent = `${file.name}: ${text("DeskEditReadError")}`;
      return;
    }
    createTab(value, file, bom);
  }

  function open(file?: File): void {
    if (file) queue = queue.then(() => loadFile(file));
    else createTab("");
  }

  filename.addEventListener("input", () => {
    active.name = filename.value;
    notice.textContent = "";
    updateDirty(active);
    updateLanguage(false);
  });
  mode.addEventListener("change", () => {
    active.mode = mode.value as DocumentTab["mode"];
    updateLanguage(false);
  });
  compare.addEventListener("change", () => {
    if (!compare.value) return;
    const original = documents[Number(compare.value)]!;
    compare.value = "";
    const pair = [documentFile(original), documentFile(active)];
    if (host.send("text-diff-viewer", pair, "text/plain")) dialog.close();
  });
  send.addEventListener("change", () => {
    const slug = send.value;
    send.value = "";
    if (!slug || !validName()) return;
    if (acceptsTextDrop(slug)) {
      if (host.send(slug, editor.getValue(), DROP_INPUT)) dialog.close();
    } else {
      const file = documentFile(active);
      if (host.send(slug, [file], file.type)) dialog.close();
    }
  });
  dialog.addEventListener("keydown", (event) => {
    event.stopPropagation();
    if (event.altKey || !(event.ctrlKey || event.metaKey)) return;
    const key = event.key.toLowerCase();
    if (key === "s" || key === "o" || key === "f") {
      event.preventDefault();
      if (key === "s") save();
      else if (key === "o") picker.click();
      else if (!event.target || !panel.contains(event.target as Node)) editor.openSearch();
    }
  });
  for (const type of ["dragover", "drop"] as const) {
    dialog.addEventListener(type, (event) => {
      const data = event.dataTransfer;
      if (!data || (!data.types.includes("Files") && !data.types.includes(FILE_DRAG))) return;
      event.preventDefault();
      event.stopPropagation();
      if (type === "drop") for (const file of host.takeDrag(data) ?? data.files) open(file);
    }, true);
  }
  window.addEventListener("beforeunload", (event) => {
    if (!dialog.hasAttribute("data-dirty")) return;
    event.preventDefault();
    event.returnValue = "";
  });
  return { open, resume: () => { if (active) activate(active); } };
}
