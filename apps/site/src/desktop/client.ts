/**
 * Desktop shell controller. Shortcuts, floating windows and the taskbar live
 * here; each tool runs in its own iframe (`?embed=1`) so the page controllers
 * keep their one-root-per-document assumption. The address bar stays on
 * `/{lang}/desktop/`. Full tool pages remain the canonical URLs.
 */

import "@/scripts/favorites.ts";
import { downloadText } from "@/scripts/codemirror-loader";
import { createDesktopSidebar } from "./sidebar.ts";
import type { DeskEditor } from "./editor.ts";
import { createDesktopShelf } from "./shelf.ts";
import { createDesktopDrops } from "./drops.ts";
import { acceptsTextDrop, DROP_INPUT, droppedFileText, FILE_DRAG, temporaryFile } from "./drop-data.ts";
import { createDesktopAlerts } from "./alerts.ts";
import { createDeskFiles } from "./desk-files.ts";
import { bindPalettePaste, paletteMatcher } from "@/scripts/palette-search";
import { detectLauncherDate, launcherResult, launcherTimestamp } from "./launcher.ts";
import { cascadeBounds, clampBounds, denormalizeBounds, dockBounds, dragBounds, fitContentHeight, resizeBounds, restoreUnderPointer, snapTarget } from "./bounds.ts";
import { createDividers, placeBox } from "./shared-resize.ts";
import { autoTileScheme, layoutSchemes, magneticBounds, readSchemes, sameSize, saveScheme, SCHEMES_KEY, type Scheme } from "./tiling.ts";
import { openSurfacePaste, readUsage, sortedShortcuts, USAGE_KEY, type SurfaceSort } from "./surface.ts";
import "./surface.css";
import { trackUserInput } from "./dirty.ts";
import {
  ENTRY_KEY,
  LAYOUT_KEY,
  PREFS_KEY,
  SKIP_KEY,
  WINDOW_BOUNDS_KEY,
  WORKSPACE_FILE_LIMIT,
  parseWorkspace,
  serializeWorkspace,
  defaultPrefs,
  parseLayout,
  parsePrefs,
  parseWindowBounds,
  serializeLayout,
  serializePrefs,
  serializeWindowBounds,
  type DeskPrefs,
} from "./persistence.ts";
import { importedProjectName, parseSession, serializeSession, SESSION_FILE_LIMIT, snapshotLayout } from "./session.ts";
import { createDraftPanel } from "./session-drafts.ts";
import "./session.css";
import { desktopReducer, orderedDesktops } from "./reducer.ts";
import { deskUndoOverflow } from "./shortcut-history.ts";
import { arrangeShortcuts, cellSize, moveShortcut, packedPositions, stripColumns } from "./shortcuts.ts";
import { cycleWindow, isEditableTarget, isMacPlatform, shellCommand, type ShellCommand } from "./shell-keys.ts";
import { linkDelivery, parseFrameMessage, parseOpenWithMessage, transferDelivery, type FrameMessage, type OpenWithMessage, type TransferDelivery } from "./frame-bridge.ts";
import { deliverFiles } from "./file-delivery.ts";
import { openWithVisibleCount, toolsForFileList, toolsForFiles } from "./file-routes.ts";
import { takeLaunchFiles } from "./launch-store.ts";
import { bindDeskOffline, type Monitor } from "./offline.ts";
import { deskFileLaunch } from "./open-request.ts";
import { takeHandoffFiles } from "@/scripts/file-handoff";
import { addLink, dropWindows, incoming, linkProblem, outgoing, type WindowLink } from "./links.ts";
import { createFlowEditor } from "./flows.ts";
import { STRUCTURED_TARGETS, TARGETS, TEXT_TARGETS, canReceive, isTransferMediaType, resultTargets } from "@/scripts/transfer-specs";
import { createTaskPreview, windowThumbnail } from "./task-preview.ts";
import { createTaskbar } from "./taskbar.ts";
import { colorWindow, editWindowChrome, startTabDrag } from "./window-controls.ts";
import { addReopenShortcut, createWindowPlacement, windowOpacityControl, WINDOW_LAYOUTS } from "./window-placement.ts";
import { moveTab, reopenWindows } from "./window-tabs.ts";
import type { Bounds, DeskSize, DeskState, DeskWindow, Dock, ResizeEdge, ShortcutCell, WindowMetadata } from "./types.ts";
import { emptyDesk, MAX_DESKTOPS } from "./types.ts";
import { clearWallpaperBlob, loadWallpaperBlob, prepareWallpaper, saveWallpaperBlob } from "./wallpaper.ts";
import { createProjects } from "./projects.ts";
import { createAppearance } from "./appearance.ts";
import { trackDeskEvent, windowCountBucket } from "@/scripts/analytics/desk-events.ts";
import {
  BUILTIN_WORKSPACES,
  MAX_WORKSPACE_WINDOWS,
  restoreLinks,
  isWorkspaceName,
  scenarioWindows,
  type BuiltinWorkspace,
  WIDGET_IDS,
  moveWidget,
  shiftWidget,
  isWidgetId,
  workspaceListFull,
  type SavedWorkspace,
  type WidgetId,
} from "./workspaces.ts";
import { clipTargets, createClipHistory, paintClipPreview, type Clip } from "./clips.ts";
import { setFieldValue } from "@/scripts/tool-ui";
import "./clips.css";

interface ToolInfo {
  slug: string;
  title: string;
  description: string;
  monogram: string;
  icon?: string;
  category: string;
  href: string;
}

interface CategoryInfo {
  id: string;
  label: string;
  icon: string;
}

interface Payload {
  tools: ToolInfo[];
  categories: CategoryInfo[];
  palette: Record<string, string>;
  editorPhrases: Record<string, string>;
  strings: Record<string, string>;
  icons: Record<string, string>;
}

/** What a tile needs: a category colour and either a category glyph or a tool monogram. */
interface TileInfo {
  label: string;
  mark: string;
  category: string;
  icon?: string;
}

/** Checked choices are radio items unless the command is an independent toggle. */
type MenuEntry =
  | { kind: "label"; label: string }
  | { kind: "control"; element: HTMLElement }
  | { kind: "item"; label: string; checked?: boolean; toggle?: boolean; icon?: string; surface?: string; run: () => void }
  | { kind: "separator" };

/** A frame still without its tool page after this long shows the retry panel. */
const FRAME_LOAD_TIMEOUT_MS = 20_000;

const EDGES: ResizeEdge[] = ["n", "s", "e", "w", "ne", "nw", "se", "sw"];

const WIDGET_META: Record<WidgetId, { label: string; icon: string; empty: string }> = {
  favorites: { label: "Favorites", icon: "star", empty: "NoFavorites" },
  recent: { label: "Recent", icon: "history", empty: "NoRecent" },
  clipboard: { label: "Clipboard", icon: "clipboard", empty: "ClipboardEmpty" },
};

/** A tool moved out of the desk into a browser pop-up or an always-on-top Picture-in-Picture window. */
interface Popout {
  slug: string;
  win: Window;
  /** Picture-in-Picture hosts the tool in an iframe; a pop-up is the tool page itself. */
  frame?: HTMLIFrameElement;
}

interface DocumentPictureInPicture {
  requestWindow(options: { width: number; height: number }): Promise<Window>;
}

