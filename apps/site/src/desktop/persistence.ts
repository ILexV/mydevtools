/**
 * Desktop preferences and window layout, versioned for localStorage.
 * Layout remembers frames only: slug, geometry, dock, which window is active.
 * It never stores tool input, files, or results. A broken payload or an
 * unknown version yields an empty desk; the catalog still works.
 * Wallpaper bytes live in IndexedDB (`wallpaper.ts`), not in this JSON.
 */

import { MAX_DESKTOPS, type Bounds, type DeskState, type DeskWindow, type ShortcutPositions, type VirtualDesktop, type WindowSet } from "./types.ts";
import { WALLPAPER_PRESETS, type WallpaperPresetId } from "./wallpaper.ts";
import { readDeskAppearance, readProjectTheme, type DeskAppearance, type ProjectTheme } from "./appearance-prefs.ts";
import { canReceive } from "../scripts/transfer-specs.ts";
import { linkProblem, type WindowLink } from "./links.ts";
import { windowMetadata } from "./window-meta.ts";
import {
  DEFAULT_WIDGETS,
  MAX_WORKSPACE_WINDOWS,
  WIDGET_IDS,
  isWidgetId,
  isWorkspaceId,
  isWorkspaceName,
  workspaceListFull,
  captureLinks,
  restoreLinks,
  type WorkspaceLink,
  type SavedWorkspace,
  type WidgetId,
  type WorkspaceWindow,
} from "./workspaces.ts";

export const LAYOUT_KEY = "mdt.desktop.layout.v1";
export const PREFS_KEY = "mdt.desktop.prefs.v1";
export const WINDOW_BOUNDS_KEY = "mdt.desktop.window-bounds.v1";
/** "Open the desktop from the home page." Absent means the catalog stays. */
export const ENTRY_KEY = "mdt.desktop.entry.v1";
/** Session flag so "back to catalog" is not immediately sent back to the desk. */
export const SKIP_KEY = "mdt.desktop.skip";

const PRESET_IDS = new Set<string>(WALLPAPER_PRESETS.map((preset) => preset.id));
/** Defaults introduced before saved preferences recorded which catalog categories they had seen. */
const LEGACY_UNSEEN_CATEGORY_IDS: Readonly<Record<string, true>> = { networking: true };

export interface CustomFolder {
  id: string;
  name: string;
  /** Tool shortcut ids only; category and nested folders are deliberately excluded. */
  items: string[];
}

export interface DeskPrefs {
  appearance: DeskAppearance;
  projectTheme: ProjectTheme;
  preset: WallpaperPresetId;
  fit: "cover" | "contain";
  /** 0–60, applied as a dark veil over the wallpaper. */
  dim: number;
  hasImage: boolean;
  /** `cat:<id>`, `tool:<slug>` or `folder:<id>`, in user order. */
  shortcuts: string[];
  /** Catalog categories already offered as defaults; lets later categories appear exactly once. */
  catalogCategories: string[];
  positions: ShortcutPositions;
  /** Same id shape as shortcuts. Shown on the taskbar even when closed. */
  pinned: string[];
  iconSize: "regular" | "large";
  /** Comfortable is the roomy default. Compact packs icons and the shell chrome. */
  density: "comfortable" | "compact";
  locked: boolean;
  /** The shortcut-move hint stays hidden after the person dismisses it. */
  hintDismissed: boolean;
  /** Named layouts store window metadata and link endpoints, never tool data. */
  workspaces: SavedWorkspace[];
  /** Visible widget column, top to bottom. An empty list hides the column. */
  widgets: WidgetId[];
  /** Widgets whose body is folded. The choice survives hiding and showing them. */
  widgetsCollapsed: WidgetId[];
  /** User-created desktop folders. Contents are shortcut ids, never tool data. */
  folders: CustomFolder[];
  /** Focus mode hides shortcuts and widgets while leaving an always-visible exit. */
  focusMode: boolean;
  /** The ready-made scenario card on an empty desk stays hidden after the person closes it. */
  startersDismissed: boolean;
}

