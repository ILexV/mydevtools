import { formatBytes } from "@/lib/format";
import { sanitizeEntryPath, uniquePath } from "@/tools/archive-format";
import { DeskFileTree } from "./desk-file-tree.ts";
import { readDeskEntries, writeDeskEntries, type DeskEntry } from "./desk-file-store.ts";
import { fileExtension } from "./file-routes.ts";
import { fileKind, renderPreview } from "./shelf-preview.ts";
import { arrangeShortcuts, type ShortcutLayout } from "./shortcuts.ts";
import type { ShortcutCell, ShortcutPositions } from "./types.ts";
import "./desk-files.css";

type Action = { kind: "item"; label: string; run: () => void };
type Point = Pick<DragEvent, "clientX" | "clientY">;
interface FileActions {
  stage: HTMLElement;
  iconHost: HTMLElement;
  text(key: string): string;
  glyph(name: string, size?: number): string;
  svgWrap(body: string, size?: number): string;
  cellAt(x: number, y: number): ShortcutCell | null;
  renderIcons(): void;
  deselectShortcuts(): void;
  showMenu(items: Action[], x: number, y: number): void;
  showToast(message: string): void;
  showDeskDialog(dialog: HTMLDialogElement): void;
  showOpenWith(files: File[], x: number, y: number): void;
  openDeskEditor(file: File): void;
  download(file: File): void;
  drag(event: DragEvent, files: File[]): void;
  takeDrag(data: DataTransfer): void;
}

const ENTRY_DRAG = "application/x-mdt-desk-entry";
const TOOL_TARGET = '.desk-window, [data-drop-tool], [data-shortcut-id^="tool:"]';

