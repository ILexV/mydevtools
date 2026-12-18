/**
 * Named desk layouts and the favorites/recent widget column.
 * A layout stores individual tool windows as fractions of the stage.
 * Typed text, files, query strings and live window ids stay out of the layout.
 * The desk clipboard keeps a copy of exactly 1_000_000 characters.
 */

import { normalizeBounds } from "./bounds.ts";
import type { Bounds, DeskSize, DeskWindow, WindowMetadata, WindowMode } from "./types.ts";
import type { WindowLink } from "./links.ts";
import { windowMetadata } from "./window-meta.ts";

export const WIDGET_IDS = ["favorites", "recent", "clipboard"] as const;
export type WidgetId = (typeof WIDGET_IDS)[number];
export const DEFAULT_WIDGETS: readonly WidgetId[] = ["favorites", "recent", "clipboard"];

/** Saved desk layouts. Exactly 16 can exist. The next layout is left out. */
export const MAX_WORKSPACES = 16;

/** True when another saved layout would pass the cap. Exactly 16 layouts fill the list. One more is left out. */
export function workspaceListFull(count: number): boolean {
  return count >= MAX_WORKSPACES;
}
/** Windows stored in one layout. Exactly 16 are kept. One more is left out. */
export const MAX_WORKSPACE_WINDOWS = 16;

/** True when another window would pass the layout cap. Exactly 16 windows fill the layout. One more is left out. */
export function workspaceWindowListFull(count: number): boolean {
  return count >= MAX_WORKSPACE_WINDOWS;
}
/** Characters in a workspace name. Exactly 80 are kept. One more is rejected. The count is JavaScript string length. */
export const MAX_WORKSPACE_NAME = 80;

/** Characters kept in the desk clipboard. One more is left out. */
export const CLIP_MAX_CHARS = 1_000_000;

/**
 * A desk clipboard copy of exactly 1_000_000 characters is kept.
 * One extra character, or text that is only whitespace, is left out.
 * The count is JavaScript string length.
 */
export function clipboardTextRejected(text: string): boolean {
  return !text.trim() || text.length > CLIP_MAX_CHARS;
}

/**
 * Copies kept on the desk clipboard, newest first.
 * Exactly 20 stay. One more is clamped back to 20.
 * This is not the 1_000_000 character cap on one copy.
 */
export const DESK_CLIP_LIMIT = 20;

/** How many clipboard copies stay. Exactly 20 stay. One more is clamped back to 20. A fraction is kept. A negative count stays negative. */
export function deskClipCount(count: number): number {
  return Math.min(count, DESK_CLIP_LIMIT);
}

export interface WorkspaceWindow extends WindowMetadata {
  slug: string;
  /** Older layouts and starter scenarios have only one instance per slug. */
  instance?: number;
  /** Shares of the stage: x and y from the top-left, each edge inside 0–1. */
  bounds: Bounds;
  previousBounds?: Bounds;
  dock?: DeskWindow["dock"];
  mode: WindowMode;
  modeBeforeMinimize?: DeskWindow["modeBeforeMinimize"];
  /** Stable only inside this saved layout; matching values restore grouped tabs. */
  groupId?: string;
  tabActive?: boolean;
}

/** Endpoints are positions in the exported window list, never runtime ids. */
export interface WorkspaceLink {
  source: number;
  target: number;
  paused?: boolean;
}

export interface SavedWorkspace {
  id: string;
  name: string;
  windows: WorkspaceWindow[];
  activeIndex?: number;
  links?: WorkspaceLink[];
}

/**
 * Saved layout id. Exactly 1 and exactly 64 characters are kept.
 * The characters are letters, digits, "_" and "-". One more character is refused.
 */
export const WORKSPACE_ID_MAX = 64;

/**
 * Ready-made desk scenarios (starter layouts) shipped with the site: a task such as
 * API debugging or release verification opens its tools side by side in one click.
 * Names and hints are locale keys in `desktop.json`; nothing is stored until the person saves.
 */
export interface BuiltinWorkspace {
  id: string;
  nameKey: string;
  hintKey: string;
  slugs: readonly string[];
}

export const BUILTIN_WORKSPACES: readonly BuiltinWorkspace[] = [
  { id: "api", nameKey: "ScenarioApi", hintKey: "ScenarioApiHint", slugs: ["http-client", "jwt-decoder", "json-beautifier"] },
  { id: "release", nameKey: "ScenarioRelease", hintKey: "ScenarioReleaseHint", slugs: ["hash-calculator", "file-signature"] },
  { id: "data", nameKey: "ScenarioData", hintKey: "ScenarioDataHint", slugs: ["csv-explorer", "data-format-converter", "json-beautifier"] },
  { id: "images", nameKey: "ScenarioImages", hintKey: "ScenarioImagesHint", slugs: ["image-batch", "image-compressor", "image-converter"] },
  { id: "encoding", nameKey: "ScenarioEncoding", hintKey: "ScenarioEncodingHint", slugs: ["base64-encoder", "url-encoder", "hex-encoder", "hash-calculator"] },
  { id: "keys", nameKey: "ScenarioKeys", hintKey: "ScenarioKeysHint", slugs: ["openssh-keys", "x509", "aead-file"] },
  { id: "text", nameKey: "ScenarioText", hintKey: "ScenarioTextHint", slugs: ["regex-tester", "text-diff-viewer", "word-counter"] },
];

