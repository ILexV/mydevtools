import { FLOW_BINARY_INPUTS, FLOW_ROOTS, SOURCES, TARGETS, canReceive } from "../scripts/transfer-specs.ts";
import { captureFlow, flowIds, incoming, linkProblem, outgoing, parseFlow, type FlowTemplate, type WindowLink } from "./links.ts";
import { isWorkspaceName, MAX_WORKSPACE_NAME, MAX_WORKSPACE_WINDOWS, MAX_WORKSPACES } from "./workspaces.ts";
import "./flows.css";

const STORAGE_KEY = "mdt.desktop.flows.v1";
const SVG = "http://www.w3.org/2000/svg";
interface Step { id: string; slug: string; label: string }
interface SavedFlow { name: string; flow: FlowTemplate }
interface FlowHost {
  text: (key: string) => string;
  tools: readonly { slug: string; title: string }[];
  windows: () => Step[];
  links: () => readonly WindowLink[];
  add: (slug: string) => string | null;
  connect: (from: string, to: string) => void;
  remove: (link: string) => void;
  pause: (link: WindowLink) => void;
  reveal: (id: string) => void;
  run: (id: string, file?: File) => void;
  apply: (flow: FlowTemplate) => string;
  show: (dialog: HTMLDialogElement) => void;
}

type FlowStatus = "running" | "error" | "empty" | "large" | "done";
interface Editor {
  open: (id?: string) => void;
  refresh: () => void;
  update: (id: string) => void;
}
const STATUS: Record<FlowStatus, string> = {
  running: "FlowRunning", error: "FlowFailed", empty: "FlowEmpty", large: "FlowLarge", done: "FlowDone",
};

/** The host retains only a short-lived display preview, never a replayable input. */
export function createFlowEditor(host: FlowHost) {
  const values = new Map<string, { status: FlowStatus; detail: string }>();
  let editor: Editor | undefined;
  return {
    open(id?: string) {
      editor ??= buildEditor(host, values);
      editor.open(id);
    },
    status(id: string, status: FlowStatus, detail = "") {
      values.set(id, { status, detail: detail.length > 4096 ? `${detail.slice(0, 4096)}…` : detail });
      editor?.update(id);
    },
    changed() {
      const links = host.links();
      for (const id of values.keys()) {
        if (!links.some((link) => link.sourceId === id || link.targetId === id)) values.delete(id);
      }
      editor?.refresh();
    },
  };
}

