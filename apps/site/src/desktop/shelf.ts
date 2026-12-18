import { formatBytes } from "@/lib/format";
import { SOURCES } from "@/scripts/transfer-specs";
import { ACTIVITY_CONTROLS, frameActivity, type FrameFileOffer, type TransferDelivery } from "./frame-bridge.ts";

interface ShelfActions {
  toolActivity: ReadonlyMap<string, { value: number | null; label: string }>;
  frameFor(id: string): HTMLIFrameElement | null;
  activate(id: string): void;
  showOpenWith(files: File[], x: number, y: number): void;
  handFiles(frame: HTMLIFrameElement, files: File[]): void;
  acceptedMediaType(slug: string, preferred: string): string | null;
  deliverTo(frame: HTMLIFrameElement, delivery: TransferDelivery): void;
}

const FILE_DRAG = "application/x-mdt-shelf-file";
const TEXT_DRAG = "application/x-mdt-transfer";

/** Only a registered result grip supplies a file name and MIME type, never arbitrary dragged HTML. */
function textResult(data: DataTransfer) {
  if (!data.types.includes(TEXT_DRAG)) return null;
  let source: unknown;
  try {
    source = JSON.parse(data.getData(TEXT_DRAG))?.sourceSlug;
  } catch {
    return null;
  }
  if (typeof source !== "string" || !Object.hasOwn(SOURCES, source)) return null;
  const payload = data.getData("text/plain");
  return payload ? { source, payload, mediaType: SOURCES[source]!.mediaType } : null;
}