export function bootDesktop(): void {
  const dataEl = document.getElementById("desk-data");
  if (!dataEl?.textContent) return;
  let payload: Payload;
  try {
    payload = JSON.parse(dataEl.textContent) as Payload;
  } catch {
    return;
  }

  const tools = new Map(payload.tools.map((tool) => [tool.slug, tool]));
  const categories = new Map(payload.categories.map((category) => [category.id, category]));
  const slugs = new Set(tools.keys());
  let usage = readUsage(readKey(USAGE_KEY), slugs);
  const categoryIds = new Set(categories.keys());
  const text = (key: string) => payload.strings[key] || key;
  const glyph = (name: string, size = 16) => svgWrap(payload.icons[name] || "", size);
  const mac = isMacPlatform(navigator.platform);
  /** Launcher filter: every tool, only what is on the desk, or one category. */
  let catalogScope = "all";

  const initialRaw = readKey(PREFS_KEY);
  const initialPrefs = parsePrefs(initialRaw, slugs, categoryIds);
  let prefs = initialPrefs ?? defaultPrefs([...categoryIds]);
  const restoredLayout = parseLayout(readKey(LAYOUT_KEY), slugs, categoryIds);
  let state: DeskState = desktopReducer(emptyDesk, { type: "hydrate", state: restoredLayout ?? emptyDesk });
  let rememberedBounds = parseWindowBounds(readKey(WINDOW_BOUNDS_KEY), slugs);
  const pendingInitialFit = new Set<string>();
  // Folders open as popovers now; folder windows saved by an older version are dropped.
  const folderIds = state.windows.filter((record) => record.kind === "folder").map((record) => record.id);
  if (folderIds.length > 0) state = desktopReducer(state, { type: "close-many", ids: folderIds });
  let saveTimer = 0;
  /** Last value this tab wrote or adopted per key: unchanged keys are not rewritten over another tab's save. */
  const written: { layout: string | null; prefs: string | null; bounds: string | null } = {
    layout: readKey(LAYOUT_KEY),
    prefs: initialRaw,
    bounds: readKey(WINDOW_BOUNDS_KEY),
  };
  let ready = false;
  let selectedShortcut: string | null = null;
  let selectedShortcuts = new Set<string>();
  type ShortcutSnapshot = Pick<DeskPrefs, "shortcuts" | "positions" | "pinned" | "folders">;
  const shortcutHistory: ShortcutSnapshot[] = [];
  let layoutNoticeDismissed = false;
  let cancelShortcutGesture: (() => void) | null = null;
  /** Set between the pointerup of an icon drag and the click the browser fires right after it. */
  let iconDragJustEnded = false;
  let tileFor: string | null = null;
  let imageUrl: string | null = null;
  let imageRevision = 0;
  let draftRevision = 0;
  let draftUrl: string | null = null;
  let draftBlob: Blob | null = null;
  let draftRemoveImage = false;

  const stage = must<HTMLElement>("[data-desk-stage]");
  let folderSourceId: string | null = null;
  let folderTargetId: string | null = null;
  const widgetHost = must<HTMLElement>("[data-desk-widgets]");
  const iconHost = must<HTMLElement>("[data-desk-icons]");
  const windowHost = must<HTMLElement>("[data-desk-windows]");
  const windowNodes = new Map<string, HTMLElement>();
  const dividers = createDividers(windowHost, windowNodes, text("SplitResize"), (id, bounds, cells) => {
    dispatch({ type: "arrange", id, bounds });
    writeKey(SCHEMES_KEY, saveScheme(readKey(SCHEMES_KEY), deskSize(), cells));
  });
  const parkedIds = new Set<string>();
  let parkedDesktops: DeskState["virtual"];
  const taskHost = must<HTMLElement>("[data-desk-tasks]");
  const frameInput = new WeakMap<HTMLIFrameElement, () => boolean>();
  const readyFrames = new WeakSet<HTMLIFrameElement>();
  const attachedDocs = new WeakSet<Document>();
  const pendingTransfers = new Map<HTMLIFrameElement, TransferDelivery[]>();
  const toolActivity = new Map<string, { value: number | null; label: string }>();
  let recentlyClosed: DeskWindow[] = [];
  const closedHistory: DeskWindow[] = [];
  // A frame closed as a unit must reopen together, unlike tabs closed separately from the same group.
  const closedTogether = new WeakMap<DeskWindow, object>();
  let switchedTab: { id: string; time: number } | undefined;
  let links: WindowLink[] = restoredLayout?.links ?? [];
  /** Frames whose tool has announced a linkable result in the current document. */
  const linkSources = new WeakSet<HTMLIFrameElement>();
  const pendingRuns = new WeakMap<HTMLIFrameElement, File | null>();
  const flows = createFlowEditor({
    text, tools: payload.tools, show: showDeskDialog,
    windows: () => state.windows.filter((record) => record.kind === "tool").map((record) => ({
      id: record.id, slug: record.slug, label: windowTitle(record, toolInfo(record.slug).label),
    })),
    links: () => links,
    add: (slug) => openTool(slug, true),
    connect: createLink,
    remove: removeLink,
    pause(link) {
      links = links.map((item) => item === link ? { ...item, paused: !item.paused } : item);
      if (!link.paused) clearPendingLink(link);
      linksChanged(link.sourceId);
      sendLinkWatch(link.targetId);
    },
    reveal(id) {
      dispatch({ type: "activate", id });
      focusWindow(id);
    },
    run(id, file) {
      const frame = frameFor(id);
      if (!frame) {
        flows.status(id, "error", text("LoadError"));
        return;
      }
      flows.status(id, "running");
      pendingRuns.set(frame, file ?? null);
      wakeFrame(frame);
      sendLinkWatch(id);
    },
    apply(flow) {
      const ids = flow.steps.map((step) => openTool(step.slug, true)!);
      const next = [...links];
      flow.steps.forEach((step, index) => {
        if (step.from !== undefined) next.push({
          id: `link-${crypto.randomUUID()}`, sourceId: ids[step.from], targetId: ids[index], paused: step.paused,
        });
      });
      restoreSessionLinks(next);
      return ids[0];
    },
  });
  /** Files waiting for a window's tool page to finish loading. */
  const pendingFiles = new Map<HTMLIFrameElement, File[]>();
  const clips = createClipHistory(widgetHost, text, clipRow);
  /** Last text field the person focused in each frame: where a clipboard item is pasted. */
  const lastEditable = new WeakMap<HTMLIFrameElement, HTMLElement>();
  const popouts = new Map<string, Popout>();
  let popoutTimer = 0;
  const sentWindowBuckets = new Set<string>();
  let closeNoticeTimer = 0;
  const snap = must<HTMLElement>("[data-desk-snap]");
  const placement = createWindowPlacement(snap, { text, size: deskSize, more: openLayoutMenu, choose: applyWindowLayout });
  addReopenShortcut(text("PlacementReopen"), mac);
  const bg = must<HTMLElement>("[data-desk-bg]");
  const menu = must<HTMLElement>("[data-desk-menu]");
  const pop = must<HTMLElement>("[data-desk-pop]");
  /** Shortcut id whose folder popover is open, or null. */
  let popFor: string | null = null;
  const catalogDialog = must<HTMLDialogElement>("[data-catalog-dialog]");
  const catalogInput = must<HTMLInputElement>("[data-catalog-input]");
  catalogInput.placeholder = text("LauncherPlaceholder");
  const paste = bindPalettePaste(catalogInput, payload.palette, () => {
    catalogScope = "all";
    fillCatalog("");
  }, detectLauncherDate);
  catalogDialog.addEventListener("close", () => {
    paste.clear();
    catalogInput.value = "";
    catalogDialog.querySelector("[data-catalog-results]")?.replaceChildren();
  });
  const settingsDialog = must<HTMLDialogElement>("[data-settings-dialog]");
  const appearance = createAppearance(settingsDialog, text, readKey);
  const overviewDialog = must<HTMLDialogElement>("[data-overview-dialog]");
  const overviewSearch = must<HTMLInputElement>("[data-overview-input]");
  const discardDialog = must<HTMLDialogElement>("[data-discard-dialog]");
  const helpDialog = must<HTMLDialogElement>("[data-help-dialog]");
  const folderDialog = must<HTMLDialogElement>("[data-folder-dialog]");
  const tileDialog = must<HTMLDialogElement>("[data-tile-dialog]");
  const sidebar = createDesktopSidebar({
    stage, host: widgetHost, focusMode: prefs.focusMode, text, glyph, svgWrap, readKey, writeKey, renderWidgets,
    customize(box, items) {
      showMenu([
        ...WIDGET_IDS.map((id) => ({
          kind: "item" as const, label: text(WIDGET_META[id].label), checked: prefs.widgets.includes(id), run: () => toggleWidget(id),
        })),
        ...items,
      ], box.left, box.bottom);
    },
    resizeDesk() {
      if (!ready) return;
      hidePop(false);
      const before = state;
      dispatch({ type: "clamp", desk: deskSize() });
      if (before === state) render();
    },
  });
  const deskFiles = createDeskFiles({
    stage, iconHost, text, glyph, svgWrap, cellAt, renderIcons, showMenu, showDeskDialog, showToast, showOpenWith, openDeskEditor,
    drag: (event, files) => shelf.beginDrag(event, files),
    takeDrag: (data) => shelf.takeDrag(data),
    download: (file) => shelf.save(file),
    deselectShortcuts() {
      selectedShortcut = null;
      if (!selectedShortcuts.size) return;
      selectedShortcuts.clear();
      reflectShortcutSelection();
    },
  });
  function addDeskFiles(files: File[], target?: EventTarget | null, point?: Pick<DragEvent, "clientX" | "clientY">): void {
    deskFiles.add(files, target, point);
  }
  function newDeskFolder(): void {
    deskFiles.createFolder(null);
  }
  function sortDeskFiles(by: "name" | "category" | "frequency"): void {
    deskFiles.sort(by);
  }
  function saveDeskFile(original: File | undefined, next: File): void {
    deskFiles.save(original, next);
  }

  const alerts = createDesktopAlerts({
    text, svgWrap, readKey, writeKey,
    title: (id) => frameFor(id)?.title,
    activate(id) {
      dispatch({ type: "activate", id });
      focusWindow(id);
    },
  });
  const shelf = createDesktopShelf({
    toolActivity, showOpenWith, frameFor, text, alerts, addDeskFiles, glyph,
    toolLabel: (slug) => tools.get(slug)?.title ?? slug,
    activate: (id) => dispatch({ type: "activate", id }),
  });
  let fileEditor: Promise<DeskEditor | null> | undefined;
  const editorButton = document.createElement("button");
  editorButton.type = "button";
  editorButton.className = "desk-top-btn";
  editorButton.dataset.openDeskEditor = "";
  editorButton.title = text("DeskEditTitle");
  editorButton.setAttribute("aria-label", editorButton.title);
  editorButton.setAttribute("aria-haspopup", "dialog");
  editorButton.innerHTML = svgWrap('<path d="M12 3H4v14h12V9M8 12l1-3 7-7 2 2-7 7-3 1Z"/>', 18);
  editorButton.addEventListener("click", resumeDeskEditor);
  must(".desk-top-spacer").after(editorButton);

  function resumeDeskEditor(): void {
    if (fileEditor) void fileEditor.then((editor) => editor?.resume());
    else openDeskEditor();
  }

  function openDeskEditor(file?: File): void {
    fileEditor ??= import("./editor.ts").then(({ createDeskEditor }) => createDeskEditor({
      text, phrases: payload.editorPhrases, slugs, button: editorButton,
      title: (slug) => toolInfo(slug).label,
      show: showDeskDialog,
      save: saveDeskFile,
      download: shelf.save,
      takeDrag: (data) => shelf.takeDrag(data),
      discard: (name) => askDiscard(false, {
        title: text("DeskEditDiscard"),
        body: fill("DeskEditDiscardBody", { name }),
        confirm: text("DiscardClose"),
      }),
      send(slug, value, mediaType) {
        const id = openTool(slug, true);
        const frame = id ? frameFor(id) : null;
        if (!frame) return false;
        if (typeof value === "string") {
          deliverTo(frame, { type: "mdt:transfer-deliver", requestId: crypto.randomUUID(), targetSlug: slug, mediaType, payload: value });
        } else handFiles(frame, value);
        trackDeskEvent({ event: "desk_transfer", detail: "once" });
        return true;
      },
    })).catch(() => {
      fileEditor = undefined;
      showToast(text("DeskEditLoadError"));
      return null;
    });
    void fileEditor.then((editor) => editor?.open(file));
  }

  const desktopPicker = must<HTMLButtonElement>("[data-desktops]");
  const taskPreview = createTaskPreview(taskHost, {
    text,
    busy: (id) => toolActivity.has(id),
    exists: (id) => windowNodes.has(id) || popouts.has(id),
    active: () => state.concealed ? null : state.activeId,
    minimize: (id) => dispatch({ type: "minimize", id }),
    thumbnail(id) {
      const popout = popouts.get(id);
      return windowThumbnail(popout?.frame ?? frameFor(id), popout?.win);
    },
    describe(id) {
      const popout = popouts.get(id);
      if (popout) return { title: toolInfo(popout.slug).label, state: "external", dirty: false };
      const record = state.windows.find((item) => item.id === id);
      if (!record) return null;
      const info = record.kind === "tool" ? toolInfo(record.slug) : folderInfo(record.slug);
      return {
        title: windowTitle(record, info.label),
        state: record.mode === "minimized" ? "minimized" : state.activeId === id && !state.concealed ? "active" : "open",
        dirty: dirtyIds([id]).length > 0,
        meta: record,
      };
    },
    activate(id) {
      const popout = popouts.get(id);
      if (popout) popout.win.focus();
      else {
        dispatch({ type: "activate", id });
        focusWindow(id);
      }
    },
    async close(id) {
      if (!popouts.has(id)) return closeWindows([id]);
      // Separate windows do not share the shell's dirty-input tracker.
      if (await askDiscard(false, {
        title: text("DiscardTitle"), body: text("TaskbarCloseExternal"), confirm: text("DiscardClose"),
      })) closePopout(id);
    },
  });
  const taskbar = createTaskbar(taskHost, {
    settings: settingsDialog, text, readKey, writeKey, hidePreview: taskPreview.hide,
  });

  document.querySelectorAll("[data-layout-undo]").forEach((button) => button.addEventListener("click", undoShortcutLayout));
  document.querySelector("[data-close-undo]")?.addEventListener("click", () => undoClosedWindows(recentlyClosed));
  document.querySelector("[data-close-dismiss]")?.addEventListener("click", () => {
    recentlyClosed = [];
    window.clearTimeout(closeNoticeTimer);
    const notice = document.querySelector<HTMLElement>("[data-close-notice]");
    if (notice) notice.hidden = true;
  });
  const setFocusMode = (enabled: boolean) => {
    prefs = { ...prefs, focusMode: enabled };
    scheduleSave();
    render();
  };
  document.querySelector("[data-focus-mode]")?.addEventListener("click", () => setFocusMode(!prefs.focusMode));
  document.querySelector("[data-focus-exit]")?.addEventListener("click", () => setFocusMode(false));
  document.querySelector("[data-layout-dismiss]")?.addEventListener("click", () => {
    layoutNoticeDismissed = true;
    const notice = document.querySelector<HTMLElement>("[data-layout-notice]");
    if (notice) notice.hidden = true;
  });
  stage.addEventListener("pointerdown", startSelectionRectangle);
  document.querySelector("[data-desk-search]")?.addEventListener("click", () => openCatalog());
  document.querySelector("[data-desk-catalog]")?.addEventListener("click", () => openCatalog());
  document.querySelector("[data-desk-settings]")?.addEventListener("click", () => openSettings());
  document.querySelector("[data-desk-show]")?.addEventListener("click", () => {
      dispatch({ type: state.concealed ? "reveal" : "conceal" });
    });
  document.querySelector("[data-desk-overview]")?.addEventListener("click", () => openOverview());
  document.querySelector("[data-desk-flows]")?.addEventListener("click", () => openFlows());
  const resources = must<HTMLOutputElement>("[data-desk-resources]");
  resources.closest("details")!.addEventListener("toggle", (event) => {
    if (!(event.target as HTMLDetailsElement).open) return;
    const frames = windowHost.querySelectorAll<HTMLIFrameElement>("iframe.desk-frame");
    let loaded = 0, visible = 0, editors = 0, wasm = 0;
    for (const frame of frames) {
      if (!frame.hasAttribute("src")) continue;
      loaded++;
      if (!frame.closest("[hidden]")) visible++;
      editors += frame.contentDocument?.querySelectorAll(".cm-editor").length ?? 0;
      for (const entry of frame.contentDocument?.defaultView?.performance.getEntriesByType("resource") ?? []) {
        if (entry.name.endsWith(".wasm")) wasm++;
      }
    }
    resources.value = fill("ResourceStats", { total: frames.length, visible, loaded, editors, wasm });
  });
  document.querySelectorAll("[data-desk-exit]").forEach((node) => {
    node.addEventListener("click", () => {
      try {
        sessionStorage.setItem(SKIP_KEY, "1");
      } catch {
        /* session storage unavailable — the home page may bounce back */
      }
    });
  });
  document.querySelector("[data-theme-toggle]")?.addEventListener("click", toggleTheme);
  for (const dialog of document.querySelectorAll<HTMLDialogElement>("dialog.desk-dialog")) {
    dialog.querySelectorAll("[data-dialog-close]").forEach((button) => {
      button.addEventListener("click", () => dialog.close());
    });
  }
  document.addEventListener("click", (event) => {
    const details = document.querySelector<HTMLDetailsElement>(".desk-lang");
    if (details?.open && !details.contains(event.target as Node)) details.open = false;
  });
  document.addEventListener("keydown", onKey);
  window.addEventListener("message", onToolMessage);
  document.querySelector("[data-hint-dismiss]")?.addEventListener("click", () => {
    prefs = { ...prefs, hintDismissed: true };
    scheduleSave();
    render();
  });
  document.addEventListener("pointerdown", (event) => {
    const target = event.target as HTMLElement;
    if (!menu.hidden && !menu.contains(target)) hideMenu();
    // The folder's own shortcut toggles it in its click handler.
    if (popFor && !pop.contains(target) && !isPopAnchor(target)) hidePop(false);
  });
  // Focus moving into a tool iframe never reaches this document as a pointerdown.
  window.addEventListener("blur", () => {
    hidePop(false);
    if (!menu.hidden) hideMenu();
    cancelShortcutGesture?.();
  });
  pop.addEventListener("focusout", (event) => {
    const next = event.relatedTarget as HTMLElement | null;
    if (!next || pop.contains(next) || isPopAnchor(next)) return;
    hidePop(false);
  });
  pop.addEventListener("keydown", onPopKey);
  menu.addEventListener("keydown", (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-surface-action]");
    if (!button) return;
    if (event.key === "Enter" || event.key === " ") event.stopPropagation();
    const target = event.key === "ArrowRight" && button.hasAttribute("aria-haspopup") ? button
      : event.key === "ArrowLeft" ? menu.querySelector<HTMLButtonElement>('[data-surface-action="back"]') : null;
    if (!target) return;
    event.preventDefault();
    event.stopPropagation();
    target.click();
  });
  stage.addEventListener("contextmenu", (event) => {
    if ((event.target as HTMLElement).closest(".desk-window, .desk-icon, .desk-widget")) return;
    event.preventDefault();
    openSurfaceMenu(event.clientX, event.clientY);
  });
  window.addEventListener("resize", () => {
    hidePop(false);
    taskPreview.hide();
    cancelShortcutGesture?.();
    dispatch({ type: "clamp", desk: deskSize() });
  });
  window.addEventListener("storage", (event) => {
    if (event.key === "mdt.favorites.v1" || event.key === "mdt.recent.v1") render();
    else if (event.key === PREFS_KEY) void adoptPrefs(event.newValue);
    else if (event.key === USAGE_KEY || event.key === null) usage = readUsage(event.newValue, slugs);
    else if (event.key === "theme" && prefs.projectTheme.mode === "site") applyAppearance();
    else if (event.key === WINDOW_BOUNDS_KEY) {
      written.bounds = event.newValue;
      rememberedBounds = { ...rememberedBounds, ...parseWindowBounds(event.newValue, slugs) };
    }
  });
  window.addEventListener("beforeunload", (event) => {
    if (ready) flushSave();
    if (dirtyIds([...windowHost.querySelectorAll<HTMLIFrameElement>("iframe[data-tool-id]")].map((frame) => frame.dataset.toolId!)).length === 0) return;
    event.preventDefault();
    event.returnValue = "";
  });
  if (mac) {
    document.querySelectorAll<HTMLElement>("kbd[data-mac-keys]").forEach((kbd) => { kbd.textContent = kbd.dataset.macKeys ?? kbd.textContent; });
  }
  writeKey("mdt.desktop.locale.v1", document.documentElement.lang.split("-")[0]);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && ready && saveTimer) flushSave();
  });
  wireSettings();
  bindDeskOffline(settingsDialog, payload.tools, text, openSettings);
  wireOverview();
  wireTile();
  const projects = wireDesktopPicker();
  prefs = projects.adopt(initialPrefs ? initialRaw : null, prefs);
  applyAppearance();
  wireWorkspaces();
  wireFolders();
  wireStarters();
  const drops = wireDrops();
  startClock();
  trackDeskEvent({ event: "desk_opened", detail: "" });

  void restoreImage().finally(() => {
    applyWallpaper(prefs, imageUrl);
    ready = true;
    const clamped = desktopReducer(state, { type: "clamp", desk: deskSize() });
    if (clamped !== state) {
      state = clamped;
      scheduleSave();
    }
    render();
    openRequestedTool();
    void openLaunchedFiles();
  });

  /** A result's "Open with" from an embedded tool. A saved handle is read here; the bytes are not copied into IndexedDB. */
  function acceptOpenWith(message: OpenWithMessage): void {
    if (message.type === "handles") {
      void readHandles(message.slug, message.handles);
      return;
    }
    openFilesIn(message.slug, message.files);
  }

  /** Reads picker handles when a tool is chosen, then delivers those files. A revoked permission is skipped. */
  async function readHandles(slug: string, handles: readonly FileSystemFileHandle[]): Promise<void> {
    const files: File[] = [];
    for (const handle of handles) {
      try {
        files.push(await handle.getFile());
      } catch {
        // The save permission can be revoked before the person picks a tool.
      }
    }
    if (files.length === 0) {
      showToast(text("FileNotAccepted"));
      return;
    }
    openFilesIn(slug, files);
  }

  function onToolMessage(event: MessageEvent<unknown>): void {
    if (event.origin !== location.origin || !event.source) return;
    const frame = [...windowHost.querySelectorAll<HTMLIFrameElement>("iframe[data-tool-id]")]
      .find((candidate) => candidate.contentWindow === event.source);
    const sourceId = frame?.dataset.toolId;
    const sourceSlug = frame?.dataset.toolSlug;
    if (!frame || !sourceId || !sourceSlug) {
      onPopoutMessage(event);
      return;
    }
    const opened = parseOpenWithMessage(event.data, (slug) => tools.has(slug));
    if (opened) {
      acceptOpenWith(opened);
      return;
    }
    const message = parseFrameMessage(event.data, sourceSlug, (slug) => tools.has(slug));
    if (!message) return;
    if (message.type === "mdt:link-source-ready") {
      linkSources.add(frame);
      sendLinkWatch(sourceId);
      return;
    }
    if (message.type === "mdt:link-state" || message.type === "mdt:link-update") {
      const parent = incoming(links, sourceId);
      const children = outgoing(links, sourceId);
      if (parent?.paused || (!parent && !children.length)) return;
      if (message.type === "mdt:link-state") {
        flows.status(sourceId, message.state, message.detail);
        return;
      }
      flows.status(sourceId, "done", message.payload);
      for (const link of children) {
        if (link.paused) continue;
        const target = liveWindow(link.targetId);
        const targetFrame = frameFor(link.targetId);
        if (!target || !targetFrame) {
          flows.status(link.targetId, "error", text("LoadError"));
          continue;
        }
        flows.status(link.targetId, "running");
        wakeFrame(targetFrame);
        deliverTo(targetFrame, linkDelivery(link.id, target.slug, message));
      }
      return;
    }
    if (message.type === "mdt:popout-return") return;
    if (message.type === "mdt:frame-interactive") {
      attachFrame(frame, sourceId);
      return;
    }
    if (message.type === "mdt:transfer-ready") {
      readyFrames.add(frame);
      const files = pendingFiles.get(frame);
      if (files) {
        pendingFiles.delete(frame);
        handFiles(frame, files);
      }
      const queued = pendingTransfers.get(frame) ?? [];
      pendingTransfers.delete(frame);
      for (const delivery of queued) frame.contentWindow?.postMessage(delivery, location.origin);
      return;
    }
    if (message.type === "mdt:tool-activity") {
      if (message.active) toolActivity.set(sourceId, { value: message.value, label: message.label });
      else toolActivity.delete(sourceId);
      shelf.sync();
      taskPreview.sync(sourceId);
      frame.closest<HTMLElement>(".desk-window")?.classList.toggle("is-busy", toolActivity.has(sourceId));
      return;
    }
    sendTransfer(message);
  }

  /** "Open in…" from a desk window or a moved-out window: open the target on the desk and hand the result over. */
  function sendTransfer(message: Extract<FrameMessage, { type: "mdt:transfer-request" }>): void {
    const targetId = openTool(message.targetSlug, false);
    if (!targetId) return;
    const targetFrame = frameFor(targetId);
    if (!targetFrame) return;
    deliverTo(targetFrame, transferDelivery(message));
    trackDeskEvent({ event: "desk_transfer", detail: "once" });
  }

  /** Posts now when the tool is listening, otherwise queues; a newer live update replaces a queued one. */
  function deliverTo(frame: HTMLIFrameElement, delivery: TransferDelivery): void {
    if (readyFrames.has(frame)) {
      frame.contentWindow?.postMessage(delivery, location.origin);
      return;
    }
    const queued = (pendingTransfers.get(frame) ?? []).filter((item) => !(delivery.live && item.requestId === delivery.requestId));
    pendingTransfers.set(frame, [...queued, delivery]);
  }

  /** Messages from moved-out windows: "Open in…" still opens on the desk, "Return to desk" brings the tool back. */
  function onPopoutMessage(event: MessageEvent<unknown>): void {
    for (const [id, popout] of popouts) {
      const source = popout.frame?.contentWindow ?? popout.win;
      if (source !== event.source) continue;
      const opened = parseOpenWithMessage(event.data, (slug) => tools.has(slug));
      if (opened) {
        acceptOpenWith(opened);
        return;
      }
      const message = parseFrameMessage(event.data, popout.slug, (slug) => tools.has(slug));
      if (message?.type === "mdt:frame-interactive") appearance.attachPopout(popout);
      if (message?.type === "mdt:transfer-request") sendTransfer(message);
      if (message?.type === "mdt:popout-return") {
        closePopout(id);
        openTool(popout.slug, false);
      }
      return;
    }
  }

  function liveWindow(id: string): DeskWindow | undefined {
    const current = state.windows.find((record) => record.id === id);
    if (current) return current;
    for (const desk of state.virtual?.others ?? []) {
      const record = desk.windows.find((item) => item.id === id);
      if (record) return record;
    }
    return undefined;
  }

  function dispatch(action: Parameters<typeof desktopReducer>[1]): void {
    let next = desktopReducer(state, action);
    if (next === state) return;
    if (next.virtual !== state.virtual && action.type !== "rename-desktop") {
      // Inactive desktops keep their original geometry until they become visible.
      next = desktopReducer(next, { type: "clamp", desk: deskSize() });
      recentlyClosed = [];
      window.clearTimeout(closeNoticeTimer);
      must<HTMLElement>("[data-close-notice]").hidden = true;
    }
    if (action.type === "apply-workspace") pendingInitialFit.clear();
    else if ("id" in action && !["activate", "open-tool", "open-folder"].includes(action.type)) {
      pendingInitialFit.delete(action.id);
    }
    if (action.type === "move" || action.type === "dock" || action.type === "tile" || action.type === "arrange") {
      for (const record of next.windows) {
        if (record.kind !== "tool") continue;
        if (record.id === action.id || (action.type === "tile" && record.id === action.companionId)
          || (action.type === "arrange" && action.bounds.has(record.id))) {
          pendingInitialFit.delete(record.id);
          rememberedBounds[record.slug] = record.bounds;
        }
      }
    }
    // Drag and resize already preview geometry; avoid rebuilding every tab and task button.
    if (action.type === "move" && action.id === state.activeId && !state.concealed) {
      state = next;
      const record = state.windows.find((item) => item.id === action.id)!;
      const node = windowNodes.get(record.id);
      if (node) {
        const group = record.groupId ? state.windows.filter((item) => item.groupId === record.groupId) : [record];
        placeWindow(node, record, group, record);
      }
      syncDividers();
      if (ready) scheduleSave();
      return;
    }
    const previous = state;
    const projectChanged = action.type === "remove-desktop" || (next.virtual?.index ?? 0) !== (previous.virtual?.index ?? 0);
    state = next;
    if (projectChanged) {
      hideMenu();
      hidePop(false);
      taskPreview.hide();
      selectedShortcut = null;
      selectedShortcuts.clear();
      shortcutHistory.length = 0;
      prefs = projects.switchProject(previous, action, prefs);
      refreshProjectWallpaper();
    }
    pruneLinks();
    const bucket = windowCountBucket(state.windows.length);
    if (bucket && ready && !sentWindowBuckets.has(bucket)) {
      sentWindowBuckets.add(bucket);
      trackDeskEvent({ event: "desk_windows", detail: bucket });
    }
    // Shortcut dots and the recent widget only change when the set of open tools does.
    if (projectChanged || action.type === "clamp" || action.type === "hydrate" || openSlugs(next) !== openSlugs(previous)) render();
    else renderWindowLayer();
    if (ready) scheduleSave();
  }

  function openSlugs(desk: DeskState): string {
    return [...new Set(desk.windows.map((record) => record.slug))].sort().join(" ");
  }

  function render(): void {
    cancelShortcutGesture?.();
    renderWidgets();
    renderIcons();
    renderWindowLayer();
  }

  /** Frames, taskbar and shell status: enough for move, activate, minimize, dock. */
  function renderWindowLayer(): void {
    projects.render();
    renderWindows();
    syncDividers();
    renderTasks();
    for (const id of selectedShortcuts) if (!prefs.shortcuts.includes(id)) selectedShortcuts.delete(id);
    document.querySelectorAll<HTMLButtonElement>("[data-layout-undo]").forEach((button) => { button.disabled = shortcutHistory.length === 0; });
    const notice = document.querySelector<HTMLElement>("[data-layout-notice]");
    if (notice) notice.hidden = layoutNoticeDismissed || shortcutHistory.length === 0;
    document.body.classList.toggle("is-concealed", state.concealed);
    document.body.dataset.density = prefs.density;
    document.body.dataset.iconSize = prefs.iconSize;
    const hint = document.querySelector<HTMLElement>("[data-desk-hint]");
    document.body.classList.toggle("is-focus-mode", prefs.focusMode);
    const focusExit = document.querySelector<HTMLElement>("[data-focus-exit]");
    if (focusExit) focusExit.hidden = !prefs.focusMode;
    const focusToggle = document.querySelector<HTMLElement>("[data-focus-mode]");
    if (focusToggle) {
      focusToggle.setAttribute("aria-pressed", String(prefs.focusMode));
      focusToggle.setAttribute("aria-label", text(prefs.focusMode ? "ExitFocusMode" : "EnterFocusMode"));
      focusToggle.setAttribute("title", text(prefs.focusMode ? "ExitFocusMode" : "EnterFocusMode"));
    }
    if (hint) hint.hidden = prefs.hintDismissed;
    const starters = document.querySelector<HTMLElement>("[data-desk-starters]");
    if (starters) {
      starters.hidden = prefs.startersDismissed || state.windows.length > 0;
      if (!starters.hidden) {
        // The stage already excludes a pinned sidebar on either side.
        const left = iconHost.offsetWidth + 16;
        const free = stage.clientWidth - left;
        if (free >= 480) {
          starters.style.left = `${left + free / 2}px`;
          starters.style.maxWidth = `${free - 16}px`;
        } else {
          starters.style.removeProperty("left");
          starters.style.removeProperty("max-width");
        }
      }
    }
    const count = document.querySelector<HTMLElement>("[data-desk-count]");
    if (count) {
      count.hidden = state.windows.length === 0;
      count.textContent = String(state.windows.length);
    }
    document.querySelector("[data-desk-show]")?.setAttribute("aria-pressed", String(state.concealed));
  }

  function renderIcons(): void {
    if (prefs.shortcuts.length === 0 && !deskFiles.grid.ids.length) {
      iconHost.style.width = "auto";
      iconHost.style.height = "auto";
      iconHost.replaceChildren();
      const empty = document.createElement("button");
      empty.type = "button";
      empty.className = "desk-empty";
      empty.textContent = text("EmptyDesktop");
      empty.addEventListener("click", () => openCatalog());
      iconHost.append(empty);
      return;
    }
    const size = iconCell();
    const layout = currentLayout();
    iconHost.style.width = `${layout.columns * size.w}px`;
    iconHost.style.height = `${layout.rows * size.h}px`;
    iconHost.replaceChildren();
    for (const id of prefs.shortcuts) {
      const cell = layout.positions[id];
      if (!cell) continue;
      iconHost.append(renderIcon(id, cell, size));
    }
    deskFiles.appendIcons(layout, size);
  }

  function renderIcon(id: string, cell: ShortcutCell, size: { w: number; h: number }): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "desk-icon";
    button.dataset.shortcutId = id;
    button.style.left = `${cell.column * size.w}px`;
    button.style.top = `${cell.row * size.h}px`;
    button.style.width = `${size.w}px`;
    button.setAttribute("aria-pressed", String(selectedShortcuts.has(id)));
    if (!prefs.locked && !prefs.hintDismissed) button.setAttribute("aria-describedby", "desk-move-hint");
    if (!prefs.locked) {
      button.setAttribute("aria-keyshortcuts", "Control+ArrowLeft Control+ArrowRight Control+ArrowUp Control+ArrowDown");
    }
    const info = shortcutInfo(id);
    button.style.setProperty("--mdt-cat", `var(--mdt-cat-${info.category})`);
    button.title = info.label;
    button.classList.toggle("is-folder", id.startsWith("cat:") || id.startsWith("folder:"));
    const tile = makeTile(info, "desk-icon-tile");
    const label = document.createElement("span");
    label.className = "desk-icon-label";
    label.textContent = info.label;
    button.append(tile, label);
    if (id.startsWith("tool:") && window.MDT?.favorites.isFavorite(id.slice(5))) {
      const star = document.createElement("span");
      star.className = "desk-icon-fav";
      star.innerHTML = glyph("star", 11);
      star.setAttribute("aria-hidden", "true");
      tile.append(star);
    }
    if (shortcutIsOpen(id)) {
      const dot = document.createElement("span");
      dot.className = "desk-icon-dot";
      tile.append(dot);
    }
    button.addEventListener("focus", () => { selectedShortcut = id; });
    button.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      selectedShortcut = id;
      if (event.ctrlKey || event.metaKey) {
        if (selectedShortcuts.has(id)) selectedShortcuts.delete(id);
        else selectedShortcuts.add(id);
      } else if (!selectedShortcuts.has(id)) {
        selectedShortcuts = new Set([id]);
      }
      reflectShortcutSelection();
      button.focus({ preventScroll: true });
      if (selectedShortcuts.has(id)) startIconDrag(event, id, button);
    });
    // A click opens; modified clicks select, and a drag never opens anything.
    button.addEventListener("click", (event) => {
      if (iconDragJustEnded) {
        iconDragJustEnded = false;
        return;
      }
      if (event.ctrlKey || event.metaKey) {
        if (event.detail === 0) {
          if (selectedShortcuts.has(id)) selectedShortcuts.delete(id);
          else selectedShortcuts.add(id);
          reflectShortcutSelection();
        }
        return;
      }
      selectedShortcuts = new Set([id]);
      reflectShortcutSelection();
      // A double click out of habit must not close the popover the first click opened.
      if (event.detail > 1) return;
      if (popFor === id) hidePop(true);
      else openShortcut(id, false, button);
    });
    button.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      event.stopPropagation();
      selectedShortcut = id;
      openShortcutMenu(id, event.clientX, event.clientY);
    });
    return button;
  }

  function renderWindows(): void {
    if (parkedDesktops !== state.virtual) {
      parkedDesktops = state.virtual;
      parkedIds.clear();
      for (const desk of parkedDesktops?.others ?? []) {
        for (const record of desk.windows) parkedIds.add(record.id);
      }
    }
    const currentIds = new Set(state.windows.map((record) => record.id));
    for (const id of pendingInitialFit) if (!currentIds.has(id)) pendingInitialFit.delete(id);
    const groups = new Map<string, DeskWindow[]>();
    for (const record of state.windows) {
      const key = record.groupId ?? record.id;
      const members = groups.get(key) ?? [];
      members.push(record);
      groups.set(key, members);
    }
    for (const members of groups.values()) {
      const selected = members.find((record) => record.id === state.activeId) ?? members.find((record) => record.tabActive) ?? members[0]!;
      for (const member of members) {
        let node = windowNodes.get(member.id);
        if (!node) {
          node = createWindow(member.id);
          windowNodes.set(member.id, node);
          windowHost.append(node);
        }
        placeWindow(node, member, members, selected);
      }
    }
    for (const [windowId, node] of windowNodes) {
      if (currentIds.has(windowId)) continue;
      if (parkedIds.has(windowId)) {
        // Reparenting an iframe reloads it. Park the whole article in place instead.
        node.hidden = true;
        node.inert = true;
        node.classList.remove("is-active");
        node.querySelector("iframe")?.contentDocument?.documentElement.classList.add("desk-paused");
      } else {
        for (const frame of node.querySelectorAll<HTMLIFrameElement>("iframe")) {
          pendingTransfers.delete(frame);
          pendingFiles.delete(frame);
          const id = frame.closest<HTMLElement>("[data-tab-id]")?.dataset.tabId;
          if (id) toolActivity.delete(id);
        }
        windowNodes.delete(windowId);
        node.remove();
      }
    }
  }

  function createWindow(id: string): HTMLElement {
    const node = document.createElement("article");
    node.className = "desk-window";
    node.dataset.windowId = id;
    node.tabIndex = -1;
    const header = document.createElement("header");
    header.className = "desk-window-title";
    header.setAttribute("aria-keyshortcuts", "ArrowLeft ArrowRight ArrowUp ArrowDown Shift+ArrowLeft Shift+ArrowRight Shift+ArrowUp Shift+ArrowDown");
    header.tabIndex = 0;
    const markHost = document.createElement("span");
    markHost.className = "desk-window-mark-host";
    const name = document.createElement("h2");
    name.className = "desk-window-name";
    name.title = text("WinDoubleClick");
    const actions = document.createElement("div");
    actions.className = "desk-window-actions";
    header.append(markHost, name, actions);
    const linkButton = winButton("LinkResult", glyph("link"), () => {
      const box = linkButton.getBoundingClientRect();
      if (node.dataset.activeId) openLinkMenu(node.dataset.activeId, box.right - 240, box.bottom + 4);
    }, "data-link");
    linkButton.setAttribute("aria-haspopup", "menu");
    actions.append(
      linkButton,
      winButton("Favorite", glyph("star"), () => {
        const current = state.windows.find((record) => record.id === node.dataset.activeId);
        if (current?.kind === "tool") window.MDT?.favorites.toggle(current.slug);
        render();
      }, "data-fav"),
      winButton("Help", glyph("help"), () => {
        const current = state.windows.find((record) => record.id === node.dataset.activeId);
        if (current?.kind === "tool") showHelp(current);
      }),
    );
    const more = winButton("WindowMenu", glyph("more"), () => {
      const box = more.getBoundingClientRect();
      if (node.dataset.activeId) openWindowMenu(node.dataset.activeId, box.right - 220, box.bottom + 4);
    });
    more.setAttribute("aria-haspopup", "menu");
    const max = winButton("Maximize", glyph("maximize"), () => {
      if (node.dataset.activeId) toggleMax(node.dataset.activeId);
    }, "data-max");
    placement.bind(max, id);
    const layouts = winButton("LayoutPicker", glyph("chevron", 13), () => {
      const box = layouts.getBoundingClientRect();
      if (node.dataset.activeId) openLayoutMenu(node.dataset.activeId, box.right - 220, box.bottom + 4);
    }, "data-layout-picker");
    layouts.setAttribute("aria-haspopup", "menu");
    const gap = document.createElement("span");
    gap.className = "desk-window-gap";
    actions.append(
      winButton("PlacementUnpin", svgWrap('<path d="M6 3h8m-7 0v6l-3 3v1h12v-1l-3-3V3M10 13v5"/>', 15), () => {
        dispatch({ type: "window-style", id, style: { alwaysOnTop: false } });
      }, "data-window-top"),
      more,
      gap,
      winButton("Minimize", glyph("minimize"), () => {
        if (node.dataset.activeId) dispatch({ type: "minimize", id: node.dataset.activeId });
      }),
      max,
      layouts,
      winButton("Close", glyph("close"), () => {
        const owner = state.windows.find((record) => record.id === id);
        if (!owner) return;
        const ids = owner.groupId ? state.windows.filter((item) => item.groupId === owner.groupId).map((item) => item.id) : [id];
        void closeWindows(ids);
      }, "data-close"),
    );
    header.addEventListener("dblclick", (event) => {
      if (!node.dataset.activeId || (event.target as HTMLElement).closest("button")) return;
      if (event.target === name) editWindow(node.dataset.activeId);
      else toggleMax(node.dataset.activeId);
    });
    header.addEventListener("contextmenu", (event) => {
      if ((event.target as HTMLElement).closest("button")) return;
      event.preventDefault();
      if (!node.dataset.activeId) return;
      dispatch({ type: "activate", id: node.dataset.activeId });
      openWindowMenu(node.dataset.activeId, event.clientX, event.clientY);
    });
    header.addEventListener("pointerdown", (event) => {
      if (node.dataset.activeId) startWindowDrag(event, node.dataset.activeId, header);
    });
    const tabs = document.createElement("div");
    tabs.className = "desk-window-tabs";
    tabs.setAttribute("role", "tablist");
    tabs.addEventListener("keydown", (event) => {
      if (!(event.target instanceof HTMLElement) || event.target.role !== "tab") return;
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      const ids = [...tabs.querySelectorAll<HTMLElement>("[data-tab-id]")].map((tab) => tab.dataset.tabId!);
      const index = ids.indexOf(node.dataset.activeId!);
      const next = event.key === "Home" ? 0 : event.key === "End" ? ids.length - 1
        : (index + (event.key === "ArrowLeft" ? -1 : 1) + ids.length) % ids.length;
      event.preventDefault();
      event.stopPropagation();
      dispatch({ type: "activate", id: ids[next]! });
      windowHost.querySelector<HTMLElement>('.desk-window.is-active [role="tab"][aria-selected="true"]')?.focus();
    });
    const body = document.createElement("div");
    body.className = "desk-window-body";
    node.append(header, tabs, body);
    for (const edge of EDGES) {
      const handle = document.createElement("div");
      handle.className = `desk-resize edge-${edge}`;
      handle.setAttribute("role", "separator");
      handle.setAttribute("aria-label", text("ResizeWindow"));
      handle.addEventListener("pointerdown", (event) => {
        if (node.dataset.activeId) startResize(event, node.dataset.activeId, edge);
      });
      node.append(handle);
    }
    node.addEventListener("pointerdown", (event) => {
      const id = node.dataset.activeId;
      if (!id || state.activeId === id) return;
      if ((event.target as HTMLElement).closest(".desk-window-title button, .desk-window-tabs button, .desk-resize")) return;
      event.preventDefault();
      event.stopPropagation();
      dispatch({ type: "activate", id });
    });
    return node;
  }

  function placeWindow(node: HTMLElement, owner: DeskWindow, members: DeskWindow[], record: DeskWindow): void {
    node.dataset.activeId = record.id;
    node.dataset.windowId = owner.id;
    const active = members.some((member) => member.id === state.activeId);
    const selected = owner.id === record.id;
    node.classList.toggle("is-active", active && selected);
    node.classList.toggle("is-max", record.mode === "maximized");
    node.classList.toggle("is-grouped", members.length > 1);
    node.querySelector<HTMLButtonElement>("[data-window-top]")!.hidden = !record.alwaysOnTop;
    node.style.setProperty("--desk-window-opacity", record.opacity === undefined ? "" : String(record.opacity / 100));
    node.classList.toggle("is-busy", members.some((member) => toolActivity.has(member.id)));
    const hidden = state.concealed || record.mode === "minimized" || !selected;
    if (node.hidden !== hidden) {
      node.hidden = hidden;
      node.querySelector("iframe")?.contentDocument?.documentElement.classList.toggle("desk-paused", hidden);
    }
    const body = node.querySelector<HTMLElement>(".desk-window-body");
    if (node.hidden) node.setAttribute("inert", "");
    else node.removeAttribute("inert");
    if (node.hidden || !active) body?.setAttribute("inert", "");
    else body?.removeAttribute("inert");
    node.style.zIndex = String(record.z);
    if (record.mode === "maximized") {
      Object.assign(node.style, { left: "0", top: "0", width: "100%", height: "100%" });
    } else {
      Object.assign(node.style, {
        left: `${record.bounds.x}px`,
        top: `${record.bounds.y}px`,
        width: `${record.bounds.width}px`,
        height: `${record.bounds.height}px`,
      });
    }
    syncWindowTabs(node, owner, members, record.id);
    const info = record.kind === "tool" ? toolInfo(record.slug) : folderInfo(record.slug);
    node.style.setProperty("--mdt-cat", `var(--mdt-cat-${info.category})`);
    const markHost = node.querySelector<HTMLElement>(".desk-window-mark-host");
    if (markHost && !markHost.firstChild) markHost.append(makeTile(info, "desk-window-mark"));
    const fav = node.querySelector<HTMLButtonElement>("[data-fav]");
    if (fav && record.kind === "tool") {
      const on = window.MDT?.favorites.isFavorite(record.slug) === true;
      fav.dataset.labelKey = on ? "Unfavorite" : "Favorite";
      fav.classList.toggle("is-on", on);
      fav.setAttribute("aria-pressed", String(on));
    }
    const name = node.querySelector(".desk-window-name");
    if (name) name.textContent = windowTitle(record, info.label);
    const restore = record.mode === "maximized" || !!record.dock;
    const titleBar = node.querySelector<HTMLElement>(".desk-window-title");
    if (titleBar) titleBar.setAttribute("aria-label", fill("WindowHeader", { name: windowTitle(record, info.label) }));
    const closeButton = node.querySelector<HTMLButtonElement>("[data-close]");
    if (closeButton) closeButton.dataset.labelKey = members.length > 1 ? "CloseGroup" : "Close";
    for (const button of node.querySelectorAll<HTMLButtonElement>(".desk-win-btn")) {
      const keyName = button.dataset.labelKey === "Maximize" && restore ? "Restore" : button.dataset.labelKey;
      if (!keyName) continue;
      button.setAttribute("aria-label", text(keyName));
      // The native tooltip would cover the layout flyout.
      if (!button.hasAttribute("data-max")) button.title = text(keyName);
    }
    const linkBtn = node.querySelector<HTMLButtonElement>("[data-link]");
    if (linkBtn) {
      const linked = record.kind === "tool" && (outgoing(links, record.id).length > 0 || !!incoming(links, record.id));
      linkBtn.hidden = record.kind !== "tool" || (!linked && resultTargets(record.slug).filter((slug) => TARGETS[slug]).length === 0);
      linkBtn.classList.toggle("is-on", linked);
      linkBtn.setAttribute("aria-pressed", String(linked));
      const summary = linkSummary(record.id);
      linkBtn.title = summary || text("LinkResult");
      linkBtn.setAttribute("aria-label", summary || text("LinkResult"));
    }
    node.classList.toggle("is-linked", record.kind === "tool" && (outgoing(links, record.id).length > 0 || !!incoming(links, record.id)));
    const maxBtn = node.querySelector<HTMLButtonElement>("[data-max]");
    if (maxBtn && maxBtn.dataset.glyph !== String(restore)) {
      maxBtn.dataset.glyph = String(restore);
      maxBtn.innerHTML = glyph(restore ? "restore" : "maximize");
    }
  }

  function updateWindowMeta(id: string, next: WindowMetadata): void {
    const windows = state.windows.map((record) => record.id === id
      ? { ...record, customTitle: next.customTitle, tabColor: next.tabColor, tabPinned: next.tabPinned }
      : record);
    state = { ...state, windows };
    renderWindowLayer();
    scheduleSave();
  }

  function editWindow(id: string): void {
    const record = state.windows.find((item) => item.id === id);
    if (record?.kind !== "tool") return;
    editWindowChrome(record, toolInfo(record.slug).label, text, (next) => updateWindowMeta(id, next));
  }

  function transferTab(id: string, targetId: string, after: boolean): void {
    const next = moveTab(state, id, targetId, after);
    if (next === state) return;
    pendingInitialFit.delete(id);
    pendingInitialFit.delete(targetId);
    state = next;
    renderWindowLayer();
    scheduleSave();
  }

  function syncWindowTabs(node: HTMLElement, owner: DeskWindow, members: DeskWindow[], activeId: string): void {
    colorWindow(node, owner);
    const tabs = node.querySelector<HTMLElement>(".desk-window-tabs")!;
    const body = node.querySelector<HTMLElement>(".desk-window-body")!;
    let wrap = body.querySelector<HTMLElement>(`.desk-frame-wrap[data-tab-id="${CSS.escape(owner.id)}"]`);
    if (!wrap) {
      wrap = owner.kind === "folder" ? folderBody(owner.slug) : toolFrame(owner);
      wrap.dataset.tabId = owner.id;
      body.append(wrap);
    }
    wrap.hidden = false;
    wrap.inert = false;
    const frame = wrap.querySelector<HTMLIFrameElement>("iframe");
    if (frame) {
      frame.style.pointerEvents = owner.id === activeId && !node.hidden ? "auto" : "none";
      if (!node.hidden) wakeFrame(frame);
    }
    for (const stale of body.querySelectorAll<HTMLElement>(".desk-frame-wrap[data-tab-id]")) {
      if (stale === wrap) continue;
      const staleFrame = stale.querySelector<HTMLIFrameElement>("iframe");
      if (staleFrame) pendingTransfers.delete(staleFrame);
      toolActivity.delete(stale.dataset.tabId!);
      stale.remove();
    }
    // Only the visible owner needs a tab strip, even when a group has many live frames.
    tabs.hidden = node.hidden || members.length < 2;
    if (tabs.hidden) {
      if (tabs.childElementCount) tabs.replaceChildren();
      return;
    }
    // Tabs are rebuilt on every render; keyboard focus returns to the same tab.
    const focusedTab = tabs.contains(document.activeElement)
      ? document.activeElement?.closest<HTMLElement>("[data-tab-id]")?.dataset.tabId
      : undefined;
    const focusedClose = !!document.activeElement?.closest(".desk-win-btn");
    tabs.replaceChildren();
    // The renderer is iterating members too. Only reorder the strip, never its live frames.
    let firstUnpinned: HTMLElement | null = null;
    for (const record of members) {
      const info = record.kind === "tool" ? toolInfo(record.slug) : folderInfo(record.slug);
      const tab = document.createElement("div");
      tab.className = "desk-window-tab";
      tab.dataset.tabId = record.id;
      colorWindow(tab, record);
      tab.classList.toggle("is-pinned", !!record.tabPinned);
      const select = document.createElement("button");
      select.type = "button";
      select.className = "desk-window-tab-select";
      select.role = "tab";
      select.setAttribute("aria-selected", String(record.id === activeId));
      select.tabIndex = record.id === activeId ? 0 : -1;
      select.textContent = windowTitle(record, info.label);
      select.title = `${select.textContent} · ${text("WinDoubleClick")}`;
      select.addEventListener("click", (event) => {
        // Switching tabs replaces the strip; the second click then lands on a different DOM node.
        const second = event.detail && switchedTab?.id === record.id && event.timeStamp - switchedTab.time < 500;
        switchedTab = undefined;
        if (second) {
          editWindow(record.id);
          return;
        }
        if (state.activeId === record.id && !state.concealed) return;
        if (event.detail) switchedTab = { id: record.id, time: event.timeStamp };
        dispatch({ type: "activate", id: record.id });
        windowHost.querySelector<HTMLElement>('.desk-window.is-active [role="tab"][aria-selected="true"]')?.focus();
      });
      select.addEventListener("dblclick", () => {
        if (!document.querySelector(".desk-window-editor[open]")) editWindow(record.id);
      });
      select.addEventListener("contextmenu", (event) => {
        event.preventDefault();
        openWindowMenu(record.id, event.clientX, event.clientY);
      });
      select.addEventListener("pointerdown", (event) => startTabDrag(event, select, (target, after, x, y) => {
        if (target) transferTab(record.id, target, after);
        else {
          const box = stage.getBoundingClientRect();
          const bounds = restoreUnderPointer(record.previousBounds ?? record.bounds, x - box.left, y - box.top, 0.5, deskSize());
          dispatch({ type: "ungroup", id: record.id, bounds });
        }
      }));
      const action = record.tabPinned
        ? winButton("WinUnpin", glyph("lock", 12), () => updateWindowMeta(record.id, { ...record, tabPinned: false }))
        : winButton("CloseTab", glyph("close", 12), () => void closeWindows([record.id]));
      tab.append(select, action);
      if (record.tabPinned) tabs.insertBefore(tab, firstUnpinned);
      else {
        firstUnpinned ??= tab;
        tabs.append(tab);
      }
      if (record.id === focusedTab) (focusedClose ? action : select).focus({ preventScroll: true });
    }
  }

  function toolFrame(record: DeskWindow): HTMLElement {
    const tool = tools.get(record.slug);
    const wrap = document.createElement("div");
    wrap.className = "desk-frame-wrap";
    wrap.dataset.tabId = record.id;
    const frame = document.createElement("iframe");
    frame.className = "desk-frame";
    frame.dataset.toolId = record.id;
    frame.dataset.toolSlug = record.slug;
    frame.title = tool?.title || record.slug;
    frame.setAttribute("allow", "camera; clipboard-read; clipboard-write");
    // Hidden windows (minimized, background tabs after F5) load on first show.
    if (tool) frame.dataset.src = `${tool.href}?embed=1`;
    let loadTimer = 0;
    function loadFailed() {
      if (!error.hidden || !frame.isConnected) return;
      error.hidden = false;
      alerts.notify(`${frame.title} · ${text("LoadError")}`, "error", { id: record.id });
      if (incoming(links, record.id) || pendingRuns.has(frame)) flows.status(record.id, "error", text("LoadError"));
    }
    frame.addEventListener("load", () => {
      if (!frame.getAttribute("src")) return;
      window.clearTimeout(loadTimer);
      readyFrames.delete(frame);
      toolActivity.delete(record.id);
      // An iframe never fires `error` for a 404 or the offline fallback: they load a page without the tool.
      const doc = frame.contentDocument;
      if (!doc?.querySelector("main.tool")) return loadFailed();
      error.hidden = true;
      // Normally attached at `mdt:frame-interactive`; this covers a page without that script.
      attachFrame(frame, record.id);
      void fitInitialWindow(record.id, frame);
      const files = pendingFiles.get(frame);
      if (files) {
        pendingFiles.delete(frame);
        handFiles(frame, files);
      }
    });
    frame.addEventListener("mdt:wake", () => {
      window.clearTimeout(loadTimer);
      linkSources.delete(frame);
      loadTimer = window.setTimeout(loadFailed, FRAME_LOAD_TIMEOUT_MS);
    });
    const error = document.createElement("div");
    error.className = "desk-frame-error";
    error.hidden = true;
    const message = document.createElement("p");
    message.textContent = text("LoadError");
    const retry = document.createElement("button");
    retry.type = "button";
    retry.className = "ds-btn";
    retry.textContent = text("Retry");
    retry.addEventListener("click", () => {
      error.hidden = true;
      frame.removeAttribute("src");
      wakeFrame(frame);
    });
    error.append(message, retry);
    wrap.append(frame, error);
    return wrap;
  }

  /**
   * Close protection and desktop hotkeys for the frame's current document, once
   * per document: as soon as its markup is parsed, so early typing is tracked.
   */
  function attachFrame(frame: HTMLIFrameElement, id: string): void {
    const doc = frame.contentDocument;
    if (!doc || attachedDocs.has(doc) || !doc.querySelector("main.tool")) return;
    attachedDocs.add(doc);
    appearance.attach(doc);
    doc.documentElement.classList.toggle("desk-paused", !!frame.closest("[hidden]"));
    shelf.attach(frame, doc, id);
    frame.dataset.attached = "";
    frameInput.set(frame, trackUserInput(doc));
    doc.defaultView?.addEventListener("keydown", (event) => onFrameKey(event, id), true);
    doc.addEventListener("mdt:toggle-maximize", () => {
      if (state.activeId !== id) return;
      const maximized = state.windows.some((item) => item.id === id && item.mode === "maximized");
      dispatch({ type: maximized ? "restore" : "maximize", id });
    });
    drops.attach(frame, doc, id);
    const slug = frame.dataset.toolSlug ?? "";
    doc.addEventListener("mdt:copied", (event) => {
      const detail = (event as CustomEvent<{ text?: unknown }>).detail;
      if (typeof detail?.text === "string") addClip(detail.text, slug);
    });
    doc.addEventListener("copy", (event) => {
      const fromEvent = event.clipboardData?.getData("text/plain") ?? "";
      addClip(fromEvent || selectedText(doc), slug);
    });
    doc.addEventListener("focusin", (event) => {
      const target = event.target as HTMLElement | null;
      if (target && isEditableTarget(target)) lastEditable.set(frame, target);
    });
  }

  /** Starts loading a lazily created frame; a no-op once it has a document. */
  function wakeFrame(frame: HTMLIFrameElement): void {
    if (frame.getAttribute("src") || !frame.dataset.src) return;
    frame.dispatchEvent(new Event("mdt:wake"));
    frame.src = frame.dataset.src;
  }

  async function fitInitialWindow(id: string, frame: HTMLIFrameElement): Promise<void> {
    const doc = frame.contentDocument;
    if (!pendingInitialFit.has(id) || !doc) return;
    const cancel = () => pendingInitialFit.delete(id);
    doc.addEventListener("pointerdown", cancel, { capture: true, once: true });
    doc.addEventListener("keydown", cancel, { capture: true, once: true });
    await doc.fonts.ready;
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    doc.removeEventListener("pointerdown", cancel, true);
    doc.removeEventListener("keydown", cancel, true);
    if (!pendingInitialFit.delete(id) || !frame.isConnected || frame.contentDocument !== doc) return;
    const record = state.windows.find((item) => item.id === id);
    const content = doc.querySelector<HTMLElement>(".tool");
    const node = frame.closest<HTMLElement>(".desk-window");
    if (!record || record.mode !== "normal" || record.dock || record.groupId || !content || !node || node.hidden) return;
    const chromeHeight = node.getBoundingClientRect().height - frame.getBoundingClientRect().height;
    const bounds = fitContentHeight(record.bounds, content.getBoundingClientRect().height, chromeHeight, deskSize());
    // Automatic sizing is not a user preference and must not replace remembered geometry.
    dispatch({ type: "fit-content", id, bounds });
  }

  function folderBody(category: string): HTMLElement {
    const grid = document.createElement("div");
    grid.className = "desk-folder";
    for (const tool of payload.tools.filter((item) => item.category === category)) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "desk-folder-tool";
      button.dataset.dropTool = tool.slug;
      button.style.setProperty("--mdt-cat", `var(--mdt-cat-${tool.category})`);
      const mark = makeTile(toolInfo(tool.slug), "desk-icon-tile");
      const label = document.createElement("span");
      label.className = "desk-folder-label";
      label.textContent = tool.title;
      button.title = tool.title;
      button.append(mark, label);
      button.addEventListener("click", () => openTool(tool.slug, false));
      button.addEventListener("dblclick", (event) => {
        event.preventDefault();
        openTool(tool.slug, false);
      });
      grid.append(button);
    }
    return grid;
  }

  function renderTasks(): void {
    shelf.sync();
    taskbar.cancelDrag();
    taskPreview.reset();
    const groups = new Map<string, { ids: string[]; front?: DeskWindow; external?: boolean; visible?: boolean }>();
    for (const key of prefs.pinned) groups.set(key, { ids: [] });
    for (const record of state.windows) {
      if (record.kind !== "tool") continue;
      const key = toolShortcut(record.slug);
      if (!groups.has(key)) groups.set(key, { ids: [] });
      const group = groups.get(key)!;
      group.ids.push(record.id);
      if (record.mode !== "minimized") group.visible = true;
      const front = group.front;
      if (!front || record.id === state.activeId || (front.id !== state.activeId && record.z > front.z)) group.front = record;
    }
    for (const [id, popout] of popouts) {
      const key = toolShortcut(popout.slug);
      if (!groups.has(key)) groups.set(key, { ids: [] });
      const group = groups.get(key)!;
      group.ids.push(id);
      group.external = true;
    }

    const tasks = document.createDocumentFragment();
    const keys = [...groups.keys()].sort((a, b) => taskbar.rank(a) - taskbar.rank(b));
    for (const key of keys) {
      const { ids, front, external, visible } = groups.get(key)!;
      const info = shortcutInfo(key);
      const pressed = !!front && front.id === state.activeId && !state.concealed && front.mode !== "minimized";
      const label = ids.length === 1 && external ? `${info.label} — ${text("PopoutTask")}` : front?.customTitle ?? info.label;
      const button = taskButton(info, label, pressed, ids.length);
      button.dataset.taskKey = key;
      button.setAttribute("aria-keyshortcuts", "Shift+ArrowLeft Shift+ArrowRight");
      if (key.startsWith("tool:")) button.dataset.dropTool = key.slice(5);
      if (!ids.length) {
        button.classList.add("is-pinned");
        button.dataset.popAnchor = key;
        button.addEventListener("click", () => {
          if (popFor === key) hidePop(false);
          else openShortcut(key, false, button);
        });
      } else {
        button.classList.add("is-running");
        if (external) button.classList.add("is-external");
        if (front) colorWindow(button, front);
        if (!external && !visible) button.classList.add("is-min");
        taskPreview.bind(button, ids, front?.id ?? ids[0]!, pressed);
      }
      tasks.append(button);
    }
    taskHost.replaceChildren(tasks);
  }

  function taskButton(info: TileInfo, label: string, pressed: boolean, count: number): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "desk-task";
    button.title = count > 1 ? `${label} — ${fill("WindowCount", { count })}` : label;
    button.style.setProperty("--mdt-cat", `var(--mdt-cat-${info.category})`);
    const name = document.createElement("span");
    name.className = "desk-task-name";
    name.textContent = label;
    const tile = makeTile(info, "desk-task-tile");
    if (count > 1) {
      const badge = document.createElement("span");
      badge.className = "desk-task-count";
      badge.textContent = String(count);
      tile.append(badge);
    }
    button.append(tile, name);
    button.setAttribute("aria-pressed", String(pressed));
    return button;
  }

  function openTool(slug: string, fresh: boolean): string | null {
    if (!tools.has(slug)) return null;
    window.MDT?.recent.record(slug);
    usage[slug] = (usage[slug] ?? 0) + 1;
    writeKey(USAGE_KEY, JSON.stringify(usage));
    const copies = state.windows.filter((record) => record.kind === "tool" && record.slug === slug);
    const instance = fresh ? Math.max(0, ...copies.map((record) => record.instance)) + 1 : copies[0]?.instance ?? 1;
    const before = state;
    const id = `tool-${slug}-${instance}-${crypto.randomUUID()}`;
    const saved = rememberedBounds[slug];
    if (!saved && (fresh || copies.length === 0)) pendingInitialFit.add(id);
    dispatch({
      type: "open-tool",
      id,
      slug,
      instance,
      bounds: saved ? clampBounds(saved, deskSize()) : cascadeBounds(state.windows.length, deskSize(), iconStripWidth(), slug),
      fresh,
    });
    if (state === before) renderWidgets();
    return state.activeId;
  }

  function openShortcut(id: string, fresh: boolean, anchor?: HTMLElement | null): void {
    if (id.startsWith("tool:")) {
      hidePop(false);
      openTool(id.slice(5), fresh);
      return;
    }
    if (!id.startsWith("cat:") && !id.startsWith("folder:")) return;
    const from = anchor ?? iconHost.querySelector<HTMLElement>(`[data-shortcut-id="${CSS.escape(id)}"]`);
    if (from) showPop(id, from);
    else if (id.startsWith("cat:")) {
      catalogScope = id.slice(4);
      openLauncherScoped();
    }
  }

  function openLauncherScoped(): void {
    const input = catalogDialog.querySelector<HTMLInputElement>("[data-catalog-input]");
    if (input) input.value = "";
    fillCatalog("");
    showDeskDialog(catalogDialog);
    input?.focus();
  }

  /** Folder popover for a built-in category or a user-created tool folder. */
  function showPop(id: string, anchor: HTMLElement): void {
    const custom = id.startsWith("folder:") ? prefs.folders.find((folder) => folder.id === id.slice(7)) : undefined;
    const category = id.startsWith("cat:") ? id.slice(4) : "encoding";
    const info = custom
      ? { label: custom.name, mark: custom.name.slice(0, 1).toUpperCase(), category: "encoding", icon: payload.icons.folder }
      : folderInfo(category);
    const wanted = custom ? new Set(custom.items.map((item) => item.slice(5))) : null;
    const list = payload.tools.filter((tool) => wanted ? wanted.has(tool.slug) : tool.category === category);
    popFor = id;
    pop.replaceChildren();
    pop.style.setProperty("--mdt-cat", `var(--mdt-cat-${category})`);
    pop.style.setProperty("--desk-tile", `var(--desk-tile-${category})`);
    const head = document.createElement("header");
    head.className = "desk-pop-head";
    const title = document.createElement("h2");
    title.id = "desk-pop-title";
    title.textContent = info.label;
    const count = document.createElement("span");
    count.className = "desk-pop-count";
    count.textContent = String(list.length);
    head.append(makeTile(info, "desk-pop-tile"), title, count);
    const grid = document.createElement("div");
    grid.className = "desk-pop-grid";
    const columns = list.length <= 4 ? list.length : list.length <= 9 ? 3 : 4;
    grid.style.setProperty("--pop-cols", String(Math.max(1, columns)));
    for (const tool of list) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "desk-pop-tool";
      button.dataset.dropTool = tool.slug;
      button.title = tool.description;
      const mark = makeTile(toolInfo(tool.slug), "desk-pop-tool-tile");
      if (shortcutIsOpen(toolShortcut(tool.slug))) {
        const dotEl = document.createElement("span");
        dotEl.className = "desk-icon-dot";
        mark.append(dotEl);
      }
      const name = document.createElement("span");
      name.className = "desk-pop-name";
      name.textContent = tool.title;
      button.append(mark, name);
      button.addEventListener("click", () => {
        hidePop(false);
        openTool(tool.slug, false);
      });
      grid.append(button);
    }
    if (list.length === 0) {
      const empty = document.createElement("p");
      empty.className = "desk-muted";
      empty.textContent = text("EmptyFolder");
      grid.append(empty);
    }
    pop.append(head, grid);
    pop.hidden = false;
    placePop(anchor);
    iconHost.querySelectorAll(".desk-icon.is-open-pop").forEach((item) => item.classList.remove("is-open-pop"));
    anchor.classList.add("is-open-pop");
    pop.querySelector<HTMLButtonElement>(".desk-pop-tool")?.focus({ preventScroll: true });
  }

  /** Right of the shortcut when it fits, else left; above the anchor when it sits in the taskbar. */
  function placePop(anchor: HTMLElement): void {
    const box = anchor.getBoundingClientRect();
    const stageBox = stage.getBoundingClientRect();
    const width = pop.offsetWidth;
    const height = pop.offsetHeight;
    const gap = 10;
    let left: number;
    let top: number;
    let side: string;
    if (box.top >= stageBox.bottom - 4) {
      left = box.left + box.width / 2 - width / 2;
      top = box.top - height - gap;
      side = "bottom";
    } else {
      side = "left";
      left = box.right + gap;
      if (left + width > stageBox.right - 8) {
        left = box.left - width - gap;
        side = "right";
      }
      top = box.top - 6;
    }
    left = Math.max(stageBox.left + 8, Math.min(left, stageBox.right - width - 8));
    top = Math.max(stageBox.top + 8, Math.min(top, stageBox.bottom - height - 8));
    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;
    pop.dataset.from = side;
  }

  /** The shortcut or pinned taskbar button of the open folder: its own click toggles the popover. */
  function isPopAnchor(node: HTMLElement): boolean {
    if (!popFor || !node.closest) return false;
    const id = CSS.escape(popFor);
    return !!node.closest(`[data-shortcut-id="${id}"], [data-pop-anchor="${id}"]`);
  }

    function hidePop(returnFocus: boolean): void {
    if (!popFor) return;
    const id = popFor;
    popFor = null;
    pop.hidden = true;
    pop.replaceChildren();
    document.querySelectorAll(".is-open-pop").forEach((node) => node.classList.remove("is-open-pop"));
    if (returnFocus) iconHost.querySelector<HTMLElement>(`[data-shortcut-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
  }

  /** Arrows walk the grid, Home/End jump, Escape closes back to the shortcut. */
  function onPopKey(event: KeyboardEvent): void {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      hidePop(true);
      return;
    }
    const items = [...pop.querySelectorAll<HTMLButtonElement>(".desk-pop-tool")];
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    if (index < 0) return;
    const columns = Number(pop.querySelector<HTMLElement>(".desk-pop-grid")?.style.getPropertyValue("--pop-cols")) || 1;
    const step: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns, ArrowUp: -columns };
    let next = index;
    if (event.key in step) next = index + step[event.key];
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = items.length - 1;
    else return;
    event.preventDefault();
    items[Math.max(0, Math.min(items.length - 1, next))]?.focus();
  }

  function toggleMax(id: string): void {
    const record = state.windows.find((item) => item.id === id);
    if (!record) return;
    if (record.mode === "maximized" || record.dock) dispatch({ type: "restore", id });
    else dispatch({ type: "maximize", id });
  }

  async function closeWindows(ids: string[], resetBounds = false, bulk = ids.length > 1): Promise<void> {
    const closing = state.windows.filter((record) => ids.includes(record.id) && (resetBounds || !bulk || !record.tabPinned));
    if (bulk && !resetBounds) {
      if (!closing.length) {
        showToast(text("WinPinnedKept"));
        return;
      }
      ids = closing.map((record) => record.id);
    }
    const dirty = dirtyIds(ids);
    if (dirty.length > 0 && !(await askDiscard(dirty.length > 1))) return;
    if (resetBounds) {
      rememberedBounds = {};
      clearClosedHistory();
      scheduleSave();
    }
    dispatch({ type: "close-many", ids });
    if (!resetBounds && closing.length > 0) showClosedNotice(closing);
  }

  function dirtyIds(ids: readonly string[]): string[] {
    return ids.filter((id) => {
      const frame = frameFor(id);
      if (!frame) return false;
      try {
        return frameInput.get(frame)?.() ?? false;
      } catch {
        return false;
      }
    });
  }

  function showClosedNotice(closed: DeskWindow[]): void {
    // Window records are immutable. No iframe, preview, link or tool data enters history.
    recentlyClosed = closed;
    if (closed.length > 1) {
      const batch = {};
      for (const record of closed) if (record.groupId) closedTogether.set(record, batch);
    }
    closedHistory.unshift(...closed);
    if (closedHistory.length > 20) closedHistory.length = 20;
    const notice = document.querySelector<HTMLElement>("[data-close-notice]");
    if (!notice) return;
    const status = notice.querySelector<HTMLElement>("[data-close-status]");
    if (status) status.textContent = closed.length > 1 ? text("WindowsClosed") : text("WindowClosed");
    notice.hidden = false;
    window.clearTimeout(closeNoticeTimer);
    closeNoticeTimer = window.setTimeout(() => {
      notice.hidden = true;
      recentlyClosed = [];
    }, 7000);
  }

  function clearClosedHistory(): void {
    closedHistory.length = 0;
    recentlyClosed = [];
    window.clearTimeout(closeNoticeTimer);
    must<HTMLElement>("[data-close-notice]").hidden = true;
  }

  function undoClosedWindows(closed: DeskWindow[]): void {
    if (!closed.length) return;
    const restoring = new Set(closed);
    for (let index = closedHistory.length - 1; index >= 0; index--) {
      if (restoring.has(closedHistory[index]!)) closedHistory.splice(index, 1);
    }
    recentlyClosed = recentlyClosed.filter((item) => !restoring.has(item));
    if (!recentlyClosed.length) {
      window.clearTimeout(closeNoticeTimer);
      must<HTMLElement>("[data-close-notice]").hidden = true;
    }
    state = reopenWindows(state, closed, deskSize());
    render();
    scheduleSave();
  }

  function askDiscard(many: boolean, copy?: { title: string; body: string; confirm: string }): Promise<boolean> {
    const title = discardDialog.querySelector("[data-discard-title]");
    const body = discardDialog.querySelector("[data-discard-body]");
    if (title) title.textContent = copy?.title ?? text("DiscardTitle");
    if (body) body.textContent = copy?.body ?? text(many ? "DiscardMany" : "DiscardBody");
    const close = discardDialog.querySelector<HTMLButtonElement>("[data-discard-close]");
    const previousConfirm = close?.textContent ?? "";
    if (close && copy) close.textContent = copy.confirm;
    showDeskDialog(discardDialog);
    return new Promise((resolve) => {
      const stay = discardDialog.querySelector<HTMLButtonElement>("[data-discard-stay]");
      const finish = (value: boolean) => {
        stay?.removeEventListener("click", onStay);
        close?.removeEventListener("click", onClose);
        discardDialog.removeEventListener("cancel", onCancel);
        if (close) close.textContent = previousConfirm;
        if (discardDialog.open) discardDialog.close();
        resolve(value);
      };
      const onStay = () => finish(false);
      const onClose = () => finish(true);
      const onCancel = (event: Event) => {
        event.preventDefault();
        finish(false);
      };
      stay?.addEventListener("click", onStay);
      close?.addEventListener("click", onClose);
      discardDialog.addEventListener("cancel", onCancel);
    });
  }

  function syncDividers(): void {
    dividers.sync(state);
  }

  function startWindowDrag(event: PointerEvent, id: string, header: HTMLElement): void {
    const target = event.target as HTMLElement;
    if (event.button !== 0 || !event.isPrimary || target.closest("button, input")) return;
    // Preserve double clicks on the name, but don't capture on a replaceable icon.
    const capture = target.closest<HTMLElement>(".desk-window-name") ?? header;
    capture.setPointerCapture(event.pointerId);
    if (state.activeId !== id) dispatch({ type: "activate", id });
    const record = state.windows.find((item) => item.id === id);
    const node = windowNodes.get(id);
    if (!record || !node) return;
    pendingInitialFit.delete(id);
    const startX = event.clientX;
    const startY = event.clientY;
    const restore = record.mode === "maximized" || !!record.dock;
    const titleBox = header.getBoundingClientRect();
    const grab = titleBox.width > 0 ? (startX - titleBox.left) / titleBox.width : 0.5;
    const neighbors = state.windows.filter((item) => item.id !== id && item.mode === "normal" && (!item.groupId || item.tabActive));
    const listeners = new AbortController();
    const options = { signal: listeners.signal };
    let dragging = false;
    let current = record.bounds;
    let tabTarget: HTMLElement | null = null;
    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== event.pointerId) return;
      if (!dragging && Math.hypot(ev.clientX - startX, ev.clientY - startY) < 4) return;
      const box = stage.getBoundingClientRect();
      const desk = deskSize();
      const pointerX = ev.clientX - box.left;
      const pointerY = ev.clientY - box.top;
      if (!dragging) {
        dragging = true;
        node.classList.remove("is-max");
        node.classList.add("is-window-dragging");
        windowHost.classList.add("is-moving");
      }
      // Always derive the next position from the pointer, never from a magnetized preview.
      const free = restore
        ? restoreUnderPointer(record.previousBounds ?? record.bounds, pointerX, pointerY, grab, desk)
        : dragBounds(record.bounds, ev.clientX - startX, ev.clientY - startY, desk);
      const project = projects.dragOver(ev);
      const snapSide = project ? null : snapTarget(pointerX, pointerY, desk);
      const under = !project && !snapSide && document.elementsFromPoint(ev.clientX, ev.clientY)
        .find((el) => !node.contains(el) && el.closest(".desk-window"));
      const target = under && under.closest(".desk-window-title, .desk-window-tabs")
        ? under.closest<HTMLElement>(".desk-window") : null;
      if (tabTarget !== target) {
        tabTarget?.classList.remove("is-tab-target");
        tabTarget = target;
        tabTarget?.classList.add("is-tab-target");
      }
      current = project || snapSide || target || ev.altKey ? free : magneticBounds(free, neighbors, desk);
      node.classList.toggle("is-magnetic", current.x !== free.x || current.y !== free.y);
      if (project) snap.hidden = true;
      else if (snapSide) placement.zone(snapSide, desk);
      else if (tabTarget) {
        const rect = tabTarget.getBoundingClientRect();
        placement.preview({ x: rect.left - box.left, y: rect.top - box.top, width: rect.width, height: rect.height },
          "group", fill("GroupWith", { name: tabTarget.querySelector(".desk-window-name")!.textContent ?? "" }));
      } else {
        placement.preview(current, "free", `X ${Math.round(current.x)} · Y ${Math.round(current.y)}`);
      }
      placeBox(node, current);
    };
    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== event.pointerId) return;
      listeners.abort();
      if (capture.hasPointerCapture(event.pointerId)) capture.releasePointerCapture(event.pointerId);
      tabTarget?.classList.remove("is-tab-target");
      node.classList.remove("is-magnetic", "is-window-dragging");
      windowHost.classList.remove("is-moving");
      snap.hidden = true;
      if (projects.drop(ev, id, dragging)) return;
      if (!dragging) return;
      if (ev.type !== "pointerup") {
        renderWindowLayer();
        return;
      }
      if (tabTarget?.dataset.activeId) {
        dispatch({ type: "group", id, targetId: tabTarget.dataset.activeId });
        return;
      }
      const box = stage.getBoundingClientRect();
      const target = snapTarget(ev.clientX - box.left, ev.clientY - box.top, deskSize());
      if (target === "max") {
        if (record.mode === "maximized") renderWindowLayer();
        else dispatch({ type: "maximize", id });
      } else if (target) dockWithSuggestion(id, target);
      else dispatch({ type: "move", id, bounds: current });
    };
    header.addEventListener("pointermove", onMove, options);
    header.addEventListener("pointerup", onUp, options);
    header.addEventListener("pointercancel", onUp, options);
    header.addEventListener("lostpointercapture", onUp, options);
    window.addEventListener("blur", () => onUp(event), options);
    window.addEventListener("keydown", (key) => {
      if (key.key === "Escape") onUp(event);
    }, options);
  }

  function startResize(event: PointerEvent, id: string, edge: ResizeEdge): void {
    if (event.button !== 0 || !event.isPrimary) return;
    event.preventDefault();
    event.stopPropagation();
    const record = state.windows.find((item) => item.id === id);
    const node = windowNodes.get(id);
    if (!record || !node || record.mode === "maximized") return;
    if (dividers.resize(event, id, edge)) return;
    pendingInitialFit.delete(id);
    if (state.activeId !== id) dispatch({ type: "activate", id });
    const origin = record.bounds;
    const handle = event.currentTarget as HTMLElement;
    handle.setPointerCapture(event.pointerId);
    let current = origin;
    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== event.pointerId) return;
      current = resizeBounds(origin, edge, ev.clientX - event.clientX, ev.clientY - event.clientY, deskSize());
      windowHost.classList.add("is-moving");
      placeBox(node, current);
    };
    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== event.pointerId) return;
      handle.removeEventListener("pointermove", onMove);
      handle.removeEventListener("pointerup", onUp);
      handle.removeEventListener("pointercancel", onUp);
      windowHost.classList.remove("is-moving");
      if (ev.type === "pointercancel") placeBox(node, origin);
      else if (current !== origin) dispatch({ type: "move", id, bounds: current });
    };
    handle.addEventListener("pointermove", onMove);
    handle.addEventListener("pointerup", onUp);
    handle.addEventListener("pointercancel", onUp);
  }

  function reflectShortcutSelection(): void {
    for (const icon of iconHost.querySelectorAll<HTMLButtonElement>("[data-shortcut-id]")) {
      icon.setAttribute("aria-pressed", String(selectedShortcuts.has(icon.dataset.shortcutId!)));
    }
  }

  function commitShortcutLayout(patch: Partial<ShortcutSnapshot>): void {
    const before = { shortcuts: prefs.shortcuts, positions: prefs.positions, pinned: prefs.pinned, folders: prefs.folders };
    const next = { ...before, ...patch };
    if (JSON.stringify(before) === JSON.stringify(next)) return;
    shortcutHistory.push(before);
    layoutNoticeDismissed = false;
    if (deskUndoOverflow(shortcutHistory.length)) shortcutHistory.shift();
    prefs = { ...prefs, ...next };
    scheduleSave();
    render();
  }

  function undoShortcutLayout(): void {
    const previous = shortcutHistory.pop();
    if (!previous) return;
    cancelShortcutGesture?.();
    hidePop(false);
    prefs = { ...prefs, ...previous };
    scheduleSave();
    render();
  }

  function startSelectionRectangle(event: PointerEvent): void {
    if (event.defaultPrevented || event.button !== 0 || (event.target as HTMLElement).closest("button, a, input, .desk-window, .desk-widget, .desk-hint")) return;
    event.preventDefault();
    const previous = new Set(selectedShortcuts);
    const base = event.ctrlKey || event.metaKey ? previous : new Set<string>();
    selectedShortcuts = new Set(base);
    selectedShortcut = null;
    reflectShortcutSelection();
    const bounds = stage.getBoundingClientRect();
    const band = document.createElement("div");
    band.className = "desk-selection-band";
    band.setAttribute("aria-hidden", "true");
    const icons = [...iconHost.querySelectorAll<HTMLElement>("[data-shortcut-id]")].map((node) => ({ id: node.dataset.shortcutId!, box: node.getBoundingClientRect() }));
    const startX = event.clientX;
    const startY = event.clientY;
    stage.setPointerCapture(event.pointerId);
    const move = (ev: PointerEvent) => {
      if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < 4 && !band.isConnected) return;
      if (!band.isConnected) stage.append(band);
      const x = Math.max(bounds.left, Math.min(bounds.right, ev.clientX));
      const y = Math.max(bounds.top, Math.min(bounds.bottom, ev.clientY));
      const left = Math.min(startX, x);
      const top = Math.min(startY, y);
      const right = Math.max(startX, x);
      const bottom = Math.max(startY, y);
      Object.assign(band.style, { left: `${left - bounds.left}px`, top: `${top - bounds.top}px`, width: `${right - left}px`, height: `${bottom - top}px` });
      selectedShortcuts = new Set(base);
      for (const { id, box } of icons) {
        if (box.right > left && box.left < right && box.bottom > top && box.top < bottom) selectedShortcuts.add(id);
      }
      selectedShortcut = selectedShortcuts.values().next().value ?? null;
      reflectShortcutSelection();
    };
    const finish = (cancel: boolean) => {
      stage.removeEventListener("pointermove", move);
      stage.removeEventListener("pointerup", up);
      stage.removeEventListener("pointercancel", up);
      stage.removeEventListener("lostpointercapture", up);
      document.removeEventListener("keydown", key);
      cancelShortcutGesture = null;
      if (stage.hasPointerCapture(event.pointerId)) stage.releasePointerCapture(event.pointerId);
      band.remove();
      if (cancel) {
        selectedShortcuts = previous;
        selectedShortcut = previous.values().next().value ?? null;
        reflectShortcutSelection();
      }
    };
    const up = (ev: PointerEvent) => finish(ev.type !== "pointerup");
    const key = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") { ev.preventDefault(); finish(true); }
    };
    cancelShortcutGesture = () => finish(true);
    stage.addEventListener("pointermove", move);
    stage.addEventListener("pointerup", up);
    stage.addEventListener("pointercancel", up);
    stage.addEventListener("lostpointercapture", up);
    document.addEventListener("keydown", key);
  }

  function startIconDrag(event: PointerEvent, id: string, button: HTMLButtonElement): void {
    if (event.button !== 0 || prefs.locked) return;
    const startX = event.clientX;
    const startY = event.clientY;
    const size = iconCell();
    const laid = currentLayout();
    const positions = { ...prefs.positions, ...laid.positions };
    const ids = [...selectedShortcuts];
    const selected = new Set(ids);
    const stageBox = stage.getBoundingClientRect();
    const hostBox = iconHost.getBoundingClientRect();
    const maxColumns = Math.max(1, Math.floor(iconAreaWidth(stageBox.width) / size.w));
    const maxRows = Math.max(laid.rows, Math.floor(stageBox.height / size.h));
    const previews: HTMLElement[] = [];
    const targets: HTMLElement[] = [];
    const icons = [...iconHost.querySelectorAll<HTMLElement>("[data-shortcut-id]")];
    let dragging = false;
    let cancelled = false;
    let lastCell = "";
    let plan = positions;
    let folderDrop: string | null = null;
    const clearPreview = () => {
      for (const node of previews) node.remove();
      for (const node of targets) node.remove();
      for (const node of icons) {
        node.classList.remove("is-dragging", "is-swap-preview", "is-covered", "is-folder-drop");
        node.style.removeProperty("translate");
      }
    };
    button.setPointerCapture(event.pointerId);
    const onMove = (ev: PointerEvent) => {
      if (cancelled) return;
      if (!dragging && Math.hypot(ev.clientX - startX, ev.clientY - startY) < 4) return;
      if (!dragging) {
        hidePop(false);
        for (const node of icons) {
          if (!selected.has(node.dataset.shortcutId!)) continue;
          const box = node.getBoundingClientRect();
          const preview = node.cloneNode(true) as HTMLElement;
          preview.classList.add("is-drag-preview");
          preview.removeAttribute("data-shortcut-id");
          preview.removeAttribute("title");
          preview.setAttribute("aria-hidden", "true");
          preview.inert = true;
          preview.tabIndex = -1;
          Object.assign(preview.style, { left: `${box.left - stageBox.left}px`, top: `${box.top - stageBox.top}px`, width: `${box.width}px` });
          stage.append(preview);
          previews.push(preview);
          node.classList.add("is-dragging");
        }
        dragging = true;
      }
      for (const preview of previews) preview.style.translate = `${ev.clientX - startX}px ${ev.clientY - startY}px`;
      folderDrop = null;
      if (id.startsWith("tool:") && ids.length === 1) {
        for (const node of icons) {
          const candidate = node.dataset.shortcutId || "";
          const box = node.getBoundingClientRect();
          const hit = candidate !== id && candidate.startsWith("tool:") &&
            ev.clientX >= box.left && ev.clientX <= box.right && ev.clientY >= box.top && ev.clientY <= box.bottom;
          node.classList.toggle("is-folder-drop", hit);
          if (hit) folderDrop = candidate;
        }
      }
      const cell = cellAt(ev.clientX, ev.clientY);
      const cellKey = folderDrop ?? (cell ? `${cell.column}:${cell.row}` : "outside");
      if (cellKey === lastCell) return;
      lastCell = cellKey;
      plan = folderDrop ? positions : cell ? moveShortcut(positions, prefs.shortcuts, id, cell, ids) : positions;
      if (ids.some((key) => plan[key]!.column >= maxColumns || plan[key]!.row >= maxRows) ||
          ev.clientX < stageBox.left || ev.clientX >= stageBox.right || ev.clientY < stageBox.top || ev.clientY >= stageBox.bottom) plan = positions;
      for (const target of targets) target.remove();
      targets.length = 0;
      const valid = plan !== positions || (cell?.column === positions[id]!.column && cell?.row === positions[id]!.row);
      for (const preview of previews) preview.classList.toggle("is-invalid", !valid);
      const occupiedSources = new Set<string>();
      for (const key of prefs.shortcuts) {
        if (!selected.has(key) && plan[key] !== positions[key]) occupiedSources.add(`${plan[key]!.column}:${plan[key]!.row}`);
      }
      for (const node of icons) {
        const key = node.dataset.shortcutId!;
        const from = positions[key]!;
        const to = plan[key]!;
        node.classList.toggle("is-swap-preview", !selected.has(key) && to !== from);
        node.classList.toggle("is-covered", selected.has(key) && occupiedSources.has(`${from.column}:${from.row}`));
        node.style.translate = selected.has(key) ? "" : `${(to.column - from.column) * size.w}px ${(to.row - from.row) * size.h}px`;
      }
      if (!valid) return;
      for (const key of ids) {
        const target = document.createElement("div");
        target.className = "desk-drop-target";
        target.setAttribute("aria-hidden", "true");
        Object.assign(target.style, {
          left: `${hostBox.left - stageBox.left + plan[key]!.column * size.w}px`,
          top: `${hostBox.top - stageBox.top + plan[key]!.row * size.h - iconHost.scrollTop}px`,
          width: `${size.w}px`, height: `${size.h}px`,
        });
        stage.append(target);
        targets.push(target);
      }
    };
    const finish = () => {
      button.removeEventListener("pointermove", onMove);
      button.removeEventListener("pointerup", onUp);
      button.removeEventListener("pointercancel", onUp);
      button.removeEventListener("lostpointercapture", onUp);
      document.removeEventListener("keydown", onDragKey);
      cancelShortcutGesture = null;
      if (button.hasPointerCapture(event.pointerId)) button.releasePointerCapture(event.pointerId);
      clearPreview();
      if (dragging) {
        iconDragJustEnded = true;
        window.setTimeout(() => { iconDragJustEnded = false; }, 0);
      }
    };
    const onUp = (ev: PointerEvent) => {
      if (dragging && ev.type === "pointerup") onMove(ev);
      finish();
      if (!dragging) return;
      ev.preventDefault();
      ev.stopPropagation();
      if (!cancelled && ev.type === "pointerup" && folderDrop) openFolderCreator(id, folderDrop);
      else if (!cancelled && ev.type === "pointerup" && plan !== positions) commitShortcutLayout({ positions: plan });
    };
    const onDragKey = (ev: KeyboardEvent) => {
      if (ev.key !== "Escape" || !dragging) return;
      ev.preventDefault();
      cancelled = true;
      clearPreview();
    };
    cancelShortcutGesture = () => { cancelled = true; finish(); };
    button.addEventListener("pointermove", onMove);
    button.addEventListener("pointerup", onUp);
    button.addEventListener("pointercancel", onUp);
    button.addEventListener("lostpointercapture", onUp);
    document.addEventListener("keydown", onDragKey);
  }

  function onKey(event: KeyboardEvent): void {
    if (projects.key(event)) return;
    if (menu.hidden && deskFiles.key(event)) return;
    if (!menu.hidden) {
      const items = [...menu.querySelectorAll<HTMLElement>(".desk-menu-item, [data-window-opacity]")];
      if (event.key === "Escape") {
        event.preventDefault();
        hideMenu();
        return;
      }
      // Left/right and Home/End adjust the slider. Up/down continue through the menu.
      if (event.target instanceof HTMLInputElement && event.target.type === "range" &&
          event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      if (items.length > 0 && ["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
        event.preventDefault();
        const current = items.indexOf(document.activeElement as HTMLButtonElement);
        const next =
          event.key === "Home" ? 0
          : event.key === "End" ? items.length - 1
          : event.key === "ArrowDown" ? (current + 1) % items.length
          : (current - 1 + items.length) % items.length;
        items[next]?.focus();
        return;
      }
    }
    const typing = isEditableTarget(event.target);
    const command = shellCommand(event, typing, mac);
    if (command) {
      event.preventDefault();
      // A focused title bar or tab names its window; otherwise the active window.
      const owner = event.target instanceof HTMLElement ? event.target.closest<HTMLElement>(".desk-window")?.dataset.activeId : undefined;
      runShellCommand(command, owner ?? null);
      return;
    }
    if (typing) return;
    if (event.key === "Escape") hideMenu();
    if ((event.ctrlKey || event.metaKey) && !event.shiftKey && event.key.toLowerCase() === "z" && !event.altKey) {
      if (shortcutHistory.length > 0) { event.preventDefault(); undoShortcutLayout(); }
      return;
    }
    const title = event.target instanceof HTMLElement ? event.target.closest<HTMLElement>(".desk-window-title") : null;
    if (title && event.key.startsWith("Arrow")) {
      const id = title.closest<HTMLElement>(".desk-window")?.dataset.windowId;
      nudgeWindow(id, event);
      return;
    }
    if (!selectedShortcut || prefs.locked) return;
    if ((event.ctrlKey || event.metaKey) && event.key.startsWith("Arrow")) {
      event.preventDefault();
      nudgeShortcut(selectedShortcut, event.key, event.shiftKey);
    } else if (event.key === "Enter" && selectedShortcut && !(event.target as HTMLElement).closest?.(".desk-icon")) {
      openShortcut(selectedShortcut, false, null);
    }
  }

  /** Desktop hotkeys typed inside a tool iframe; the tool keeps every other key. */
  function onFrameKey(event: KeyboardEvent, sourceId: string): void {
    if (projects.key(event)) return;
    const command = shellCommand(event, isEditableTarget(event.target), mac);
    if (!command) return;
    event.preventDefault();
    event.stopPropagation();
    runShellCommand(command, sourceId);
  }

  /**
   * One handler for the shell's own keys and keys forwarded from a frame.
   * `sourceId` is the window whose iframe had focus; otherwise the active window.
   */
  function runShellCommand(command: ShellCommand, sourceId: string | null): void {
    placement.close();
    const modal = [...document.querySelectorAll<HTMLDialogElement>("dialog[open]")].some((dialog) => dialog !== catalogDialog);
    if (modal) return;
    if (command === "launcher") {
      if (catalogDialog.open) catalogDialog.close();
      else openCatalog();
      return;
    }
    if (catalogDialog.open) return;
    hideMenu();
    hidePop(false);
    if (command === "reopen-window") {
      const last = closedHistory[0];
      if (last) {
        const batch = closedTogether.get(last);
        undoClosedWindows(batch
          ? closedHistory.filter((record) => record.groupId === last.groupId && closedTogether.get(record) === batch)
          : [last]);
        focusWindow(state.activeId);
      }
      return;
    }
    const id = sourceId ?? (state.concealed ? null : state.activeId);
    if (command === "next-window" || command === "previous-window") {
      const next = cycleWindow(windowOrder(), state.concealed ? null : state.activeId, command === "next-window" ? 1 : -1);
      if (!next) return;
      dispatch({ type: "activate", id: next });
      focusWindow(next);
      return;
    }
    const record = id ? state.windows.find((item) => item.id === id) : undefined;
    if (!record) return;
    switch (command) {
      case "dock-left":
      case "dock-right": {
        const side = command === "dock-left" ? "left" : "right";
        if (record.dock === side) dispatch({ type: "restore", id: record.id });
        else if (dockWithSuggestion(record.id, side)) return;
        break;
      }
      case "maximize":
        toggleMax(record.id);
        break;
      case "minimize":
        dispatch({ type: "minimize", id: record.id });
        focusWindow(state.activeId);
        break;
      case "close-window":
        void closeWindows([record.id]).then(() => focusWindow(state.activeId));
        return;
    }
    focusWindow(record.id);
  }

  /** Window ids in taskbar order, one per frame (the selected tab of a group). */
  function windowOrder(): string[] {
    const seen = new Set<string>();
    const order: DeskWindow[] = [];
    for (const record of state.windows) {
      if (record.kind !== "tool") continue;
      const key = record.groupId ?? record.id;
      if (seen.has(key)) continue;
      seen.add(key);
      const members = state.windows.filter((item) => (item.groupId ?? item.id) === key);
      const pick = members.find((item) => item.id === state.activeId) ?? members.find((item) => item.tabActive) ?? record;
      order.push(pick);
    }
    return order.sort((a, b) => taskbar.rank(toolShortcut(a.slug)) - taskbar.rank(toolShortcut(b.slug))).map((item) => item.id);
  }

  /** Keyboard focus follows the window a hotkey acted on, or leaves hidden frames for the desk. */
  function focusWindow(id: string | null): void {
    const frame = id ? frameFor(id) : null;
    const node = frame?.closest<HTMLElement>(".desk-window");
    if (frame && node && !node.hidden) {
      frame.focus({ preventScroll: true });
      return;
    }
    if (document.activeElement instanceof HTMLIFrameElement || document.activeElement === document.body) {
      iconHost.querySelector<HTMLElement>(".desk-icon, .desk-empty")?.focus({ preventScroll: true });
    }
  }

  function frameFor(id: string): HTMLIFrameElement | null {
    return windowNodes.get(id)?.querySelector<HTMLIFrameElement>("iframe.desk-frame") ?? null;
  }

  function nudgeWindow(id: string | undefined, event: KeyboardEvent): void {
    if (!id) return;
    const record = state.windows.find((item) => item.id === id);
    if (!record || record.mode !== "normal" || record.dock) return;
    event.preventDefault();
    const step = 16;
    const dx = event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0;
    const dy = event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0;
    const bounds = event.shiftKey
      ? resizeBounds(record.bounds, "se", dx, dy, deskSize())
      : dragBounds(record.bounds, dx, dy, deskSize());
    dispatch({ type: "move", id, bounds });
  }

  function nudgeShortcut(id: string, key: string, grow: boolean): void {
    if (grow) return;
    const positions = { ...prefs.positions, ...currentLayout().positions };
    const origin = positions[id];
    if (!origin) return;
    const delta = key === "ArrowLeft" ? [-1, 0] : key === "ArrowRight" ? [1, 0] : key === "ArrowUp" ? [0, -1] : [0, 1];
    const ids = selectedShortcuts.has(id) ? [...selectedShortcuts] : [id];
    const next = moveShortcut(positions, prefs.shortcuts, id, { column: origin.column + delta[0], row: origin.row + delta[1] }, ids);
    if (next === positions) return;
    const size = iconCell();
    const desk = deskSize();
    const columns = Math.max(1, Math.floor(iconAreaWidth(desk.width) / size.w));
    const rows = Math.max(currentLayout().rows, Math.floor(desk.height / size.h));
    if (ids.some((key) => next[key]!.column >= columns || next[key]!.row >= rows)) return;
    commitShortcutLayout({ positions: next });
    iconHost.querySelector<HTMLElement>(`[data-shortcut-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
  }

  function showDeskDialog(dialog: HTMLDialogElement): void {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.addEventListener(
      "close",
      () => {
        opener?.focus();
      },
      { once: true },
    );
    dialog.showModal();
  }

  function openCatalog(): void {
    catalogScope = "all";
    openLauncherScoped();
  }

  /** Left rail of the launcher: all tools, what is pinned on the desk, then each category with its size. */
  function fillCatalogNav(special: boolean): void {
    const nav = catalogDialog.querySelector<HTMLElement>("[data-catalog-nav]");
    if (!nav) return;
    nav.replaceChildren();
    const onDesk = payload.tools.filter((tool) => prefs.shortcuts.includes(toolShortcut(tool.slug))).length
      + payload.categories.filter((category) => prefs.shortcuts.includes(catShortcut(category.id))).length;
    const entries: { id: string; label: string; count: number; category?: string }[] = [
      { id: "all", label: text("AllTools"), count: payload.tools.length },
      { id: "desk", label: text("OnDesktop"), count: onDesk },
      ...payload.categories.map((category) => ({
        id: category.id,
        label: category.label,
        count: payload.tools.filter((tool) => tool.category === category.id).length,
        category: category.id,
      })),
    ];
    for (const entry of entries) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "desk-nav-item";
      if (entry.category) button.style.setProperty("--mdt-cat", `var(--mdt-cat-${entry.category})`);
      button.setAttribute("aria-current", String(catalogScope === entry.id));
      const name = document.createElement("span");
      name.textContent = entry.label;
      const count = document.createElement("span");
      count.className = "desk-nav-count";
      count.textContent = String(entry.count);
      if (entry.category) button.append(makeTile(folderInfo(entry.category), "desk-nav-tile"));
      button.append(name, count);
      button.addEventListener("click", () => {
        catalogScope = entry.id;
        if (special) {
          paste.clear();
          catalogInput.value = "";
        }
        fillCatalog(catalogInput.value);
        catalogDialog.querySelector<HTMLElement>("[data-catalog-results]")?.scrollTo({ top: 0 });
      });
      nav.append(button);
    }
  }

  function fillCatalog(query: string): void {
    const input = query.trim();
    const result = launcherResult(input);
    const special = !!paste.current || /^[>@=]/.test(input) || result !== null;
    if (special) catalogScope = "all";
    fillCatalogNav(special);
    const host = catalogDialog.querySelector<HTMLElement>("[data-catalog-results]");
    if (!host) return;
    host.replaceChildren();
    const needle = input.toLowerCase();
    let hits = catalogScope === "all" ? appendCommandResults(host, needle, result) : 0;
    if (special) {
      host.scrollTop = 0;
      if (!hits && !paste.current) {
        const empty = document.createElement("p");
        empty.className = "desk-launcher-empty";
        empty.textContent = text(input.startsWith("=") ? "LauncherMathHelp" : input.startsWith("@") ? "LauncherNoDesk"
          : state.windows.length ? "LauncherNoCommand" : "LauncherNoWindows");
        host.append(empty);
      }
      return;
    }
    const matchesTask = paletteMatcher(payload.palette, needle);
    for (const category of payload.categories) {
      if (catalogScope !== "all" && catalogScope !== "desk" && catalogScope !== category.id) continue;
      const folderPinned = prefs.shortcuts.includes(catShortcut(category.id));
      const inCategory = payload.tools.filter((tool) => {
        if (tool.category !== category.id) return false;
        if (catalogScope === "desk" && !folderPinned && !prefs.shortcuts.includes(toolShortcut(tool.slug))) return false;
        if (!needle) return true;
        return matchesTask(tool.slug, `${tool.title} ${tool.description} ${category.label}`);
      });
      if (inCategory.length === 0) continue;
      hits += inCategory.length;
      const group = document.createElement("section");
      group.className = "desk-cat-group";
      group.style.setProperty("--mdt-cat", `var(--mdt-cat-${category.id})`);
      const head = document.createElement("header");
      const heading = document.createElement("h3");
      heading.textContent = category.label;
      head.append(heading, pinButton(catShortcut(category.id), true));
      const grid = document.createElement("div");
      grid.className = "desk-cat-grid";
      for (const tool of inCategory) {
        const cell = document.createElement("div");
        cell.className = "desk-cat-cell";
        cell.style.setProperty("--mdt-cat", `var(--mdt-cat-${tool.category})`);
        const open = document.createElement("button");
        open.type = "button";
        open.className = "desk-cat-open";
        open.title = tool.description;
        const name = document.createElement("span");
        name.className = "desk-cat-name";
        name.textContent = tool.title;
        open.append(makeTile(toolInfo(tool.slug), "desk-cat-tile"), name);
        if (shortcutIsOpen(toolShortcut(tool.slug))) {
          const dot = document.createElement("span");
          dot.className = "desk-icon-dot";
          open.querySelector(".desk-cat-tile")?.append(dot);
        }
        open.addEventListener("click", () => {
          catalogDialog.close();
          openTool(tool.slug, false);
        });
        cell.append(open, pinButton(toolShortcut(tool.slug), false));
        grid.append(cell);
      }
      group.append(head, grid);
      host.append(group);
    }
    if (hits === 0) {
      const empty = document.createElement("p");
      empty.className = "desk-launcher-empty";
      empty.textContent = text("NoResults");
      host.append(empty);
    }
  }

  function appendCommandResults(host: HTMLElement, needle: string, result: string | null): number {
    const commands = needle.startsWith(">");
    const desks = needle.startsWith("@");
    const filter = commands || desks ? needle.slice(1).trim() : result ? "" : needle;
    const section = document.createElement("section");
    section.className = "desk-command-group";
    const heading = document.createElement("h3");
    heading.textContent = paste.current?.title ?? text(result ? "LauncherResult" : desks ? "Desktops" : "Commands");
    section.append(heading);
    let hits = 0;
    const add = (label: string, detail: string, run: () => void, alias = "") => {
      const title = filter && label.toLowerCase();
      if (filter && !title.includes(filter) && (desks || !(alias || detail.toLowerCase()).includes(filter))) return;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "desk-command";
      const name = document.createElement("strong");
      name.textContent = label;
      const description = document.createElement("span");
      description.textContent = detail;
      button.append(name, description);
      button.addEventListener("click", () => {
        catalogDialog.close();
        run();
      });
      if (filter && (desks || commands) && (title === filter || alias === filter)) heading.after(button);
      else section.append(button);
      hits += 1;
    };
    const addResult = (value: string, slug: string) => {
      add(value, text("CopyClip"), () => void copyClip({ text: value, slug }));
    };
    if (result) {
      section.setAttribute("aria-live", "polite");
      addResult(result, needle.startsWith("=") ? "desktop" : "unit-converter");
      host.append(section);
      return hits;
    }
    if (needle.startsWith("=")) return 0;
    if (desks) {
      const desktops = orderedDesktops(state);
      const current = state.virtual?.index ?? 0;
      for (const [index, desk] of desktops.entries()) {
        const name = desk.name || text("Title");
        add(name, text(index === current ? "LauncherCurrentDesk" : "LauncherSwitchDesk"), () => {
          dispatch({ type: "switch-desktop", index });
        });
      }
      if (hits) host.append(section);
      return hits;
    }
    if (paste.current) {
      for (const slug of paste.current.slugs) {
        add(slug === "date-converter" ? text("LauncherDate") : payload.palette[slug], toolInfo(slug).label, () => {
          const delivery = paste.delivery(slug);
          if (!delivery) return;
          // Never replace the input of a tool that is already open.
          const id = openTool(slug, true);
          const frame = id && frameFor(id);
          if (frame) deliverTo(frame, delivery);
        });
        if (slug === "date-converter") {
          const timestamp = launcherTimestamp(paste.current.payload);
          if (timestamp) addResult(timestamp, slug);
        }
      }
      host.append(section);
      return hits;
    }
    if (!commands) {
      for (const record of [...state.windows].sort((a, b) => b.z - a.z)) {
        const label = windowTitle(record, toolInfo(record.slug).label);
        add(label, text(record.mode === "minimized" ? "Minimized" : record.id === state.activeId ? "ActiveWindow" : "WindowOpen"), () => {
          dispatch({ type: "activate", id: record.id });
        });
      }
    }
    add(text(prefs.focusMode ? "ExitFocusMode" : "EnterFocusMode"), text("FocusModeHint"), () => setFocusMode(!prefs.focusMode));
    add(text("Overview"), text("OverviewHint"), openOverview);
    add(text("DeskEditTitle"), text("DeskEditFind"), resumeDeskEditor, "editor");
    const activeId = state.activeId;
    if (commands && state.windows.length) {
      if (activeId) {
        add(text("LauncherSplit"), text("TileWith"), () => openTile(activeId), "split");
        add(text("LauncherLayout"), text("ApplyLayout"), () => {
          // Restore the original focus before the layout menu takes keyboard focus.
          catalogDialog.addEventListener("close", () => {
            openLayoutMenu(activeId, window.innerWidth / 2, window.innerHeight / 3);
          }, { once: true });
        }, "layout");
      }
      add(text("LauncherCloseAll"), text("LauncherCurrentDesk"), () => {
        void closeWindows(state.windows.map((record) => record.id));
      }, "close all");
    }
    if (activeId) {
      const layoutActions: { key: string; dock?: Dock }[] = [
        { key: "LayoutMaximize" },
        { key: "LayoutLeft", dock: "left" },
        { key: "LayoutRight", dock: "right" },
        { key: "LayoutTopLeft", dock: "top-left" },
        { key: "LayoutTopRight", dock: "top-right" },
        { key: "LayoutBottomLeft", dock: "bottom-left" },
        { key: "LayoutBottomRight", dock: "bottom-right" },
      ];
      for (const layout of layoutActions) {
        const dock = layout.dock;
        add(text(layout.key), text("ApplyLayout"), () => {
          if (dock) dispatch({ type: "dock", id: activeId, side: dock, desk: deskSize() });
          else dispatch({ type: "maximize", id: activeId });
        });
      }
    }
    for (const scenario of BUILTIN_WORKSPACES) {
      add(text(scenario.nameKey), text("ApplyScenario"), () => void activateSavedWorkspace(scenarioWorkspace(scenario), false, "builtin"));
    }
    for (const workspace of prefs.workspaces) {
      add(workspace.name, text("ApplyWorkspace"), () => void activateSavedWorkspace(workspace, false));
    }
    if (hits > 0) host.append(section);
    return hits;
  }

  /** Pin toggle: plus puts the shortcut on the desk, a tick takes it off (a folder unpacks). */
  function pinButton(id: string, labelled: boolean): HTMLButtonElement {
    const pinned = prefs.shortcuts.includes(id);
    const button = document.createElement("button");
    button.type = "button";
    button.className = labelled ? "desk-pin desk-pin-wide" : "desk-pin";
    button.setAttribute("aria-pressed", String(pinned));
    const label = !pinned ? "PinShortcut" : id.startsWith("cat:") ? "UnpackFolder" : "RemoveShortcut";
    button.setAttribute("aria-label", text(label));
    button.title = text(label);
    button.innerHTML = glyph(pinned ? "check" : "plus", 13);
    if (labelled) {
      const name = document.createElement("span");
      name.textContent = text(label);
      button.append(name);
    }
    button.addEventListener("click", () => {
      toggleShortcut(id);
      fillCatalog(catalogDialog.querySelector<HTMLInputElement>("[data-catalog-input]")?.value || "");
      catalogDialog.querySelector<HTMLElement>(`[data-pin-id="${CSS.escape(id)}"]`)?.focus();
    });
    button.dataset.pinId = id;
    return button;
  }

  function toggleShortcut(id: string): void {
    if (prefs.shortcuts.includes(id)) {
      if (id.startsWith("cat:")) unpackCategory(id.slice(4));
      else removeShortcut(id);
      return;
    }
    const shortcuts = [...prefs.shortcuts, id];
    const laid = currentLayout(shortcuts);
    commitShortcutLayout({ shortcuts, positions: { ...prefs.positions, ...laid.positions } });
  }

  function removeShortcut(id: string): void {
    const positions = { ...prefs.positions };
    delete positions[id];
    if (selectedShortcut === id) selectedShortcut = null;
    commitShortcutLayout({
      shortcuts: prefs.shortcuts.filter((shortcut) => shortcut !== id),
      pinned: prefs.pinned.filter((shortcut) => shortcut !== id),
      positions,
    });
  }

  function unpackCategory(category: string): void {
    const id = catShortcut(category);
    const positions = { ...prefs.positions };
    delete positions[id];
    const shortcuts = prefs.shortcuts.filter((shortcut) => shortcut !== id);
    for (const tool of payload.tools) {
      if (tool.category !== category) continue;
      const shortcut = toolShortcut(tool.slug);
      if (!shortcuts.includes(shortcut)) shortcuts.push(shortcut);
    }
    const laid = currentLayout(shortcuts, positions);
    commitShortcutLayout({ shortcuts, positions: { ...positions, ...laid.positions } });
  }

  function openOverview(): void {
    overviewSearch.value = "";
    fillOverview();
    showDeskDialog(overviewDialog);
    overviewSearch.focus();
  }

  function fillOverview(): void {
    const host = overviewDialog.querySelector<HTMLElement>("[data-overview-list]");
    if (!host) return;
    host.replaceChildren();
    const others = overviewDialog.querySelector<HTMLButtonElement>("[data-close-others]");
    const active = state.windows.find((item) => item.id === state.activeId);
    if (others) others.disabled = !state.windows.some((item) =>
      !item.tabPinned && (item.groupId ?? item.id) !== (active?.groupId ?? active?.id));
    for (const record of [...state.windows].sort((a, b) => b.z - a.z)) {
      const info = record.kind === "tool" ? toolInfo(record.slug) : folderInfo(record.slug);
      const label = windowTitle(record, info.label);
      const row = document.createElement("div");
      row.className = "desk-overview-row";
      row.dataset.windowSearch = `${label} ${info.label}`.toLowerCase();
      colorWindow(row, record);
      row.style.setProperty("--mdt-cat", `var(--mdt-cat-${info.category})`);
      const open = document.createElement("button");
      open.type = "button";
      open.className = "desk-overview-open";
      const name = document.createElement("span");
      name.className = "desk-overview-name";
      name.textContent = label;
      const frame = frameFor(record.id);
      open.append(windowThumbnail(frame), makeTile(info, "desk-task-tile"), name);
      open.title = record.customTitle ? `${label} · ${info.label}` : label;
      if (record.mode === "minimized") {
        const badge = document.createElement("span");
        badge.className = "desk-overview-state";
        badge.textContent = text("Minimized");
        open.append(badge);
      }
      if (record.id === state.activeId) open.setAttribute("aria-current", "true");
      open.addEventListener("click", () => {
        overviewDialog.close();
        dispatch({ type: "activate", id: record.id });
      });
      if (dirtyIds([record.id]).length) open.classList.add("is-dirty");
      const close = document.createElement("button");
      close.type = "button";
      close.className = "desk-win-btn";
      close.dataset.close = "";
      close.innerHTML = glyph("close");
      close.setAttribute("aria-label", `${text("Close")}: ${label}`);
      close.title = text("Close");
      close.addEventListener("click", () => {
        void closeWindows([record.id]).then(fillOverview);
      });
      row.append(open, close);
      host.append(row);
    }
    if (closedHistory.length) appendClosedHistory(host);
    if (overviewSearch.value) filterOverview();
  }

  function filterOverview(): void {
    const needle = overviewSearch.value.trim().toLowerCase();
    for (const row of overviewDialog.querySelectorAll<HTMLElement>("[data-window-search]")) {
      row.hidden = !row.dataset.windowSearch!.includes(needle);
    }
    const history = overviewDialog.querySelector<HTMLElement>(".desk-closed-history");
    if (history) history.hidden = !history.querySelector("[data-reopen]:not([hidden])");
  }

  function appendClosedHistory(host: HTMLElement): void {
    const history = document.createElement("section");
    history.className = "desk-closed-history";
    const heading = document.createElement("h3");
    heading.textContent = text("WinHistory");
    const clear = document.createElement("button");
    clear.type = "button";
    clear.className = "ds-btn ds-btn-small";
    clear.textContent = text("WinClear");
    clear.addEventListener("click", () => {
      clearClosedHistory();
      history.remove();
    });
    const hint = document.createElement("p");
    hint.className = "desk-muted";
    hint.textContent = text("WinHistoryHint");
    history.append(heading, clear, hint);
    for (const record of closedHistory) {
      const info = toolInfo(record.slug);
      const label = record.customTitle ?? `${info.label} (${record.instance})`;
      const restore = document.createElement("button");
      restore.dataset.windowSearch = `${label} ${info.label}`.toLowerCase();
      restore.type = "button";
      restore.className = "desk-overview-open";
      restore.dataset.reopen = record.id;
      const name = document.createElement("span");
      name.className = "desk-overview-name";
      name.textContent = label;
      restore.append(makeTile(info, "desk-task-tile"), name, text("Restore"));
      restore.addEventListener("click", () => {
        overviewDialog.close();
        undoClosedWindows([record]);
      });
      history.append(restore);
    }
    host.append(history);
  }

  function companions(id: string): DeskWindow[] {
    const source = state.windows.find((record) => record.id === id);
    const group = source?.groupId ?? id;
    return state.windows.filter((item) => (item.groupId ?? item.id) !== group && (!item.groupId || item.tabActive))
      .sort((a, b) => Number(a.mode === "minimized") - Number(b.mode === "minimized") || b.z - a.z);
  }

  /** Non-modal snap assist: clicking anywhere else keeps the original docking action. */
  function dockWithSuggestion(id: string, side: Dock): boolean {
    const desk = deskSize();
    dispatch({ type: "dock", id, side, desk });
    const opposite: Record<Dock, Dock> = {
      left: "right", right: "left", "top-left": "top-right", "top-right": "top-left",
      "bottom-left": "bottom-right", "bottom-right": "bottom-left",
    };
    const other = opposite[side];
    const area = dockBounds(desk, other);
    const source = state.windows.find((item) => item.id === id);
    if (!source || area.width * 2 > desk.width) return false;
    const choices = companions(id);
    if (choices.some((item) => item.mode === "normal" && (item.dock === other ||
      (Math.abs(item.bounds.x - area.x) < 2 && Math.abs(item.bounds.y - area.y) < 2 && sameSize(item.bounds, area))))) return false;
    const items: MenuEntry[] = [{ kind: "label", label: text("SplitCompanion") }];
    function dock(companionId: string | null): void {
      if (companionId) dispatch({ type: "dock", id: companionId, side: other, desk: deskSize() });
    }
    for (const item of choices) {
      items.push({ kind: "item", icon: "windows", label: windowTitle(item, toolInfo(item.slug).label), run: () => dock(item.id) });
    }
    if (!choices.length) {
      const seen = new Set(state.windows.map((item) => item.slug));
      for (const tool of [...widgetItems("favorites"), ...widgetItems("recent"), ...payload.tools]) {
        if (seen.has(tool.slug)) continue;
        seen.add(tool.slug);
        items.push({ kind: "item", icon: "plus", label: tool.title, run: () => dock(openTool(tool.slug, false)) });
        if (items.length === 6) break;
      }
    }
    const stageBox = stage.getBoundingClientRect();
    showMenu(items, stageBox.left + area.x + area.width / 2 - 112, stageBox.top + area.y + 32);
    menu.querySelectorAll<HTMLElement>(".desk-menu-item").forEach((button) => { button.dataset.dockCompanion = other; });
    return true;
  }

  function schemesFor(desk: DeskSize): Scheme[] {
    const schemes = layoutSchemes(desk);
    for (const saved of readSchemes(readKey(SCHEMES_KEY))) {
      if (sameSize(saved, desk)) schemes.push({ key: "SplitSaved", cells: saved.cells });
    }
    return schemes;
  }

  function arrange(id: string, scheme: Scheme, preferred?: string): boolean {
    const others = companions(id);
    if (preferred) {
      const selected = others.findIndex((item) => item.id === preferred);
      if (selected > 0) others.unshift(others.splice(selected, 1)[0]!);
    }
    if (others.length + 1 < scheme.cells.length) {
      showToast(fill("SplitNeed", { count: scheme.cells.length }));
      return false;
    }
    const bounds = new Map<string, Bounds>();
    scheme.cells.forEach((cell, index) => bounds.set(index ? others[index - 1]!.id : id, cell));
    dispatch({ type: "arrange", id, bounds });
    return true;
  }

  function schemePreview(scheme: Scheme, desk: DeskSize): HTMLElement {
    const preview = document.createElement("span");
    preview.className = "desk-scheme-preview";
    preview.setAttribute("aria-hidden", "true");
    for (const cell of scheme.cells) {
      const rect = document.createElement("span");
      rect.style.left = `${cell.x / desk.width * 100}%`;
      rect.style.top = `${cell.y / desk.height * 100}%`;
      rect.style.width = `calc(${cell.width / desk.width * 100}% - 1px)`;
      rect.style.height = `calc(${cell.height / desk.height * 100}% - 1px)`;
      preview.append(rect);
    }
    return preview;
  }

  function openTile(id: string): void {
    const others = companions(id);
    if (others.length === 0) {
      dockWithSuggestion(id, "left");
      return;
    }
    tileFor = id;
    const host = tileDialog.querySelector<HTMLElement>("[data-tile-list]");
    if (!host) return;
    host.replaceChildren();
    for (const record of others) {
      const info = record.kind === "tool" ? toolInfo(record.slug) : folderInfo(record.slug);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "desk-overview-open";
      button.style.setProperty("--mdt-cat", `var(--mdt-cat-${info.category})`);
      const name = document.createElement("span");
      name.className = "desk-overview-name";
      name.textContent = windowTitle(record, info.label);
      button.append(makeTile(info, "desk-task-tile"), name);
      button.addEventListener("click", () => {
        host.querySelectorAll<HTMLElement>("[data-companion]").forEach((node) => {
          node.removeAttribute("aria-pressed");
          delete node.dataset.companion;
        });
        button.setAttribute("aria-pressed", "true");
        button.dataset.companion = record.id;
      });
      host.append(button);
    }
    const desk = deskSize();
    const list = tileDialog.querySelector<HTMLElement>(".desk-scheme-list")!;
    list.replaceChildren();
    for (const scheme of schemesFor(desk)) {
      if (scheme.key === "TileEven" || scheme.cells.length > others.length + 1) continue;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "ds-btn";
      button.dataset.scheme = scheme.key;
      button.append(schemePreview(scheme, desk), fill(scheme.key, { count: scheme.cells.length }));
      button.addEventListener("click", () => {
        const preferred = host.querySelector<HTMLElement>("[data-companion]")?.dataset.companion;
        if (arrange(id, scheme, preferred)) tileDialog.close();
      });
      list.append(button);
    }
    list.hidden = !list.childElementCount;
    host.querySelector<HTMLButtonElement>("button")?.click();
    showDeskDialog(tileDialog);
  }

  function wireTile(): void {
    // Snap assist must not capture the next shell shortcut or survive focus moving to another title.
    menu.addEventListener("focusout", (event) => {
      if (event.relatedTarget instanceof Node && menu.contains(event.relatedTarget)) return;
      if ((event.target as HTMLElement).hasAttribute("data-dock-companion")) hideMenu();
    });
    menu.addEventListener("keydown", (event) => {
      if (event.altKey && event.shiftKey && (event.target as HTMLElement).hasAttribute("data-dock-companion")) hideMenu();
    });
    const list = document.createElement("div");
    list.className = "desk-scheme-list";
    tileDialog.querySelector(".desk-tile-ratios")!.after(list);
    tileDialog.querySelectorAll<HTMLButtonElement>("[data-ratio]").forEach((button) => {
      button.addEventListener("click", () => {
        const companion = tileDialog.querySelector<HTMLElement>("[data-companion]")?.dataset.companion;
        const ratio = button.dataset.ratio;
        if (!tileFor || !companion || (ratio !== "1:1" && ratio !== "2:1" && ratio !== "1:2")) return;
        dispatch({ type: "tile", id: tileFor, companionId: companion, ratio, desk: deskSize() });
        tileDialog.close();
      });
    });
  }

  function wireOverview(): void {
    overviewDialog.addEventListener("close", () => overviewDialog.querySelector("[data-overview-list]")?.replaceChildren());
    overviewSearch.addEventListener("input", filterOverview);
    overviewDialog.querySelector("[data-close-others]")?.addEventListener("click", () => {
      const active = state.windows.find((record) => record.id === state.activeId);
      const keepGroup = active?.groupId;
      const ids = state.windows
        .filter((record) => keepGroup ? record.groupId !== keepGroup : record.id !== active?.id)
        .map((record) => record.id);
      void closeWindows(ids, false, true).then(fillOverview);
    });
  }

  function wireSettings(): void {
    catalogInput.addEventListener("input", () => fillCatalog(catalogInput.value));
    catalogDialog.addEventListener("keydown", (event) => {
      if (event.isComposing) return;
      const input = catalogDialog.querySelector<HTMLInputElement>("[data-catalog-input]");
      if (event.key === "Enter" && event.target === input) {
        event.preventDefault();
        catalogDialog.querySelector<HTMLButtonElement>(".desk-command, .desk-cat-open")?.click();
        return;
      }
      const horizontal = event.key === "ArrowLeft" || event.key === "ArrowRight";
      if (horizontal && event.target === input) return;
      if (!["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      if ((event.key === "Home" || event.key === "End") && event.target === input) return;
      const items = [...catalogDialog.querySelectorAll<HTMLButtonElement>(".desk-command, .desk-cat-open")];
      if (items.length === 0) return;
      const index = items.indexOf(document.activeElement as HTMLButtonElement);
      if (event.key === "ArrowUp" && index === 0) {
        event.preventDefault();
        input?.focus();
        return;
      }
      event.preventDefault();
      const forward = event.key === "ArrowDown" || event.key === "ArrowRight";
      const next =
        event.key === "Home" ? 0
        : event.key === "End" ? items.length - 1
        : forward ? (index < 0 ? 0 : Math.min(items.length - 1, index + 1))
        : index <= 0 ? items.length - 1 : index - 1;
      items[next]?.focus();
    });
    settingsDialog.querySelectorAll<HTMLButtonElement>("[data-preset]").forEach((button) => {
      button.addEventListener("click", () => {
        settingsDialog.querySelectorAll("[data-preset]").forEach((node) => node.removeAttribute("aria-checked"));
        button.setAttribute("aria-checked", "true");
        if (prefs.hasImage || draftBlob || settingsApply.disabled) removeImage.click();
        else previewSettings();
      });
    });
    settingsDialog.querySelector<HTMLInputElement>("[data-dim]")?.addEventListener("input", previewSettings);
    settingsDialog.querySelectorAll<HTMLInputElement>("[data-fit]").forEach((input) => input.addEventListener("change", previewSettings));
    const settingsApply = must<HTMLButtonElement>("[data-settings-apply]");
    settingsDialog.querySelector<HTMLInputElement>("[data-wallpaper-file]")?.addEventListener("change", (event) => {
      const picker = event.target as HTMLInputElement;
      const file = picker.files?.[0];
      if (!file) return;
      picker.value = "";
      settingsApply.disabled = true;
      const revision = ++draftRevision;
      void prepareWallpaper(file)
        .then((prepared) => {
          if (revision !== draftRevision || !settingsDialog.open) return;
          draftBlob = prepared.blob;
          draftRemoveImage = false;
          if (draftUrl) URL.revokeObjectURL(draftUrl);
          draftUrl = URL.createObjectURL(prepared.blob);
          const warning = settingsDialog.querySelector<HTMLElement>("[data-image-warning]");
          if (warning) {
            warning.hidden = !prepared.tooSmall;
            warning.textContent = text("ImageTooSmall");
          }
          previewSettings();
        })
        .catch(() => {
          if (revision !== draftRevision || !settingsDialog.open) return;
          const warning = settingsDialog.querySelector<HTMLElement>("[data-image-warning]");
          if (warning) {
            warning.hidden = false;
            warning.textContent = text("ImageInvalid");
          }
        })
        .finally(() => {
          if (revision === draftRevision) settingsApply.disabled = false;
        });
    });
    const removeImage = must<HTMLButtonElement>("[data-remove-image]");
    removeImage.addEventListener("click", () => {
      draftRevision++;
      settingsApply.disabled = false;
      must<HTMLElement>("[data-image-warning]").hidden = true;
      draftBlob = null;
      draftRemoveImage = true;
      if (draftUrl) URL.revokeObjectURL(draftUrl);
      draftUrl = null;
      previewSettings();
    });
    settingsApply.addEventListener("click", () => void applySettings());
    settingsDialog.querySelectorAll("[data-settings-cancel]").forEach((button) => {
      button.addEventListener("click", () => settingsDialog.close());
    });
    settingsDialog.addEventListener("close", () => {
      draftRevision++;
      settingsApply.disabled = false;
      draftBlob = null;
      draftRemoveImage = false;
      if (draftUrl) URL.revokeObjectURL(draftUrl);
      draftUrl = null;
      applyWallpaper(prefs, imageUrl);
      appearance.restore();
    });
    settingsDialog.querySelector("[data-align]")?.addEventListener("click", () => {
      const laid = currentLayout();
      commitShortcutLayout({ positions: packedPositions(prefs.shortcuts, laid.columns, laid.rows) });
    });
    settingsDialog.querySelector("[data-restore-icons]")?.addEventListener("click", () => {
      commitShortcutLayout({ shortcuts: payload.categories.map((category) => catShortcut(category.id)), positions: {}, pinned: [] });
      reflectSettings();
    });
    settingsDialog.querySelector("[data-reset-layout]")?.addEventListener("click", () => {
      void closeWindows(state.windows.map((record) => record.id), true);
    });
  }

  function openSettings(): void {
    draftBlob = null;
    draftRemoveImage = false;
    reflectSettings();
    appearance.open(prefs);
    showDeskDialog(settingsDialog);
    settingsDialog.querySelector(".desk-dialog-body")!.scrollTop = 0;
  }

  function reflectSettings(): void {
    taskbar.reflectSettings();
    settingsDialog.querySelectorAll<HTMLButtonElement>("[data-preset]").forEach((button) => {
      button.setAttribute("aria-checked", String(button.dataset.preset === prefs.preset));
    });
    const dim = settingsDialog.querySelector<HTMLInputElement>("[data-dim]");
    if (dim) dim.value = String(prefs.dim);
    showDimValue(prefs.dim);
    settingsDialog.querySelectorAll<HTMLInputElement>("[data-fit]").forEach((input) => {
      input.checked = input.value === prefs.fit;
    });
    const remember = settingsDialog.querySelector<HTMLInputElement>("[data-remember]");
    if (remember) remember.checked = readKey(ENTRY_KEY) === "1";
    settingsDialog.querySelectorAll<HTMLInputElement>("[data-icon-size]").forEach((input) => {
      input.checked = input.value === prefs.iconSize;
    });
    settingsDialog.querySelectorAll<HTMLInputElement>("[data-density]").forEach((input) => {
      input.checked = input.value === prefs.density;
    });
    const locked = settingsDialog.querySelector<HTMLInputElement>("[data-lock]");
    if (locked) locked.checked = prefs.locked;
    const warning = settingsDialog.querySelector<HTMLElement>("[data-image-warning]");
    if (warning) {
      warning.hidden = true;
      warning.textContent = text("ImageTooSmall");
    }
  }

  function previewSettings(): void {
    const next = readSettingsForm();
    showDimValue(next.dim);
    const url = draftRemoveImage ? null : draftUrl || imageUrl;
    applyWallpaper({ ...prefs, ...next, hasImage: !!url }, url);
  }

  function showDimValue(dim: number): void {
    const output = settingsDialog.querySelector<HTMLOutputElement>("[data-dim-value]");
    if (output) output.textContent = `${dim}%`;
  }

  function readSettingsForm(): Pick<DeskPrefs, "preset" | "fit" | "dim" | "iconSize" | "density" | "locked"> {
    const presetButton = settingsDialog.querySelector<HTMLButtonElement>("[data-preset][aria-checked='true']");
    const preset = (presetButton?.dataset.preset || prefs.preset) as DeskPrefs["preset"];
    const fitInput = settingsDialog.querySelector<HTMLInputElement>("[data-fit]:checked");
    const dim = Number(settingsDialog.querySelector<HTMLInputElement>("[data-dim]")?.value ?? prefs.dim);
    const icon = settingsDialog.querySelector<HTMLInputElement>("[data-icon-size]:checked");
    const density = settingsDialog.querySelector<HTMLInputElement>("[data-density]:checked");
    return {
      preset,
      fit: fitInput?.value === "contain" ? "contain" : "cover",
      dim: Number.isFinite(dim) ? dim : prefs.dim,
      iconSize: icon?.value === "large" ? "large" : "regular",
      density: density?.value === "compact" ? "compact" : "comfortable",
      locked: settingsDialog.querySelector<HTMLInputElement>("[data-lock]")?.checked === true,
    };
  }

  async function applySettings(): Promise<void> {
    const form = { ...readSettingsForm(), ...appearance.read() };
    let hasImage = prefs.hasImage;
    try {
      if (draftRemoveImage) {
        imageRevision++;
        projects.setImage(null);
        if (imageUrl) URL.revokeObjectURL(imageUrl);
        imageUrl = null;
        hasImage = false;
      } else if (draftBlob) {
        const revision = ++draftRevision;
        const key = `wallpaper-${crypto.randomUUID()}`;
        await saveWallpaperBlob(draftBlob, key);
        if (revision !== draftRevision || !settingsDialog.open) {
          await clearWallpaperBlob(key);
          return;
        }
        imageRevision++;
        projects.setImage(key);
        if (imageUrl) URL.revokeObjectURL(imageUrl);
        imageUrl = draftUrl;
        draftUrl = null;
        hasImage = true;
      }
    } catch {
      const warning = settingsDialog.querySelector<HTMLElement>("[data-image-warning]");
      if (warning) {
        warning.hidden = false;
        warning.textContent = text("ImageInvalid");
      }
      return;
    }
    draftBlob = null;
    draftRemoveImage = false;
    prefs = { ...prefs, ...form, hasImage };
    if (taskbar.applySettings()) dispatch({ type: "clamp", desk: deskSize() });
    applyAppearance();
    try {
      localStorage.setItem(ENTRY_KEY, settingsDialog.querySelector<HTMLInputElement>("[data-remember]")?.checked ? "1" : "0");
    } catch {
      /* preference stays in memory for this visit */
    }
    applyWallpaper(prefs, imageUrl);
    scheduleSave();
    render();
    settingsDialog.close();
  }

  function refreshProjectWallpaper(): void {
    applyAppearance();
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    imageUrl = null;
    applyWallpaper(prefs, null);
    void restoreImage().then(() => {
      if (!settingsDialog.open && imageUrl) applyWallpaper(prefs, imageUrl);
    });
  }

  async function restoreImage(): Promise<void> {
    const revision = ++imageRevision;
    const key = projects.imageKey();
    if (!key) return;
    try {
      const blob = await loadWallpaperBlob(key);
      if (revision !== imageRevision) return;
      const valid = blob && await wallpaperBlobDecodes(blob);
      if (revision !== imageRevision) return;
      if (!blob || !valid) {
        projects.setImage(null);
        prefs = { ...prefs, hasImage: false };
        scheduleSave();
        return;
      }
      imageUrl = URL.createObjectURL(blob);
    } catch {
      // A temporarily unavailable database must not erase the saved picture.
    }
  }

  function applyWallpaper(next: Pick<DeskPrefs, "preset" | "fit" | "dim" | "hasImage">, url: string | null): void {
    bg.className = `desk-bg wp-${next.preset}`;
    bg.classList.toggle("has-image", !!url);
    bg.classList.toggle("fit-contain", next.fit === "contain");
    if (url) bg.style.setProperty("--desk-image", `url("${url}")`);
    else bg.style.removeProperty("--desk-image");
    bg.style.setProperty("--desk-dim", String(next.dim / 100));
  }

  function openShortcutMenu(id: string, x: number, y: number): void {
    const items: MenuEntry[] = [
      { kind: "item", label: text("Open"), run: () => openShortcut(id, false, null) },
    ];
    if (id.startsWith("tool:")) {
      items.push({ kind: "item", label: text("OpenAnother"), run: () => openShortcut(id, true) });
      items.push({ kind: "item", label: text("CreateFolder"), icon: "folder", run: () => openFolderCreator(id) });
      const slug = id.slice(5);
      const favorite = window.MDT?.favorites.isFavorite(slug) === true;
      items.push({
        kind: "item",
        label: text(favorite ? "Unfavorite" : "Favorite"),
        run: () => {
          window.MDT?.favorites.toggle(slug);
          render();
        },
      });
    }
    if (id.startsWith("cat:")) {
      items.push({ kind: "item", label: text("UnpackFolder"), run: () => unpackCategory(id.slice(4)) });
    } else if (id.startsWith("folder:")) {
      items.push({
        kind: "item",
        label: text("DissolveFolder"),
        run: () => {
          const folder = prefs.folders.find((entry) => entry.id === id.slice(7));
          if (!folder) return;
          const index = prefs.shortcuts.indexOf(id);
          const shortcuts = prefs.shortcuts.filter((item) => item !== id && !folder.items.includes(item));
          shortcuts.splice(Math.max(0, index), 0, ...folder.items);
          const positions = { ...prefs.positions };
          delete positions[id];
          commitShortcutLayout({
            shortcuts,
            positions,
            pinned: prefs.pinned.filter((item) => item !== id),
            folders: prefs.folders.filter((entry) => entry.id !== folder.id),
          });
        },
      });
    } else {
      items.push({ kind: "item", label: text("RemoveShortcut"), run: () => removeShortcut(id) });
    }
    const pinned = prefs.pinned.includes(id);
    items.push({
      kind: "item",
      label: text(pinned ? "UnpinBar" : "PinBar"),
      run: () => {
        commitShortcutLayout({ pinned: pinned ? prefs.pinned.filter((item) => item !== id) : [...prefs.pinned, id] });
      },
    });
    showMenu(items, x, y);
  }

  function sortSurface(by: SurfaceSort): void {
    const shortcuts = sortedShortcuts(by, prefs, usage, {
      tools, categories, info: shortcutInfo, folderLabel: text("Folder"), lang: document.documentElement.lang,
    });
    // Drop saved gaps so the ordered list packs from the top left even after a resize.
    commitShortcutLayout({ shortcuts, positions: {} });
    sortDeskFiles(by);
  }

  function tileSurface(): void {
    const count = projects.frameCount(state.windows);
    if (count < 2) return showToast(fill("SplitNeed", { count: 2 }));
    const scheme = autoTileScheme(deskSize(), count);
    if (!scheme) return showToast(text("SurfaceNoRoom"));
    // A fully minimized project still has open frames but no active id.
    const id = state.activeId ?? state.windows.find((item) => !item.groupId || item.tabActive)!.id;
    arrange(id, scheme);
  }

  function pasteSurface(): void {
    void openSurfacePaste({
      text, palette: payload.palette, slugs, title: (slug) => toolInfo(slug).label,
      show: showDeskDialog, openFiles: openFilesIn, addFiles: addDeskFiles,
      send(targetSlug, mediaType, value) {
        const id = openTool(targetSlug, true);
        const frame = id && frameFor(id);
        if (frame) deliverTo(frame, { type: "mdt:transfer-deliver", requestId: crypto.randomUUID(), targetSlug, mediaType, payload: value });
      },
    });
  }

  function openSurfaceMenu(x: number, y: number, panel?: "sort" | "view"): void {
    const items: MenuEntry[] = [];
    const add = (surface: string, key: string, icon: string, run: () => void, checked?: boolean) => {
      items.push({ kind: "item", surface, label: text(key), icon, run, checked });
    };
    const update = (patch: Pick<DeskPrefs, "iconSize"> | Pick<DeskPrefs, "density"> | Pick<DeskPrefs, "locked">) => {
      prefs = { ...prefs, ...patch };
      scheduleSave();
      render();
    };
    if (panel) {
      add("back", "SurfaceBack", "chevron", () => {
        openSurfaceMenu(x, y);
        menu.querySelector<HTMLButtonElement>(`[data-surface-action="${panel}"]`)?.focus();
      });
      items.push({ kind: "separator" });
    }
    if (panel === "sort") {
      items.push({ kind: "label", label: text("SurfaceSort") });
      add("name", "SurfaceName", "", () => sortSurface("name"));
      add("category", "SurfaceCategory", "", () => sortSurface("category"));
      add("frequency", "SurfaceFrequency", "history", () => sortSurface("frequency"));
      items.push({ kind: "separator" });
      add("align", "AlignIcons", "apps", () => settingsDialog.querySelector<HTMLButtonElement>("[data-align]")?.click());
      add("lock", "LockIcons", "lock", () => update({ locked: !prefs.locked }), prefs.locked);
    } else if (panel === "view") {
      items.push({ kind: "label", label: text("IconSize") });
      add("regular", "IconRegular", "", () => update({ iconSize: "regular" }), prefs.iconSize === "regular");
      add("large", "IconLarge", "", () => update({ iconSize: "large" }), prefs.iconSize === "large");
      items.push({ kind: "label", label: text("Density") });
      add("comfortable", "DensityComfortable", "", () => update({ density: "comfortable" }), prefs.density === "comfortable");
      add("compact", "DensityCompact", "", () => update({ density: "compact" }), prefs.density === "compact");
      items.push({ kind: "label", label: text("Widgets") });
      for (const id of WIDGET_IDS) {
        const { label, icon } = WIDGET_META[id];
        add(id, label, icon, () => toggleWidget(id), prefs.widgets.includes(id));
      }
    } else {
      add("folder", "CreateFolder", "folder", () => newDeskFolder());
      add("note", "SurfaceNote", "plus", () => openDeskEditor());
      if ((state.virtual?.others.length ?? 0) + 1 < MAX_DESKTOPS) {
        add("project", "SurfaceProject", "desktop", () => projects.edit("new-desktop"));
      }
      add("paste", "SurfacePaste", "clipboard", pasteSurface);
      items.push({ kind: "separator" });
      add("sort", "SurfaceSort", "apps", () => openSurfaceMenu(x, y, "sort"));
      add("view", "SurfaceView", "maximize", () => openSurfaceMenu(x, y, "view"));
      add("tile", "SplitArrange", "tile", tileSurface);
      add("desktop", "ShowDesktop", "desktop", () => dispatch({ type: state.concealed ? "reveal" : "conceal" }));
      add("focus", prefs.focusMode ? "ExitFocusMode" : "EnterFocusMode", "zap", () => setFocusMode(!prefs.focusMode), prefs.focusMode);
      items.push({ kind: "separator" });
      add("scenarios", "ScenariosTitle", "windows", () => document.querySelector<HTMLButtonElement>("[data-desk-workspaces]")?.click());
      add("personalize", "SurfaceAppearance", "settings", openSettings);
    }
    showMenu(items, x, y);
  }

  function showMenu(items: MenuEntry[], x: number, y: number): void {
    menu.replaceChildren();
    for (const item of items) {
      if (item.kind === "control") {
        menu.append(item.element);
        continue;
      }
      if (item.kind === "separator") {
        const line = document.createElement("hr");
        line.className = "desk-menu-sep";
        menu.append(line);
        continue;
      }
      if (item.kind === "label") {
        const label = document.createElement("p");
        label.className = "desk-menu-label";
        label.role = "presentation";
        label.textContent = item.label;
        menu.append(label);
        continue;
      }
      const button = document.createElement("button");
      button.type = "button";
      button.className = "desk-menu-item";
      if (item.surface) button.dataset.surfaceAction = item.surface;
      if (item.surface === "sort" || item.surface === "view") button.setAttribute("aria-haspopup", "menu");
      button.role = item.checked === undefined ? "menuitem" : item.toggle ? "menuitemcheckbox" : "menuitemradio";
      if (item.checked !== undefined) button.setAttribute("aria-checked", String(item.checked));
      const lead = document.createElement("span");
      lead.className = "desk-menu-icon";
      lead.setAttribute("aria-hidden", "true");
      if (item.icon) lead.innerHTML = glyph(item.icon);
      const name = document.createElement("span");
      name.textContent = item.label;
      button.append(lead, name);
      if (item.checked) {
        const mark = document.createElement("span");
        mark.className = "desk-menu-check";
        mark.setAttribute("aria-hidden", "true");
        mark.innerHTML = glyph("check", 14);
        button.append(mark);
      }
      button.addEventListener("click", () => {
        hideMenu();
        item.run();
      });
      menu.append(button);
    }
    menu.hidden = false;
    const width = menu.offsetWidth || 220;
    const height = menu.offsetHeight || 280;
    menu.style.left = `${Math.max(8, Math.min(x, window.innerWidth - width - 8))}px`;
    menu.style.top = `${Math.max(8, Math.min(y, window.innerHeight - height - 8))}px`;
    menu.querySelector<HTMLButtonElement>(".desk-menu-item")?.focus();
  }

  function hideMenu(): void {
    menu.hidden = true;
  }

  function applyWindowLayout(id: string, dock?: Dock): void {
    if (dock) dockWithSuggestion(id, dock);
    else dispatch({ type: "maximize", id });
  }

  function openLayoutMenu(id: string, x: number, y: number): void {
    const current = state.windows.find((record) => record.id === id);
    const desk = deskSize();
    const items: MenuEntry[] = WINDOW_LAYOUTS.map(({ dock, key }) => ({
      kind: "item",
      label: text(key),
      checked: dock ? current?.dock === dock : current?.mode === "maximized",
      run: () => applyWindowLayout(id, dock),
    }));
    const schemes = schemesFor(desk);
    if (schemes.length) {
      items.push({ kind: "separator" }, { kind: "label", label: text("SplitArrange") });
      for (const scheme of schemes) {
        items.push({ kind: "item", label: fill(scheme.key, { count: scheme.cells.length }), run: () => arrange(id, scheme) });
      }
    }
    const visible = state.windows.filter((item) => item.mode === "normal" && (!item.groupId || item.tabActive));
    if (visible.length > 1) {
      items.push({ kind: "item", icon: "plus", label: text("SplitSave"), run: () => {
        const cells = visible.map((item) => item.bounds).sort((a, b) => a.y - b.y || a.x - b.x);
        writeKey(SCHEMES_KEY, saveScheme(readKey(SCHEMES_KEY), desk, cells));
        showToast(text("SplitStored"));
      } });
    }
    if (schemes.some((scheme) => scheme.key === "SplitSaved")) {
      items.push({ kind: "item", label: text("SplitClear"), run: () => {
        const others = readSchemes(readKey(SCHEMES_KEY)).filter((item) => !sameSize(item, desk));
        writeKey(SCHEMES_KEY, JSON.stringify(others));
      } });
    }
    showMenu(items, x, y);
    const buttons = menu.querySelectorAll<HTMLButtonElement>(".desk-menu-item");
    schemes.forEach((scheme, index) => {
      const button = buttons[WINDOW_LAYOUTS.length + index]!;
      button.dataset.scheme = scheme.key;
      button.querySelector(".desk-menu-icon")!.append(schemePreview(scheme, desk));
    });
    menu.style.left = `${Math.max(8, Math.min(x, window.innerWidth - menu.offsetWidth - 8))}px`;
  }

  /** Window menu (the ⋮ button and a right click on the title): navigation, grouping and layout. */
  function openWindowMenu(id: string, x: number, y: number): void {
    const record = state.windows.find((item) => item.id === id);
    if (!record) return;
    const frame = windowNodes.get(windowNodes.get(id)!.dataset.activeId!)!;
    const items: MenuEntry[] = [
      {
        kind: "item", label: text("PlacementOnTop"), checked: !!record.alwaysOnTop, toggle: true, icon: "windows",
        run: () => dispatch({ type: "window-style", id, style: { alwaysOnTop: !record.alwaysOnTop } }),
      },
      {
        kind: "control",
        element: windowOpacityControl(text("PlacementOpacity"), frame, record.opacity ?? 100,
          (opacity) => dispatch({ type: "window-style", id, style: { opacity } })),
      },
    ];
    if (state.windows.some((item) => (item.groupId ?? item.id) !== (record.groupId ?? id) && item.mode !== "minimized")) {
      items.push({
        kind: "item", label: text("PlacementMinimizeOthers"), icon: "minimize",
        run: () => dispatch({ type: "minimize-others", id }),
      });
    }
    items.push({ kind: "separator" });
    if (record.kind === "tool") {
      if (!frame.querySelector<HTMLElement>("[data-fav]")!.offsetWidth) {
        const favorite = window.MDT?.favorites.isFavorite(record.slug);
        items.push({
          kind: "item", label: text(favorite ? "Unfavorite" : "Favorite"), icon: "star",
          run: () => { window.MDT?.favorites.toggle(record.slug); render(); },
        });
      }
      items.push(
        { kind: "item", label: text("WinEdit"), icon: "settings", run: () => editWindow(id) },
        {
          kind: "item", label: text(record.tabPinned ? "WinUnpin" : "WinPin"), icon: "lock",
          run: () => updateWindowMeta(id, { ...record, tabPinned: !record.tabPinned }),
        },
        { kind: "separator" },
        {
          kind: "item",
          label: text("OpenFull"),
          icon: "external",
          run: () => {
            const tool = tools.get(record.slug);
            if (tool) location.assign(tool.href);
          },
        },
        { kind: "item", label: text("OpenAnother"), icon: "windows", run: () => openTool(record.slug, true) },
        { kind: "item", label: text("PopoutWindow"), icon: "external", run: () => void popoutWindow(record.id, false) },
      );
      if ("getScreenDetails" in window) {
        items.push({ kind: "item", label: text("OfflineMonitor"), icon: "desktop", run: () => void chooseMonitor(record.id, x, y) });
      }
      if ("documentPictureInPicture" in window) {
        items.push({ kind: "item", label: text("PopoutPip"), icon: "external", run: () => void popoutWindow(record.id, true) });
      }
      if (resultTargets(record.slug).some((slug) => TARGETS[slug]) || outgoing(links, record.id).length > 0 || incoming(links, record.id)) {
        items.push({ kind: "item", label: text("LinkResult"), icon: "link", run: () => openLinkMenu(record.id, x, y) });
      }
      if (state.virtual?.others.length) {
        for (const [index, desk] of orderedDesktops(state).entries()) {
          if (index === state.virtual.index) continue;
          items.push({
            kind: "item", icon: "desktop", label: fill("MoveDesktop", { name: desk.name || text("Title") }),
            run: () => dispatch({ type: "move-to-desktop", index, id }),
          });
        }
      }
      const seenGroups = new Set<string>();
      for (const other of [...state.windows].sort((a, b) => b.z - a.z)) {
        if (other.groupId && !other.tabActive) continue;
        const key = other.groupId ?? other.id;
        if (other.kind !== "tool" || key === (record.groupId ?? record.id) || seenGroups.has(key)) continue;
        seenGroups.add(key);
        items.push({
          kind: "item",
          label: fill("GroupWith", { name: windowTitle(other, toolInfo(other.slug).label) }),
          icon: "plus",
          run: () => dispatch({ type: "group", id: record.id, targetId: other.id }),
        });
        if (record.groupId) items.push({
          kind: "item",
          label: fill("WinMoveTab", { name: windowTitle(other, toolInfo(other.slug).label) }),
          run: () => transferTab(id, other.id, true),
        });
      }
      if (record.groupId) {
        items.push({
          kind: "item",
          label: text("UngroupTab"),
          run: () => dispatch({
            type: "ungroup",
            id: record.id,
            bounds: clampBounds({ ...record.bounds, x: record.bounds.x + 28, y: record.bounds.y + 28 }, deskSize()),
          }),
        });
      }
    }
    items.push(
      { kind: "item", label: text("LayoutPicker"), icon: "tile", run: () => openLayoutMenu(record.id, x, y) },
      { kind: "item", label: text("TileWith"), icon: "tile", run: () => openTile(record.id) },
    );
    if (record.kind === "tool") items.push({ kind: "item", label: text("Help"), icon: "help", run: () => showHelp(record) });
    if (record.groupId) {
      const ids = state.windows.filter((item) => item.groupId === record.groupId).map((item) => item.id);
      items.push({ kind: "item", label: text("CloseGroup"), icon: "close", run: () => void closeWindows(ids) });
    }
    showMenu(items, x, y);
  }

  /** Category-coloured tile with a glyph (folders) or a monogram (tools). One look for desk, launcher, taskbar and frames. */
  function makeTile(info: TileInfo, className: string): HTMLSpanElement {
    const tile = document.createElement("span");
    tile.className = `desk-tile ${className}`;
    tile.style.setProperty("--mdt-cat", `var(--mdt-cat-${info.category})`);
    tile.style.setProperty("--desk-tile", `var(--desk-tile-${info.category})`);
    tile.setAttribute("aria-hidden", "true");
    if (info.icon) tile.innerHTML = svgWrap(info.icon, 22);
    else {
      const mark = document.createElement("span");
      mark.className = "desk-tile-mark";
      mark.dataset.len = String(Math.min(4, [...info.mark].length));
      mark.textContent = info.mark;
      tile.append(mark);
    }
    return tile;
  }

  function showHelp({ slug, id }: DeskWindow): void {
    const tool = tools.get(slug);
    const title = helpDialog.querySelector("[data-help-title]");
    const body = helpDialog.querySelector("[data-help-body]");
    if (title) title.textContent = tool?.title || slug;
    if (body) body.textContent = tool?.description || "";
    const details = must<HTMLElement>("[data-help-context]");
    details.replaceChildren();
    const doc = frameFor(id)?.contentDocument;
    const limits = doc?.querySelector(".browser-limits");
    const shortcuts = doc?.querySelector("[data-workspace] dialog dl");
    if (limits) details.append(limits.cloneNode(true));
    if (shortcuts) details.append(shortcuts.cloneNode(true));
    showDeskDialog(helpDialog);
  }

  function applyAppearance(): void {
    const scaleChanged = appearance.apply(prefs);
    // A parked project keeps its own colours until it is activated again.
    for (const record of state.windows) {
      const doc = frameFor(record.id)?.contentDocument;
      if (doc && attachedDocs.has(doc)) appearance.attach(doc);
    }
    for (const popout of popouts.values()) appearance.attachPopout(popout);
    if (ready && scaleChanged) {
      state = desktopReducer(state, { type: "clamp", desk: deskSize() });
    }
  }

  function toggleTheme(): void {
    const mode = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    prefs = { ...prefs, projectTheme: { ...prefs.projectTheme, mode } };
    applyAppearance();
    scheduleSave();
  }

  function shortcutInfo(id: string): { label: string; mark: string; category: string; icon?: string } {
    if (id.startsWith("cat:")) return folderInfo(id.slice(4));
    if (id.startsWith("folder:")) {
      const folder = prefs.folders.find((item) => item.id === id.slice(7));
      return { label: folder?.name || text("Folder"), mark: folder?.name.slice(0, 1).toUpperCase() || "F", category: "encoding", icon: payload.icons.folder };
    }
    return toolInfo(id.slice(5));
  }

  function toolInfo(slug: string): TileInfo {
    const tool = tools.get(slug);
    return {
      label: tool?.title || slug,
      mark: tool?.monogram || slug.slice(0, 2).toUpperCase(),
      category: tool?.category || "encoding",
      icon: tool?.icon,
    };
  }

  function folderInfo(category: string): { label: string; mark: string; category: string; icon?: string } {
    const info = categories.get(category);
    return { label: info?.label || category, mark: info?.label.slice(0, 1) || "•", category, icon: info?.icon };
  }

  function windowTitle(record: DeskWindow, label: string): string {
    if (record.customTitle) return record.customTitle;
    if (record.kind !== "tool") return label;
    const duplicate = state.windows.some((item) => item.id !== record.id && item.kind === "tool" && item.slug === record.slug);
    return duplicate ? `${label} (${record.instance})` : label;
  }

  function shortcutIsOpen(id: string): boolean {
    if (id.startsWith("cat:")) return state.windows.some((record) => record.kind === "tool" && tools.get(record.slug)?.category === id.slice(4));
    if (id.startsWith("folder:")) {
      const folder = prefs.folders.find((item) => item.id === id.slice(7));
      return folder?.items.some((item) => shortcutIsOpen(item)) ?? false;
    }
    if (id.startsWith("tool:")) return state.windows.some((record) => record.kind === "tool" && record.slug === id.slice(5));
    return false;
  }

  function iconCell(): { w: number; h: number } {
    const size = cellSize(prefs.iconSize, prefs.density);
    const scale = prefs.appearance.scale / 100;
    return { w: Math.round(size.w * scale), h: Math.round(size.h * scale) };
  }

  function currentLayout(shortcuts = prefs.shortcuts, positions = prefs.positions) {
    const size = iconCell();
    const desk = deskSize();
    const files = deskFiles.grid;
    const count = shortcuts.length + files.ids.length;
    const width = iconAreaWidth(desk.width);
    const columns = Math.max(
      stripColumns(count, width, desk.height, size, positions, shortcuts),
      files.ids.length ? stripColumns(count, width, desk.height, size, files.positions, files.ids) : 1,
    );
    const rows = Math.max(1, Math.floor((desk.height || size.h) / size.h), Math.ceil(count / columns));
    return arrangeShortcuts(shortcuts, positions, columns, rows, positions);
  }

  function cellAt(clientX: number, clientY: number): ShortcutCell | null {
    const box = iconHost.getBoundingClientRect();
    const size = iconCell();
    const column = Math.floor((clientX - box.left) / size.w);
    const row = Math.floor((clientY - box.top + iconHost.scrollTop) / size.h);
    if (column < 0 || row < 0) return null;
    return { column, row };
  }


  function iconStripWidth(): number {
    return iconHost.getBoundingClientRect().width;
  }

  function iconAreaWidth(stageWidth: number): number {
    return Math.max(0, stageWidth - 24 * prefs.appearance.scale / 100);
  }

  function deskSize(): DeskSize {
    return { width: stage.clientWidth, height: stage.clientHeight };
  }

  function fill(key: string, params: Record<string, string | number>): string {
    return Object.entries(params).reduce((line, [name, value]) => line.replaceAll(`{${name}}`, String(value)), text(key));
  }

  function toggleWidget(id: WidgetId): void {
    const visible = prefs.widgets.includes(id);
    prefs = { ...prefs, widgets: visible ? prefs.widgets.filter((item) => item !== id) : [...prefs.widgets, id] };
    scheduleSave();
    render();
  }

  function renderWidgets(): void {
    sidebar.setFocusMode(prefs.focusMode);
    if (widgetHost.hidden) return;
    sidebar.widgets.replaceChildren(...prefs.widgets.map(renderWidget));
  }

  function renderWidget(id: WidgetId): HTMLElement {
    const collapsed = prefs.widgetsCollapsed.includes(id);
    const items = id === "clipboard" ? [] : widgetItems(id);
    const meta = WIDGET_META[id];
    const section = document.createElement("section");
    section.className = "desk-widget";
    section.classList.toggle("is-collapsed", collapsed);
    section.dataset.widget = id;
    section.setAttribute("aria-label", text(meta.label));

    const head = document.createElement("div");
    head.className = "desk-widget-head";
    const badge = document.createElement("span");
    badge.className = "desk-widget-icon";
    badge.innerHTML = glyph(meta.icon, 14);
    const title = document.createElement("h2");
    title.textContent = text(meta.label);
    const peek = document.createElement("span");
    peek.className = "desk-widget-peek";
    peek.textContent = String(id === "clipboard" ? clips.length : items.length);
    peek.hidden = !collapsed;
    const fold = document.createElement("button");
    fold.type = "button";
    fold.className = "desk-win-btn";
    fold.dataset.labelKey = collapsed ? "ExpandWidget" : "CollapseWidget";
    fold.innerHTML = glyph("chevron", 14);
    fold.classList.add("desk-widget-fold");
    fold.setAttribute("aria-expanded", String(!collapsed));
    fold.addEventListener("click", () => {
      const next = collapsed
        ? prefs.widgetsCollapsed.filter((item) => item !== id)
        : [...prefs.widgetsCollapsed, id];
      prefs = { ...prefs, widgetsCollapsed: next };
      scheduleSave();
      render();
    });
    const more = document.createElement("button");
    more.type = "button";
    more.className = "desk-win-btn";
    more.dataset.labelKey = "WidgetActions";
    more.innerHTML = glyph("more");
    more.addEventListener("click", (event) => {
      event.stopPropagation();
      const box = more.getBoundingClientRect();
      showMenu(
        [
          { kind: "item", label: text(collapsed ? "ExpandWidget" : "CollapseWidget"), run: () => fold.click() },
          { kind: "item", label: text("MoveWidgetUp"), run: () => reorderWidget(id, -1) },
          { kind: "item", label: text("MoveWidgetDown"), run: () => reorderWidget(id, 1) },
          ...(id === "clipboard" && clips.length > 0
            ? [{ kind: "item" as const, label: text("ClearClipboard"), run: clearClips }]
            : []),
          { kind: "item", label: text("HideWidget"), run: () => toggleWidget(id) },
        ],
        box.left,
        box.bottom,
      );
    });
    head.append(badge, title, peek, fold, more);
    head.addEventListener("pointerdown", (event) => startWidgetDrag(event, id, head));

    const list = document.createElement("ul");
    list.className = "desk-widget-body";
    if (id === "clipboard") fillClipList(list);
    else if (items.length === 0) {
      const empty = document.createElement("li");
      empty.className = "desk-widget-empty";
      empty.textContent = text(meta.empty);
      list.append(empty);
    }
    for (const item of items) {
      const row = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.className = "desk-widget-item";
      button.style.setProperty("--mdt-cat", `var(--mdt-cat-${toolInfo(item.slug).category})`);
      const mark = makeTile(toolInfo(item.slug), "desk-task-tile");
      const name = document.createElement("span");
      name.className = "desk-widget-name";
      name.textContent = item.title;
      button.append(mark, name);
      button.addEventListener("click", () => {
        sidebar.dismiss();
        openTool(item.slug, false);
      });
      row.append(button);
      list.append(row);
    }
    section.append(head, list);
    for (const button of section.querySelectorAll<HTMLButtonElement>(".desk-win-btn")) {
      const key = button.dataset.labelKey;
      if (!key) continue;
      button.setAttribute("aria-label", text(key));
      button.title = text(key);
    }
    return section;
  }

  function widgetItems(id: WidgetId): { slug: string; title: string }[] {
    const source = id === "favorites"
      ? (window.MDT?.favorites.list() ?? [])
      : (window.MDT?.recent.list() ?? []).map((entry) => entry.slug);
    const seen = new Set<string>();
    const items: { slug: string; title: string }[] = [];
    for (const slug of source) {
      if (seen.has(slug) || !tools.has(slug)) continue;
      seen.add(slug);
      items.push({ slug, title: toolInfo(slug).label });
    }
    return items;
  }

  function reorderWidget(id: WidgetId, delta: -1 | 1): void {
    const next = shiftWidget(prefs.widgets, id, delta);
    if (next.join() === prefs.widgets.join()) return;
    prefs = { ...prefs, widgets: next };
    scheduleSave();
    render();
  }

  function startWidgetDrag(event: PointerEvent, id: WidgetId, head: HTMLElement): void {
    if (event.button !== 0 || (event.target as HTMLElement).closest("button")) return;
    const startY = event.clientY;
    let dragging = false;
    let drop: { id: WidgetId; after: boolean } | null = null;
    head.setPointerCapture?.(event.pointerId);
    const onMove = (ev: PointerEvent) => {
      if (!dragging && Math.abs(ev.clientY - startY) < 4) return;
      dragging = true;
      drop = widgetDrop(ev.clientY, id);
      widgetHost.querySelectorAll(".is-drop-before, .is-drop-after").forEach((node) => {
        node.classList.remove("is-drop-before", "is-drop-after");
      });
      if (!drop) return;
      widgetHost.querySelector(`[data-widget="${drop.id}"]`)?.classList.add(drop.after ? "is-drop-after" : "is-drop-before");
    };
    const onUp = () => {
      head.removeEventListener("pointermove", onMove);
      head.removeEventListener("pointerup", onUp);
      widgetHost.querySelectorAll(".is-drop-before, .is-drop-after").forEach((node) => {
        node.classList.remove("is-drop-before", "is-drop-after");
      });
      if (!dragging || !drop) return;
      const next = moveWidget(prefs.widgets, id, drop.id, drop.after);
      if (next.join() === prefs.widgets.join()) return;
      prefs = { ...prefs, widgets: next };
      scheduleSave();
      render();
    };
    head.addEventListener("pointermove", onMove);
    head.addEventListener("pointerup", onUp);
  }

  function widgetDrop(clientY: number, dragging: WidgetId): { id: WidgetId; after: boolean } | null {
    for (const node of widgetHost.querySelectorAll<HTMLElement>("[data-widget]")) {
      const widgetId = node.dataset.widget;
      if (!isWidgetId(widgetId)) continue;
      if (widgetId === dragging) continue;
      const box = node.getBoundingClientRect();
      if (clientY < box.top || clientY > box.bottom) continue;
      return { id: widgetId, after: clientY > box.top + box.height / 2 };
    }
    return null;
  }

  function openFolderCreator(sourceId: string, targetId: string | null = null): void {
    if (!sourceId.startsWith("tool:")) return;
    folderSourceId = sourceId;
    folderTargetId = targetId?.startsWith("tool:") ? targetId : null;
    const input = folderDialog.querySelector<HTMLInputElement>("[data-folder-name]");
    const sourceName = shortcutInfo(sourceId).label;
    const targetName = folderTargetId ? shortcutInfo(folderTargetId).label : "";
    if (input) input.value = folderTargetId ? `${sourceName} + ${targetName}`.slice(0, 80) : "";
    const host = folderDialog.querySelector<HTMLElement>("[data-folder-choice]");
    if (host) {
      host.replaceChildren();
      for (const tool of payload.tools) {
        const id = toolShortcut(tool.slug);
        if (id === sourceId) continue;
        const button = document.createElement("button");
        button.type = "button";
        button.className = "desk-folder-choice-item";
        button.dataset.folderTarget = id;
        button.setAttribute("aria-pressed", String(id === folderTargetId));
        button.append(makeTile(toolInfo(tool.slug), "desk-task-tile"), document.createTextNode(tool.title));
        button.addEventListener("click", () => {
          folderTargetId = id;
          host.querySelectorAll<HTMLButtonElement>("[data-folder-target]").forEach((item) => {
            item.setAttribute("aria-pressed", String(item === button));
          });
          updateFolderSave();
        });
        host.append(button);
      }
    }
    updateFolderSave();
    showDeskDialog(folderDialog);
    input?.focus();
  }

  function updateFolderSave(): void {
    const name = folderDialog.querySelector<HTMLInputElement>("[data-folder-name]")?.value.trim() ?? "";
    const save = folderDialog.querySelector<HTMLButtonElement>("[data-folder-save]");
    if (save) save.disabled = !folderSourceId || !folderTargetId || !isWorkspaceName(name);
  }

  function wireFolders(): void {
    folderDialog.querySelector<HTMLInputElement>("[data-folder-name]")?.addEventListener("input", updateFolderSave);
    folderDialog.querySelector("[data-folder-save]")?.addEventListener("click", () => {
      const name = folderDialog.querySelector<HTMLInputElement>("[data-folder-name]")?.value.trim() ?? "";
      if (!folderSourceId || !folderTargetId || !isWorkspaceName(name)) return;
      const id = crypto.randomUUID();
      const shortcutId = `folder:${id}`;
      const first = prefs.shortcuts.indexOf(folderSourceId);
      const second = prefs.shortcuts.indexOf(folderTargetId);
      const insertAt = Math.max(0, first < 0 ? second : second < 0 ? first : Math.min(first, second));
      const shortcuts = prefs.shortcuts.filter((item) => item !== folderSourceId && item !== folderTargetId);
      shortcuts.splice(Math.min(insertAt, shortcuts.length), 0, shortcutId);
      const positions = { ...prefs.positions };
      positions[shortcutId] = positions[folderSourceId] ?? positions[folderTargetId] ?? { column: 0, row: 0 };
      delete positions[folderSourceId];
      delete positions[folderTargetId];
      commitShortcutLayout({
        shortcuts,
        positions,
        folders: [...prefs.folders, { id, name, items: [folderSourceId, folderTargetId] }],
      });
      folderSourceId = null;
      folderTargetId = null;
      folderDialog.close();
    });
    folderDialog.addEventListener("close", () => {
      folderSourceId = null;
      folderTargetId = null;
    });
  }

  /** A ready-made scenario as a layout; tools missing from this build are skipped. */
  function scenarioWorkspace(scenario: BuiltinWorkspace): SavedWorkspace {
    return {
      id: `builtin-${scenario.id}`,
      name: text(scenario.nameKey),
      windows: scenarioWindows(scenario.slugs.filter((slug) => tools.has(slug))),
    };
  }

  /** Tool chips of a scenario: category tile and localized title. */
  function scenarioChips(scenario: BuiltinWorkspace, className: string): HTMLElement {
    const list = document.createElement("ul");
    list.className = className;
    for (const slug of scenario.slugs) {
      if (!tools.has(slug)) continue;
      const item = document.createElement("li");
      item.append(makeTile(toolInfo(slug), "desk-task-tile"), document.createTextNode(toolInfo(slug).label));
      list.append(item);
    }
    return list;
  }

  /** Starter card on an empty desk: one click opens a scenario; closing it is remembered. */
  function wireStarters(): void {
    const host = document.querySelector<HTMLElement>("[data-starters-list]");
    if (!host) return;
    for (const scenario of BUILTIN_WORKSPACES) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "desk-starter";
      button.dataset.scenario = scenario.id;
      const name = document.createElement("strong");
      name.textContent = text(scenario.nameKey);
      const tiles = document.createElement("span");
      tiles.className = "desk-starter-tiles";
      for (const slug of scenario.slugs) if (tools.has(slug)) tiles.append(makeTile(toolInfo(slug), "desk-task-tile"));
      const hint = document.createElement("span");
      hint.className = "desk-muted";
      hint.textContent = text(scenario.hintKey);
      button.append(tiles, name, hint);
      button.title = scenario.slugs.filter((slug) => tools.has(slug)).map((slug) => toolInfo(slug).label).join(", ");
      button.addEventListener("click", () => void activateSavedWorkspace(scenarioWorkspace(scenario), false, "builtin"));
      host.append(button);
    }
    document.querySelector("[data-starters-dismiss]")?.addEventListener("click", () => {
      prefs = { ...prefs, startersDismissed: true };
      scheduleSave();
      renderWindowLayer();
    });
  }

  function workspaceAction(layout: Omit<SavedWorkspace, "id">, replace: boolean) {
    const nonce = crypto.randomUUID();
    const size = deskSize();
    return {
      type: "apply-workspace" as const,
      replace,
      activeIndex: layout.activeIndex,
      windows: layout.windows.map((item) => ({
        ...item,
        id: `tool-${item.slug}-ws-${crypto.randomUUID()}`,
        instance: item.instance ?? 1,
        groupId: item.groupId ? `workspace-${item.groupId}-${nonce}` : undefined,
        bounds: item.dock ? dockBounds(size, item.dock) : denormalizeBounds(item.bounds, size),
        previousBounds: item.previousBounds && denormalizeBounds(item.previousBounds, size),
      })),
    };
  }

  function installLayout(layout: Omit<SavedWorkspace, "id">, replace: boolean): void {
    dispatch(workspaceAction(layout, replace));
    if (!layout.links?.length) return;
    // The reducer places all matched and new copies last, in the exported order.
    const ids = state.windows.slice(-layout.windows.length).map((record) => record.id);
    const merged = [...captureSessionLinks()];
    for (const link of restoreLinks(layout.links, ids)) {
      if (linkProblem(merged, link.sourceId, link.targetId)) continue;
      if (!replace && dirtyIds([link.targetId]).length) link.paused = true;
      merged.push(link);
    }
    restoreSessionLinks(merged);
  }

  function duplicateProjectLayout(name: string): void {
    const layout = snapshotLayout(state, deskSize(), name, captureSessionLinks());
    const previous = state;
    dispatch({ type: "new-desktop", name });
    if (state !== previous) installLayout(layout, true);
  }

  async function activateSavedWorkspace(workspace: SavedWorkspace, replace: boolean, source: "builtin" | "saved" = "saved"): Promise<void> {
    if (replace && dirtyIds(state.windows.map((record) => record.id)).length > 0) {
      const confirmed = await askDiscard(true, {
        title: text("ReplaceTitle"),
        body: text("ReplaceBody"),
        confirm: text("ReplaceConfirm"),
      });
      if (!confirmed) return;
    }
    const before = new Set(state.windows.map((record) => record.id));
    installLayout(workspace, replace);
    for (const record of state.windows) {
      if (!before.has(record.id) && record.kind === "tool") window.MDT?.recent.record(record.slug);
    }
    trackDeskEvent({ event: "desk_workspace", detail: source });
    const dialog = document.querySelector<HTMLDialogElement>("[data-workspaces-dialog]");
    if (dialog?.open) dialog.close();
  }

  function wireDesktopPicker() {
    const controller = createProjects({
      state: () => state, prefs: () => prefs, slugs, categories: categoryIds, text, glyph, dispatch,
      picker: desktopPicker, stage, showDialog: showDeskDialog, duplicate: duplicateProjectLayout, save: scheduleSave,
    });
    desktopPicker.addEventListener("click", () => {
      const desktops = orderedDesktops(state);
      const current = state.virtual?.index ?? 0;
      const items: MenuEntry[] = [{ kind: "label", label: text("Desktops") }];
      for (const [index, desk] of desktops.entries()) {
        items.push({
          kind: "item", checked: index === current, icon: controller.icon(index),
          label: `${desk.name || text("Title")} · ${controller.frameCount(desk.windows)}`,
          run: () => {
            dispatch({ type: "switch-desktop", index });
            desktopPicker.focus();
          },
        });
      }
      items.push({ kind: "separator" });
      if (desktops.length < MAX_DESKTOPS) {
        items.push({ kind: "item", icon: "plus", label: text("NewDesktop"), run: () => controller.edit("new-desktop") });
        items.push({ kind: "item", icon: "copy", label: text("ProjectDuplicate"), run: () => controller.edit("duplicate") });
      }
      items.push({ kind: "item", label: text("RenameDesktop"), run: () => controller.edit("rename-desktop") });
      if (desktops.length > 1) {
        const destination = desktops[current > 0 ? current - 1 : 1]!;
        items.push({
          kind: "item", icon: "close", label: text("RemoveDesktop"),
          run: async () => {
            const confirmed = await askDiscard(false, {
              title: text("RemoveDesktop"),
              body: fill("RemoveDesktopHint", { name: destination.name || text("Title") }),
              confirm: text("RemoveDesktop"),
            });
            if (confirmed) dispatch({ type: "remove-desktop" });
            desktopPicker.focus();
          },
        });
      }
      const box = desktopPicker.getBoundingClientRect();
      showMenu(items, box.left, box.bottom + 4);
    });
    return controller;
  }

  function wireWorkspaces(): void {
    const dialog = must<HTMLDialogElement>("[data-workspaces-dialog]");
    const renameDialog = must<HTMLDialogElement>("[data-workspace-rename]");
    const deleteDialog = must<HTMLDialogElement>("[data-workspace-delete]");
    const nameInput = must<HTMLInputElement>("[data-workspace-name]");
    const renameInput = must<HTMLInputElement>("[data-workspace-rename-name]");
    let renameId: string | null = null;
    let deleteId: string | null = null;
    const importFile = must<HTMLInputElement>("[data-workspace-import]");
    const status = must<HTMLElement>("[data-workspace-status]");
    const exportCurrent = must<HTMLButtonElement>("[data-workspace-export]");
    const drafts = createDraftPanel({
      text,
      title: (slug) => toolInfo(slug).label,
      active: () => state.activeId && !incoming(links, state.activeId) ? frameFor(state.activeId) ?? undefined : undefined,
      open(slug) {
        dialog.close();
        const id = openTool(slug, true);
        return id ? frameFor(id) ?? undefined : undefined;
      },
      failed: () => showToast(text("SessionDraftError")),
    });
    status.after(drafts);
    dialog.addEventListener("close", () => { drafts.open = false; });
    function exportLayout(workspace: Omit<SavedWorkspace, "id">): void {
      downloadText(serializeWorkspace(workspace), "mydevtools.workspace.json", "application/json");
    }
    exportCurrent.addEventListener("click", () => {
      const name = nameInput.value.trim() || state.virtual?.name || text("Title");
      exportLayout(snapshotLayout(state, deskSize(), name, captureSessionLinks()));
    });
    const exportAll = workspaceButton("SessionExportAll", () => {
      const raw = serializeSession(state, deskSize(), captureSessionLinks(), text("Title"), (index) => projects.exportProfile(prefs, index));
      if (raw) downloadText(raw, "mydevtools.projects.json", "application/json");
      else status.textContent = text("SessionTooLarge");
    }, false);
    exportAll.dataset.sessionExport = "";
    exportCurrent.after(exportAll);
    async function importProjects(raw: string): Promise<void> {
      const session = parseSession(raw, slugs, categoryIds);
      if (!session) {
        status.textContent = text("ImportInvalid");
        return;
      }
      const current = orderedDesktops(state);
      const reuseEmpty = !state.virtual && !state.windows.length && !prefs.hasImage;
      const first = reuseEmpty ? 0 : current.length;
      if (first + session.projects.length > MAX_DESKTOPS) {
        status.textContent = text("SessionNoRoom");
        return;
      }
      const confirmed = await askDiscard(false, {
        title: text("SessionImport"),
        body: fill("SessionImportConfirm", { count: session.projects.length }),
        confirm: text("SessionImport"),
      });
      if (!confirmed) return;
      const taken = new Set(reuseEmpty ? [] : current.map((desk) => desk.name || text("Title")));
      const ids: string[] = [];
      // Initialize profiles first. Hydrating once avoids loading every inactive project's iframes.
      const imported = session.projects.map((project, index) => {
        const name = importedProjectName(project.name, taken);
        taken.add(name);
        dispatch({ type: reuseEmpty && index === 0 ? "rename-desktop" : "new-desktop", name });
        prefs = projects.importProfile(project.profile, prefs);
        const desk = desktopReducer(emptyDesk, workspaceAction(project, true));
        for (const record of desk.windows) ids.push(record.id);
        return { name, ...desk };
      });
      const active = imported.splice(session.active, 1)[0]!;
      const others = reuseEmpty ? imported : [...current, ...imported];
      dispatch({ type: "hydrate", state: {
        windows: active.windows, activeId: active.activeId, concealed: false,
        virtual: { name: active.name, index: first + session.active, others },
      } });
      restoreSessionLinks([...captureSessionLinks(), ...restoreLinks(session.links, ids)]);
      refreshProjectWallpaper();
      scheduleSave();
      dialog.close();
    }
    importFile.addEventListener("change", async () => {
      const file = importFile.files?.[0];
      if (!file) return;
      importFile.value = "";
      const raw = file.size <= SESSION_FILE_LIMIT ? await file.text().catch(() => "") : "";
      if (!dialog.open) return;
      const workspace = file.size <= WORKSPACE_FILE_LIMIT ? parseWorkspace(raw, slugs) : null;
      if (!workspace) {
        await importProjects(raw);
        return;
      }
      if (workspaceListFull(prefs.workspaces.length)) {
        status.textContent = text("WorkspaceLimit");
        return;
      }
      prefs = { ...prefs, workspaces: [...prefs.workspaces, workspace] };
      scheduleSave();
      renderWorkspaceList();
      status.textContent = fill("ImportedWorkspace", { name: workspace.name });
    });

    nameInput.addEventListener("input", () => updateWorkspaceSave());
    nameInput.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      must<HTMLButtonElement>("[data-workspace-save]").click();
    });
    must<HTMLButtonElement>("[data-workspace-save]").addEventListener("click", () => {
      const name = nameInput.value.trim();
      if (!isWorkspaceName(name) || workspaceListFull(prefs.workspaces.length)) return;
      const snapshot = snapshotLayout(state, deskSize(), name, captureSessionLinks());
      if (!snapshot.windows.length || snapshot.windows.length > MAX_WORKSPACE_WINDOWS) return;
      prefs = {
        ...prefs,
        workspaces: [...prefs.workspaces, { id: crypto.randomUUID(), ...snapshot }],
      };
      nameInput.value = "";
      scheduleSave();
      renderWorkspaceList();
    });
    must<HTMLButtonElement>("[data-workspace-rename-save]").addEventListener("click", () => {
      const name = renameInput.value.trim();
      if (!renameId || !isWorkspaceName(name)) return;
      prefs = {
        ...prefs,
        workspaces: prefs.workspaces.map((workspace) => (workspace.id === renameId ? { ...workspace, name } : workspace)),
      };
      renameId = null;
      scheduleSave();
      renameDialog.close();
      renderWorkspaceList();
    });
    must<HTMLButtonElement>("[data-workspace-delete-confirm]").addEventListener("click", () => {
      if (!deleteId) return;
      prefs = { ...prefs, workspaces: prefs.workspaces.filter((workspace) => workspace.id !== deleteId) };
      deleteId = null;
      scheduleSave();
      deleteDialog.close();
      renderWorkspaceList();
    });

    function openWorkspaces(): void {
      nameInput.value = "";
      status.textContent = "";
      renderWorkspaceList();
      showDeskDialog(dialog);
      nameInput.focus();
    }

    function renderWorkspaceList(): void {
      const list = must<HTMLElement>("[data-workspace-list]");
      const empty = must<HTMLElement>("[data-workspace-empty]");
      list.replaceChildren();
      empty.hidden = prefs.workspaces.length > 0;
      for (const workspace of prefs.workspaces) list.append(workspaceCard(workspace));
      const scenarios = must<HTMLElement>("[data-scenario-list]");
      scenarios.replaceChildren(...BUILTIN_WORKSPACES.map(scenarioCard));
      updateWorkspaceSave();
    }

    function scenarioCard(scenario: BuiltinWorkspace): HTMLElement {
      const card = document.createElement("article");
      card.className = "desk-workspace-card";
      card.dataset.scenario = scenario.id;
      const heading = document.createElement("h3");
      heading.textContent = text(scenario.nameKey);
      const hint = document.createElement("p");
      hint.className = "desk-muted";
      hint.textContent = text(scenario.hintKey);
      const actions = document.createElement("div");
      actions.className = "desk-workspace-actions";
      actions.append(
        workspaceButton("AddToOpen", () => void activateSavedWorkspace(scenarioWorkspace(scenario), false, "builtin"), true),
        workspaceButton("ReplaceDesk", () => void activateSavedWorkspace(scenarioWorkspace(scenario), true, "builtin"), false),
      );
      card.append(heading, hint, scenarioChips(scenario, "desk-scenario-tools"), actions);
      return card;
    }

    function updateWorkspaceSave(): void {
      const nothing = must<HTMLElement>("[data-workspace-nothing]");
      const limit = must<HTMLElement>("[data-workspace-limit]");
      const save = must<HTMLButtonElement>("[data-workspace-save]");
      const count = state.windows.length;
      const oversized = count > MAX_WORKSPACE_WINDOWS;
      nothing.hidden = count > 0;
      limit.hidden = !oversized && !workspaceListFull(prefs.workspaces.length);
      limit.textContent = text(oversized ? "SessionWindowLimit" : "WorkspaceLimit");
      const name = nameInput.value.trim();
      save.disabled = !isWorkspaceName(name) || !count || oversized || workspaceListFull(prefs.workspaces.length);
      exportCurrent.disabled = !count || oversized || (!!name && !isWorkspaceName(name));
    }

    function workspaceCard(workspace: SavedWorkspace): HTMLElement {
      const card = document.createElement("article");
      card.className = "desk-workspace-card";
      const heading = document.createElement("h3");
      heading.textContent = workspace.name;
      const count = document.createElement("p");
      count.className = "desk-muted";
      count.textContent = fill("WindowCount", { count: workspace.windows.length });
      const actions = document.createElement("div");
      actions.className = "desk-workspace-actions";
      actions.append(
        workspaceButton("AddToOpen", () => void activateSavedWorkspace(workspace, false), true),
        workspaceButton("ReplaceDesk", () => void activateSavedWorkspace(workspace, true), false),
        workspaceButton("ExportWorkspace", () => exportLayout(workspace), false),
        workspaceButton("RenameWorkspace", () => {
          renameId = workspace.id;
          renameInput.value = workspace.name;
          showDeskDialog(renameDialog);
          renameInput.focus();
        }, false),
        workspaceButton("DeleteWorkspace", () => {
          deleteId = workspace.id;
          const body = deleteDialog.querySelector("[data-workspace-delete-body]");
          if (body) body.textContent = fill("DeleteWorkspaceBody", { name: workspace.name });
          showDeskDialog(deleteDialog);
        }, false),
      );
      card.append(heading, count, actions);
      return card;
    }

    function workspaceButton(key: string, onClick: () => void, primary: boolean): HTMLButtonElement {
      const button = document.createElement("button");
      button.type = "button";
      button.className = primary ? "ds-btn ds-btn-primary" : "ds-btn";
      button.textContent = text(key);
      button.addEventListener("click", onClick);
      return button;
    }


    document.querySelector("[data-desk-workspaces]")?.addEventListener("click", () => openWorkspaces());
  }

  // ---------- desk clipboard ----------

  function addClip(value: string, slug: string): void {
    clips.add(value, slug);
  }

  function clearClips(): void {
    clips.clear();
  }

  function fillClipList(list: HTMLElement): void {
    clips.mount(list);
  }

  function clipRow(clip: Clip): HTMLElement {
    const row = document.createElement("li");
    row.className = "desk-clip";
    row.dataset.clipKind = clip.kind;
    row.classList.toggle("is-pinned", clip.pinned);
    row.classList.toggle("is-sensitive", !!clip.expiresAt);
    row.classList.toggle("is-selected", clips.selected === clip);

    const actions = document.createElement("div");
    actions.className = "desk-clip-actions";
    const kind = document.createElement("span");
    kind.className = "desk-widget-name";
    kind.textContent = clip.kind === "Text" || clip.kind === "Code" ? text(`Clip${clip.kind}`) : clip.kind;
    actions.append(kind);
    const pin = winButton(clip.pinned ? "ClipUnpin" : "ClipPin", glyph("star", 15), () => clips.pin(clip), "data-clip-pin");
    pin.setAttribute("aria-pressed", String(clip.pinned));
    const compare = winButton(clips.selected === clip ? "ClipCancelCompare" : "ClipCompare",
      svgWrap('<path d="M8 3v14m4-14v14M2 7h3m10 6h3M3.5 5.5v3"/>', 16), () => compareClips(clip), "data-clip-compare");
    compare.setAttribute("aria-pressed", String(clips.selected === clip));
    const send = winButton("ClipSend", svgWrap('<path d="m2 3 16 7-16 7 3-7-3-7Zm3 7h13"/>', 16),
      () => openClipTargets(clip, send), "data-clip-send");
    const copy = winButton("CopyClip", glyph("copy", 14), () => void copyClip(clip), "data-clip-copy");
    const remove = winButton("ClipRemove", glyph("close", 14), () => clips.remove(clip), "data-clip-remove");
    for (const button of [pin, compare, send, copy, remove]) {
      button.title = text(button.dataset.labelKey!);
      button.setAttribute("aria-label", button.title);
      actions.append(button);
    }

    const info = toolInfo(clip.slug);
    const paste = document.createElement("button");
    paste.type = "button";
    paste.className = "desk-widget-item desk-clip-paste";
    paste.style.setProperty("--mdt-cat", `var(--mdt-cat-${info.category})`);
    paste.title = fill("PasteClip", { name: info.label });
    const preview = document.createElement("span");
    preview.className = "desk-clip-text";
    paintClipPreview(preview, clip, text("ClipSensitive"));
    paste.append(makeTile(info, "desk-task-tile"), preview);
    paste.addEventListener("click", () => pasteClip(clip));
    row.append(actions, paste);
    return row;
  }

  function openClipTargets(clip: Clip, anchor: HTMLElement): void {
    const box = anchor.getBoundingClientRect();
    const items: MenuEntry[] = [{ kind: "label", label: text("ClipSend") }];
    for (const [targetSlug, mediaType] of clipTargets(clip.kind)) {
      if (!tools.has(targetSlug)) continue;
      items.push({
        kind: "item", label: toolInfo(targetSlug).label,
        run: () => {
          if (!clip.text || (clip.expiresAt && clip.expiresAt <= Date.now())) return showToast(text("ClipUnavailable"));
          const id = openTool(targetSlug, true);
          const frame = id ? frameFor(id) : null;
          if (!frame) return;
          deliverTo(frame, { type: "mdt:transfer-deliver", requestId: crypto.randomUUID(), targetSlug, mediaType, payload: clip.text });
          trackDeskEvent({ event: "desk_transfer", detail: "once" });
        },
      });
    }
    showMenu(items, box.left, box.bottom);
  }

  /** Use the diff tool's text fields, not synthetic files that would also enter the file shelf. */
  function compareClips(clip: Clip): void {
    const original = clips.selected;
    clips.select(original ? null : clip);
    if (!original || original === clip) return;
    const id = openTool("text-diff-viewer", true);
    const frame = id ? frameFor(id) : null;
    if (!frame) return;
    frame.addEventListener("load", () => {
      const doc = frame.contentDocument;
      const left = doc?.querySelector<HTMLTextAreaElement>('[data-diff-text="original"]');
      const right = doc?.querySelector<HTMLTextAreaElement>('[data-diff-text="modified"]');
      const compare = doc?.querySelector<HTMLButtonElement>("[data-diff-compare]");
      if (!doc || !left || !right || !compare) return;
      if (!original.text || !clip.text) return showToast(text("ClipUnavailable"));
      doc.dispatchEvent(new Event("mdt:transferred-input"));
      setFieldValue(left, original.text);
      setFieldValue(right, clip.text);
      compare.click();
    }, { once: true });
  }

  /** Inserts the item at the cursor of the active window's last text field; without one it goes to the system clipboard. */
  function pasteClip(clip: Clip): void {
    trackDeskEvent({ event: "desk_clipboard", detail: "" });
    const frame = state.activeId && !state.concealed ? frameFor(state.activeId) : null;
    const doc = frame?.contentDocument;
    const remembered = frame ? lastEditable.get(frame) : undefined;
    const field = remembered?.isConnected && remembered.ownerDocument === doc
      ? remembered
      : doc?.querySelector<HTMLElement>("main.tool textarea:not([readonly]), main.tool .cm-content[contenteditable=true], main.tool input[type=text]:not([readonly])");
    if (!frame || !doc || !field) {
      void copyClip(clip);
      return;
    }
    frame.focus();
    field.focus({ preventScroll: true });
    // execCommand keeps the field's undo history and is understood by CodeMirror.
    if (!doc.execCommand("insertText", false, clip.text)) {
      if (field instanceof (doc.defaultView?.HTMLTextAreaElement ?? HTMLTextAreaElement) || field instanceof (doc.defaultView?.HTMLInputElement ?? HTMLInputElement)) {
        const input = field as HTMLTextAreaElement | HTMLInputElement;
        input.setRangeText(clip.text, input.selectionStart ?? input.value.length, input.selectionEnd ?? input.value.length, "end");
        input.dispatchEvent(new Event("input", { bubbles: true }));
      } else {
        void copyClip(clip);
      }
    }
  }

  async function copyClip(clip: Pick<Clip, "text" | "slug">): Promise<void> {
    try {
      await navigator.clipboard.writeText(clip.text);
      showToast(text("ClipCopied"));
    } catch {
      showToast(text("ClipCopyFailed"));
    }
  }

  function selectedText(doc: Document): string {
    const active = doc.activeElement;
    if (active instanceof (doc.defaultView?.HTMLTextAreaElement ?? HTMLTextAreaElement) || active instanceof (doc.defaultView?.HTMLInputElement ?? HTMLInputElement)) {
      const input = active as HTMLTextAreaElement | HTMLInputElement;
      return input.value.slice(input.selectionStart ?? 0, input.selectionEnd ?? 0);
    }
    return doc.getSelection()?.toString() ?? "";
  }

  function showToast(message: string): void {
    alerts.notify(message);
  }

  // ---------- files and dragged results ----------

  function wireDrops() {
    return createDesktopDrops({
      text, takeDrag: shelf.takeDrag, beginDrag: shelf.beginDrag,
      receive(event, target, input) {
        const record = target.id ? state.windows.find((item) => item.id === target.id && item.kind === "tool") : undefined;
        const slug = record?.slug ?? target.slug;
        if (!slug) {
          const files = Array.isArray(input) ? input : [temporaryFile(input)];
          const wallpaper = !(event.target as Element).closest("[data-desk-files-folder], [data-desk-files-target]");
          addDeskFiles(files, event.target, event);
          // OS file drops keep their immediate Open with menu as well.
          if (wallpaper && Array.isArray(input) && !event.dataTransfer?.types.includes(FILE_DRAG)) {
            showOpenWith(files, event.clientX, event.clientY);
          }
          return;
        }
        if (!tools.has(slug)) return;
        if (!Array.isArray(input) && !acceptsTextDrop(slug)) {
          const file = temporaryFile(input);
          if (!toolsForFiles([file], slugs).includes(slug)) {
            const box = record && (event.target as Node).ownerDocument !== document ? frameFor(record.id)?.getBoundingClientRect() : null;
            showTextTargets(input.payload, input.mediaType, event.clientX + (box?.left ?? 0), event.clientY + (box?.top ?? 0));
            return;
          }
          input = [file];
        }
        if (record) dispatch({ type: "activate", id: record.id });
        else hidePop(false);
        const frame = record ? frameFor(record.id) : openTransferFrame(slug);
        if (!frame) return;
        if (!Array.isArray(input) && slug === "hash-calculator" && frame.contentDocument?.querySelector("[data-hash-remove]")) {
          input = [temporaryFile(input)];
        }
        if (Array.isArray(input)) {
          handFiles(frame, input);
        } else {
          deliverTo(frame, { type: "mdt:transfer-deliver", requestId: crypto.randomUUID(), targetSlug: slug, mediaType: DROP_INPUT, payload: input.payload });
        }
      },
    });
  }

  let openWithGeneration = 0;
  function showOpenWith(files: File[], x: number, y: number): void {
    shelf.addInputs(files);
    const generation = ++openWithGeneration;
    // Sniff .pem armor before the menu so a certificate and a private key disagree.
    void toolsForFileList(files, slugs).then((matches) => {
      if (generation !== openWithGeneration) return;
      const choices = matches.slice(0, openWithVisibleCount(matches.length));
      const heading = files.length === 1 ? fill("OpenFileWith", { name: files[0]!.name }) : fill("OpenFilesWith", { count: files.length });
      const items: MenuEntry[] = [{ kind: "label", label: heading }];
      for (const slug of choices) items.push({ kind: "item", label: toolInfo(slug).label, run: () => openFilesIn(slug, files) });
      if (choices.length === 0) items.push({ kind: "label", label: text("NoToolForFile") });
      showMenu(items, x, y);
    });
  }

  function showTextTargets(payload: string, mediaType: string, x: number, y: number): void {
    const candidates = isTransferMediaType(mediaType) ? STRUCTURED_TARGETS[mediaType] : TEXT_TARGETS;
    const items: MenuEntry[] = [{ kind: "label", label: text("OpenTextWith") }];
    for (const slug of candidates) {
      if (!tools.has(slug) || !TARGETS[slug]) continue;
      items.push({
        kind: "item",
        label: toolInfo(slug).label,
        run: () => {
          const frame = openTransferFrame(slug);
          if (frame) deliverTo(frame, { type: "mdt:transfer-deliver", requestId: crypto.randomUUID(), targetSlug: slug, mediaType, payload });
          trackDeskEvent({ event: "desk_transfer", detail: "once" });
        },
      });
    }
    showMenu(items, x, y);
  }

  /** Dropping on a shortcut must not replace work in an existing instance. */
  function openTransferFrame(slug: string): HTMLIFrameElement | null {
    const open = state.windows.filter((record) => record.kind === "tool" && record.slug === slug);
    const clean = open.find((record) => !dirtyIds([record.id]).length);
    if (clean) {
      dispatch({ type: "activate", id: clean.id });
      return frameFor(clean.id);
    }
    const id = openTool(slug, open.length > 0);
    return id ? frameFor(id) : null;
  }

  function openFilesIn(slug: string, files: File[]): void {
    const frame = openTransferFrame(slug);
    if (frame) handFiles(frame, files);
  }

  /** Delivers now when the tool page is ready, otherwise when its frame finishes loading. */
  function handFiles(frame: HTMLIFrameElement, files: File[]): void {
    const doc = frame.contentDocument;
    // CodeMirror file listeners bind after its lazy import, often later than iframe load.
    const loaded = frame.getAttribute("src") && doc?.readyState === "complete" && doc.querySelector("main.tool")
      && (TARGETS[frame.dataset.toolSlug!]?.write !== "codemirror" || readyFrames.has(frame));
    if (!loaded || !doc) {
      pendingFiles.set(frame, files);
      return;
    }
    // One task later the controller's listeners are bound even on a page that just loaded.
    window.setTimeout(async () => {
      if (frame.contentDocument !== doc) return;
      doc.dispatchEvent(new Event("mdt:transferred-input"));
      if (deliverFiles(doc, files)) return;
      const targetSlug = frame.dataset.toolSlug!;
      if (files.length === 1 && acceptsTextDrop(targetSlug)) {
        // Ignore an earlier read if the user has typed or dropped new input.
        let replaced = false;
        const invalidate = () => { replaced = true; };
        doc.addEventListener("input", invalidate, true);
        doc.addEventListener("mdt:transferred-input", invalidate);
        const payload = await droppedFileText(files[0]!);
        doc.removeEventListener("input", invalidate, true);
        doc.removeEventListener("mdt:transferred-input", invalidate);
        if (replaced || frame.contentDocument !== doc) return;
        if (payload) {
          deliverTo(frame, { type: "mdt:transfer-deliver", requestId: crypto.randomUUID(), targetSlug, mediaType: DROP_INPUT, payload });
          return;
        }
      }
      alerts.notify(`${frame.title} · ${text("FileNotAccepted")}`, "error", { id: frame.dataset.toolId! });
    }, 0);
  }

  /**
   * A tool page's "Open on desktop" link lands here with `?open=<slug>`.
   * "Open this file on desktop" also passes `handoff`. Launch that tool, deliver
   * the parked files when the key is present, and drop both parameters so the
   * address stays `/{lang}/desktop/`. An unknown slug only cleans the URL.
   * The parameters leave the address before the async read.
   */
  function openRequestedTool(): void {
    const launch = deskFileLaunch(location.search, slugs);
    if (!launch.consumed) return;
    history.replaceState(history.state, "", `${location.pathname}${launch.search ? `?${launch.search}` : ""}${location.hash}`);
    if (!launch.slug) return;
    if (!launch.handoff) {
      openTool(launch.slug, false);
      return;
    }
    const slug = launch.slug;
    void takeHandoffFiles(launch.handoff).then((files) => {
      if (files.length > 0) openFilesIn(slug, files);
      else openTool(slug, false);
    });
  }

  /** Files the OS opened with the installed app (`/launch/` stored their handles for this page). */
  async function openLaunchedFiles(): Promise<void> {
    const params = new URLSearchParams(location.search);
    const key = params.get("launch");
    if (!key) return;
    params.delete("launch");
    history.replaceState(history.state, "", `${location.pathname}${params.size ? `?${params}` : ""}${location.hash}`);
    const files = await takeLaunchFiles(key);
    if (files.length === 0) return;
    trackDeskEvent({ event: "desk_launch", detail: "file_handler" });
    const box = stage.getBoundingClientRect();
    showOpenWith(files, box.left + box.width / 2 - 120, box.top + box.height / 3);
  }

  // ---------- live window links ----------

  function openFlows(id?: string): void {
    flows.open(id);
  }

  function captureSessionLinks(): WindowLink[] {
    return links.map(({ id, sourceId, targetId, paused }) => ({ id, sourceId, targetId, ...(paused && { paused }) }));
  }

  function restoreSessionLinks(items: readonly WindowLink[]): void {
    const before = links;
    links = [...items];
    const changed = new Set<string>();
    for (const link of before) {
      if (links.includes(link)) continue;
      clearPendingLink(link);
      changed.add(link.sourceId);
    }
    for (const link of links) if (!before.includes(link)) changed.add(link.sourceId);
    for (const id of changed) sendLinkWatch(id);
    flows.changed();
    renderWindowLayer();
    if (ready) scheduleSave();
  }

  function clearPendingLink(link: WindowLink): void {
    const target = frameFor(link.targetId);
    const queued = target && pendingTransfers.get(target);
    if (queued && target) pendingTransfers.set(target, queued.filter((item) => !item.live || item.requestId !== link.id));
  }

  function linksChanged(sourceId: string): void {
    sendLinkWatch(sourceId);
    flows.changed();
    renderWindowLayer();
    scheduleSave();
  }

  function openLinkMenu(id: string, x: number, y: number): void {
    const record = state.windows.find((item) => item.id === id);
    if (!record || record.kind !== "tool") return;
    const items: MenuEntry[] = [];
    const candidates = state.windows.filter((other) => other.kind === "tool" && canReceive(record.slug, other.slug) && !linkProblem(links, id, other.id));
    if (candidates.length > 0) {
      items.push({ kind: "label", label: text("LinkTo") });
      for (const other of candidates) {
        items.push({ kind: "item", label: windowTitle(other, toolInfo(other.slug).label), icon: "link", run: () => createLink(id, other.id) });
      }
    }
    const fresh = resultTargets(record.slug).filter((slug) => TARGETS[slug] && tools.has(slug));
    if (fresh.length > 0) {
      items.push({ kind: "label", label: text("LinkToNew") });
      for (const slug of fresh) {
        items.push({
          kind: "item",
          label: toolInfo(slug).label,
          icon: "plus",
          run: () => {
            const targetId = openTool(slug, true);
            if (targetId) createLink(id, targetId);
          },
        });
      }
    }
    const linked = [...outgoing(links, id), ...[incoming(links, id)].filter((link): link is WindowLink => !!link)];
    if (linked.length > 0) {
      items.push({ kind: "separator" });
      for (const link of linked) {
        const otherId = link.sourceId === id ? link.targetId : link.sourceId;
        const other = state.windows.find((item) => item.id === otherId);
        if (!other) continue;
        const name = windowTitle(other, toolInfo(other.slug).label);
        items.push({ kind: "item", label: fill(link.sourceId === id ? "UnlinkTo" : "UnlinkFrom", { name }), icon: "close", run: () => removeLink(link.id) });
      }
    }
    if (items.length === 0) items.push({ kind: "label", label: text("NothingToLink") });
    items.push({ kind: "separator" }, { kind: "item", label: text("FlowTitle"), icon: "link", run: () => openFlows(id) });
    showMenu(items, x, y);
  }

  function createLink(sourceId: string, targetId: string): void {
    if (linkProblem(links, sourceId, targetId)) return;
    links = addLink(links, { id: `link-${crypto.randomUUID()}`, sourceId, targetId });
    trackDeskEvent({ event: "desk_transfer", detail: "link" });
    linksChanged(sourceId);
    const source = state.windows.find((record) => record.id === sourceId);
    const target = state.windows.find((record) => record.id === targetId);
    if (source && target) {
      const from = toolInfo(source.slug).label;
      const to = toolInfo(target.slug).label;
      alerts.notify(fill("LinkCreated", { from, to }), "info", { id: target.id },
        fill("LinkCreated", { from: windowTitle(source, from), to: windowTitle(target, to) }));
    }
  }

  function removeLink(linkId: string): void {
    const link = links.find((item) => item.id === linkId);
    if (!link) return;
    links = links.filter((item) => item.id !== linkId);
    clearPendingLink(link);
    linksChanged(link.sourceId);
    if (link.paused) sendLinkWatch(link.targetId);
  }

  /** Tells a source window whether anyone follows its result, so idle tools do no work. */
  function sendLinkWatch(sourceId: string): void {
    const frame = frameFor(sourceId);
    if (!frame || !linkSources.has(frame)) return;
    const run = pendingRuns.has(frame);
    const file = pendingRuns.get(frame);
    pendingRuns.delete(frame);
    const children = outgoing(links, sourceId);
    const watching = !incoming(links, sourceId)?.paused && children.some((link) => !link.paused);
    frame.contentWindow?.postMessage({ type: "mdt:link-watch", watching, run: run && children.length > 0, file }, location.origin);
  }

  /** Closed windows take their links with them; a source left without followers stops watching. */
  function pruneLinks(): void {
    if (links.length === 0) return;
    const gone = links.flatMap((link) => [link.sourceId, link.targetId]).filter((id) => !liveWindow(id));
    if (gone.length === 0) return;
    const before = links;
    links = dropWindows(links, gone);
    for (const link of before) {
      if (links.includes(link)) continue;
      clearPendingLink(link);
      if (liveWindow(link.sourceId)) sendLinkWatch(link.sourceId);
      if (link.paused && liveWindow(link.targetId)) sendLinkWatch(link.targetId);
    }
    flows.changed();
  }

  function linkSummary(id: string): string {
    const parts: string[] = [];
    const from = incoming(links, id);
    const name = (otherId: string) => {
      const other = liveWindow(otherId);
      return other ? windowTitle(other, toolInfo(other.slug).label) : "";
    };
    if (from) parts.push(fill("LinkedFrom", { name: name(from.sourceId) }));
    if (from?.paused) parts.push(text("FlowPaused"));
    const to = outgoing(links, id).map((link) => name(link.targetId)).filter(Boolean);
    if (to.length > 0) parts.push(fill("LinkedTo", { name: to.join(", ") }));
    return parts.join(" · ");
  }

  // ---------- moving a window out of the desk ----------

  async function chooseMonitor(id: string, x: number, y: number): Promise<void> {
    // Request permission only on explicit invocation. Choosing a screen is
    // another user gesture, so the popup isn't blocked after the prompt.
    try {
      const api = window as unknown as { getScreenDetails(): Promise<{ screens: Monitor[]; currentScreen: Monitor }> };
      const { screens, currentScreen } = await api.getScreenDetails();
      showMenu(screens.map((screen, index) => ({
        kind: "item",
        icon: "desktop",
        label: `${screen.label || `${text("OfflineScreen")} ${index + 1}`} · ${screen.availWidth}×${screen.availHeight}`,
        checked: screen === currentScreen,
        run: () => void popoutWindow(id, false, screen),
      })), x, y);
    } catch {
      showToast(text("OfflineMonitorDenied"));
    }
  }

  /** Moves a tool into its own browser window (or an always-on-top PiP window). Typed input does not travel. */
  async function popoutWindow(id: string, pip: boolean, monitor?: Monitor): Promise<void> {
    const record = state.windows.find((item) => item.id === id);
    const tool = record ? tools.get(record.slug) : undefined;
    if (!record || !tool) return;
    if (dirtyIds([id]).length > 0) {
      const confirmed = await askDiscard(false, { title: text("PopoutTitle"), body: text("PopoutBody"), confirm: text("PopoutConfirm") });
      if (!confirmed) return;
    }
    const node = frameFor(id)?.closest<HTMLElement>(".desk-window");
    const box = node?.getBoundingClientRect() ?? { left: 80, top: 80, width: 720, height: 560 };
    const width = Math.round(Math.min(monitor?.availWidth ?? Infinity, Math.max(360, box.width)));
    const height = Math.round(Math.min(monitor?.availHeight ?? Infinity, Math.max(320, box.height)));
    const popoutId = `popout-${crypto.randomUUID()}`;
    let entry: Popout | null = null;
    if (pip) {
      const api = (window as unknown as { documentPictureInPicture?: DocumentPictureInPicture }).documentPictureInPicture;
      try {
        const pipWin = await api?.requestWindow({ width, height });
        if (pipWin) {
          const frame = pipWin.document.createElement("iframe");
          frame.src = `${tool.href}?embed=1`;
          frame.title = tool.title;
          frame.setAttribute("allow", "camera; clipboard-read; clipboard-write");
          frame.style.cssText = "position:fixed;inset:0;width:100%;height:100%;border:0";
          pipWin.document.body.style.margin = "0";
          pipWin.document.title = tool.title;
          pipWin.document.body.append(frame);
          pipWin.addEventListener("message", onToolMessage);
          pipWin.addEventListener("pagehide", () => closePopout(popoutId), { once: true });
          entry = { slug: record.slug, win: pipWin, frame };
        }
      } catch {
        entry = null;
      }
    } else {
      const left = Math.round(monitor ? monitor.availLeft + (monitor.availWidth - width) / 2 : window.screenX + box.left);
      const top = Math.round(monitor ? monitor.availTop + (monitor.availHeight - height) / 2 : window.screenY + box.top);
      const win = window.open(`${tool.href}?embed=1&popout=1`, popoutId, `popup=yes,width=${width},height=${height},left=${left},top=${top}`);
      if (win) entry = { slug: record.slug, win };
    }
    if (!entry) {
      showToast(text("PopoutBlocked"));
      return;
    }
    popouts.set(popoutId, entry);
    trackDeskEvent({ event: "desk_popout", detail: "" });
    dispatch({ type: "close-many", ids: [id] });
    renderTasks();
    if (!pip && !popoutTimer) popoutTimer = window.setInterval(watchPopouts, 1000);
  }

  function closePopout(id: string): void {
    const popout = popouts.get(id);
    if (!popout) return;
    popouts.delete(id);
    try {
      if (!popout.win.closed) popout.win.close();
    } catch {
      /* already gone */
    }
    renderTasks();
  }

  /** Pop-ups closed by the person disappear from the taskbar. */
  function watchPopouts(): void {
    for (const [id, popout] of popouts) if (popout.win.closed) closePopout(id);
    if (![...popouts.values()].some((popout) => !popout.frame)) {
      window.clearInterval(popoutTimer);
      popoutTimer = 0;
    }
  }

  function flushSave(): void {
    window.clearTimeout(saveTimer);
    saveTimer = 0;
    const layout = serializeLayout(state, captureSessionLinks());
    const nextPrefs = serializePrefs(projects.storedPrefs(prefs));
    const bounds = serializeWindowBounds(rememberedBounds);
    if (layout !== written.layout) writeKey(LAYOUT_KEY, (written.layout = layout));
    if (nextPrefs !== written.prefs) writeKey(PREFS_KEY, (written.prefs = nextPrefs));
    if (bounds !== written.bounds) writeKey(WINDOW_BOUNDS_KEY, (written.bounds = bounds));
  }

  /**
   * Another tab saved shortcuts, folders or appearance: take them over so this
   * tab's next save does not write its stale copy back. Open windows stay per tab.
   */
  async function adoptPrefs(raw: string | null): Promise<void> {
    const next = parsePrefs(raw, slugs, categoryIds);
    if (!next) return;
    written.prefs = raw;
    prefs = projects.adopt(raw, next);
    applyAppearance();
    // Undo snapshots predate the other tab's change and would silently revert it.
    shortcutHistory.length = 0;
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    imageUrl = null;
    await restoreImage();
    // An open settings dialog keeps its preview; Cancel/Apply repaints from the adopted prefs.
    if (!settingsDialog.open) applyWallpaper(prefs, imageUrl);
    render();
  }

  function scheduleSave(): void {
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(flushSave, 400);
  }
}