function buildEditor(host: FlowHost, values: Map<string, { status: FlowStatus; detail: string }>) {
  const { text } = host;
  const tools = new Set(host.tools.map((tool) => tool.slug));
  const dialog = document.createElement("dialog");
  dialog.className = "desk-dialog desk-flows";
  dialog.dataset.flowDialog = "";
  dialog.setAttribute("aria-labelledby", "flow-title");
  const element = <K extends keyof HTMLElementTagNameMap>(tag: K, css: string, label?: string) => {
    const node = document.createElement(tag);
    node.className = css;
    if (label) node.textContent = label;
    return node;
  };
  const button = (key: string, click: (event: MouseEvent) => void) => {
    const node = element("button", "ds-btn ds-btn-small", text(key));
    node.type = "button";
    node.dataset.flowAction = key;
    node.addEventListener("click", click);
    return node;
  };
  const head = element("div", "desk-dialog-head");
  const title = element("h2", "", text("FlowTitle"));
  title.id = "flow-title";
  head.append(title, button("Close", () => dialog.close()));
  const body = element("div", "desk-flow-body");
  const bar = element("div", "desk-flow-bar");
  const picker = element("select", "ds-field-select");
  picker.dataset.flowTool = "";
  picker.setAttribute("aria-label", text("FlowAdd"));
  for (const tool of host.tools) {
    if (SOURCES[tool.slug] || TARGETS[tool.slug]) picker.add(new Option(tool.title, tool.slug));
  }
  const add = button("FlowAdd", () => {
    const id = host.add(picker.value);
    if (!id) return;
    const from = pending;
    pending = "";
    selected = id;
    if (from && canReceive(steps.get(from)!.slug, picker.value)) host.connect(from, id);
    render();
    cards.get(id)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  });
  const file = element("input", "");
  file.hidden = true;
  file.type = "file";
  file.dataset.flowFile = "";
  file.addEventListener("change", () => {
    const chosen = file.files?.[0];
    file.value = "";
    if (chosen) runChain(chosen);
  });
  const useFile = button("FlowFile", () => file.click());
  const run = button("FlowRun", () => runChain());
  run.classList.add("ds-btn-primary");
  bar.append(picker, add, file, useFile, run);
  const hint = element("p", "desk-muted", text("FlowHint"));
  const notice = element("p", "desk-muted");
  notice.setAttribute("role", "status");
  const viewport = element("div", "desk-flow-viewport");
  const board = element("div", "desk-flow-board");
  const wires = document.createElementNS(SVG, "svg");
  wires.setAttribute("aria-hidden", "true");
  viewport.append(board);
  const inspector = element("div", "desk-flow-inspector");
  const inspectHead = element("div", "desk-flow-bar");
  const inspectTitle = element("strong", "");
  const reveal = button("Open", () => { dialog.close(); host.reveal(selected); });
  const pause = button("FlowPause", () => {
    const link = incoming(host.links(), selected);
    if (link) host.pause(link);
  });
  const unlink = button("FlowUnlink", () => {
    const link = incoming(host.links(), selected);
    if (link) host.remove(link.id);
  });
  inspectHead.append(inspectTitle, reveal, pause, unlink);
  const preview = element("pre", "desk-flow-value");
  preview.dataset.flowValue = "";
  preview.tabIndex = 0;
  inspector.append(inspectHead, preview);

  const library = element("div", "desk-flow-bar desk-flow-library");
  const name = element("input", "ds-field");
  name.maxLength = MAX_WORKSPACE_NAME;
  name.placeholder = text("FlowName");
  name.setAttribute("aria-label", name.placeholder);
  name.dataset.flowName = "";
  const saved = element("select", "ds-field-select");
  saved.dataset.flowSaved = "";
  saved.setAttribute("aria-label", text("FlowSaved"));
  const save = button("FlowSave", () => {
    const label = name.value.trim();
    if (!isWorkspaceName(label)) { name.focus(); return tell("FlowName", true); }
    const flow = template();
    if (!flow) return;
    const entries = readLibrary();
    if (entries.some((item) => item.name === label)) return tell("FlowDuplicate", true);
    if (entries.length >= MAX_WORKSPACES) return tell("FlowFull", true);
    entries.push({ name: label, flow });
    if (writeLibrary(entries)) {
      name.value = "";
      saved.value = label;
      syncLibrary();
      tell("FlowSaved");
    }
  });
  const load = button("FlowLoad", () => {
    const entry = readLibrary().find((item) => item.name === saved.value);
    if (entry) apply(entry.flow);
  });
  const remove = button("DeleteWorkspace", () => {
    writeLibrary(readLibrary().filter((item) => item.name !== saved.value));
  });
  saved.addEventListener("change", syncLibrary);
  const download = button("FlowExport", () => {
    const flow = template();
    if (!flow) return;
    const anchor = document.createElement("a");
    anchor.download = "mydevtools-flow.json";
    anchor.href = URL.createObjectURL(new Blob([JSON.stringify(flow, null, 2)], { type: "application/json" }));
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(anchor.href), 1000);
  });
  const upload = element("input", "");
  upload.dataset.flowImport = "";
  upload.hidden = true;
  upload.type = "file";
  upload.accept = ".json,application/json";
  upload.addEventListener("change", async () => {
    const chosen = upload.files?.[0];
    upload.value = "";
    if (!chosen) return;
    let flow: FlowTemplate | null = null;
    if (chosen.size <= 65536) {
      try { flow = parseFlow(JSON.parse(await chosen.text()), tools); } catch { /* Invalid JSON or unreadable file. */ }
    }
    if (!flow) return tell("FlowInvalid", true);
    if (dialog.open) apply(flow);
  });
  library.append(name, save, download, upload, button("FlowImport", () => upload.click()), saved, load, remove);
  body.append(bar, hint, viewport, inspector, library, notice);
  dialog.append(head, body);
  document.body.append(dialog);

  const cards = new Map<string, HTMLElement>();
  const steps = new Map<string, Step>();
  let selected = "";
  let pending = "";
  let root = "";
  let edges: readonly WindowLink[] = [];
  let dragging: { id: number; start: HTMLElement; path: SVGPathElement } | undefined;

  function tell(key: string, error = false) {
    notice.classList.toggle("desk-warning", error);
    notice.textContent = text(key);
  }
  function readLibrary(): SavedFlow[] {
    const entries: SavedFlow[] = [];
    try {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
      if (Array.isArray(stored)) for (const item of stored) {
        if (typeof item?.name !== "string" || !isWorkspaceName(item.name)) continue;
        const flow = parseFlow(item.flow, tools);
        if (flow) entries.push({ name: item.name, flow });
        if (entries.length === MAX_WORKSPACES) break;
      }
    } catch { /* Storage disabled or malformed. */ }
    return entries;
  }
  function writeLibrary(entries: SavedFlow[]) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(entries)); }
    catch { tell("FlowStorage", true); return false; }
    listSaved(entries);
    tell("FlowPrivacy");
    return true;
  }
  function listSaved(entries: SavedFlow[]) {
    saved.replaceChildren(new Option(text("FlowSaved"), ""));
    for (const entry of entries) saved.add(new Option(entry.name, entry.name));
    syncLibrary();
  }
  function syncLibrary() {
    load.disabled = remove.disabled = !saved.value;
  }
  function template() {
    if (flowIds(edges, selected).length > MAX_WORKSPACE_WINDOWS) { tell("FlowFull", true); return; }
    return captureFlow(edges, selected, (id) => steps.get(id)!.slug);
  }
  function apply(flow: FlowTemplate) {
    pending = "";
    selected = host.apply(flow);
    render();
    cards.get(selected)?.scrollIntoView({ block: "nearest", inline: "nearest" });
    tell("FlowPrivacy");
  }
  function runChain(input?: File) {
    if (!root) return;
    tell("FlowPrivacy");
    const running = [root];
    for (const id of running) {
      for (const link of edges) {
        if (link.sourceId !== id || link.paused) continue;
        running.push(link.targetId);
        values.delete(link.targetId);
        update(link.targetId);
      }
    }
    host.run(root, input);
  }

  function update(id: string) {
    const card = cards.get(id);
    if (!card || !dialog.open) return;
    const value = values.get(id);
    const paused = incoming(edges, id)?.paused;
    const status = paused ? text("FlowPaused") : value ? text(STATUS[value.status]) : text("FlowIdle");
    card.dataset.state = paused ? "paused" : value?.status ?? "idle";
    card.querySelector("small")!.textContent = status;
    if (selected === id) preview.textContent = value?.detail ? `${status}\n${value.detail}` : status;
  }
  function select(id: string) {
    selected = id;
    const step = steps.get(id);
    const chain = flowIds(edges, id);
    root = chain.length > 1 ? chain[0] : "";
    const slug = steps.get(root)?.slug;
    save.disabled = download.disabled = run.disabled = !root;
    useFile.disabled = !slug || !(TARGETS[slug] || FLOW_ROOTS[slug] || FLOW_BINARY_INPUTS[slug]);
    inspector.hidden = !step;
    inspectTitle.textContent = step?.label ?? "";
    const link = incoming(edges, id);
    pause.hidden = unlink.hidden = !link;
    pause.textContent = text(link?.paused ? "FlowResume" : "FlowPause");
    for (const [key, card] of cards) {
      card.classList.toggle("is-selected", key === id);
      card.classList.toggle("is-related", !!root && chain.includes(key));
    }
    update(id);
  }
  function chooseOutput(id: string) {
    pending = id;
    for (const [key, card] of cards) {
      card.classList.toggle("is-connecting", key === pending);
      const input = card.querySelector<HTMLButtonElement>("[data-flow-in]");
      if (input) input.disabled = !id || !canReceive(steps.get(id)!.slug, steps.get(key)!.slug) || !!linkProblem(host.links(), id, key);
    }
    for (const option of picker.options) option.disabled = !!id && !canReceive(steps.get(id)!.slug, option.value);
    if (picker.selectedOptions[0]?.disabled) picker.selectedIndex = [...picker.options].findIndex((option) => !option.disabled);
    tell(id ? "FlowConnect" : "FlowPrivacy");
  }
  function connect(id: string) {
    const from = pending;
    if (!from || !steps.has(id) || !canReceive(steps.get(from)!.slug, steps.get(id)!.slug) || linkProblem(host.links(), from, id)) {
      tell("FlowIncompatible", true);
      return;
    }
    pending = "";
    selected = id;
    host.connect(from, id);
    cards.get(id)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  function pathBetween(path: SVGPathElement, start: HTMLElement, x: number, y: number) {
    const box = start.getBoundingClientRect();
    const origin = board.getBoundingClientRect();
    const left = box.left + box.width / 2 - origin.left;
    const top = box.top + box.height / 2 - origin.top;
    const right = x - origin.left;
    const bottom = y - origin.top;
    const curve = Math.max(24, (right - left) / 2);
    path.setAttribute("d", `M${left} ${top} C${left + curve} ${top} ${right - curve} ${bottom} ${right} ${bottom}`);
  }
  function draw() {
    if (!dialog.open) return;
    wires.replaceChildren();
    for (const link of edges) {
      const start = cards.get(link.sourceId)!.querySelector<HTMLElement>("[data-flow-out]")!;
      const end = cards.get(link.targetId)!.querySelector<HTMLElement>("[data-flow-in]")!.getBoundingClientRect();
      const path = document.createElementNS(SVG, "path");
      pathBetween(path, start, end.left + end.width / 2, end.top + end.height / 2);
      path.classList.toggle("is-paused", !!link.paused);
      wires.append(path);
    }
    if (dragging) wires.append(dragging.path);
  }
  const observer = new ResizeObserver(draw);
  dialog.addEventListener("animationend", draw);
  board.addEventListener("pointermove", (event) => {
    if (dragging?.id === event.pointerId) pathBetween(dragging.path, dragging.start, event.clientX, event.clientY);
  });
  board.addEventListener("pointerup", (event) => {
    if (dragging?.id !== event.pointerId) return;
    const hit = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-flow-node]");
    dragging.path.remove();
    dragging = undefined;
    if (hit?.dataset.flowNode && hit.dataset.flowNode !== pending) connect(hit.dataset.flowNode);
  });
  board.addEventListener("pointercancel", () => {
    dragging?.path.remove();
    dragging = undefined;
    chooseOutput("");
  });
  dialog.addEventListener("cancel", (event) => {
    if (!pending) return;
    event.preventDefault();
    dragging?.path.remove();
    dragging = undefined;
    chooseOutput("");
  });
  dialog.addEventListener("close", () => {
    observer.disconnect();
    dragging = undefined;
    preview.textContent = "";
    name.value = "";
    cards.clear();
    steps.clear();
    edges = [];
    board.replaceChildren();
  });
  function render() {
    cards.clear();
    steps.clear();
    board.replaceChildren(wires);
    for (const step of host.windows()) if (SOURCES[step.slug] || TARGETS[step.slug]) steps.set(step.id, step);
    edges = host.links().filter((link) => steps.has(link.sourceId) && steps.has(link.targetId));
    if (!steps.has(selected)) selected = edges[0]?.sourceId ?? steps.keys().next().value ?? "";
    if (!steps.has(pending)) pending = "";
    let row = 1;
    const place = (id: string, column: number) => {
      const step = steps.get(id)!;
      const card = element("div", "desk-flow-node");
      card.dataset.flowNode = id;
      card.dataset.flowSlug = step.slug;
      card.style.gridColumn = String(column);
      card.style.gridRow = String(row);
      const main = element("button", "desk-flow-step");
      main.type = "button";
      main.append(element("strong", "", step.label), element("small", ""));
      main.addEventListener("click", () => { select(id); chooseOutput(""); });
      card.append(main);
      if (TARGETS[step.slug]) {
        const input = button("FlowInput", () => connect(id));
        input.className = "desk-flow-port";
        input.dataset.flowIn = id;
        input.setAttribute("aria-label", `${text("FlowInput")} · ${step.label}`);
        input.title = text("FlowInput");
        card.append(input);
      }
      if (SOURCES[step.slug]) {
        const output = button("FlowOutput", (event) => {
          if (event.detail === 0) { select(id); chooseOutput(pending === id ? "" : id); }
        });
        output.className = "desk-flow-port";
        output.dataset.flowOut = id;
        output.setAttribute("aria-label", `${text("FlowOutput")} · ${step.label}`);
        output.title = text("FlowOutput");
        output.addEventListener("pointerdown", (event) => {
          if (event.button !== 0 || dragging) return;
          select(id);
          chooseOutput(id);
          output.setPointerCapture(event.pointerId);
          const path = document.createElementNS(SVG, "path");
          path.classList.add("is-draft");
          wires.append(path);
          dragging = { id: event.pointerId, start: output, path };
        });
        card.append(output);
      }
      cards.set(id, card);
      board.append(card);
      update(id);
      const children = outgoing(edges, id);
      if (!children.length) row++;
      else for (const child of children) place(child.targetId, column + 1);
    };
    for (const id of steps.keys()) if (!incoming(edges, id) && outgoing(edges, id).length) place(id, 1);
    let loose = 0;
    for (const id of steps.keys()) if (!cards.has(id)) {
      const column = loose++ % 3 + 1;
      if (column > 1) row--;
      place(id, column);
    }
    if (!steps.size) board.append(element("p", "desk-muted", text("FlowStart")));
    select(selected);
    chooseOutput(pending);
    draw();
  }
  return {
    open(id?: string) {
      selected = id ?? "";
      pending = "";
      listSaved(readLibrary());
      host.show(dialog);
      render();
      observer.observe(board);
      cards.get(selected)?.scrollIntoView({ block: "nearest", inline: "nearest" });
    },
    refresh() { if (dialog.open) render(); },
    update,
  };
}
