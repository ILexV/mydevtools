import { acceptsTextDrop, draggedText, FILE_DRAG, responseMediaType, setResultDrag, TEXT_DRAG, type DraggedText, type ResponseDrag } from "./drop-data.ts";
import "./drops.css";

interface DropTarget {
  id?: string;
  slug?: string;
}

interface DropActions {
  text(key: string): string;
  takeDrag(data: DataTransfer): File[] | null;
  beginDrag(event: DragEvent, files: File[]): void;
  receive(event: DragEvent, target: DropTarget, input: File[] | DraggedText): void;
}

const TOOL = '[data-shortcut-id^="tool:"], [data-drop-tool]';
const SURFACE = `${TOOL}, .desk-window, [data-desk-files-target], [data-desk-files-folder], [data-desk-stage]`;

function accepts(data: DataTransfer | null): data is DataTransfer {
  return !!data && (data.types.includes(FILE_DRAG) || data.types.includes("Files") || data.types.includes("text/plain") ||
    data.types.includes("text/uri-list") || data.types.includes("text/html"));
}

export function readText(data: DataTransfer): DraggedText | null {
  return draggedText(data.getData("text/plain"), data.getData(TEXT_DRAG));
}

/** One router across the shell and same-origin tool documents. Native file
 * zones still run first; private file tokens never reach a tool's drop code. */
export function createDesktopDrops(actions: DropActions) {
  let highlighted: HTMLElement | null = null;
  function highlight(node: HTMLElement | null) {
    if (node === highlighted) return;
    highlighted?.classList.remove("is-transfer-target");
    highlighted = node;
    node?.classList.add("is-transfer-target");
    document.body.classList.toggle("is-drop-over", !!node);
  }
  function cleanup(doc: Document) {
    doc.addEventListener("dragleave", (event) => { if (!event.relatedTarget) highlight(null); }, true);
    doc.addEventListener("drop", () => highlight(null), true);
    doc.addEventListener("dragend", () => highlight(null), true);
  }
  cleanup(document);
  document.addEventListener("dragover", (event) => {
    const data = event.dataTransfer;
    if (!accepts(data)) return;
    const surface = (event.target as Element).closest?.<HTMLElement>(SURFACE) ?? null;
    highlight(surface);
    if (event.defaultPrevented) return;
    if (!surface) {
      if (data.types.includes("Files") || data.types.includes("text/uri-list")) {
        event.preventDefault();
        data.dropEffect = "none";
      }
      return;
    }
    event.preventDefault();
    data.dropEffect = "copy";
  });
  document.addEventListener("drop", (event) => {
    const data = event.dataTransfer;
    if (event.defaultPrevented || !accepts(data)) return;
    const surface = (event.target as Element).closest?.<HTMLElement>(SURFACE);
    if (!surface) {
      if (data.types.includes("Files") || data.types.includes("text/uri-list")) event.preventDefault();
      return;
    }
    event.preventDefault();
    const input = actions.takeDrag(data) ?? (data.files.length ? [...data.files] : readText(data));
    if (!input) return;
    const slug = surface.dataset.dropTool ?? surface.dataset.shortcutId?.slice(5);
    actions.receive(event, { slug, id: surface.dataset.activeId }, input);
  });

  function attach(frame: HTMLIFrameElement, doc: Document, id: string) {
    cleanup(doc);
    const slug = frame.dataset.toolSlug!;
    const textTarget = acceptsTextDrop(slug);
    let local = false;
    doc.addEventListener("dragstart", (event) => { local = !event.defaultPrevented; });
    doc.addEventListener("dragend", () => { local = false; });
    // Moving a selection within one editor, sorting pages and reordering rows
    // belong to that tool. A result grip is always an explicit transfer.
    const internal = (data: DataTransfer) => local && !data.types.includes(TEXT_DRAG) && !data.types.includes(FILE_DRAG) && !data.types.includes("text/uri-list");
    const nativeText = (event: DragEvent, data: DataTransfer) => !textTarget && !data.types.includes("text/uri-list") &&
      data.types.includes("text/plain") && !!(event.target as Element).closest?.("input, textarea, .cm-content");
    for (const type of ["dragenter", "dragover"] as const) {
      doc.addEventListener(type, (event) => {
        const data = event.dataTransfer;
        if (!accepts(data) || internal(data)) return;
        highlight(frame.closest<HTMLElement>(".desk-window"));
        event.preventDefault();
        data.dropEffect = "copy";
        // Don't leave a native zone highlighted when our capture handler
        // consumes the corresponding drop before it reaches that zone.
        if (data.types.includes(FILE_DRAG) || (!data.types.includes("Files") && !nativeText(event, data))) event.stopPropagation();
      }, true);
    }
    doc.addEventListener("drop", (event) => {
      const data = event.dataTransfer;
      if (event.defaultPrevented || !accepts(data) || internal(data)) return;
      const files = actions.takeDrag(data);
      if (!files && data.files.length) return; // native tool zone or the bubbling fallback below
      if (!files && nativeText(event, data)) return;
      event.preventDefault();
      event.stopPropagation();
      const input = files ?? readText(data);
      if (input) actions.receive(event, { id, slug }, input);
    }, true);
    doc.addEventListener("drop", (event) => {
      if (event.defaultPrevented || !event.dataTransfer?.files.length) return;
      event.preventDefault();
      actions.receive(event, { id, slug }, [...event.dataTransfer.files]);
    });
    if (slug === "http-client") attachResponse(doc);
  }

  function attachResponse(doc: Document) {
    const download = doc.querySelector<HTMLButtonElement>("[data-http-download]");
    if (!download) return;
    const grip = doc.createElement("button");
    grip.type = "button";
    grip.className = "ds-btn ds-btn-small ds-btn-ghost mdt-transfer-drag";
    grip.dataset.httpDrag = "";
    grip.textContent = "⠿";
    grip.title = actions.text("TransferDragResponse");
    grip.setAttribute("aria-label", grip.title);
    grip.draggable = true;
    const sync = () => { grip.hidden = download.disabled; };
    new MutationObserver(sync).observe(download, { attributeFilter: ["disabled"] });
    sync();
    download.after(grip);
    doc.addEventListener("dragstart", (event) => {
      const target = event.target as Node;
      if (target !== grip && (target.nodeType !== Node.ELEMENT_NODE || !(target as Element).matches("[data-http-media-preview] img"))) return;
      const detail: ResponseDrag = {};
      download.dispatchEvent(new CustomEvent("mdt:response-drag", { detail }));
      const data = event.dataTransfer;
      if (!data) return event.preventDefault();
      data.clearData();
      if (detail.text) setResultDrag(data, "http-client", responseMediaType(detail.text.mime), detail.text.value);
      else if (detail.file) actions.beginDrag(event, [detail.file]);
      else event.preventDefault();
    });
  }
  return { attach };
}