/** One session, shared across desktops. Only File references live here, never layout data or object URLs. */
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
  const tasks = panel.querySelector<HTMLElement>("[data-shelf-tasks]")!;
  const idle = panel.querySelector<HTMLElement>("[data-shelf-idle]")!;
  const running = panel.querySelector<HTMLElement>("[data-shelf-running]")!;
  const fileTemplate = panel.querySelector<HTMLTemplateElement>("[data-shelf-file]")!;
  const taskTemplate = panel.querySelector<HTMLTemplateElement>("[data-shelf-task]")!;
  const files = new Map<File, HTMLElement>();
  const jobs = new Map<string, HTMLElement>();
  let epoch = 0;
  let drag: { token: string; file: File } | null = null;

  function show(open: boolean): void {
    panel.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    if (open) close.focus({ preventScroll: true });
  }
  toggle.addEventListener("click", () => show(Boolean(panel.hidden)));
  close.addEventListener("click", () => { show(false); toggle.focus(); });
  document.addEventListener("keydown", (event) => {
    if (!panel.hidden && event.key === "Escape") {
      event.preventDefault();
      show(false);
      toggle.focus();
    }
  });
  document.addEventListener("pointerdown", (event) => {
    if (!panel.hidden && !panel.contains(event.target as Node) && !toggle.contains(event.target as Node)) show(false);
  }, true);

  function counts(): void {
    const count = jobs.size || files.size;
    badge.hidden = !count;
    badge.textContent = String(count);
    toggle.classList.toggle("is-running", jobs.size > 0);
    idle.hidden = jobs.size > 0;
    running.textContent = String(jobs.size);
    total.textContent = String(files.size);
    clear.disabled = !files.size;
  }

  function remove(file: File): void {
    files.get(file)?.remove();
    files.delete(file);
  }

  function beginDrag(event: DragEvent, file: File): void {
    if (!event.dataTransfer) return;
    // Script-created File items don't survive native drags in every browser.
    // Keep the bytes inside the desktop, and put only a one-use key on the drag.
    drag = { token: crypto.randomUUID(), file };
    event.dataTransfer.effectAllowed = "copy";
    event.dataTransfer.setData(FILE_DRAG, drag.token);
    panel.classList.add("is-dragging");
  }
  function endDrag(): void {
    drag = null;
    panel.classList.remove("is-dragging");
  }

  function add(file: File, result: boolean): void {
    if (files.has(file)) return;
    const row = fileTemplate.content.firstElementChild!.cloneNode(true) as HTMLElement;
    row.querySelector("bdi")!.textContent = file.name;
    row.querySelector<HTMLElement>("[data-file-input]")!.hidden = result;
    row.querySelector<HTMLElement>("[data-file-result]")!.hidden = !result;
    row.querySelector("[data-file-size]")!.textContent = formatBytes(file.size);
    const open = row.querySelector<HTMLButtonElement>("[data-file-open]")!;
    open.title = `${open.title} ${file.name}`;
    open.addEventListener("click", () => {
      const box = open.getBoundingClientRect();
      show(false);
      actions.showOpenWith([file], box.left, box.top);
    });
    row.querySelector("[data-file-remove]")!.addEventListener("click", () => { remove(file); counts(); });
    row.querySelector("[data-file-download]")!.addEventListener("click", () => {
      const link = document.createElement("a");
      const url = URL.createObjectURL(file);
      link.href = url;
      link.download = file.name;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
    });
    row.addEventListener("dragstart", (event) => beginDrag(event, file));
    files.set(file, row);
    list.prepend(row);
  }
  function addInputs(inputs: Iterable<File>): void {
    for (const file of inputs) add(file, false);
    counts();
  }
  panel.querySelector("[data-shelf-add]")!.addEventListener("click", () => picker.click());
  picker.addEventListener("change", () => {
    if (picker.files) addInputs(picker.files);
    picker.value = "";
  });
  clear.addEventListener("click", () => {
    epoch++;
    files.clear();
    list.replaceChildren();
    error.hidden = true;
    counts();
  });
  for (const zone of [toggle, panel]) {
    zone.addEventListener("dragover", (event) => {
      const types = event.dataTransfer?.types;
      if (types?.includes("Files") || types?.includes(TEXT_DRAG)) event.preventDefault();
    });
    zone.addEventListener("drop", (event) => {
      const data = event.dataTransfer;
      if (!data) return;
      if (data.files.length) addInputs(data.files);
      else {
        const result = textResult(data);
        if (!result) return;
        const { source, mediaType, payload } = result;
        const ext = mediaType === "text/plain" ? "txt" : mediaType.split("/")[1];
        add(new File([payload], `${source}.${ext}`, { type: mediaType }), true);
        counts();
      }
      event.preventDefault();
      show(true);
    });
  }

  function taskControls(id: string) {
    const doc = actions.frameFor(id)?.contentDocument;
    return doc && frameActivity(doc.querySelectorAll<HTMLElement>(ACTIVITY_CONTROLS));
  }

  /** Called alongside the taskbar. Keep the buttons in place as progress changes. */
  function sync(): void {
    for (const [id, row] of jobs) {
      if (actions.toolActivity.has(id) && actions.frameFor(id)) continue;
      jobs.delete(id);
      row.remove();
    }
    for (const [id, { value, label }] of actions.toolActivity) {
      const frame = actions.frameFor(id);
      if (!frame) continue;
      let row = jobs.get(id);
      if (!row) {
        row = taskTemplate.content.firstElementChild!.cloneNode(true) as HTMLElement;
        row.querySelector("bdi")!.textContent = frame.title;
        row.querySelector("[data-task-activate]")!.addEventListener("click", () => {
          show(false);
          actions.activate(id);
        });
        row.querySelector("[data-task-cancel]")!.addEventListener("click", () => taskControls(id)?.cancel?.click());
        row.querySelector("progress")!.setAttribute("aria-label", frame.title);
        jobs.set(id, row);
        tasks.append(row);
      }
      row.querySelector("[data-task-label]")!.textContent = label;
      const cancel = row.querySelector<HTMLButtonElement>("[data-task-cancel]")!;
      const control = taskControls(id)?.cancel;
      cancel.hidden = !control;
      cancel.disabled = !control || control.disabled;
      const progress = row.querySelector("progress")!;
      if (value === null) progress.removeAttribute("value");
      else progress.value = value;
      row.querySelector("[data-task-percent]")!.textContent = value === null ? "" : `${Math.round(value)}%`;
    }
    counts();
  }

  function dropFile(event: DragEvent, id?: string): boolean {
    if (!drag || event.dataTransfer?.getData(FILE_DRAG) !== drag.token) return false;
    event.preventDefault();
    event.stopPropagation();
    const { file } = drag;
    endDrag();
    const target = event.target as Node;
    if (toggle.contains(target) || panel.contains(target)) {
      add(file, true);
      counts();
      show(true);
      return true;
    }
    show(false);
    const frame = id && actions.frameFor(id);
    if (id && frame) {
      actions.activate(id);
      actions.handFiles(frame, [file]);
    } else actions.showOpenWith([file], event.clientX, event.clientY);
    return true;
  }
  document.addEventListener("dragover", (event) => {
    if (drag && event.dataTransfer?.types.includes(FILE_DRAG)) event.preventDefault();
  });
  document.addEventListener("drop", (event) => {
    const target = (event.target as Element).closest<HTMLElement>(".desk-window");
    dropFile(event, target?.dataset.activeId);
  }, true);
  document.addEventListener("dragend", endDrag);

  function attach(frame: HTMLIFrameElement, doc: Document, id: string): void {
    const slug = frame.dataset.toolSlug!;
    const results = new WeakMap<Blob, File>();
    const latest = new WeakMap<HTMLDetailsElement, File>();
    const offers = new WeakMap<HTMLDetailsElement, FrameFileOffer>();

    function collect(offer: FrameFileOffer, blob: Blob): File {
      const { host, name, type } = offer;
      let file = results.get(blob);
      if (!file || file.name !== name) {
        file = new File([blob], name, { type: type || blob.type });
        results.set(blob, file);
      }
      // Live tools update the same output on every edit; don't retain a file per keystroke.
      const old = latest.get(host);
      if (old && old !== file && old.name === name) remove(old);
      latest.set(host, file);
      add(file, true);
      counts();
      return file;
    }
    doc.addEventListener("mdt:file-result", (event) => {
      const offer = (event as CustomEvent<FrameFileOffer>).detail;
      const { host } = offer;
      offers.set(host, offer);
      const summary = host.querySelector("summary")!;
      summary.draggable = true;
      summary.title = fileTemplate.content.firstElementChild!.getAttribute("title")!;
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
      const host = (event.target as Element).closest<HTMLDetailsElement>("[data-result-open-with]");
      if (!host) return;
      const offer = offers.get(host);
      if (!offer) return;
      const file = offer.buildOnDemand ? collect(offer, offer.getBlob()) : latest.get(host);
      if (file) beginDrag(event, file);
      else event.preventDefault();
    });
    doc.addEventListener("dragend", endDrag);
    doc.addEventListener("pointerdown", () => { if (!panel.hidden) show(false); }, true);
    doc.addEventListener("change", (event) => {
      const input = event.target as HTMLInputElement;
      if (input.type === "file" && input.files?.length) addInputs(input.files);
    }, true);
    doc.addEventListener("dragover", (event) => {
      const data = event.dataTransfer;
      if (!data) return;
      if ((drag && data.types.includes(FILE_DRAG)) || (data.types.includes(TEXT_DRAG) && actions.acceptedMediaType(slug, "text/plain"))) {
        event.preventDefault();
        data.dropEffect = "copy";
      }
    }, true);
    doc.addEventListener("drop", (event) => {
      if (dropFile(event, id)) return;
      const data = event.dataTransfer;
      if (!data) return;
      if (data.files.length) {
        // Keep native file drops on the tool's own drop zone intact.
        addInputs(data.files);
        return;
      }
      const result = textResult(data);
      if (!result) return;
      const { payload } = result;
      const mediaType = actions.acceptedMediaType(slug, result.mediaType);
      if (!mediaType) return;
      event.preventDefault();
      event.stopPropagation();
      actions.activate(id);
      actions.deliverTo(frame, { type: "mdt:transfer-deliver", requestId: crypto.randomUUID(), targetSlug: slug, mediaType, payload });
    }, true);
  }

  return { attach, sync, addInputs };
}
