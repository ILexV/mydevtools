import assert from "node:assert/strict";
import { test } from "node:test";
import { dockBounds, MIN_WINDOW_WIDTH } from "../src/desktop/bounds.ts";
import { desktopReducer } from "../src/desktop/reducer.ts";
import { autoTileScheme, layoutSchemes, magneticBounds, matchingDivider, readSchemes, resizeDivider, saveScheme, sharedDividers } from "../src/desktop/tiling.ts";
import type { Bounds, DeskWindow } from "../src/desktop/types.ts";

const desk = { width: 1601, height: 899 };

function frame(bounds: Bounds, index: number): DeskWindow {
  return { id: String(index), kind: "tool", slug: "uuid-generator", instance: index + 1, bounds, mode: "normal", z: index + 1 };
}

test("an odd-sized dock equalizes from either side, keeping its gutter and outside edges", () => {
  const left = dockBounds(desk, "left");
  const right = dockBounds(desk, "right");
  const initial = sharedDividers([frame(left, 0), frame(right, 1)]);
  const seam = matchingDivider(initial, "1", "w")!;
  assert.equal(matchingDivider(initial, "0", "e"), seam);
  const moved = resizeDivider(seam, 170);
  assert.equal(moved.get("0")!.width, left.width + 170);
  assert.equal(moved.get("1")!.x, right.x + 170);
  const [again] = sharedDividers([...moved.values()].map(frame));
  assert.deepEqual([...resizeDivider(again!, again!.equal).values()], [left, right]);
});

test("dragging a T junction moves both secondary panes and respects their shared minimum", () => {
  const { cells } = layoutSchemes(desk).find((scheme) => scheme.key === "SplitPrimary")!;
  const seams = sharedDividers(cells.map(frame));
  const seam = matchingDivider(seams, "2", "w")!;
  const resized = resizeDivider(seam, 10000);
  for (const id of ["1", "2"]) {
    const item = resized.get(id)!;
    assert.equal(item.width, MIN_WINDOW_WIDTH);
    assert.equal(item.x + item.width, desk.width - 8);
    assert.equal(item.x - resized.get("0")!.width - resized.get("0")!.x, 8);
  }
  const horizontal = resizeDivider(matchingDivider(seams, "1", "s")!, 50);
  assert.equal(horizontal.has("0"), false);
  assert.equal(horizontal.get("2")!.height, cells[2]!.height - 50);
});

test("columns and four-pane grids retain straight seams on irregular desk sizes", () => {
  const layouts = layoutSchemes(desk);
  const grid = layouts.find((scheme) => scheme.key === "SplitGrid")!;
  for (const seam of sharedDividers(grid.cells.map(frame))) {
    const moved = resizeDivider(seam, 45);
    assert.equal(moved.size, 4);
    assert.equal(moved.get("3")!.y, moved.get("2")!.y);
    assert.equal(moved.get("3")!.x, moved.get("1")!.x);
  }
  for (const name of ["SplitThree", "SplitFour"]) {
    const { cells } = layouts.find((scheme) => scheme.key === name)!;
    assert.equal(cells.at(-1)!.x + cells.at(-1)!.width, desk.width - 8);
    assert.equal(sharedDividers(cells.map(frame)).length, cells.length - 1);
    assert.equal(layoutSchemes({ ...desk, width: 1050 }).some((scheme) => scheme.key === name), false);
  }
});

test("tile all uses every frame on odd grids, stacks on narrow desks and rejects an impossible fit", () => {
  const narrow = { width: 390, height: 799 };
  const vertical = autoTileScheme(narrow, 3)!.cells;
  assert.deepEqual(vertical.map((cell) => cell.x), [8, 8, 8]);
  assert.equal(vertical[2]!.y + vertical[2]!.height, narrow.height - 8);
  assert.equal(autoTileScheme(narrow, 4), null);
  const cells = autoTileScheme(desk, 7)!.cells;
  assert.equal(cells.length, 7);
  for (const a of cells) {
    assert.ok(a.width >= MIN_WINDOW_WIDTH && a.height >= 240);
    assert.ok(a.x >= 8 && a.y >= 8 && a.x + a.width <= desk.width - 8 && a.y + a.height <= desk.height - 8);
    for (const b of cells) {
      if (a === b) continue;
      assert.ok(a.x + a.width + 8 <= b.x || b.x + b.width + 8 <= a.x || a.y + a.height + 8 <= b.y || b.y + b.height + 8 <= a.y);
    }
  }
});

test("magnets align nearby parallel sides without pulling distant, non-overlapping windows", () => {
  const left = frame({ x: 20, y: 40, width: 550, height: 300 }, 0);
  const moving = { x: 581, y: 42, width: 460, height: 300 };
  assert.deepEqual(magneticBounds(moving, [left], desk), { ...moving, x: 578, y: 40 });
  const distant = { ...moving, y: 470 };
  assert.deepEqual(magneticBounds(distant, [left], desk), distant);
});

test("arranging frames raises and restores an entire tab group without reassigning other tools", () => {
  const cells = layoutSchemes(desk)[0]!.cells;
  const active = frame(cells[0]!, 0);
  const selected = { ...frame(cells[0]!, 1), groupId: "g", tabActive: true, mode: "minimized" as const };
  const sibling = { ...selected, id: "2", tabActive: false };
  const other = frame(cells[0]!, 3);
  const state = { windows: [active, selected, sibling, other], activeId: active.id, concealed: false };
  const bounds = new Map([[active.id, cells[0]!], [selected.id, cells[1]!]]);
  const arranged = desktopReducer(state, { type: "arrange", id: active.id, bounds });
  for (const item of arranged.windows.slice(1, 3)) {
    assert.equal(item.mode, "normal");
    assert.deepEqual(item.bounds, cells[1]);
    assert.ok(item.z > arranged.windows[3]!.z);
    assert.equal(item.tabActive, item.id === selected.id);
  }
  assert.deepEqual(arranged.windows[3]!.bounds, other.bounds);
  bounds.set(sibling.id, cells[0]!);
  assert.equal(desktopReducer(state, { type: "arrange", id: active.id, bounds }), state);
});

test("custom arrangements remain distinct across screen sizes and discard damaged geometry", () => {
  const cells = layoutSchemes(desk)[0]!.cells;
  const small = { width: 1050, height: 650 };
  const raw = saveScheme(saveScheme(null, desk, cells), small, layoutSchemes(small)[0]!.cells);
  assert.deepEqual(readSchemes(saveScheme(raw, desk, cells)).map((entry) => entry.width), [desk.width, small.width]);
  const damaged = JSON.stringify([{ ...desk, cells: [cells[0], { ...cells[1], x: desk.width }] }]);
  assert.deepEqual(readSchemes(damaged), []);
});