/**
 * Tiles 1–4 tools over the stage as shares: one fills it, two split it in halves,
 * three put the first on the left half and stack the rest on the right, four take the quarters.
 */
export function scenarioWindows(slugs: readonly string[]): WorkspaceWindow[] {
  const list = slugs.slice(0, 4);
  const half = (x: number, y: number, height: number): Bounds => ({ x, y, width: 0.5, height });
  const cells: Bounds[][] = [
    [],
    [{ x: 0, y: 0, width: 1, height: 1 }],
    [half(0, 0, 1), half(0.5, 0, 1)],
    [half(0, 0, 1), half(0.5, 0, 0.5), half(0.5, 0.5, 0.5)],
    [half(0, 0, 0.5), half(0.5, 0, 0.5), half(0, 0.5, 0.5), half(0.5, 0.5, 0.5)],
  ];
  const layout = cells[list.length]!;
  return list.map((slug, index) => ({ slug, bounds: layout[index]!, mode: "normal" as const }));
}

/** Back-to-front; a stable sort keeps the tab order within a group. */
export function captureWorkspace(
  windows: readonly DeskWindow[],
  desk: DeskSize,
  ids?: string[],
  limit = MAX_WORKSPACE_WINDOWS,
): WorkspaceWindow[] {
  const chosen = windows.filter((window) => window.kind === "tool").sort((left, right) => left.z - right.z);
  const groupIds = new Map<string, string>();
  const result: WorkspaceWindow[] = [];
  for (const window of chosen) {
    if (result.length >= limit) break;
    const bounds = normalizeBounds(window.bounds, desk);
    if (!bounds) continue;
    const previousBounds = window.previousBounds && normalizeBounds(window.previousBounds, desk);
    let groupId: string | undefined;
    if (window.groupId) {
      groupId = groupIds.get(window.groupId);
      if (!groupId) {
        groupId = `group-${groupIds.size + 1}`;
        groupIds.set(window.groupId, groupId);
      }
    }
    ids?.push(window.id);
    result.push({
      slug: window.slug,
      instance: window.instance,
      bounds,
      mode: window.mode,
      ...(window.dock && { dock: window.dock }),
      ...(previousBounds && { previousBounds }),
      ...(window.modeBeforeMinimize && { modeBeforeMinimize: window.modeBeforeMinimize }),
      ...(groupId ? { groupId, tabActive: window.tabActive === true } : {}),
      ...windowMetadata(window),
    });
  }
  return result;
}

export function captureLinks(links: readonly WindowLink[], ids: readonly string[]): WorkspaceLink[] {
  if (!links.length) return [];
  const indices = new Map(ids.map((id, index) => [id, index]));
  const result: WorkspaceLink[] = [];
  for (const link of links) {
    const source = indices.get(link.sourceId);
    const target = indices.get(link.targetId);
    if (source !== undefined && target !== undefined) {
      result.push({ source, target, ...(link.paused && { paused: true }) });
    }
  }
  return result;
}

export function restoreLinks(links: readonly WorkspaceLink[], ids: readonly string[]): WindowLink[] {
  return links.map(({ source, target, paused }) => ({
    id: `link-${crypto.randomUUID()}`,
    sourceId: ids[source]!,
    targetId: ids[target]!,
    ...(paused && { paused: true }),
  }));
}

/** True for a layout id of 1 to 64 letters, digits, "_" or "-". Empty and one character past 64 are refused. */
export function isWorkspaceId(value: string): boolean {
  return value.length >= 1 && value.length <= WORKSPACE_ID_MAX && !/[^A-Za-z0-9_-]/.test(value);
}

/**
 * A layout name the person typed. Control characters are rejected so the label stays one line.
 * A name of exactly 80 characters is kept. One more character is rejected.
 * A snowman counts as one character. An emoji counts as two.
 */
export function isWorkspaceName(value: string): boolean {
  if (value.length < 1 || value.length > MAX_WORKSPACE_NAME) return false;
  if (value.trim() !== value) return false;
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code <= 0x1f || code === 0x7f) return false;
  }
  return true;
}

/**
 * Drop a widget onto another one. `after` inserts it below the target.
 * The same id, or an id that is not in the column, leaves the order unchanged.
 */
export function moveWidget(order: readonly WidgetId[], id: WidgetId, targetId: WidgetId, after: boolean): WidgetId[] {
  if (id === targetId || !order.includes(id) || !order.includes(targetId)) return [...order];
  const rest = order.filter((widget) => widget !== id);
  const index = rest.indexOf(targetId) + (after ? 1 : 0);
  return [...rest.slice(0, index), id, ...rest.slice(index)];
}

/** Move a widget one step up (-1) or down (+1). The ends of the column stay put. */
export function shiftWidget(order: readonly WidgetId[], id: WidgetId, delta: -1 | 1): WidgetId[] {
  const index = order.indexOf(id);
  const target = order[index + delta];
  if (index < 0 || target === undefined) return [...order];
  return moveWidget(order, id, target, delta === 1);
}

export function isWidgetId(value: unknown): value is WidgetId {
  return value === "favorites" || value === "recent" || value === "clipboard";
}