export function defaultPrefs(categoryIds: readonly string[]): DeskPrefs {
  return {
    appearance: readDeskAppearance(),
    projectTheme: readProjectTheme(),
    preset: "dusk",
    fit: "cover",
    dim: 0,
    hasImage: false,
    shortcuts: categoryIds.map((id) => `cat:${id}`),
    catalogCategories: [...categoryIds],
    positions: {},
    pinned: [],
    iconSize: "regular",
    density: "comfortable",
    locked: false,
    hintDismissed: false,
    workspaces: [],
    widgets: [...DEFAULT_WIDGETS],
    widgetsCollapsed: [],
    folders: [],
    focusMode: false,
    startersDismissed: false,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** Remembered window origin in CSS pixels. Exactly 0 stays. A negative origin is left out. */
export const WINDOW_BOUNDS_ORIGIN_MIN = 0;

/** True when a remembered pixel origin is past the screen corner. Exactly 0 stays. */
export function windowBoundsOriginNegative(origin: number): boolean {
  return origin < WINDOW_BOUNDS_ORIGIN_MIN;
}

/** Smallest saved window side. Exactly 0 is missing. A positive side stays. */
export const BOUNDS_SIDE_MIN = 0;

/** True when a saved window side is zero or negative. A positive side is present. */
export function boundsSideMissing(side: number): boolean {
  return side <= BOUNDS_SIDE_MIN;
}

function readBounds(value: unknown): Bounds | null {
  if (!isRecord(value) || !finite(value.x) || !finite(value.y) || !finite(value.width) || !finite(value.height)) {
    return null;
  }
  if (boundsSideMissing(value.width) || boundsSideMissing(value.height)) return null;
  return { x: value.x, y: value.y, width: value.width, height: value.height };
}

export function parseWindowBounds(raw: string | null, slugs: ReadonlySet<string>): Record<string, Bounds> {
  if (!raw) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {};
  }
  if (!isRecord(parsed) || parsed.v !== 1 || !isRecord(parsed.bounds)) return {};

  const result: Record<string, Bounds> = {};
  for (const [slug, value] of Object.entries(parsed.bounds)) {
    if (!slugs.has(slug)) continue;
    const bounds = readBounds(value);
    if (!bounds || windowBoundsOriginNegative(bounds.x) || windowBoundsOriginNegative(bounds.y)) continue;
    result[slug] = bounds;
  }
  return result;
}

export function serializeWindowBounds(bounds: Readonly<Record<string, Bounds>>): string {
  const saved: Record<string, Bounds> = {};
  for (const [slug, value] of Object.entries(bounds)) {
    saved[slug] = {
      x: value.x,
      y: value.y,
      width: value.width,
      height: value.height,
    };
  }
  return JSON.stringify({ v: 1, bounds: saved });
}

/** Wallpaper dim percent. Exactly 0 and exactly 60 stay. One step outside is clamped back. */
export const DESK_DIM_MAX = 60;

/** Wallpaper dim after rounding. Exactly 0 and 60 stay. 61 becomes 60. A negative becomes 0. A fraction is rounded first. */
export function clampDeskDim(value: number): number {
  return Math.max(0, Math.min(DESK_DIM_MAX, Math.round(value)));
}

/** Shortcut grid coordinate. Exactly 0 and exactly 255 are kept. One step outside is dropped. */
export const DESK_CELL_MAX = 255;

/** True when a shortcut column or row sits outside 0..255. A fraction is still inside this check. */
export function deskCellOutOfRange(column: number, row: number): boolean {
  return column < 0 || column > DESK_CELL_MAX || row < 0 || row > DESK_CELL_MAX;
}

function readCell(value: unknown): { column: number; row: number } | null {
  if (!isRecord(value) || typeof value.column !== "number" || typeof value.row !== "number") return null;
  if (!Number.isInteger(value.column) || !Number.isInteger(value.row)) return null;
  if (deskCellOutOfRange(value.column, value.row)) return null;
  return { column: value.column, row: value.row };
}

function knownShortcut(
  id: string,
  slugs: ReadonlySet<string>,
  categories: ReadonlySet<string>,
  folderIds?: ReadonlySet<string>,
): boolean {
  if (id.startsWith("tool:")) return slugs.has(id.slice(5));
  if (id.startsWith("cat:")) return categories.has(id.slice(4));
  if (id.startsWith("folder:")) return folderIds?.has(id.slice(7)) === true;
  return false;
}

export function parsePrefs(
  raw: string | null,
  slugs: ReadonlySet<string>,
  categories: ReadonlySet<string>,
): DeskPrefs | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(parsed) || parsed.v !== 1) return null;
  const fallback = defaultPrefs([...categories]);
  const seenCategories = new Set(
    Array.isArray(parsed.catalogCategories)
      ? parsed.catalogCategories.filter((id): id is string => typeof id === "string" && categories.has(id))
      : [...categories].filter((id) => LEGACY_UNSEEN_CATEGORY_IDS[id] !== true),
  );
  const folders = readFolders(parsed.folders, slugs);
  const folderIds = new Set(folders.map((folder) => folder.id));
  const preset = typeof parsed.preset === "string" && PRESET_IDS.has(parsed.preset) ? (parsed.preset as WallpaperPresetId) : fallback.preset;
  const fit = parsed.fit === "contain" ? "contain" : "cover";
  const dim = finite(parsed.dim) ? clampDeskDim(parsed.dim) : 0;
  const shortcutIds = Array.isArray(parsed.shortcuts)
    ? parsed.shortcuts.filter((id): id is string => typeof id === "string" && knownShortcut(id, slugs, categories, folderIds))
    : null;
  const shortcuts = shortcutIds === null
    ? fallback.shortcuts
    : shortcutIds.slice(0, deskShortcutCount(shortcutIds.length));
  const addedCategoryShortcuts = [...categories].filter((id) => !seenCategories.has(id)).map((id) => `cat:${id}`);
  const uniqueShortcuts = [...new Set([...shortcuts, ...addedCategoryShortcuts])];
  const positions: ShortcutPositions = {};
  if (isRecord(parsed.positions)) {
    for (const [id, cell] of Object.entries(parsed.positions)) {
      if (!knownShortcut(id, slugs, categories, folderIds)) continue;
      const next = readCell(cell);
      if (next) positions[id] = next;
    }
  }
  const pinnedIds = Array.isArray(parsed.pinned)
    ? [...new Set(parsed.pinned.filter((id): id is string => typeof id === "string" && knownShortcut(id, slugs, categories, folderIds)))]
    : [];
  const pinned = pinnedIds.slice(0, deskPinnedCount(pinnedIds.length));
  return {
    appearance: parsed.appearance ? readDeskAppearance(parsed.appearance) : fallback.appearance,
    projectTheme: parsed.projectTheme ? readProjectTheme(parsed.projectTheme) : fallback.projectTheme,
    preset,
    fit,
    dim,
    hasImage: parsed.hasImage === true,
    shortcuts: uniqueShortcuts,
    catalogCategories: [...categories],
    positions,
    pinned,
    iconSize: parsed.iconSize === "large" ? "large" : "regular",
    density: parsed.density === "compact" ? "compact" : "comfortable",
    locked: parsed.locked === true,
    hintDismissed: parsed.hintDismissed === true,
    workspaces: readWorkspaces(parsed.workspaces, slugs),
    widgets: withNewWidgets(readWidgets(parsed.widgets, [...DEFAULT_WIDGETS]), parsed.knownWidgets),
    widgetsCollapsed: readWidgets(parsed.widgetsCollapsed, []),
    folders,
    focusMode: parsed.focusMode === true,
    startersDismissed: parsed.startersDismissed === true,
  };
}