export function createDeskFiles(actions: FileActions) {
  const { text, iconHost, stage, glyph } = actions;
  const tree = new DeskFileTree();
  const grid: { ids: string[]; positions: ShortcutPositions } = { ids: [], positions: {} };
  const panel = document.createElement("section");
  panel.className = "desk-pop desk-files-folder";
  panel.hidden = true;
  const notice = document.createElement("div");
  notice.className = "desk-layout-notice desk-files-undo";
  notice.role = "status";
  notice.hidden = true;
  const undoButton = button("UndoLayout", undo);
  undoButton.dataset.deskFileUndo = "";
  notice.append(text("DeskFilesRemoved"), undoButton, closeButton(() => { notice.hidden = true; }));
  document.body.append(panel, notice);
  let current: string | null = null;
  let dragged: DeskEntry | undefined;
  let hover: HTMLElement | undefined;
  let noticeTimer = 0;
  const committed = new Map<string, DeskEntry>();
  let writing = false;
  let pending = false;

  void readDeskEntries().then((records) => {
    if (!records.length) return;
    tree.restore(records);
    for (const item of records) committed.set(item.id, item);
    paint();
  }, () => actions.showToast(text("DeskFilesStorageError")));

  // Compare object identity: editing one saved file never rewrites other blobs.
  async function persist() {
    if (writing) { pending = true; return; }
    const put: DeskEntry[] = [];
    const remove: string[] = [];
    for (const id of tree.kept) {
      const item = tree.entries.get(id)!;
      if (item !== committed.get(id)) put.push(item);
    }
    for (const id of committed.keys()) if (!tree.kept.has(id)) remove.push(id);
    if (!put.length && !remove.length) return;
    writing = true;
    try {
      await writeDeskEntries(put, remove);
      for (const item of put) committed.set(item.id, item);
      for (const id of remove) committed.delete(id);
      refreshBadges();
    } catch {
      for (const item of put) if (!committed.has(item.id)) tree.kept.delete(item.id);
      for (const id of remove) if (tree.entries.has(id)) tree.kept.add(id);
      actions.showToast(text("DeskFilesStorageError"));
      refreshBadges();
    } finally {
      writing = false;
      if (pending) { pending = false; void persist(); }
    }
  }

  function refreshBadges() {
    for (const node of document.querySelectorAll<HTMLElement>("[data-desk-file]")) {
      const item = tree.entries.get(node.dataset.deskFile!);
      if (item) badge(node, item);
    }
  }
  function badge(node: HTMLElement, item: DeskEntry) {
    const saved = committed.get(item.id) === item;
    node.classList.toggle("is-kept", saved);
    const size = item.file ? formatBytes(item.file.size) : text("Folder");
    const description = `${size} · ${text(saved ? "DeskFilesKept" : "DeskFilesTemporary")}\n${text("DeskFilesKeys")}`;
    node.title = `${item.name} · ${description}`;
    node.setAttribute("aria-description", description);
  }
  function paint(focus?: string) {
    grid.ids = [];
    grid.positions = {};
    for (const item of tree.entries.values()) {
      if (item.parent) continue;
      grid.ids.push(item.id);
      if (item.cell) grid.positions[item.id] = item.cell;
    }
    actions.renderIcons();
    if (current && !tree.entries.has(current)) current = null;
    drawFolder();
    if (focus) focusEntry(focus);
  }
  function changed(focus?: string) {
    paint(focus);
    if (tree.kept.size || committed.size || writing) void persist();
  }
  function focusEntry(id: string) {
    const node = document.querySelector<HTMLElement>(`[data-desk-file="${CSS.escape(id)}"]`);
    node?.focus({ preventScroll: true });
    node?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  function button(key: string, run: () => void) {
    const node = document.createElement("button");
    node.type = "button";
    node.className = "ds-btn ds-btn-small";
    node.textContent = text(key);
    node.addEventListener("click", run);
    return node;
  }
  function closeButton(close: () => void) {
    const node = button("Close", close);
    node.className = "desk-win-btn";
    node.title = text("Close");
    node.setAttribute("aria-label", node.title);
    node.innerHTML = glyph("close");
    return node;
  }
  function dialog(title: string) {
    const box = document.createElement("dialog");
    box.className = "desk-dialog desk-files-dialog";
    box.setAttribute("aria-label", title);
    const head = document.createElement("div");
    head.className = "desk-dialog-head";
    const heading = document.createElement("h2");
    heading.textContent = title;
    head.append(heading, closeButton(() => box.close()));
    const body = document.createElement("div");
    body.className = "desk-dialog-body";
    const footer = document.createElement("div");
    footer.className = "desk-dialog-actions";
    box.append(head, body, footer);
    box.addEventListener("close", () => box.remove(), { once: true });
    document.body.append(box);
    return { box, body, footer };
  }

  function nameDialog(parent: string | null, item?: DeskEntry) {
    const title = text(item ? "DeskFilesRename" : "CreateFolder");
    const { box, body, footer } = dialog(title);
    const input = document.createElement("input");
    input.className = "ds-field";
    input.dataset.deskFileName = "";
    input.setAttribute("aria-label", item ? title : text("FolderName"));
    input.required = true;
    input.maxLength = 255;
    input.value = item?.name ?? uniquePath(text("Folder"), tree.names(parent));
    input.addEventListener("input", () => input.setCustomValidity(""));
    body.append(input);
    function apply() {
      const name = input.value.trim();
      if (/[\\/]/.test(name) || sanitizeEntryPath(name).issue) input.setCustomValidity(text("ShelfInvalidName"));
      else if (tree.names(parent, item?.id).has(name.toLowerCase())) input.setCustomValidity(text("DeskFilesExists"));
      if (!input.reportValidity()) return;
      box.close();
      if (item) tree.rename(item, name);
      const id = item?.id ?? tree.add([name], parent)!.id;
      changed(id);
    }
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.isComposing) { event.preventDefault(); apply(); }
    });
    const confirm = button(item ? "Apply" : "CreateFolder", apply);
    confirm.classList.add("ds-btn-primary");
    footer.append(button("Cancel", () => box.close()), confirm);
    actions.showDeskDialog(box);
    input.focus();
    input.setSelectionRange(0, item?.file ? item.name.length - fileExtension(item.name).length : input.value.length);
  }
  function createFolder(parent: string | null) { nameDialog(parent); }

  function preview(item: DeskEntry) {
    const file = item.file!;
    const { box, body, footer } = dialog(`${item.name} · ${formatBytes(file.size)}`);
    box.dataset.deskFilePreview = "";
    const controller = new AbortController();
    box.addEventListener("close", () => controller.abort(), { once: true });
    box.addEventListener("keydown", (event) => {
      if (event.key === " " && event.target === body) { event.preventDefault(); box.close(); }
    });
    body.tabIndex = 0;
    const openWith = button("DeskFilesOpenWith", () => {
      const rect = openWith.getBoundingClientRect();
      box.close();
      actions.showOpenWith([file], rect.left, rect.top);
    });
    footer.append(button("DeskFilesDownload", () => actions.download(file)), openWith,
      button("DeskFilesEdit", () => { box.close(); actions.openDeskEditor(file); }));
    actions.showDeskDialog(box);
    body.focus();
    void renderPreview(file, body, controller.signal, text).catch(() => {
      if (!controller.signal.aborted) body.textContent = text("ShelfUnavailable");
    });
  }
  function open(item: DeskEntry) {
    item.opens++;
    if (item.file) preview(item);
    else navigate(item.id);
  }
  function navigate(parent: string | null) {
    const previous = current;
    current = parent;
    drawFolder();
    if (parent) panel.querySelector<HTMLElement>("[data-desk-file], [data-desk-folder-new]")?.focus();
    else if (previous) focusEntry(tree.parents(previous)[0]!.id);
  }
  function drawFolder() {
    panel.hidden = !current;
    panel.replaceChildren();
    if (!current) return;
    const folder = tree.entries.get(current)!;
    panel.dataset.deskFilesFolder = folder.id;
    panel.setAttribute("aria-label", folder.name);
    const head = document.createElement("div");
    head.className = "desk-pop-head";
    const breadcrumbs = document.createElement("div");
    breadcrumbs.className = "desk-files-path";
    const root = button("Title", () => navigate(null));
    root.dataset.deskFilesTarget = "";
    breadcrumbs.append(root);
    for (const ancestor of tree.parents(current)) {
      const link = button("Folder", () => navigate(ancestor.id));
      link.textContent = ancestor.name;
      link.dataset.deskFilesTarget = ancestor.id;
      breadcrumbs.append("/", link);
    }
    head.append(breadcrumbs, closeButton(() => navigate(null)));
    const toolbar = document.createElement("div");
    toolbar.className = "desk-files-tools";
    const create = button("CreateFolder", () => createFolder(folder.id));
    create.dataset.deskFolderNew = "";
    const picker = document.createElement("input");
    picker.type = "file";
    picker.multiple = true;
    picker.hidden = true;
    picker.addEventListener("change", () => { if (picker.files) add([...picker.files], panel); });
    toolbar.append(create, button("DeskFilesAdd", () => picker.click()), picker);
    const list = document.createElement("div");
    list.className = "desk-files-list";
    for (const child of tree.children(folder.id)) list.append(icon(child));
    if (!list.childElementCount) list.textContent = text("EmptyFolder");
    panel.append(head, toolbar, list);
    breadcrumbs.scrollLeft = breadcrumbs.scrollWidth;
  }
  document.addEventListener("pointerdown", (event) => {
    if (current && !(event.target as Element).closest("[data-desk-files-folder], [data-desk-menu], .desk-files-dialog, .desk-files-undo")) {
      current = null;
      drawFolder();
    }
  });

  function moveDialog(item: DeskEntry) {
    const { box, body, footer } = dialog(text("DeskFilesMove"));
    const select = document.createElement("select");
    select.className = "ds-field-select";
    select.dataset.deskFileMove = "";
    select.setAttribute("aria-label", text("DeskFilesMove"));
    select.add(new Option(text("Title"), ""));
    for (const folder of tree.entries.values()) {
      if (folder.file) continue;
      const path = tree.parents(folder.id);
      if (!path.includes(item)) select.add(new Option(path.map((part) => part.name).join(" / "), folder.id));
    }
    select.value = item.parent ?? "";
    body.append(select);
    footer.append(button("Cancel", () => box.close()), button("Apply", () => {
      box.close();
      const parent = select.value || null;
      if (parent !== item.parent) tree.move(item, parent);
      current = parent;
      changed(item.id);
    }));
    actions.showDeskDialog(box);
  }
  function remove(item: DeskEntry) {
    tree.remove(item);
    changed();
    notice.hidden = false;
    undoButton.focus({ preventScroll: true });
    window.clearTimeout(noticeTimer);
    noticeTimer = window.setTimeout(() => { notice.hidden = true; }, 10000);
  }
  function undo() {
    const restored = tree.undo();
    if (!restored) return;
    notice.hidden = !tree.history.length;
    current = restored.parent;
    changed(restored.id);
  }
  function menu(item: DeskEntry, x: number, y: number) {
    const items: Action[] = [];
    const action = (key: string, run: () => void) => items.push({ kind: "item", label: text(key), run });
    const file = item.file;
    action(file ? "DeskFilesPreview" : "Open", () => open(item));
    if (file) {
      action("DeskFilesEdit", () => { item.opens++; actions.openDeskEditor(file); });
      action("DeskFilesOpenWith", () => { item.opens++; actions.showOpenWith([file], x, y); });
      action("DeskFilesDownload", () => actions.download(file));
    } else action("CreateFolder", () => { navigate(item.id); createFolder(item.id); });
    action("DeskFilesRename", () => nameDialog(item.parent, item));
    action("DeskFilesMove", () => moveDialog(item));
    if (!file || committed.get(item.id) !== item) {
      action(file ? "DeskFilesKeep" : "DeskFilesKeepFolder", () => { tree.keep(item, true); changed(item.id); });
    }
    if (tree.kept.has(item.id)) action("DeskFilesForget", () => { tree.keep(item, false); changed(item.id); });
    action("DeleteWorkspace", () => remove(item));
    actions.showMenu(items, x, y);
  }

  function icon(item: DeskEntry) {
    const node = document.createElement("button");
    node.type = "button";
    node.className = "desk-icon desk-entry";
    node.dataset.deskFile = item.id;
    node.setAttribute("aria-keyshortcuts", "F2 Delete Space Enter");
    node.draggable = true;
    const tile = document.createElement("span");
    tile.className = "desk-tile desk-icon-tile";
    if (item.file) {
      node.dataset.kind = fileKind(item.file);
      tile.innerHTML = actions.svgWrap('<path d="M5 2h6l4 4v12H5zM11 2v5h4M8 10h4M8 13h3"/>');
      const ext = fileExtension(item.name).slice(1);
      if (ext && ext.length <= 5) {
        const mark = document.createElement("span");
        mark.className = "desk-files-ext";
        mark.textContent = ext;
        tile.append(mark);
      }
    } else {
      node.classList.add("is-folder");
      node.dataset.deskFilesTarget = item.id;
      tile.innerHTML = glyph("folder");
    }
    const saved = document.createElement("span");
    saved.className = "desk-icon-fav";
    saved.innerHTML = glyph("check", 11);
    tile.append(saved);
    const label = document.createElement("bdi");
    label.className = "desk-icon-label";
    label.textContent = item.name;
    node.append(tile, label);
    badge(node, item);
    node.addEventListener("focus", actions.deselectShortcuts);
    node.addEventListener("click", (event) => {
      node.focus({ preventScroll: true });
      if (event.detail === 0 || event.detail === 2 || matchMedia("(pointer: coarse)").matches) open(item);
    });
    node.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      event.stopPropagation();
      node.focus({ preventScroll: true });
      menu(item, event.clientX, event.clientY);
    });
    node.addEventListener("keydown", (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (!["F2", "Delete", " "].includes(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.repeat) return;
      if (event.key === "F2") nameDialog(item.parent, item);
      else if (event.key === "Delete") remove(item);
      else open(item);
    });
    node.addEventListener("dragstart", (event) => {
      if (!event.dataTransfer) return;
      dragged = item;
      if (item.file) actions.drag(event, [item.file]);
      event.dataTransfer.setData(ENTRY_DRAG, item.id);
      event.dataTransfer.effectAllowed = "copyMove";
    });
    return node;
  }

  function appendIcons(layout: ShortcutLayout, size: { w: number; h: number }) {
    if (!grid.ids.length) return;
    // A restored shortcut always takes precedence; a hidden one need not push files off screen.
    const { positions } = arrangeShortcuts(grid.ids, grid.positions, layout.columns, layout.rows, layout.positions);
    for (const id of grid.ids) {
      const cell = positions[id]!;
      const node = icon(tree.entries.get(id)!);
      node.style.left = `${cell.column * size.w}px`;
      node.style.top = `${cell.row * size.h}px`;
      node.style.width = `${size.w}px`;
      iconHost.append(node);
    }
  }

  function targetFolder(target?: EventTarget | null) {
    if (!(target instanceof Element)) return null;
    const folder = target.closest<HTMLElement>("[data-desk-files-target]");
    if (folder) return folder.dataset.deskFilesTarget || null;
    return panel.contains(target) ? current : null;
  }
  function highlight(next?: HTMLElement) {
    if (next === hover) return;
    hover?.classList.remove("is-folder-drop");
    hover = next;
    hover?.classList.add("is-folder-drop");
  }
  document.addEventListener("dragover", (event) => {
    if (!dragged) return;
    const target = event.target as Element;
    const folder = target.closest<HTMLElement>("[data-desk-files-target]");
    highlight(folder ?? undefined);
    if ((stage.contains(target) || panel.contains(target)) && !target.closest(TOOL_TARGET)) {
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
    }
  }, true);
  document.addEventListener("dragend", () => { dragged = undefined; highlight(); }, true);
  document.addEventListener("drop", (event) => {
    highlight();
    const data = event.dataTransfer;
    if (!dragged || !data || data.getData(ENTRY_DRAG) !== dragged.id) return;
    const target = event.target as Element;
    if ((!stage.contains(target) && !panel.contains(target)) || target.closest(TOOL_TARGET)) return;
    event.preventDefault();
    event.stopPropagation();
    const item = dragged;
    dragged = undefined;
    // Repainting detaches the drag source before its dragend can bubble to the shelf.
    if (item.file) actions.takeDrag(data);
    const parent = targetFolder(target);
    if (parent && item.parent === parent) return;
    const cell = parent ? undefined : actions.cellAt(event.clientX, event.clientY) ?? undefined;
    if (!tree.move(item, parent, cell)) { actions.showToast(text("DeskFilesCycle")); return; }
    if (current === item.id) current = null;
    changed(item.id);
  }, true);

  function add(files: File[], target?: EventTarget | null, point?: Point) {
    if (!files.length) return;
    const parent = targetFolder(target);
    const cell = !parent && point ? actions.cellAt(point.clientX, point.clientY) ?? undefined : undefined;
    const item = tree.add(files, parent, cell)!;
    changed(item.id);
  }
  function save(original: File | undefined, next: File) {
    tree.save(original, next);
    changed();
  }
  function sort(by: "name" | "category" | "frequency") {
    const compare = new Intl.Collator(document.documentElement.lang, { numeric: true, sensitivity: "base" }).compare;
    const kind = (item: DeskEntry) => item.file ? fileKind(item.file) + fileExtension(item.name) : "";
    const sorted = [...tree.entries.values()].sort((a, b) => {
      const primary = by === "category" ? compare(kind(a), kind(b)) : by === "frequency" ? b.opens - a.opens : 0;
      return primary || compare(a.name, b.name);
    });
    tree.entries.clear();
    for (const item of sorted) tree.entries.set(item.id, item.cell ? { ...item, cell: undefined } : item);
    changed();
  }
  function key(event: KeyboardEvent) {
    const target = event.target as Element;
    if (event.key === "Escape" && current && !target.closest("dialog")) {
      event.preventDefault();
      navigate(null);
      return true;
    }
    if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey || event.key.toLowerCase() !== "z") return false;
    if (!tree.history.length || !(target.closest("[data-desk-file], .desk-files-undo, [data-desk-files-folder]") || (target === document.body && !notice.hidden))) return false;
    event.preventDefault();
    undo();
    return true;
  }
  return { grid, appendIcons, add, createFolder, sort, save, key };
}