/** Taskbar clock in the page language. Ticks on the minute, not every second. */
function startClock(): void {
  const time = document.querySelector<HTMLElement>("[data-clock-time]");
  const date = document.querySelector<HTMLElement>("[data-clock-date]");
  if (!time || !date) return;
  const locale = document.documentElement.lang || undefined;
  const timeFormat = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" });
  const dateFormat = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" });
  const tick = () => {
    const now = new Date();
    time.textContent = timeFormat.format(now);
    date.textContent = dateFormat.format(now);
    window.setTimeout(tick, 60_000 - (now.getSeconds() * 1000 + now.getMilliseconds()) + 50);
  };
  tick();
}

/** A stored wallpaper must decode as a raster. Anything else falls back to the preset. */
async function wallpaperBlobDecodes(blob: Blob): Promise<boolean> {
  if (!blob.type.startsWith("image/") || blob.type === "image/svg+xml" || blob.size === 0) return false;
  try {
    const bitmap = await createImageBitmap(blob);
    const ok = bitmap.width > 0 && bitmap.height > 0;
    bitmap.close();
    return ok;
  } catch {
    return false;
  }
}

function winButton(key: string, svg: string, onClick: () => void, attr?: string): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "desk-win-btn";
  button.dataset.labelKey = key;
  button.innerHTML = svg;
  if (attr) button.setAttribute(attr, "");
  button.addEventListener("click", (event) => {
    event.stopPropagation();
    onClick();
  });
  return button;
}

function svgWrap(body: string, size = 22): string {
  return `<svg viewBox="0 0 20 20" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

function toolShortcut(slug: string): string {
  return `tool:${slug}`;
}

function catShortcut(category: string): string {
  return `cat:${category}`;
}

function must<T extends Element>(selector: string): T {
  const node = document.querySelector<T>(selector);
  if (!node) throw new Error(`Missing desktop element ${selector}`);
  return node;
}

function readKey(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeKey(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* quota or private mode — the desk still works for this visit */
  }
}

declare global {
  interface Window {
    MDT?: {
      favorites: { isFavorite: (slug: string) => boolean; toggle: (slug: string) => boolean; list: () => string[] };
      recent: { list: () => { slug: string; ts: number }[]; clear: () => void; record: (slug: string) => void };
    };
  }
}
