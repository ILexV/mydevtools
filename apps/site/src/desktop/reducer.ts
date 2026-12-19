/**
 * Desktop window manager. Minimizing and "show desktop" keep the window record
 * so the iframe stays mounted and the user's input survives. A second open of
 * the same tool activates the existing window; `fresh` opens another copy.
 * Category folders are single-instance.
 */

import { clampBounds, dockBounds, splitPair } from "./bounds.ts";
import type { Bounds, DeskSize, DeskState, DeskWindow, Dock, SplitRatio } from "./types.ts";
import { emptyDesk, MAX_DESKTOPS, type VirtualDesktop, type WindowSet } from "./types.ts";
import { isWorkspaceName } from "./workspaces.ts";

export type OpenTool = {
  type: "open-tool";
  id: string;
  slug: string;
  instance: number;
  bounds: Bounds;
  fresh: boolean;
};

export type OpenFolder = {
  type: "open-folder";
  id: string;
  category: string;
  bounds: Bounds;
};

export type DeskAction =
  | { type: "new-desktop" | "rename-desktop"; name: string }
  | { type: "switch-desktop"; index: number }
  | { type: "remove-desktop" }
  | { type: "move-to-desktop"; index: number; id: string }
  | OpenTool
  | OpenFolder
  | { type: "activate"; id: string }
  | { type: "minimize"; id: string }
  | { type: "minimize-others"; id: string }
  | { type: "window-style"; id: string; style: Pick<DeskWindow, "alwaysOnTop" | "opacity"> }
  | { type: "maximize"; id: string }
  | { type: "restore"; id: string }
  | { type: "close"; id: string }
  | { type: "close-many"; ids: string[] }
  | { type: "group"; id: string; targetId: string }
  | { type: "ungroup"; id: string; bounds: Bounds }
  | { type: "move"; id: string; bounds: Bounds }
  | { type: "fit-content"; id: string; bounds: Bounds }
  | { type: "dock"; id: string; side: Dock; desk: DeskSize }
  | { type: "tile"; id: string; companionId: string; ratio: SplitRatio; desk: DeskSize }
  | { type: "arrange"; id: string; bounds: ReadonlyMap<string, Bounds> }
  | { type: "clamp"; desk: DeskSize }
  | { type: "conceal" }
  | { type: "reveal" }
  | { type: "hydrate"; state: DeskState }
  | {
      type: "apply-workspace";
      /** When true, other frames close. When false, an open tool keeps its iframe and only moves. */
      replace: boolean;
      activeIndex?: number;
      windows: Omit<DeskWindow, "kind" | "z">[];
    };

function normalize(windows: readonly DeskWindow[]): DeskWindow[] {
  const groups = new Map<string, number>();
  const ordered = [...windows].sort((a, b) =>
    Number(!!a.alwaysOnTop) - Number(!!b.alwaysOnTop) || a.z - b.z || a.id.localeCompare(b.id));
  for (const window of ordered) {
    const key = window.groupId ?? window.id;
    if (!groups.has(key)) groups.set(key, groups.size + 1);
  }
  return windows.map((window) => {
    const z = groups.get(window.groupId ?? window.id)!;
    return window.z === z ? window : { ...window, z };
  });
}

function withWindows(windows: DeskWindow[], activeId: string | null, concealed: boolean): DeskState {
  const next = normalize(windows);
  const active = next.some((window) => window.id === activeId) ? activeId : null;
  return { windows: next, activeId: active, concealed };
}

function highest(windows: readonly DeskWindow[]): number {
  return windows.reduce((max, window) => Math.max(max, window.z), 0);
}


function nextVisible(windows: readonly DeskWindow[], exceptId: string): string | null {
  const closing = windows.find((window) => window.id === exceptId);
  if (closing?.groupId) {
    const sibling = windows.find((window) => window.id !== exceptId && window.groupId === closing.groupId && window.mode !== "minimized");
    if (sibling) return sibling.id;
  }
  const visible = windows
    .filter((window) => window.id !== exceptId && window.mode !== "minimized" && (!window.groupId || window.tabActive))
    .sort((a, b) => b.z - a.z);
  return visible[0]?.id ?? null;
}

function remember(window: DeskWindow): Bounds {
  return window.previousBounds ?? window.bounds;
}

function groupKey(window: DeskWindow): string {
  return window.groupId ?? window.id;
}

function groupIds(windows: readonly DeskWindow[], id: string): Set<string> {
  const target = windows.find((window) => window.id === id);
  if (!target) return new Set();
  const key = groupKey(target);
  return new Set(windows.filter((window) => groupKey(window) === key).map((window) => window.id));
}

