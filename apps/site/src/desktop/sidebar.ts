import { LocalAgentClient } from "@/scripts/local-agent";
import "./sidebar.css";

const SIDEBAR_KEY = "mdt.desktop.sidebar.v1";
const EXTRA_LABELS = { files: "SidebarFiles", tasks: "SidebarTasks", notes: "SidebarNotes", agent: "SidebarAgent" } as const;
type Extra = keyof typeof EXTRA_LABELS;
const EXTRAS = Object.keys(EXTRA_LABELS) as Extra[];
const MIN_WIDTH = 264;
const DEFAULT_WIDTH = 336;
const MAX_WIDTH = 640;

interface SidebarPrefs {
  side: "left" | "right";
  width: number;
  pinned: boolean;
  open: boolean;
  hidden: Extra[];
}

function sidebarPrefs(raw: string | null): SidebarPrefs {
  let saved: Partial<SidebarPrefs> | null = null;
  if (raw) {
    try {
      saved = JSON.parse(raw);
    } catch {
      // A damaged preference must not prevent the desktop from opening.
    }
  }
  const hidden = saved?.hidden;
  return {
    side: saved?.side === "left" ? "left" : "right",
    width: typeof saved?.width === "number" && Number.isFinite(saved.width)
      ? Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.round(saved.width))) : DEFAULT_WIDTH,
    pinned: saved?.pinned === true,
    open: saved?.open === true && saved.pinned === true,
    hidden: Array.isArray(hidden) ? EXTRAS.filter((id) => hidden.includes(id)) : [],
  };
}

interface SidebarOptions {
  stage: HTMLElement;
  host: HTMLElement;
  focusMode: boolean;
  text(key: string): string;
  glyph(name: string, size?: number): string;
  svgWrap(body: string, size: number): string;
  readKey(key: string): string | null;
  writeKey(key: string, value: string): void;
  customize(box: DOMRect, items: { kind: "item"; label: string; checked: boolean; run(): void }[]): void;
  renderWidgets(): void;
  resizeDesk(): void;
}