/**
 * Saved desk shortcuts, before duplicates collapse and before new categories are appended.
 * Exactly 256 are kept. One more is left out. Repeated copies count toward this cap.
 */
export const DESK_SHORTCUT_LIMIT = 256;

/** How many saved shortcuts are kept before duplicates collapse. Exactly 256 stay. One more is cut back to 256. */
export function deskShortcutCount(count: number): number {
  return Math.min(count, DESK_SHORTCUT_LIMIT);
}

/** Pinned desk shortcuts. Exactly 64 are kept. The next shortcut is left out. */
export const DESK_PINNED_LIMIT = 64;

/** How many pinned shortcuts the desk keeps. Exactly 64 stay. One more is cut back to 64. */
export function deskPinnedCount(count: number): number {
  return Math.min(count, DESK_PINNED_LIMIT);
}

/** Custom folders on the desk. Exactly 64 are kept. The next folder is left out. */
export const DESK_FOLDER_LIMIT = 64;

/** True when the desk already holds 64 folders. The next folder is left out. */
export function deskFolderListFull(count: number): boolean {
  return count >= DESK_FOLDER_LIMIT;
}

/**
 * Folder id length. Exactly 1 and exactly 64 characters are kept.
 * The characters are letters, digits, "_" and "-". One more character is refused.
 */