function raiseGroup(windows: readonly DeskWindow[], id: string): DeskWindow[] {
  const ids = groupIds(windows, id);
  const top = highest(windows) + 1;
  return windows.map((window) => (ids.has(window.id) ? { ...window, z: top } : window));
}

function mapGroup(
  windows: readonly DeskWindow[],
  id: string,
  update: (window: DeskWindow) => DeskWindow,
): DeskWindow[] {
  const ids = groupIds(windows, id);
  return windows.map((window) => (ids.has(window.id) ? update(window) : window));
}

function minimized(window: DeskWindow): DeskWindow {
  if (window.mode === "minimized") return window;
  return { ...window, mode: "minimized", modeBeforeMinimize: window.mode };
}

function cleanSingleTabGroups(windows: readonly DeskWindow[]): DeskWindow[] {
  const groups = new Map<string, DeskWindow[]>();
  for (const window of windows) {
    if (!window.groupId) continue;
    const members = groups.get(window.groupId);
    if (members) members.push(window);
    else groups.set(window.groupId, [window]);
  }
  const selected = new Map<string, DeskWindow>();
  for (const [id, members] of groups) selected.set(id, members.find((member) => member.tabActive) ?? members[0]!);
  return windows.map((window) => {
    if (!window.groupId) return window.tabActive ? { ...window, tabActive: undefined } : window;
    if (groups.get(window.groupId)?.length === 1) return { ...window, groupId: undefined, tabActive: undefined };
    const frame = selected.get(window.groupId)!;
    return { ...window, tabActive: frame.id === window.id, alwaysOnTop: frame.alwaysOnTop, opacity: frame.opacity };
  });
}

function findTool(windows: readonly DeskWindow[], slug: string): DeskWindow | undefined {
  return [...windows]
    .filter((window) => window.kind === "tool" && window.slug === slug)
    .sort((a, b) => b.z - a.z)[0];
}

function activateRecord(windows: DeskWindow[], id: string): DeskWindow[] {
  const ids = groupIds(windows, id);
  return raiseGroup(windows, id).map((window) => {
    if (!ids.has(window.id)) return window;
    const mode = window.mode === "minimized" ? (window.modeBeforeMinimize ?? "normal") : window.mode;
    return {
      ...window,
      tabActive: window.groupId ? window.id === id : undefined,
      mode,
      modeBeforeMinimize: window.mode === "minimized" ? undefined : window.modeBeforeMinimize,
    };
  });
}

export function orderedDesktops(state: DeskState): VirtualDesktop[] {
  const others = state.virtual?.others.slice() ?? [];
  const { windows, activeId, concealed } = state;
  others.splice(state.virtual?.index ?? 0, 0, { name: state.virtual?.name ?? "", windows, activeId, concealed });
  return others;
}

/** Consumes the temporary ordered list, parking every desktop except the selected one. */
function selectDesktop(desktops: VirtualDesktop[], index: number): DeskState {
  const { name, windows, activeId, concealed } = desktops.splice(index, 1)[0]!;
  return { windows, activeId, concealed, virtual: { name, index, others: desktops } };
}

/** Move windows without changing their iframe ids. Copies may have the same instance on different desktops. */
function mergeDesktop(target: VirtualDesktop, incoming: DeskWindow[], activeId: string | null): VirtualDesktop {
  const top = highest(target.windows);
  const instances = new Map<string, number>();
  for (const window of target.windows) {
    instances.set(window.slug, Math.max(instances.get(window.slug) ?? 0, window.instance));
  }
  const moved = incoming.map((window) => {
    const instance = Math.max(window.instance, (instances.get(window.slug) ?? 0) + 1);
    instances.set(window.slug, instance);
    return { ...window, instance, z: top + window.z };
  });
  return { name: target.name, ...withWindows([...target.windows, ...moved], activeId ?? target.activeId, false) };
}

