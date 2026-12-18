import { clampBounds } from "./bounds.ts";
import { desktopReducer, orderedDesktops } from "./reducer.ts";
import type { DeskSize, DeskState, DeskWindow } from "./types.ts";

/** The normal group command merges entire frames. Detach only the dragged tab first. */
export function moveTab(state: DeskState, id: string, targetId: string, after: boolean): DeskState {
  const source = state.windows.find((item) => item.id === id);
  const target = state.windows.find((item) => item.id === targetId);
  if (!source?.groupId || !target || target.kind !== "tool" || id === targetId) return state;
  let next = state;
  if (source.groupId !== target.groupId) {
    next = desktopReducer(state, { type: "ungroup", id, bounds: source.bounds });
    next = desktopReducer(next, { type: "group", id, targetId });
  } else if (state.activeId !== id) {
    next = desktopReducer(state, { type: "activate", id });
  }
  const windows = next.windows.slice();
  const [moved] = windows.splice(windows.findIndex((item) => item.id === id), 1);
  windows.splice(windows.findIndex((item) => item.id === targetId) + Number(after), 0, moved!);
  return { ...next, windows };
}

/** Restore into the current desk. Reused instance numbers would lose a copy on the next reload. */
export function reopenWindows(state: DeskState, closed: readonly DeskWindow[], desk: DeskSize): DeskState {
  if (!closed.length) return state;
  const ids = new Set<string>();
  const groups = new Set<string>();
  for (const desktop of orderedDesktops(state)) {
    for (const window of desktop.windows) {
      ids.add(window.id);
      if (window.groupId) groups.add(window.groupId);
    }
  }
  const windows = state.windows.slice();
  const instances = new Set(windows.map((item) => `${item.slug}:${item.instance}`));
  let front: DeskWindow | undefined;
  for (const item of closed) {
    if (ids.has(item.id)) continue;
    let instance = item.instance;
    if (instances.has(`${item.slug}:${instance}`)) {
      instance = 1;
      while (instances.has(`${item.slug}:${instance}`)) instance++;
    }
    instances.add(`${item.slug}:${instance}`);
    // Keep groups restored together, but never join an unrelated frame on this or another desk.
    const groupId = item.groupId && !groups.has(item.groupId) ? item.groupId : undefined;
    const restored = { ...item, instance, groupId, bounds: clampBounds(item.bounds, desk) };
    windows.push(restored);
    if (!front || restored.z > front.z || (restored.z === front.z && restored.tabActive)) front = restored;
  }
  if (!front) return state;
  const next = desktopReducer(state, { type: "hydrate", state: { ...state, windows } });
  return desktopReducer(next, { type: "activate", id: front.id });
}