export const DESK_FOLDER_ID_MAX = 64;

/** True when a folder id is empty, longer than 64, or outside letters, digits, "_" and "-". */
export function deskFolderIdRejected(id: string): boolean {
  return id.length < 1 || id.length > DESK_FOLDER_ID_MAX || /[^A-Za-z0-9_-]/.test(id);
}

/**
 * Group id on a saved window. Exactly 1 and exactly 64 allowed characters are kept.
 * A longer id drops the group and leaves the window. This is not a folder id or a layout id.
 */
export const DESK_GROUP_ID_MAX = 64;

/** True when a group id is 1 to 64 letters, digits, "_" or "-". Empty and one character past 64 are not kept. */
export function deskGroupIdKept(id: string): boolean {
  return id.length >= 1 && id.length <= DESK_GROUP_ID_MAX && !/[^A-Za-z0-9_-]/.test(id);
}

/** Tools inside one desk folder. Exactly 64 are kept. The next tool is left out. */
export const DESK_FOLDER_ITEM_LIMIT = 64;

/** How many tools one folder lists. Exactly 64 stay. One more is cut back to 64. */
export function deskFolderItemCount(count: number): number {
  return Math.min(count, DESK_FOLDER_ITEM_LIMIT);
}

function readFolders(value: unknown, slugs: ReadonlySet<string>): CustomFolder[] {
  if (!Array.isArray(value)) return [];
  const folders: CustomFolder[] = [];
  const ids = new Set<string>();
  for (const candidate of value) {
    if (deskFolderListFull(folders.length)) break;
    if (!isRecord(candidate)) continue;
    if (typeof candidate.id !== "string" || deskFolderIdRejected(candidate.id) || ids.has(candidate.id)) continue;
    if (typeof candidate.name !== "string") continue;
    const name = candidate.name.trim();
    if (!isWorkspaceName(name)) continue;
    const itemIds = Array.isArray(candidate.items)
      ? [...new Set(candidate.items.filter((id): id is string => typeof id === "string" && id.startsWith("tool:") && slugs.has(id.slice(5))))]
      : [];
    const items = itemIds.slice(0, deskFolderItemCount(itemIds.length));
    ids.add(candidate.id);
    folders.push({ id: candidate.id, name, items });
  }
  return folders;
}

/**
 * Widgets added after a desk was saved appear once at the bottom of the column;
 * `knownWidgets` records what the person has already seen, so hiding one sticks.
 */
function withNewWidgets(widgets: WidgetId[], known: unknown): WidgetId[] {
  const seen = Array.isArray(known) ? known.filter(isWidgetId) : ["favorites", "recent"];
  const added = WIDGET_IDS.filter((id) => !seen.includes(id) && !widgets.includes(id));
  return [...widgets, ...added];
}

function readWidgets(value: unknown, fallback: WidgetId[]): WidgetId[] {
  if (!Array.isArray(value)) return fallback;
  const result: WidgetId[] = [];
  for (const item of value) {
    if (isWidgetId(item) && !result.includes(item)) result.push(item);
  }
  return result;
}

const DOCKS: readonly string[] = ["left", "right", "top-left", "top-right", "bottom-left", "bottom-right"];

function readDock(value: unknown): DeskWindow["dock"] {
  return typeof value === "string" && DOCKS.includes(value) ? value as DeskWindow["dock"] : undefined;
}