export function desktopReducer(state: DeskState, action: DeskAction): DeskState {
  const index = state.virtual?.index ?? 0;
  switch (action.type) {
    case "new-desktop":
    case "rename-desktop": {
      const desktops = orderedDesktops(state);
      if (!isWorkspaceName(action.name) || desktops.some((desk) => desk.name === action.name)) return state;
      if (action.type === "rename-desktop") {
        desktops[index]!.name = action.name;
        return selectDesktop(desktops, index);
      }
      if (desktops.length >= MAX_DESKTOPS) return state;
      desktops.push({ ...emptyDesk, name: action.name });
      return selectDesktop(desktops, desktops.length - 1);
    }
    case "switch-desktop":
    case "move-to-desktop": {
      const desktops = orderedDesktops(state);
      const target = desktops[action.index];
      if (!target || index === action.index) return state;
      if (action.type === "move-to-desktop") {
        const ids = groupIds(state.windows, action.id);
        if (!ids.size) return state;
        const moving = state.windows.filter((window) => ids.has(window.id));
        desktops[index] = { name: desktops[index]!.name, ...reduceWindows(state, { type: "close-many", ids: [...ids] }) };
        desktops[action.index] = mergeDesktop(target, moving, action.id);
      }
      return selectDesktop(desktops, action.index);
    }
    case "remove-desktop": {
      if (!state.virtual?.others.length) return state;
      const desktops = state.virtual.others.slice();
      const next = Math.max(0, index - 1);
      desktops[next] = mergeDesktop(desktops[next]!, state.windows, state.activeId);
      return selectDesktop(desktops, next);
    }
    case "activate": {
      if (!state.virtual || state.windows.some((window) => window.id === action.id)) break;
      const desktops = orderedDesktops(state);
      const owner = desktops.findIndex((desk) => desk.windows.some((window) => window.id === action.id));
      if (owner < 0) return state;
      state = selectDesktop(desktops, owner);
      break;
    }
    case "hydrate": {
      const virtual = action.state.virtual;
      const active = withWindows(cleanSingleTabGroups(action.state.windows), action.state.activeId, false);
      if (!virtual) return active;
      const others = virtual.others.map((desk) => ({
        name: desk.name,
        ...withWindows(cleanSingleTabGroups(desk.windows), desk.activeId, false),
      }));
      return { ...active, virtual: { ...virtual, others } };
    }
  }
  const next = reduceWindows(state, action);
  return next === state || !state.virtual ? next : { ...next, virtual: state.virtual };
}

