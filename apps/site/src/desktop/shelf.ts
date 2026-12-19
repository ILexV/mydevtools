import { formatBytes } from "@/lib/format";
import { FILE_DRAG, temporaryFile } from "./drop-data.ts";
import { readText } from "./drops.ts";
import type { FrameFileOffer } from "./frame-bridge.ts";
import { createShelfPreview, fileKind, type ShelfFile } from "./shelf-preview.ts";
import { createShelfTasks } from "./shelf-tasks.ts";
import type { DeskAlerts } from "./alerts.ts";
import type { ShelfOperation } from "./shelf-jobs.ts";
import "./shelf.css";

interface ShelfActions {
  text(key: string): string;
  alerts: DeskAlerts;
  addDeskFiles(files: File[]): void;
  glyph(name: string, size: number): string;
  toolLabel(slug: string): string;
  toolActivity: ReadonlyMap<string, { value: number | null; label: string }>;
  frameFor(id: string): HTMLIFrameElement | null;
  activate(id: string): void;
  showOpenWith(files: File[], x: number, y: number): void;
}

/** Shared across desktops in one tab. Neither the files nor their history go into layout data. */
export function createDesktopShelf(actions: ShelfActions) {
  const toggle = document.querySelector<HTMLButtonElement>("[data-desk-shelf]")!;
  const badge = toggle.querySelector<HTMLElement>("[data-shelf-count]")!;
  const panel = document.querySelector<HTMLElement>("[data-shelf-panel]")!;
  const close = panel.querySelector<HTMLButtonElement>("[data-shelf-close]")!;
  const picker = panel.querySelector<HTMLInputElement>("[data-shelf-picker]")!;
  const clear = panel.querySelector<HTMLButtonElement>("[data-shelf-clear]")!;
  const error = panel.querySelector<HTMLElement>("[data-shelf-error]")!;
  const list = panel.querySelector<HTMLElement>("[data-shelf-files]")!;
  const total = panel.querySelector<HTMLElement>("[data-shelf-total]")!;
  const fileTemplate = panel.querySelector<HTMLTemplateElement>("[data-shelf-file]")!;
  const memory = panel.querySelector<HTMLElement>("[data-shelf-memory]")!;
  const search = panel.querySelector<HTMLInputElement>("[data-shelf-search]")!;
  const filter = panel.querySelector<HTMLSelectElement>("[data-shelf-filter]")!;
  const sort = panel.querySelector<HTMLSelectElement>("[data-shelf-sort]")!;
  const group = panel.querySelector<HTMLSelectElement>("[data-shelf-group]")!;
  const all = panel.querySelector<HTMLInputElement>("[data-shelf-all]")!;
  const empty = panel.querySelector<HTMLElement>("[data-shelf-empty]")!;
  const selected = panel.querySelector<HTMLElement>("[data-shelf-selected]")!;
  const openSelected = panel.querySelector<HTMLButtonElement>("[data-shelf-open]")!;
  const pinSelected = document.createElement("button");
  pinSelected.type = "button";
  pinSelected.className = "ds-btn ds-btn-small";
  pinSelected.dataset.shelfDesktop = "";
  pinSelected.textContent = actions.text("DeskFilesPin");
  pinSelected.disabled = true;
  openSelected.after(pinSelected);
  const archive = panel.querySelector<HTMLButtonElement>("[data-shelf-zip]")!;
  const operation = panel.querySelector<HTMLSelectElement>("[data-shelf-operation]")!;
  const run = panel.querySelector<HTMLButtonElement>("[data-shelf-run]")!;
  const sections = panel.querySelectorAll<HTMLElement>("[data-shelf-section]");
  const views = panel.querySelectorAll<HTMLButtonElement>("[data-shelf-view]");
  const { text } = actions;
  const files = new Map<File, ShelfFile>();
  const marked = new Set<ShelfFile>();
  const compare = new Intl.Collator(document.documentElement.lang, { numeric: true, sensitivity: "base" }).compare;
  const clock = new Intl.DateTimeFormat(document.documentElement.lang, { timeStyle: "medium" });
  const roles = {
    input: fileTemplate.content.querySelector("[data-file-input]")!.textContent!,
    result: fileTemplate.content.querySelector("[data-file-result]")!.textContent!,
  };
  const types = { image: text("ShelfImages"), document: text("ShelfDocuments"), binary: text("ShelfOther") };
  let visible: ShelfFile[] = [];
  let epoch = 0;
  let bytes = 0;
  let activeTasks = 0;
  let lastFiles = 0;
  let lastTasks = 0;
  let view = "files";
  let dirty = false;
  let drag: { token: string; files: File[] } | null = null;
  const preview = createShelfPreview(panel, text, (item, name) => {
    const old = item.file;
    // Preserve the old name for an in-flight worker, but not for future hand-offs.
    files.delete(old);
    item.file = new File([old], name, { type: old.type, lastModified: old.lastModified });
    files.set(item.file, item);
    record(item, `${text("ShelfRename")} · ${old.name} → ${name}`);
    nameRow(item);
    refresh();
  });
  const tasks = createShelfTasks(panel, {
    ...actions,
    activate: (id) => { show(false); actions.activate(id); },
    countChanged: (count) => { activeTasks = count; counts(); },
    result: (file, source, inputs, download) => {
      add(file, source, inputs.map((input) => files.get(input)).filter((item): item is ShelfFile => Boolean(item)));
      refresh();
      if (download) save(file);
    },
  });

  function show(open: boolean, next = view): void {
    if (!open || next !== view) preview.close();
    panel.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    if (!open) return;
    view = next;
    for (const section of sections) section.hidden = section.dataset.shelfSection !== view;
    for (const button of views) button.setAttribute("aria-pressed", String(button.dataset.shelfView === view));
    if (view === "files" && dirty) render();
    panel.scrollTop = 0;
    close.focus({ preventScroll: true });
  }
  document.addEventListener("mdt:shelf-open", (event) => {
    show(true, (event as CustomEvent).detail === "tasks" ? "tasks" : "files");
  });
  for (const button of views) button.addEventListener("click", () => show(true, button.dataset.shelfView));
  toggle.addEventListener("click", () => show(!!panel.hidden, activeTasks ? "tasks" : "files"));
  close.addEventListener("click", () => { show(false); toggle.focus(); });
  document.addEventListener("keydown", (event) => {
    if (!panel.hidden && event.key === "Escape") {
      event.preventDefault();
      if (preview.close()) { close.focus(); return; }
      show(false);
      toggle.focus();
    }
  });
  document.addEventListener("pointerdown", (event) => {
    if (!panel.hidden && !panel.contains(event.target as Node) && !toggle.contains(event.target as Node)) show(false);
  }, true);

  function counts() {
    if (lastFiles === files.size && lastTasks === activeTasks) return;
    lastFiles = files.size;
    lastTasks = activeTasks;
    const count = activeTasks || files.size;
    badge.hidden = !count;
    badge.textContent = String(count);
    toggle.classList.toggle("is-running", activeTasks > 0);
    total.textContent = String(files.size);
    clear.disabled = !files.size;
    document.dispatchEvent(new CustomEvent("mdt:shelf-counts", { detail: { files: files.size, tasks: activeTasks } }));
  }

  function selection() {
    let count = 0;
    for (const item of visible) if (marked.has(item)) count++;
    all.disabled = !visible.length;
    all.checked = count > 0 && count === visible.length;
    all.indeterminate = count > 0 && count < visible.length;
    selected.textContent = `${count} / ${visible.length}`;
    pinSelected.disabled = openSelected.disabled = archive.disabled = run.disabled = !count;
  }
  function render() {
    dirty = false;
    const query = search.value.trim().toLocaleLowerCase();
    visible = [];
    for (const item of files.values()) {
      if (query && !item.file.name.toLocaleLowerCase().includes(query) && !item.source.toLocaleLowerCase().includes(query)) continue;
      const role = item.result ? "result" : "input";
      if (filter.value !== "all" && filter.value !== role && filter.value !== fileKind(item.file)) continue;
      visible.push(item);
    }
    switch (sort.value) {
      case "size": visible.sort((a, b) => b.file.size - a.file.size); break;
      case "name": visible.sort((a, b) => compare(a.file.name, b.file.name)); break;
      case "source": visible.sort((a, b) => compare(a.source, b.source)); break;
      default: visible.reverse();
    }
    const fragment = document.createDocumentFragment();
    if (group.value === "none") {
      for (const item of visible) fragment.append(item.row);
    } else {
      const groups = new Map<string, ShelfFile[]>();
      for (const item of visible) {
        const key = group.value === "source" ? item.source : group.value === "type" ? types[fileKind(item.file)] : roles[item.result ? "result" : "input"];
        const items = groups.get(key);
        if (items) items.push(item);
        else groups.set(key, [item]);
      }
      visible.length = 0;
      for (const [key, items] of groups) {
        const heading = document.createElement("li");
        heading.className = "shelf-group";
        heading.textContent = `${key} · ${items.length}`;
        fragment.append(heading);
        for (const item of items) {
          visible.push(item);
          fragment.append(item.row);
        }
      }
    }
    list.replaceChildren(fragment);
    empty.hidden = visible.length > 0;
    selection();
  }
  function refresh() {
    counts();
    memory.textContent = formatBytes(bytes);
    if (panel.hidden || view !== "files") {
      visible.length = 0;
      dirty = true;
    } else render();
  }
  for (const field of [search, filter, group, sort]) {
    field.addEventListener("input", () => { preview.close(); render(); });
  }
  all.addEventListener("change", () => {
    for (const item of visible) {
      if (all.checked) marked.add(item);
      else marked.delete(item);
      item.row.querySelector<HTMLInputElement>("[data-file-select]")!.checked = all.checked;
    }
    selection();
  });
  function chosen() {
    return visible.filter((item) => marked.has(item)).map((item) => item.file);
  }
  function openWith(button: HTMLElement, inputs: File[]) {
    const box = button.getBoundingClientRect();
    show(false);
    actions.showOpenWith(inputs, box.left, box.top);
  }
  openSelected.addEventListener("click", () => openWith(openSelected, chosen()));
  function pin(inputs: File[]) {
    show(false);
    actions.addDeskFiles(inputs);
  }
  pinSelected.addEventListener("click", () => pin(chosen()));
  for (const button of [run, archive]) button.addEventListener("click", () => {
    tasks.enqueue(button === archive ? "zip" : operation.value as ShelfOperation, chosen());
    show(true, "tasks");
  });
  function remove(item: ShelfFile) {
    if (!files.delete(item.file)) return;
    preview.close(item);
    bytes -= item.file.size;
    marked.delete(item);
    item.row.remove();
  }
  function beginDrag(event: DragEvent, inputs: File[]): void {
    if (!event.dataTransfer) return;
    // Native drags do not preserve script-created Files across frames.
    drag = { token: crypto.randomUUID(), files: inputs };
    event.dataTransfer.effectAllowed = "copy";
    event.dataTransfer.setData(FILE_DRAG, drag.token);
    panel.classList.add("is-dragging");
  }
  function endDrag(): void {
    drag = null;
    panel.classList.remove("is-dragging");
  }
  function save(file: File) {
    const link = document.createElement("a");
    const url = URL.createObjectURL(file);
    link.href = url;
    link.download = file.name;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
  function nameRow({ file, row }: ShelfFile) {
    row.querySelector("bdi")!.textContent = file.name;
    row.querySelector("[data-file-select]")!.setAttribute("aria-label", `${text("ShelfSelect")} ${file.name}`);
    const open = row.querySelector<HTMLButtonElement>("[data-file-open]")!;
    open.title = `${fileTemplate.content.querySelector<HTMLButtonElement>("[data-file-open]")!.title} ${file.name}`;
  }
  function record(item: ShelfFile, line: string) {
    if (item.history.length >= 30) item.history.shift();
    item.history.push(`${clock.format()} · ${line}`);
  }
  function add(file: File, origin?: string, inputs: ShelfFile[] = []): ShelfFile {
    const existing = files.get(file);
    if (existing) return existing;
    const row = fileTemplate.content.firstElementChild!.cloneNode(true) as HTMLElement;
    const source = origin || text("ShelfLocal");
    const result = Boolean(origin);
    const item: ShelfFile = { file, source, result, row, history: inputs.length === 1 ? inputs[0]!.history.slice() : [] };
    for (const input of inputs) {
      const line = `${input.file.name} → ${source} → ${file.name}`;
      record(input, line);
      record(item, line);
    }
    if (!inputs.length) record(item, `${source} · ${file.name}`);
    nameRow(item);
    row.querySelector<HTMLElement>("[data-file-input]")!.hidden = result;
    row.querySelector<HTMLElement>("[data-file-result]")!.hidden = !result;
    row.querySelector("[data-file-source]")!.textContent = source;
    row.querySelector("[data-file-size]")!.textContent = formatBytes(file.size);
    const check = row.querySelector<HTMLInputElement>("[data-file-select]")!;
    check.addEventListener("change", () => {
      if (check.checked) marked.add(item);
      else marked.delete(item);
      selection();
    });
    const open = row.querySelector<HTMLButtonElement>("[data-file-open]")!;
    open.addEventListener("click", () => openWith(open, [item.file]));
    row.querySelector("[data-file-preview]")!.addEventListener("click", () => preview.open(item));
    const desktop = document.createElement("button");
    desktop.type = "button";
    desktop.className = "desk-win-btn";
    desktop.dataset.fileDesktop = "";
    desktop.title = text("DeskFilesPin");
    desktop.setAttribute("aria-label", desktop.title);
    desktop.innerHTML = actions.glyph("desktop", 16);
    desktop.addEventListener("click", () => pin([item.file]));
    open.after(desktop);
    row.querySelector("[data-file-remove]")!.addEventListener("click", () => {
      tasks.discard(item.file);
      remove(item);
      refresh();
    });
    row.querySelector("[data-file-download]")!.addEventListener("click", () => save(item.file));
    row.addEventListener("dragstart", (event) => beginDrag(event, marked.has(item) ? chosen() : [item.file]));
    files.set(file, item);
    bytes += file.size;
    return item;
  }
  function addInputs(inputs: Iterable<File>): void {
    const before = files.size;
    for (const file of inputs) add(file);
    if (files.size !== before) refresh();
  }
  panel.querySelector("[data-shelf-add]")!.addEventListener("click", () => picker.click());
  picker.addEventListener("change", () => {
    preview.close();
    if (picker.files) addInputs(picker.files);
    picker.value = "";
  });
  clear.addEventListener("click", () => {
    epoch++;
    tasks.discard();
    preview.close();
    files.clear();
    marked.clear();
    bytes = 0;
    error.hidden = true;
    refresh();
  });
  for (const zone of [toggle, panel]) {
    zone.addEventListener("dragover", (event) => {
      const types = event.dataTransfer?.types;
      if (types?.includes("Files") || types?.includes(FILE_DRAG) || types?.includes("text/plain")) event.preventDefault();
    });
    zone.addEventListener("drop", (event) => {
      const data = event.dataTransfer;
      if (!data) return;
      const inputs = takeDrag(data) ?? data.files;
      if (inputs.length) addInputs(inputs);
      else {
        const result = readText(data);
        if (!result) return;
        add(temporaryFile(result), result.source ? actions.toolLabel(result.source) : undefined);
        refresh();
      }
      event.preventDefault();
      preview.close();
      show(true, "files");
    });
  }

  function takeDrag(data: DataTransfer): File[] | null {
    if (!drag || data.getData(FILE_DRAG) !== drag.token) return null;
    const inputs = drag.files;
    endDrag();
    show(false);
    return inputs;
  }
  document.addEventListener("dragend", endDrag);

  function attach(frame: HTMLIFrameElement, doc: Document, id: string): void {
    const slug = frame.dataset.toolSlug!;
    tasks.attach(doc, id);
    const results = new WeakMap<Blob, WeakRef<ShelfFile>>();
    const latest = new WeakMap<HTMLDetailsElement, WeakRef<ShelfFile>>();
    const offers = new WeakMap<HTMLDetailsElement, FrameFileOffer>();
    const resultImage = doc.querySelector<HTMLImageElement>("[data-ic-result]");
    let imageHost: HTMLDetailsElement | undefined;
    // The divider still slides from the handle or original side. A mouse drag
    // directly on the converted side carries the actual output, not a blob URL.
    resultImage?.addEventListener("pointerdown", (event) => {
      if (imageHost && event.pointerType === "mouse" && event.button === 0) event.stopPropagation();
    });
    let origins: WeakRef<ShelfFile>[] = [];
    function received(inputs: FileList) {
      addInputs(inputs);
      origins = Array.from(inputs, (file) => new WeakRef(files.get(file)!));
    }

    function collect(offer: FrameFileOffer, blob: Blob): ShelfFile {
      const { host, name, type } = offer;
      let item = results.get(blob)?.deref();
      const old = latest.get(host)?.deref();
      if (!item || !files.has(item.file) || (item.file.name !== name && old !== item)) {
        // Replace live output in place, but keep results explicitly renamed by the user.
        if (old && old.file.name === name && !marked.has(old)) remove(old);
        const inputs: ShelfFile[] = [];
        for (const ref of origins) {
          const input = ref.deref();
          if (input && files.has(input.file)) inputs.push(input);
        }
        const file = new File([blob], name, { type: type || blob.type });
        item = add(file, actions.toolLabel(slug), inputs);
        results.set(blob, new WeakRef(item));
        refresh();
      }
      latest.set(host, new WeakRef(item));
      return item;
    }
    doc.addEventListener("mdt:file-result", (event) => {
      const offer = (event as CustomEvent<FrameFileOffer>).detail;
      const { host } = offer;
      offers.set(host, offer);
      const summary = host.querySelector("summary")!;
      summary.draggable = true;
      summary.title = text("TransferDragFile");
      summary.classList.add("mdt-transfer-drag");
      if (resultImage && offer.type.startsWith("image/")) {
        imageHost = host;
        resultImage.draggable = true;
        resultImage.classList.add("mdt-transfer-drag");
        resultImage.title = summary.title;
      }
      const handle = offer.getHandle?.();
      if (handle) {
        const generation = epoch;
        void handle.getFile().then((file) => {
          if (epoch === generation && offers.get(host) === offer) collect(offer, file);
        }, () => { if (epoch === generation) error.hidden = false; });
      } else if (!offer.buildOnDemand) collect(offer, offer.getBlob());
    });
    for (const host of doc.querySelectorAll("[data-result-open-with]")) host.dispatchEvent(new Event("mdt:collect-result"));
    doc.addEventListener("dragstart", (event) => {
      const target = event.target as Element;
      if (target.nodeType !== Node.ELEMENT_NODE) return;
      if (target.matches("[data-imgv-preview], [data-imgr-preview], [data-imgc-preview]")) {
        const file = origins[0]?.deref()?.file;
        if (!file) return event.preventDefault();
        event.dataTransfer?.clearData();
        beginDrag(event, [file]);
        return;
      }
      const host = target === resultImage ? imageHost : target.closest<HTMLDetailsElement>("[data-result-open-with]");
      if (!host) return;
      const offer = offers.get(host);
      if (!offer) return;
      let item = latest.get(host)?.deref();
      if (offer.buildOnDemand || (!offer.getHandle?.() && (!item || !files.has(item.file)))) item = collect(offer, offer.getBlob());
      if (!item || !files.has(item.file)) return event.preventDefault();
      event.dataTransfer?.clearData();
      beginDrag(event, [item.file]);
    });
    doc.addEventListener("dragend", endDrag);
    doc.addEventListener("pointerdown", () => { if (!panel.hidden) show(false); }, true);
    doc.addEventListener("change", (event) => {
      const input = event.target as HTMLInputElement;
      if (input.type === "file" && input.files) received(input.files);
    }, true);
    doc.addEventListener("drop", (event) => {
      const data = event.dataTransfer;
      if (data?.files.length && !data.types.includes(FILE_DRAG)) received(data.files);
    }, true);
  }

  return { attach, sync: tasks.sync, addInputs, beginDrag, takeDrag, save };
}
