import { clampBounds, dockBounds, MIN_WINDOW_HEIGHT, MIN_WINDOW_WIDTH, splitPair } from "./bounds.ts";
import type { Bounds, DeskSize, DeskWindow, ResizeEdge } from "./types.ts";

const GAP = 8;
// Odd stage dimensions and restored fractional coordinates can shift a seam by one pixel.
const TOLERANCE = 1.5;
const MAGNET = 12;

/** Snap opposite edges first, then align the ends of the common edge. */
export function magneticBounds(box: Bounds, neighbors: readonly DeskWindow[], desk: DeskSize): Bounds {
  let dx = Infinity;
  let dy = Infinity;
  for (const { bounds: other } of neighbors) {
    const overlapX = Math.min(box.x + box.width, other.x + other.width) - Math.max(box.x, other.x);
    const overlapY = Math.min(box.y + box.height, other.y + other.height) - Math.max(box.y, other.y);
    const vertical = overlapY > 0 && Math.abs(overlapX + GAP) <= MAGNET;
    const horizontal = overlapX > 0 && Math.abs(overlapY + GAP) <= MAGNET;
    if (!vertical && !horizontal) continue;
    const left = other.x - box.x;
    const top = other.y - box.y;
    const right = left + other.width - box.width;
    const bottom = top + other.height - box.height;
    const x = vertical ? (left > 0 ? left - box.width - GAP : left + other.width + GAP)
      : Math.abs(left) < Math.abs(right) ? left : right;
    const y = horizontal ? (top > 0 ? top - box.height - GAP : top + other.height + GAP)
      : Math.abs(top) < Math.abs(bottom) ? top : bottom;
    if (Math.abs(x) <= MAGNET && Math.abs(x) < Math.abs(dx)) dx = x;
    if (Math.abs(y) <= MAGNET && Math.abs(y) < Math.abs(dy)) dy = y;
  }
  if (dx === Infinity && dy === Infinity) return box;
  return clampBounds({ ...box, x: box.x + (dx === Infinity ? 0 : dx), y: box.y + (dy === Infinity ? 0 : dy) }, desk);
}

export interface Divider {
  axis: "x" | "y";
  before: DeskWindow[];
  after: DeskWindow[];
  area: Bounds;
  min: number;
  max: number;
  equal: number;
}

/** A continuous seam can have one window on one side and several on the other. */
export function sharedDividers(frames: readonly DeskWindow[]): Divider[] {
  const dividers: Divider[] = [];
  for (const axis of ["x", "y"] as const) {
    const cross = axis === "x" ? "y" : "x";
    const length = axis === "x" ? "width" : "height";
    const span = axis === "x" ? "height" : "width";
    const minimum = axis === "x" ? MIN_WINDOW_WIDTH : MIN_WINDOW_HEIGHT;
    for (const before of frames) {
      const a = before.bounds;
      const line = a[axis] + a[length];
      for (const after of frames) {
        const b = after.bounds;
        if (Math.abs(b[axis] - line - GAP) > TOLERANCE) continue;
        const from = Math.max(a[cross], b[cross]);
        const to = Math.min(a[cross] + a[span], b[cross] + b[span]);
        if (to <= from) continue;
        const seam = dividers.find((item) => item.axis === axis && Math.abs(item.area[axis] - line) <= TOLERANCE
          && item.area[cross] <= to + GAP + TOLERANCE && item.area[cross] + item.area[span] >= from - GAP - TOLERANCE);
        const min = minimum - a[length];
        const max = b[length] - minimum;
        if (!seam) {
          const area = axis === "x" ? { x: line, y: from, width: b.x - line, height: to - from }
            : { x: from, y: line, width: to - from, height: b.y - line };
          dividers.push({ axis, before: [before], after: [after], area, min, max, equal: (max + min) / 2 });
          continue;
        }
        if (!seam.before.includes(before)) seam.before.push(before);
        if (!seam.after.includes(after)) seam.after.push(after);
        const start = Math.min(seam.area[cross], from);
        seam.area[span] = Math.max(seam.area[cross] + seam.area[span], to) - start;
        seam.area[cross] = start;
        seam.min = Math.max(seam.min, min);
        seam.max = Math.min(seam.max, max);
        seam.equal = (seam.min + seam.max) / 2;
      }
    }
  }
  return dividers;
}

export function matchingDivider(dividers: readonly Divider[], id: string, edge: ResizeEdge): Divider | undefined {
  if (edge.length !== 1) return;
  return dividers.find((item) => item.axis === (edge === "e" || edge === "w" ? "x" : "y") &&
    (edge === "e" || edge === "s" ? item.before : item.after).some((frame) => frame.id === id));
}

/** The same clamped delta applies to every participant, so the outer edges never move. */
export function resizeDivider(seam: Divider, delta: number): Map<string, Bounds> {
  const shift = Math.max(seam.min, Math.min(delta, seam.max));
  const length = seam.axis === "x" ? "width" : "height";
  const changed = new Map<string, Bounds>();
  for (const { id, bounds } of seam.before) changed.set(id, { ...bounds, [length]: bounds[length] + shift });
  for (const { id, bounds } of seam.after) {
    changed.set(id, { ...bounds, [seam.axis]: bounds[seam.axis] + shift, [length]: bounds[length] - shift });
  }
  return changed;
}

export interface Scheme { key: string; cells: Bounds[] }