function reduceWindows(state: DeskState, action: DeskAction): WindowSet {
  switch (action.type) {
    case "conceal":
      return state.concealed ? state : { ...state, concealed: true };
    case "reveal":
      return state.concealed ? { ...state, concealed: false } : state;
    case "open-tool": {
      if (!action.fresh) {
        const existing = findTool(state.windows, action.slug);
        if (existing) {
          return withWindows(activateRecord(state.windows, existing.id), existing.id, false);
        }
      }
      const window: DeskWindow = {
        id: action.id,
        kind: "tool",
        slug: action.slug,
        instance: action.instance,
        bounds: action.bounds,
        mode: "normal",
        z: highest(state.windows) + 1,
      };
      return withWindows([...state.windows, window], window.id, false);
    }
    case "open-folder": {
      const existing = state.windows.find((window) => window.kind === "folder" && window.slug === action.category);
      if (existing) {
        return withWindows(activateRecord(state.windows, existing.id), existing.id, false);
      }
      const window: DeskWindow = {
        id: action.id,
        kind: "folder",
        slug: action.category,
        instance: 1,
        bounds: action.bounds,
        mode: "normal",
        z: highest(state.windows) + 1,
      };
      return withWindows([...state.windows, window], window.id, false);
    }
    case "group": {
      const source = state.windows.find((window) => window.id === action.id && window.kind === "tool");
      const target = state.windows.find((window) => window.id === action.targetId && window.kind === "tool");
      if (!source || !target || groupKey(source) === groupKey(target)) return state;
      const sourceIds = groupIds(state.windows, source.id);
      const targetIds = groupIds(state.windows, target.id);
      let groupId = target.groupId ?? `group-${target.id}`;
      if (!target.groupId) {
        // A detached tab can leave its old group behind, even on another desktop.
        const used = new Set<string>();
        for (const desk of orderedDesktops(state)) {
          for (const member of desk.windows) if (member.groupId) used.add(member.groupId);
        }
        for (let suffix = 2; used.has(groupId); suffix++) groupId = `group-${target.id}-${suffix}`;
      }
      const top = highest(state.windows) + 1;
      const windows = state.windows.map((window) => {
        if (!sourceIds.has(window.id) && !targetIds.has(window.id)) return window;
        return {
          ...window,
          groupId,
          tabActive: window.id === source.id,
          bounds: target.bounds,
          previousBounds: target.previousBounds,
          mode: target.mode === "minimized" ? (target.modeBeforeMinimize ?? "normal") : target.mode,
          modeBeforeMinimize: undefined,
          dock: target.dock,
          alwaysOnTop: target.alwaysOnTop,
          opacity: target.opacity,
          z: top,
        };
      });
      return withWindows(windows, source.id, false);
    }
    case "ungroup": {
      const target = state.windows.find((window) => window.id === action.id);
      if (!target?.groupId) return state;
      const siblings = state.windows.filter((window) => window.groupId === target.groupId && window.id !== target.id);
      const windows = state.windows.map((window) =>
        window.id === target.id
          ? {
              ...window,
              groupId: undefined,
              tabActive: undefined,
              bounds: action.bounds,
              previousBounds: undefined,
              mode: "normal" as const,
              modeBeforeMinimize: undefined,
              dock: undefined,
              z: highest(state.windows) + 1,
            }
          : siblings.length === 1 && window.id === siblings[0]!.id
            ? { ...window, groupId: undefined, tabActive: undefined }
            : window,
      );
      return withWindows(cleanSingleTabGroups(windows), target.id, false);
    }
    case "activate": {
      if (!state.windows.some((window) => window.id === action.id)) return state;
      return withWindows(activateRecord(state.windows, action.id), action.id, false);
    }
    case "window-style": {
      const windows = mapGroup(state.windows, action.id, (window) => ({ ...window, ...action.style }));
      return withWindows(windows, state.activeId, state.concealed);
    }
    case "minimize-others": {
      const target = state.windows.find((window) => window.id === action.id);
      if (!target) return state;
      const active = state.activeId === target.id ? state.windows : activateRecord(state.windows, target.id);
      const windows = active.map((window) => groupKey(window) === groupKey(target) ? window : minimized(window));
      return withWindows(windows, target.id, false);
    }
    case "minimize": {
      const target = state.windows.find((window) => window.id === action.id);
      if (!target || target.mode === "minimized") return state;
      const windows = mapGroup(state.windows, action.id, minimized);
      const ids = groupIds(state.windows, action.id);
      const activeId = state.activeId && ids.has(state.activeId) ? nextVisible(windows, action.id) : state.activeId;
      return withWindows(windows, activeId, state.concealed);
    }
    case "maximize": {
      const target = state.windows.find((window) => window.id === action.id);
      if (!target || target.mode === "maximized") return state;
      const previous = target.mode === "normal" && !target.dock ? target.bounds : remember(target);
      const windows = mapGroup(raiseGroup(state.windows, action.id), action.id, (window) => ({
        ...window,
        mode: "maximized" as const,
        dock: undefined,
        previousBounds: previous,
        modeBeforeMinimize: undefined,
      }));
      return withWindows(windows, action.id, false);
    }
    case "restore": {
      const target = state.windows.find((window) => window.id === action.id);
      if (!target) return state;
      if (target.mode === "normal" && !target.dock && target.modeBeforeMinimize === undefined) return state;
      const bounds = target.previousBounds ?? target.bounds;
      const windows = mapGroup(raiseGroup(state.windows, action.id), action.id, (window) => ({
        ...window,
        mode: "normal" as const,
        dock: undefined,
        bounds,
        previousBounds: undefined,
        modeBeforeMinimize: undefined,
      }));
      return withWindows(windows, action.id, false);
    }
    case "fit-content":
    case "move": {
      const ids = groupIds(state.windows, action.id);
      const target = state.windows.find((window) => window.id === action.id);
      if (!target || (action.type === "fit-content" && (target.mode !== "normal" || target.dock))) return state;
      if (
        target.bounds.x === action.bounds.x &&
        target.bounds.y === action.bounds.y &&
        target.bounds.width === action.bounds.width &&
        target.bounds.height === action.bounds.height &&
        target.mode === "normal" &&
        !target.dock
      ) {
        return state;
      }
      const windows = state.windows.map((window) =>
        ids.has(window.id) ? { ...window, bounds: action.bounds, mode: "normal" as const, dock: undefined } : window,
      );
      const changed = windows.some((window, index) => window !== state.windows[index]);
      if (!changed) return state;
      return action.type === "fit-content"
        ? { ...state, windows }
        : withWindows(raiseGroup(windows, action.id), action.id, false);
    }
    case "dock": {
      const target = state.windows.find((window) => window.id === action.id);
      if (!target) return state;
      const bounds = dockBounds(action.desk, action.side);
      const previous = target.mode === "normal" && !target.dock ? target.bounds : remember(target);
      const windows = mapGroup(raiseGroup(state.windows, action.id), action.id, (window) => ({
        ...window,
        mode: "normal" as const,
        dock: action.side,
        bounds,
        previousBounds: previous,
      }));
      return withWindows(windows, action.id, false);
    }
    case "tile": {
      if (action.id === action.companionId) return state;
      const pair = splitPair(action.desk, action.ratio);
      return reduceWindows(state, {
        type: "arrange", id: action.id, bounds: new Map([[action.id, pair.left], [action.companionId, pair.right]]),
      });
    }
    case "arrange": {
      // One transaction: every tab follows its frame; no participant is hidden behind unrelated windows.
      const groups = new Map<string, { id: string; bounds: Bounds }>();
      for (const window of state.windows) {
        const bounds = action.bounds.get(window.id);
        if (bounds) groups.set(groupKey(window), { id: window.id, bounds });
      }
      if (!action.bounds.has(action.id) || groups.size !== action.bounds.size) return state;
      const top = highest(state.windows);
      const windows = state.windows.map((window) => {
        const cell = groups.get(groupKey(window));
        if (!cell) return window;
        return {
          ...window,
          bounds: cell.bounds,
          previousBounds: remember(window),
          mode: "normal" as const,
          modeBeforeMinimize: undefined,
          dock: undefined,
          tabActive: window.groupId ? window.id === cell.id : undefined,
          z: top + (cell.id === action.id ? top + 1 : window.z),
        };
      });
      return withWindows(windows, action.id, false);
    }
    case "close": {
      if (!state.windows.some((window) => window.id === action.id)) return state;
      const activeId = state.activeId === action.id ? nextVisible(state.windows, action.id) : state.activeId;
      return withWindows(cleanSingleTabGroups(state.windows.filter((window) => window.id !== action.id)), activeId, state.concealed);
    }
    case "close-many": {
      const drop = new Set(action.ids);
      const windows = cleanSingleTabGroups(state.windows.filter((window) => !drop.has(window.id)));
      const activeId = windows.some((window) => window.id === state.activeId)
        ? state.activeId
        : (windows.filter((window) => window.mode !== "minimized" && (!window.groupId || window.tabActive)).sort((a, b) => b.z - a.z)[0]?.id ?? null);
      return withWindows(windows, activeId, state.concealed);
    }
    case "apply-workspace": {
      // Match each copy once. Reusing the id keeps an existing iframe (and its input) alive.
      const existing = new Map<string, DeskWindow>();
      if (!action.replace) {
        for (const window of state.windows) {
          if (window.kind === "tool") existing.set(`${window.slug}#${window.instance}`, window);
        }
      }
      const moved = new Set<string>();
      const top = action.replace ? 0 : highest(state.windows);
      const applied = action.windows.map((incoming, index): DeskWindow => {
        const prior = existing.get(`${incoming.slug}#${incoming.instance}`);
        if (prior) moved.add(prior.id);
        return {
          ...incoming,
          kind: "tool",
          id: prior?.id ?? incoming.id,
          previousBounds: incoming.previousBounds ?? (incoming.mode === "maximized" ? incoming.bounds : undefined),
          z: top + index + 1,
        };
      });
      const remaining = action.replace ? [] : state.windows.filter((window) => !moved.has(window.id));
      const cleaned = cleanSingleTabGroups([...remaining, ...applied]);
      const requested = action.activeIndex === undefined ? undefined : applied[action.activeIndex];
      const front = requested ?? applied.findLast((window) => window.mode !== "minimized");
      let activeId = front?.id ?? (action.replace ? null : state.activeId);
      if (front?.groupId) activeId = cleaned.find((window) => window.groupId === front.groupId && window.tabActive)?.id ?? front.id;
      return withWindows(cleaned, activeId, false);
    }
    case "clamp": {
      const windows = state.windows.map((window) => {
        if (window.dock) {
          const bounds = dockBounds(action.desk, window.dock);
          return bounds.x === window.bounds.x &&
            bounds.y === window.bounds.y &&
            bounds.width === window.bounds.width &&
            bounds.height === window.bounds.height
            ? window
            : { ...window, bounds };
        }
        if (window.mode === "maximized") return window;
        const bounds = clampBounds(window.bounds, action.desk);
        const previous = window.previousBounds ? clampBounds(window.previousBounds, action.desk) : undefined;
        if (
          bounds.x === window.bounds.x &&
          bounds.y === window.bounds.y &&
          bounds.width === window.bounds.width &&
          bounds.height === window.bounds.height &&
          previous?.x === window.previousBounds?.x &&
          previous?.y === window.previousBounds?.y &&
          previous?.width === window.previousBounds?.width &&
          previous?.height === window.previousBounds?.height
        ) {
          return window;
        }
        return { ...window, bounds, previousBounds: previous };
      });
      const changed = windows.some((window, index) => window !== state.windows[index]);
      return changed ? withWindows(windows, state.activeId, state.concealed) : state;
    }
    default:
      return state;
  }
}

export { emptyDesk };
