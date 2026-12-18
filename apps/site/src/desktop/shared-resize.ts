import { matchingDivider, resizeDivider, sharedDividers, type Divider } from "./tiling.ts";
import type { Bounds, DeskState, ResizeEdge } from "./types.ts";
import "./window-layout.css";

export function placeBox(node: HTMLElement, box: Bounds): void {
  node.style.left = `${box.x}px`;
  node.style.top = `${box.y}px`;
  node.style.width = `${box.width}px`;
  node.style.height = `${box.height}px`;
}

export function createDividers(
  host: HTMLElement,
  windows: ReadonlyMap<string, HTMLElement>,
  label: string,
  commit: (id: string, changes: Map<string, Bounds>, cells: Bounds[]) => void,
) {
  let seams: Divider[] = [];
  const handles: HTMLElement[] = [];
  let activeId: string | null = null;
  let previous: DeskState | undefined;

  function apply(seam: Divider, delta: number, id?: string): void {
    // Include adjacent, unchanged columns when remembering a custom split.
    const changes = resizeDivider(seam, delta);
    const group = new Map(changes);
    for (const key of group.keys()) {
      for (const adjacent of seams) {
        if (!adjacent.before.some((item) => item.id === key) && !adjacent.after.some((item) => item.id === key)) continue;
        for (const item of [...adjacent.before, ...adjacent.after]) {
          if (!group.has(item.id)) group.set(item.id, item.bounds);
        }
      }
    }
    const cells = [...group.values()].sort((a, b) => a.y - b.y || a.x - b.x);
    commit(id ?? (activeId && changes.has(activeId) ? activeId : seam.before[0]!.id), changes, cells);
  }

  function start(event: PointerEvent, seam: Divider, id?: string): void {
    const handle = event.currentTarget as HTMLElement;
    const divider = handles[seams.indexOf(seam)]!;
    const horizontal = seam.axis === "x";
    const position = horizontal ? "left" : "top";
    const size = horizontal ? "width" : "height";
    const origin = horizontal ? event.clientX : event.clientY;
    const participants = [...seam.before, ...seam.after];
    const nodes = participants.map((item) => windows.get(item.id)!);
    let delta = 0;
    event.preventDefault();
    handle.setPointerCapture(event.pointerId);
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== event.pointerId) return;
      const offset = (horizontal ? ev.clientX : ev.clientY) - origin;
      const next = Math.min(seam.max, Math.max(seam.min, offset));
      if (next === delta) return;
      delta = next;
      host.classList.add("is-splitting");
      divider.classList.add("is-dragging");
      divider.style[position] = `${seam.area[seam.axis] + delta}px`;
      for (const [index, node] of nodes.entries()) {
        const bounds = participants[index]!.bounds;
        const after = index >= seam.before.length;
        node.style[size] = `${bounds[size] + (after ? -delta : delta)}px`;
        if (after) node.style[position] = `${bounds[seam.axis] + delta}px`;
      }
    };
    const finish = (ev: PointerEvent) => {
      if (ev.pointerId !== event.pointerId) return;
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", finish);
      handle.removeEventListener("pointercancel", finish);
      handle.removeEventListener("lostpointercapture", finish);
      host.classList.remove("is-splitting");
      divider.classList.remove("is-dragging");
      if (!delta) return;
      if (ev.type === "pointerup" && seams.includes(seam)) apply(seam, delta, id);
      else {
        if (seams.includes(seam)) placeBox(divider, seam.area);
        for (const [i, node] of nodes.entries()) {
          const record = previous?.windows.find((item) => item.id === participants[i]!.id);
          if (record?.mode === "normal") placeBox(node, record.bounds);
        }
      }
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", finish);
    handle.addEventListener("pointercancel", finish);
    handle.addEventListener("lostpointercapture", finish);
  }

  function makeHandle(index: number): HTMLElement {
    const handle = document.createElement("div");
    handle.className = "desk-divider";
    handle.role = "separator";
    handle.tabIndex = 0;
    handle.title = label;
    handle.setAttribute("aria-label", label);
    handle.addEventListener("pointerdown", (event) => {
      if (event.button === 0 && event.isPrimary) start(event, seams[index]!);
    });
    handle.addEventListener("dblclick", () => apply(seams[index]!, seams[index]!.equal));
    handle.addEventListener("keydown", (event) => {
      const seam = seams[index]!;
      const x = seam.axis === "x";
      let delta: number;
      if (event.key === (x ? "ArrowLeft" : "ArrowUp")) delta = -16;
      else if (event.key === (x ? "ArrowRight" : "ArrowDown")) delta = 16;
      else if (event.key === "Home") delta = seam.min;
      else if (event.key === "End") delta = seam.max;
      else if (event.key === "Enter") delta = seam.equal;
      else return;
      event.preventDefault();
      event.stopPropagation();
      apply(seam, delta);
    });
    host.append(handle);
    handles.push(handle);
    return handle;
  }

  host.addEventListener("dblclick", (event) => {
    const edge = (event.target as HTMLElement).closest<HTMLElement>(".desk-resize");
    const id = edge?.closest<HTMLElement>(".desk-window")?.dataset.activeId;
    if (!edge || !id) return;
    const side = (["n", "s", "w", "e"] as const).find((side) => edge.classList.contains(`edge-${side}`));
    const seam = side && matchingDivider(seams, id, side);
    if (seam) apply(seam, seam.equal, id);
  });

  return {
    sync(state: DeskState) {
      if (previous === state) return;
      previous = state;
      activeId = state.activeId;
      seams = state.concealed ? [] : sharedDividers(state.windows.filter((item) =>
        item.mode === "normal" && (!item.groupId || item.tabActive)));
      while (handles.length > seams.length) handles.pop()!.remove();
      for (const [i, seam] of seams.entries()) {
        const handle = handles[i] ?? makeHandle(i);
        handle.dataset.divider = seam.axis;
        handle.setAttribute("aria-orientation", seam.axis === "x" ? "vertical" : "horizontal");
        handle.setAttribute("aria-valuenow", String(Math.round(seam.area[seam.axis])));
        handle.setAttribute("aria-valuemin", String(Math.round(seam.area[seam.axis] + seam.min)));
        handle.setAttribute("aria-valuemax", String(Math.round(seam.area[seam.axis] + seam.max)));
        handle.style.zIndex = String(Math.min(...seam.before.map((item) => item.z), ...seam.after.map((item) => item.z)));
        placeBox(handle, seam.area);
      }
    },
    resize(event: PointerEvent, id: string, edge: ResizeEdge): boolean {
      const seam = matchingDivider(seams, id, edge);
      if (!seam) return false;
      start(event, seam, id);
      return true;
    },
  };
}