/** Offer only arrangements that fit without violating the existing minimum frame size. */
export function layoutSchemes(desk: DeskSize): Scheme[] {
  const space = desk.width - 3 * GAP;
  if (space < 2 * MIN_WINDOW_WIDTH || desk.height < MIN_WINDOW_HEIGHT + 2 * GAP) return [];
  const { left, right } = splitPair(desk, "1:1");
  const layouts: Scheme[] = [{ key: "TileEven", cells: [left, right] }];
  const width = Math.round(space * 0.65);
  if (space - width >= MIN_WINDOW_WIDTH) {
    layouts.push({ key: "SplitWide", cells: [{ ...left, width }, { ...right, x: width + 2 * GAP, width: space - width }] });
  }
  if (desk.height >= 2 * MIN_WINDOW_HEIGHT + 3 * GAP) {
    const primary = Math.min(Math.round(space * 0.6), space - MIN_WINDOW_WIDTH);
    const top = dockBounds(desk, "top-right");
    const bottom = dockBounds(desk, "bottom-right");
    const side = { x: primary + 2 * GAP, width: space - primary };
    layouts.push(
      { key: "SplitPrimary", cells: [{ ...left, width: primary }, { ...top, ...side }, { ...bottom, ...side }] },
      { key: "SplitGrid", cells: [dockBounds(desk, "top-left"), top, dockBounds(desk, "bottom-left"), bottom] },
    );
  }
  for (const count of [3, 4]) {
    const available = desk.width - (count + 1) * GAP;
    if (available < count * MIN_WINDOW_WIDTH) break;
    const cells = Array.from({ length: count }, (_, i) => {
      const start = Math.round(i * available / count);
      return { ...left, x: start + (i + 1) * GAP, width: Math.round((i + 1) * available / count) - start };
    });
    layouts.push({ key: count === 3 ? "SplitThree" : "SplitFour", cells });
  }
  return layouts;
}

/** Tile the whole project, not a subset. On tall or crowded screens, share the extra cells across rows. */
export function autoTileScheme(desk: DeskSize, count: number): Scheme | null {
  if (count < 2) return null;
  if (count <= 4) {
    const preset = layoutSchemes(desk).find((scheme) => scheme.cells.length === count);
    if (preset) return preset;
  }
  const maxColumns = Math.floor((desk.width - GAP) / (MIN_WINDOW_WIDTH + GAP));
  const maxRows = Math.floor((desk.height - GAP) / (MIN_WINDOW_HEIGHT + GAP));
  if (maxColumns < 1 || maxRows < 1 || maxRows * maxColumns < count) return null;
  const idealRows = Math.round(Math.sqrt(count * desk.height * MIN_WINDOW_WIDTH / (desk.width * MIN_WINDOW_HEIGHT)));
  const rows = Math.max(Math.ceil(count / maxColumns), Math.min(count, maxRows, idealRows));
  const cells: Bounds[] = [];
  const height = desk.height - (rows + 1) * GAP;
  for (let row = 0; row < rows; row++) {
    const top = Math.round(row * height / rows);
    const columns = Math.floor(count / rows) + Number(row < count % rows);
    const width = desk.width - (columns + 1) * GAP;
    for (let column = 0; column < columns; column++) {
      const left = Math.round(column * width / columns);
      cells.push({
        x: left + (column + 1) * GAP, y: top + (row + 1) * GAP,
        width: Math.round((column + 1) * width / columns) - left,
        height: Math.round((row + 1) * height / rows) - top,
      });
    }
  }
  return { key: "SplitArrange", cells };
}

export const SCHEMES_KEY = "mdt.desktop.splits.v1";
interface SavedScheme extends DeskSize { cells: Bounds[] }

/** Only geometry is retained, never tool identifiers, tab titles or input. */
export function readSchemes(raw: string | null): SavedScheme[] {
  if (!raw) return [];
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { return []; }
  if (!Array.isArray(parsed)) return [];
  return parsed.slice(0, 12).filter((item) => Number.isFinite(item?.width) && Number.isFinite(item?.height)
    && Array.isArray(item.cells) && item.cells.length >= 2 && item.cells.every((box: Bounds) =>
      Number.isFinite(box?.x) && Number.isFinite(box.y) && Number.isFinite(box.width) && Number.isFinite(box.height)
      && box.x >= 0 && box.y >= 0 && box.width >= MIN_WINDOW_WIDTH && box.height >= MIN_WINDOW_HEIGHT
      && box.x + box.width <= item.width && box.y + box.height <= item.height));
}

export function sameSize(a: DeskSize, b: DeskSize): boolean {
  return a.width === b.width && a.height === b.height;
}

export function saveScheme(raw: string | null, desk: DeskSize, cells: Bounds[]): string {
  const next: SavedScheme[] = [{ ...desk, cells }];
  let count = 1;
  for (const previous of readSchemes(raw)) {
    if (sameSize(previous, desk)) {
      if (count === 3 || (previous.cells.length === cells.length && previous.cells.every((box, i) => {
        const other = cells[i]!;
        return Math.abs(box.x - other.x) < 1 && Math.abs(box.y - other.y) < 1
          && Math.abs(box.width - other.width) < 1 && Math.abs(box.height - other.height) < 1;
      }))) continue;
      count++;
    }
    next.push(previous);
    if (next.length === 12) break;
  }
  return JSON.stringify(next);
}