/** Rebuild the graph from indices only. Never accept foreign window ids or live payloads. */
export function readWorkspaceLinks(value: unknown, windows: readonly { slug: string }[]): WorkspaceLink[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > Math.max(0, windows.length - 1)) return null;
  const links: WorkspaceLink[] = [];
  const graph: WindowLink[] = [];
  for (const item of value) {
    if (!isRecord(item)) return null;
    const { source, target, paused } = item;
    if (typeof source !== "number" || !Number.isInteger(source) || typeof target !== "number" || !Number.isInteger(target) ||
        (paused !== undefined && typeof paused !== "boolean")) return null;
    const from = windows[source];
    const to = windows[target];
    if (!from || !to || !canReceive(from.slug, to.slug) || linkProblem(graph, String(source), String(target))) return null;
    graph.push({ id: String(target), sourceId: String(source), targetId: String(target) });
    links.push({ source, target, ...(paused && { paused: true }) });
  }
  return links;
}

/** Local preferences may outlive tools. Portable files must be complete before we open anything. */
export function readWorkspaceData(
  value: unknown,
  slugs: ReadonlySet<string>,
  limit: number,
  strict = true,
): Omit<SavedWorkspace, "id"> | null {
  if (!isRecord(value) || typeof value.name !== "string" || !Array.isArray(value.windows)) return null;
  const name = value.name.trim();
  if (!isWorkspaceName(name) || (strict && value.windows.length > limit)) return null;
  const windows: WorkspaceWindow[] = [];
  const seen = new Set<string>();
  for (const item of value.windows) {
    if (windows.length >= limit) break;
    if (!isRecord(item) || typeof item.slug !== "string" || !slugs.has(item.slug)) continue;
    const bounds = readFractionBounds(item.bounds);
    if (!bounds || (item.mode !== "normal" && item.mode !== "maximized" && item.mode !== "minimized")) continue;
    const instance = item.instance === undefined ? 1 : item.instance;
    if (typeof instance !== "number" || !Number.isSafeInteger(instance) || instance < 1 || instance >= Number.MAX_SAFE_INTEGER) continue;
    const key = `${item.slug}#${instance}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const groupId = typeof item.groupId === "string" && deskGroupIdKept(item.groupId) ? item.groupId : undefined;
    const dock = item.mode !== "maximized" ? readDock(item.dock) : undefined;
    const previousBounds = readFractionBounds(item.previousBounds);
    const before = item.mode === "minimized" && (item.modeBeforeMinimize === "normal" || item.modeBeforeMinimize === "maximized")
      ? item.modeBeforeMinimize : undefined;
    const metadata = windowMetadata(item);
    if (strict && (item.groupId !== groupId || item.dock !== dock || item.modeBeforeMinimize !== before ||
        (item.previousBounds !== undefined && !previousBounds) ||
        (item.tabActive !== undefined && (typeof item.tabActive !== "boolean" || !groupId)) ||
        item.customTitle !== metadata.customTitle || item.tabColor !== metadata.tabColor ||
        item.opacity !== metadata.opacity || (item.alwaysOnTop !== undefined && typeof item.alwaysOnTop !== "boolean") ||
        (item.tabPinned !== undefined && typeof item.tabPinned !== "boolean"))) return null;
    windows.push({
      slug: item.slug,
      bounds,
      mode: item.mode,
      ...(item.instance !== undefined && { instance }),
      ...(dock && { dock }),
      ...(previousBounds && { previousBounds }),
      ...(before && { modeBeforeMinimize: before }),
      ...(groupId && { groupId }),
      ...(groupId && typeof item.tabActive === "boolean" && { tabActive: item.tabActive }),
      ...metadata,
    });
  }
  // Filtering a retired tool shifts subsequent indices. Never redirect a link to its neighbour.
  if (windows.length !== value.windows.length) return strict ? null : { name, windows };
  const links = readWorkspaceLinks(value.links, windows);
  const active = value.activeIndex;
  const activeIndex = typeof active === "number" && Number.isInteger(active) && windows[active] && windows[active].mode !== "minimized"
    ? active : undefined;
  if (strict && (!links || activeIndex !== active)) return null;
  return {
    name,
    windows,
    ...(activeIndex !== undefined && { activeIndex }),
    ...(links?.length && { links }),
  };
}

function readWorkspaces(value: unknown, slugs: ReadonlySet<string>): SavedWorkspace[] {
  if (!Array.isArray(value)) return [];
  const result: SavedWorkspace[] = [];
  const ids = new Set<string>();
  for (const candidate of value) {
    if (workspaceListFull(result.length)) break;
    if (!isRecord(candidate) || typeof candidate.id !== "string" || !isWorkspaceId(candidate.id) || ids.has(candidate.id)) continue;
    const workspace = readWorkspaceData(candidate, slugs, MAX_WORKSPACE_WINDOWS, false);
    if (!workspace?.windows.length) continue;
    ids.add(candidate.id);
    result.push({ id: candidate.id, ...workspace });
  }
  return result;
}

/** One portable layout, never the live desktop, preferences, window ids or tool data. */
export function portableWorkspace(workspace: Omit<SavedWorkspace, "id">): Omit<SavedWorkspace, "id"> {
  const groups = new Map<string, string>();
  const windows = workspace.windows.map((window) => {
    const { slug, mode, instance, bounds, groupId, tabActive, previousBounds, modeBeforeMinimize, dock } = window;
    if (groupId && !groups.has(groupId)) groups.set(groupId, `group-${groups.size + 1}`);
    return {
      slug, mode, instance, bounds: readBounds(bounds)!,
      previousBounds: previousBounds && readBounds(previousBounds)!,
      modeBeforeMinimize, dock,
      ...(groupId && { groupId: groups.get(groupId), tabActive: tabActive === true }),
      ...windowMetadata(window),
    };
  });
  const links = workspace.links?.map(({ source, target, paused }) => ({ source, target, ...(paused && { paused: true }) }));
  return { name: workspace.name, windows, activeIndex: workspace.activeIndex, links };
}

export function serializeWorkspace(workspace: Omit<SavedWorkspace, "id">): string {
  return JSON.stringify({ format: "mydevtools.workspace", v: 1, ...portableWorkspace(workspace) }, null, 2);
}

export const WORKSPACE_FILE_LIMIT = 64 * 1024;

/** Import only complete, recognized layouts. Imported identifiers never replace local saves. */
export function parseWorkspace(raw: string, slugs: ReadonlySet<string>): SavedWorkspace | null {
  if (raw.length > WORKSPACE_FILE_LIMIT) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(parsed) || parsed.format !== "mydevtools.workspace" || parsed.v !== 1) return null;
  const workspace = readWorkspaceData(parsed, slugs, MAX_WORKSPACE_WINDOWS);
  return workspace?.windows.length ? { id: crypto.randomUUID(), ...workspace } : null;
}

/** Saved layout window side, as a fraction of the desk. Exactly 1 stays. A larger side is refused. */
export const LAYOUT_FRACTION_SIDE = 1;

/** True when a saved window side is larger than the desk. Exactly 1 stays. Zero is not too large. */
export function layoutFractionSideTooLarge(side: number): boolean {
  return side > LAYOUT_FRACTION_SIDE;
}

/** Saved layout window origin below the desk. Exactly 0 stays. A negative origin is refused. */
export const LAYOUT_FRACTION_ORIGIN_MIN = 0;

/** True when a saved window origin is above the desk's near edge. Exactly 0 stays. */
export function layoutFractionOriginNegative(origin: number): boolean {
  return origin < LAYOUT_FRACTION_ORIGIN_MIN;
}

/** Saved layout window origin, as a fraction of the desk. Exactly 1 stays. A larger origin is refused. */
export const LAYOUT_FRACTION_ORIGIN = 1;

/** True when a saved window origin is past the far edge. Exactly 1 stays. A negative origin is not too large. */
export function layoutFractionOriginTooLarge(origin: number): boolean {
  return origin > LAYOUT_FRACTION_ORIGIN;
}

/** How far origin plus side may pass the far edge. Exactly 1.001 stays. A larger sum is refused. */
export const LAYOUT_FRACTION_SLACK = 1.001;

/** True when origin plus side passes the slack. Exactly 1.001 stays. */
export function layoutFractionSumTooLarge(sum: number, slack = LAYOUT_FRACTION_SLACK): boolean {
  return sum > slack;
}

function readFractionBounds(value: unknown): Bounds | null {
  const bounds = readBounds(value);
  if (!bounds) return null;
  if (layoutFractionOriginNegative(bounds.x) || layoutFractionOriginNegative(bounds.y) || layoutFractionSideTooLarge(bounds.width) || layoutFractionSideTooLarge(bounds.height)) return null;
  if (layoutFractionOriginTooLarge(bounds.x) || layoutFractionOriginTooLarge(bounds.y)) return null;
  if (layoutFractionSumTooLarge(bounds.x + bounds.width) || layoutFractionSumTooLarge(bounds.y + bounds.height)) return null;
  return bounds;
}

export function serializePrefs(prefs: DeskPrefs): string {
  return JSON.stringify({ v: 1, ...prefs, knownWidgets: [...WIDGET_IDS] });
}

/**
 * Group id of an open desk window in the saved layout.
 * Exactly 1 and exactly 128 allowed characters are kept.
 * A longer id drops the group and leaves the window. This is not the 64-character group id inside a saved layout scenario.
 */
export const OPEN_WINDOW_GROUP_ID_MAX = 128;

/** True when an open-window group id is 1 to 128 letters, digits, "_" or "-". */
export function openWindowGroupIdKept(id: string): boolean {
  return id.length >= 1 && id.length <= OPEN_WINDOW_GROUP_ID_MAX && !/[^A-Za-z0-9_-]/.test(id);
}

/** Smallest tool instance kept on an open window. Exactly 1 stays. Zero falls back to 1. */
export const OPEN_WINDOW_INSTANCE_MIN = 1;

/** A positive integer instance stays. Zero, a negative, a fraction, and a missing value become 1. */
export function openWindowInstance(value: unknown): number {
  return typeof value === "number" && Number.isInteger(value) && value >= OPEN_WINDOW_INSTANCE_MIN ? value : OPEN_WINDOW_INSTANCE_MIN;
}

/** A folder window stores instance 1. A tool window keeps the instance it already resolved. */
export function openWindowKindInstance(kind: string, instance: number): number {
  return kind === "folder" ? OPEN_WINDOW_INSTANCE_MIN : instance;
}

function readWindow(value: unknown, slugs: ReadonlySet<string>, categories: ReadonlySet<string>): DeskWindow | null {
  if (!isRecord(value) || typeof value.id !== "string" || !value.id) return null;
  if (value.kind !== "tool" && value.kind !== "folder") return null;
  if (typeof value.slug !== "string") return null;
  if (value.kind === "tool" && !slugs.has(value.slug)) return null;
  if (value.kind === "folder" && !categories.has(value.slug)) return null;
  const bounds = readBounds(value.bounds);
  if (!bounds) return null;
  const mode = value.mode === "minimized" || value.mode === "maximized" ? value.mode : "normal";
  const dock = readDock(value.dock);
  const previous = readBounds(value.previousBounds) ?? undefined;
  const instance = openWindowInstance(value.instance);
  const modeBefore = value.modeBeforeMinimize === "maximized" ? "maximized" : value.modeBeforeMinimize === "normal" ? "normal" : undefined;
  return {
    id: value.id,
    kind: value.kind,
    slug: value.slug,
    tabActive: value.tabActive === true ? true : undefined,
    groupId: typeof value.groupId === "string" && openWindowGroupIdKept(value.groupId) ? value.groupId : undefined,
    instance: openWindowKindInstance(value.kind, instance),
    ...windowMetadata(value),
    bounds,
    previousBounds: previous,
    mode,
    modeBeforeMinimize: mode === "minimized" ? modeBefore : undefined,
    dock: mode === "maximized" ? undefined : dock,
    z: finite(value.z) ? value.z : 1,
  };
}

/** `null` means the payload is unusable and the desk should start empty. */
export function parseLayout(raw: string | null, slugs: ReadonlySet<string>, categories: ReadonlySet<string>): (DeskState & { links?: WindowLink[] }) | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(parsed) || parsed.v !== 1 || !Array.isArray(parsed.windows)) return null;
  const seen = new Set<string>();
  const active = readWindowSet(parsed.windows, parsed.activeId, slugs, categories, seen);
  const state: DeskState & { links?: WindowLink[] } = active;
  const virtual = parsed.virtual;
  let intact = active.windows.length === parsed.windows.length;
  if (isRecord(virtual) && Array.isArray(virtual.others)) {
    const name = typeof virtual.name === "string" && isWorkspaceName(virtual.name) ? virtual.name : "";
    const others: VirtualDesktop[] = [];
    for (const desk of virtual.others) {
      if (others.length >= MAX_DESKTOPS - 1) break;
      if (!isRecord(desk) || !Array.isArray(desk.windows) || typeof desk.name !== "string") continue;
      if (desk.name && !isWorkspaceName(desk.name)) continue;
      const set = readWindowSet(desk.windows, desk.activeId, slugs, categories, seen);
      intact &&= set.windows.length === desk.windows.length;
      others.push({ name: desk.name, ...set });
    }
    intact &&= others.length === virtual.others.length;
    const index = typeof virtual.index === "number" && Number.isInteger(virtual.index)
      ? Math.min(Math.max(0, virtual.index), others.length) : 0;
    state.virtual = { name, index, others };
  }
  if (intact && Array.isArray(parsed.links) && parsed.links.length) {
    const windows = layoutWindows(state);
    const links = readWorkspaceLinks(parsed.links, windows);
    if (links) state.links = restoreLinks(links, windows.map((window) => window.id));
  }
  return state;
}

/** Window ids are global to the page. Tool instances and category folders are local to one desktop. */
function readWindowSet(
  items: unknown[],
  selected: unknown,
  slugs: ReadonlySet<string>,
  categories: ReadonlySet<string>,
  seen: Set<string>,
): WindowSet {
  const folders = new Set<string>();
  const tools = new Set<string>();
  const windows: DeskWindow[] = [];
  for (const item of items) {
    const window = readWindow(item, slugs, categories);
    if (!window || seen.has(window.id)) continue;
    if (window.kind === "folder") {
      if (folders.has(window.slug)) continue;
      folders.add(window.slug);
    } else {
      const key = `${window.slug}#${window.instance}`;
      if (tools.has(key)) continue;
      tools.add(key);
    }
    seen.add(window.id);
    windows.push(window);
  }
  const activeId = typeof selected === "string" && windows.some((window) => window.id === selected) ? selected : null;
  return { windows, activeId, concealed: false };
}

function savedWindowSet(state: WindowSet) {
  const windows = state.windows.map((window) => ({
    id: window.id,
    kind: window.kind,
    slug: window.slug,
    tabActive: window.tabActive,
    groupId: window.groupId,
    instance: window.instance,
    ...windowMetadata(window),
    bounds: readBounds(window.bounds),
    previousBounds: window.previousBounds && readBounds(window.previousBounds),
    mode: window.mode,
    modeBeforeMinimize: window.modeBeforeMinimize,
    dock: window.dock,
    z: window.z,
  }));
  return { activeId: state.activeId, windows };
}

function layoutWindows(state: DeskState): DeskWindow[] {
  return state.virtual ? state.windows.concat(...state.virtual.others.map((desk) => desk.windows)) : state.windows;
}

export function serializeLayout(state: DeskState, links: readonly WindowLink[] = []): string {
  const virtual = state.virtual && {
    index: state.virtual.index,
    name: state.virtual.name,
    others: state.virtual.others.map((desk) => ({ name: desk.name, ...savedWindowSet(desk) })),
  };
  const edges = links.length ? captureLinks(links, layoutWindows(state).map((window) => window.id)) : undefined;
  return JSON.stringify({ v: 1, ...savedWindowSet(state), virtual, links: edges });
}