/** Keep the stage itself as the coordinate space for icons, drag, snap and maximized windows. */
export function createDesktopSidebar(options: SidebarOptions) {
  const { stage, host, text, glyph, svgWrap } = options;
  const prefs = sidebarPrefs(options.readKey(SIDEBAR_KEY));
  const area = document.createElement("div");
  area.className = "desk-workarea";
  stage.before(area);
  area.append(stage, host);
  host.id = "desk-sidebar";
  host.setAttribute("aria-label", text("Sidebar"));

  function label(node: HTMLElement, key: string) {
    node.title = text(key);
    node.setAttribute("aria-label", node.title);
  }

  function action(id: string, icon: string, run: () => void) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "desk-win-btn";
    button.setAttribute(`data-sidebar-${id}`, "");
    button.innerHTML = icon;
    button.addEventListener("click", run);
    return button;
  }

  const toggle = action("toggle", svgWrap('<rect x="2" y="3" width="16" height="14" rx="2"/><path d="M12 3v14"/>', 18), () => setOpen(!prefs.open));
  toggle.className = "desk-top-btn";
  toggle.setAttribute("aria-controls", host.id);
  document.querySelector("[data-focus-mode]")!.before(toggle);

  const head = document.createElement("header");
  head.className = "desk-sidebar-head";
  const title = document.createElement("strong");
  title.textContent = text("Sidebar");
  const configure = action("configure", glyph("settings"), () => {
    options.customize(configure.getBoundingClientRect(), EXTRAS.map((id) => ({
      kind: "item", label: text(EXTRA_LABELS[id]), checked: !parts[id].hidden,
      run() {
        prefs.hidden = parts[id].hidden ? prefs.hidden.filter((entry) => entry !== id) : [...prefs.hidden, id];
        sync();
        save();
        configure.focus();
      },
    })));
  });
  label(configure, "SidebarConfigure");
  configure.setAttribute("aria-haspopup", "menu");
  const side = action("side", svgWrap('<path d="M3 10h14M8 5l-5 5 5 5M17 4v12"/>', 16), () => {
    prefs.side = prefs.side === "right" ? "left" : "right";
    sync();
    save();
  });
  const pin = action("pin", svgWrap('<path d="M7 3h6l-1 6 3 3H5l3-3-1-6ZM10 12v5"/>', 17), () => {
    prefs.pinned = !prefs.pinned;
    sync();
    save();
  });
  const close = action("close", glyph("close"), () => setOpen(false));
  label(close, "SidebarHide");
  head.append(title, configure, side, pin, close);

  const content = document.createElement("div");
  content.className = "desk-sidebar-content";
  const widgets = document.createElement("div");
  widgets.className = "desk-sidebar-widgets";
  function shelfLink(id: "files" | "tasks", icon: string) {
    const button = action(id, glyph(icon), () => {
      dismiss();
      document.dispatchEvent(new CustomEvent("mdt:shelf-open", { detail: id }));
    });
    button.className = "desk-widget-item";
    const name = document.createElement("span");
    name.textContent = text(EXTRA_LABELS[id]);
    const count = document.createElement("span");
    count.className = "desk-widget-peek";
    count.textContent = "0";
    button.append(name, count);
    return { button, count };
  }
  const files = shelfLink("files", "folder");
  const tasks = shelfLink("tasks", "zap");
  document.addEventListener("mdt:shelf-counts", (event) => {
    const counts = (event as CustomEvent<{ files: number; tasks: number }>).detail;
    files.count.textContent = String(counts.files);
    tasks.count.textContent = String(counts.tasks);
  });

  // The same textarea survives widget updates and sidebar toggles. Its value never enters prefs.
  const notes = document.createElement("label");
  notes.className = "desk-sidebar-notes";
  notes.textContent = text(EXTRA_LABELS.notes);
  const editor = document.createElement("textarea");
  editor.className = "ds-field-textarea";
  editor.dataset.sidebarNotes = "";
  editor.autocomplete = "off";
  editor.spellcheck = false;
  editor.rows = 4;
  editor.placeholder = text("SidebarNotesHint");
  notes.append(editor);

  const agent = action("agent", glyph("desktop"), () => void checkAgent());
  agent.className = "desk-widget-item";
  agent.title = text("SidebarRefresh");
  const agentLabel = document.createElement("span");
  agentLabel.textContent = text(EXTRA_LABELS.agent);
  const status = document.createElement("span");
  status.role = "status";
  agent.append(agentLabel, status);
  const parts = { files: files.button, tasks: tasks.button, notes, agent };
  content.append(files.button, tasks.button, widgets, notes, agent);
  const grip = document.createElement("div");
  grip.dataset.sidebarResize = "";
  grip.role = "separator";
  grip.tabIndex = 0;
  grip.setAttribute("aria-orientation", "vertical");
  grip.setAttribute("aria-controls", host.id);
  label(grip, "SidebarResize");
  host.append(head, content, grip);

  let focusMode = options.focusMode;
  let maxWidth = MAX_WIDTH;
  let width = prefs.width;
  let reserved = 0;
  let check = 0;
  let drag: { pointer: number; width: number; x: number } | null = null;

  async function checkAgent() {
    if (host.hidden || agent.hidden) return;
    const request = ++check;
    agent.classList.remove("is-connected");
    status.textContent = text("SidebarChecking");
    try {
      // No connection attempt without an existing pairing. Never retain the session in the sidebar.
      const info = await new LocalAgentClient().restore();
      if (request !== check) return;
      agent.classList.toggle("is-connected", !!info);
      status.textContent = info ? `${text("SidebarOnline")} · ${info.version}` : text("SidebarUnpaired");
    } catch {
      if (request === check) status.textContent = text("SidebarUnavailable");
    }
  }
  window.addEventListener("storage", (event) => {
    if (event.key === "mdt.local-agent.session.v1" || event.key === null) void checkAgent();
  });

  function save() {
    options.writeKey(SIDEBAR_KEY, JSON.stringify(prefs));
  }

  function setWidth(value: number) {
    width = Math.min(maxWidth, Math.max(MIN_WIDTH, Math.round(value)));
    host.style.width = `${width}px`;
    grip.setAttribute("aria-valuenow", String(width));
  }

  function sync(focus = focusMode) {
    focusMode = focus;
    const wasHidden = host.hidden || agent.hidden;
    host.hidden = focus || !prefs.open;
    toggle.hidden = focus;
    toggle.setAttribute("aria-expanded", String(!host.hidden));
    toggle.dataset.side = host.dataset.side = prefs.side;
    label(toggle, host.hidden ? "SidebarShow" : "SidebarHide");
    label(side, prefs.side === "right" ? "SidebarLeft" : "SidebarRight");
    label(pin, prefs.pinned ? "SidebarUnpin" : "SidebarPin");
    pin.setAttribute("aria-pressed", String(prefs.pinned));
    for (const id of EXTRAS) parts[id].hidden = prefs.hidden.includes(id);
    if (wasHidden && !host.hidden && !agent.hidden) void checkAgent();

    // Narrow views use an overlay rather than squeezing a window out of the workspace.
    const docked = prefs.pinned && window.innerWidth >= 760;
    host.classList.toggle("is-docked", docked);
    maxWidth = Math.max(0, Math.min(MAX_WIDTH, window.innerWidth - (docked ? 432 : 16)));
    grip.setAttribute("aria-valuemin", String(Math.min(maxWidth, MIN_WIDTH)));
    grip.setAttribute("aria-valuemax", String(maxWidth));
    setWidth(prefs.width);
    const next = docked && !host.hidden ? width : 0;
    if (next !== reserved) {
      reserved = next;
      requestAnimationFrame(options.resizeDesk);
    }
  }

  function setOpen(open: boolean, focus = true) {
    prefs.open = open;
    sync();
    if (prefs.pinned) save();
    if (open) options.renderWidgets();
    if (focus) (open ? configure : toggle).focus({ preventScroll: true });
  }

  function dismiss() {
    if (!prefs.pinned && !host.hidden && !drag) setOpen(false, false);
  }
  document.addEventListener("pointerdown", (event) => {
    if (host.hidden || prefs.pinned) return;
    const target = event.target as Element;
    if (!host.contains(target) && !toggle.contains(target) && !target.closest("[data-desk-menu]")) dismiss();
  });
  window.addEventListener("blur", () => {
    if (host.hidden || prefs.pinned) return;
    requestAnimationFrame(() => {
      if (document.activeElement instanceof HTMLIFrameElement) dismiss();
    });
  });
  host.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !event.defaultPrevented) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    }
  });
  window.addEventListener("resize", () => sync());

  function commitWidth(value: number) {
    setWidth(value);
    prefs.width = width;
    sync();
    save();
  }
  grip.addEventListener("keydown", (event) => {
    const step = prefs.side === "left" ? 16 : -16;
    if (event.key === "Home") commitWidth(MIN_WIDTH);
    else if (event.key === "End") commitWidth(maxWidth);
    else if (event.key === "ArrowLeft") commitWidth(width - step);
    else if (event.key === "ArrowRight") commitWidth(width + step);
    else return;
    event.preventDefault();
    event.stopPropagation();
  });
  grip.addEventListener("dblclick", () => commitWidth(DEFAULT_WIDTH));
  grip.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || drag) return;
    grip.setPointerCapture(event.pointerId);
    drag = { pointer: event.pointerId, width, x: event.clientX };
  });
  grip.addEventListener("pointermove", (event) => {
    if (drag?.pointer !== event.pointerId) return;
    setWidth(drag.width + (prefs.side === "left" ? 1 : -1) * (event.clientX - drag.x));
  });
  grip.addEventListener("pointerup", (event) => {
    if (drag?.pointer !== event.pointerId) return;
    drag = null;
    commitWidth(width);
  });
  grip.addEventListener("lostpointercapture", (event) => {
    if (drag?.pointer !== event.pointerId) return;
    drag = null;
    setWidth(prefs.width);
  });
  sync();
  return {
    widgets, dismiss,
    setFocusMode(enabled: boolean) {
      if (focusMode !== enabled) sync(enabled);
    },
  };
}
