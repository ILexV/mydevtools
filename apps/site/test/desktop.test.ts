import assert from "node:assert/strict";
import { test } from "node:test";
import { Text } from "@codemirror/state";
import {
  cascadeBounds,
  clampBounds,
  denormalizeBounds,
  dockBounds,
  normalizeBounds,
  resizeBounds,
  restoreUnderPointer,
  snapTarget,
  splitPair,
} from "../src/desktop/bounds.ts";
import { hasUserInput } from "../src/desktop/dirty.ts";
import { defaultPrefs, parseLayout, parsePrefs, serializeLayout, serializePrefs } from "../src/desktop/persistence.ts";
import { desktopReducer } from "../src/desktop/reducer.ts";
import { arrangeShortcuts, cellSize, moveShortcut, packedPositions } from "../src/desktop/shortcuts.ts";
import { emptyDesk, type Bounds, type DeskWindow } from "../src/desktop/types.ts";
import { fittedSize, WALLPAPER_MAX_BYTES, wallpaperFileRejected, wallpaperTooSmall } from "../src/desktop/wallpaper.ts";
import { captureWorkspace, CLIP_MAX_CHARS, clipboardTextRejected, moveWidget, shiftWidget } from "../src/desktop/workspaces.ts";

const desk = { width: 1440, height: 900 };
const box: Bounds = { x: 80, y: 60, width: 520, height: 360 };
const slugs = new Set(["hash-calculator", "base64-encoder"]);
const categories = new Set(["hashing", "encoding"]);

function tool(id: string, slug: string, overrides: Partial<DeskWindow> = {}): DeskWindow {
  return {
    id,
    kind: "tool",
    slug,
    instance: 1,
    bounds: box,
    mode: "normal",
    z: 1,
    ...overrides,
  };
}

test("clampBounds keeps a frame inside the stage and enforces a minimum size", () => {
  const clamped = clampBounds({ x: -40, y: 2000, width: 20, height: 20 }, desk);
  assert.equal(clamped.x, 0);
  assert.equal(clamped.width, 360);
  assert.equal(clamped.height, 240);
  assert.ok(clamped.y + clamped.height <= desk.height);
});

test("cascadeBounds opens to the right of the shortcut strip when the free area is wide", () => {
  const cascaded = cascadeBounds(0, desk, 220);
  assert.ok(cascaded.x >= 220);
  const centered = cascadeBounds(0, { width: 800, height: 700 }, 220);
  assert.ok(centered.x < 220);
});

test("cascadeBounds sizes content-heavy tools above compact generators", () => {
  const diff = cascadeBounds(0, desk, 0, "text-diff-viewer");
  const dataViewer = cascadeBounds(0, desk, 0, "csv-explorer");
  const generator = cascadeBounds(0, desk, 0, "uuid-generator");
  const standard = cascadeBounds(0, desk, 0, "hash-calculator");
  assert.deepEqual(diff, { x: 120, y: 16, width: 1200, height: 760 });
  assert.deepEqual(dataViewer, diff);
  assert.deepEqual(generator, { x: 360, y: 16, width: 720, height: 520 });
  assert.deepEqual(standard, { x: 240, y: 16, width: 960, height: 680 });
});

test("cascadeBounds keeps a wide editor intact when the shortcut-side gap is too small", () => {
  const boundedDesk = { width: 1300, height: 900 };
  const editor = cascadeBounds(0, boundedDesk, 260, "json-to-typescript");
  assert.deepEqual(editor, { x: 50, y: 16, width: 1200, height: 760 });
  assert.ok(editor.x < 260);
});

test("cascadeBounds clamps every profile to a constrained stage", () => {
  const constrained = { width: 620, height: 390 };
  const editor = cascadeBounds(0, constrained, 180, "json-beautifier");
  assert.deepEqual(editor, { x: 32, y: 16, width: 556, height: 326 });
  assert.ok(editor.x + editor.width <= constrained.width);
  assert.ok(editor.y + editor.height <= constrained.height);
});

test("cascadeBounds without a slug retains the legacy standard geometry", () => {
  assert.deepEqual(cascadeBounds(0, desk), { x: 240, y: 16, width: 960, height: 680 });
  assert.deepEqual(cascadeBounds(0, desk, 0, "unprofiled-tool"), cascadeBounds(0, desk));
});

test("saved normalized bounds remain independent of new-window profiles", () => {
  const saved = { x: 0.1, y: 0.1, width: 0.5, height: 0.5 };
  assert.deepEqual(denormalizeBounds(saved, desk), { x: 144, y: 90, width: 720, height: 450 });
  assert.deepEqual(saved, { x: 0.1, y: 0.1, width: 0.5, height: 0.5 });
});

test("restoreUnderPointer keeps the grab fraction of the title under the pointer", () => {
  const restored = restoreUnderPointer(box, 400, 80, 0.25, desk);
  assert.equal(restored.width, box.width);
  assert.equal(restored.x, 400 - box.width * 0.25);
  assert.equal(restored.y, 80 - 18);
});

test("resizeBounds moves only the dragged edge", () => {
  const east = resizeBounds(box, "e", 40, 0, desk);
  assert.equal(east.x, box.x);
  assert.equal(east.width, box.width + 40);
  const west = resizeBounds(box, "w", 30, 0, desk);
  assert.equal(west.x, box.x + 30);
  assert.equal(west.x + west.width, box.x + box.width);
});

test("snapTarget uses the stage edges and the top strip", () => {
  assert.equal(snapTarget(8, 40, desk), "left");
  assert.equal(snapTarget(1430, 40, desk), "right");
  assert.equal(snapTarget(400, 4, desk), "max");
  assert.equal(snapTarget(400, 80, desk), null);
  assert.equal(snapTarget(4, 4, desk), "top-left");
  assert.equal(snapTarget(1438, 4, desk), "top-right");
  assert.equal(snapTarget(4, 898, desk), "bottom-left");
  assert.equal(snapTarget(1438, 898, desk), "bottom-right");
  const quarter = dockBounds(desk, "top-left");
  assert.ok(quarter.width < desk.width && quarter.height < desk.height);
});

test("splitPair gives the left window the requested share", () => {
  const even = splitPair(desk, "1:1");
  const wide = splitPair(desk, "2:1");
  assert.ok(Math.abs(even.left.width - even.right.width) <= 1);
  assert.ok(wide.left.width > wide.right.width);
  assert.ok(even.left.x + even.left.width < even.right.x);
});

test("opening the same tool activates the existing window", () => {
  const first = desktopReducer(emptyDesk, {
    type: "open-tool",
    id: "a",
    slug: "hash-calculator",
    instance: 1,
    bounds: box,
    fresh: false,
  });
  const again = desktopReducer(first, {
    type: "open-tool",
    id: "b",
    slug: "hash-calculator",
    instance: 2,
    bounds: box,
    fresh: false,
  });
  assert.equal(again.windows.length, 1);
  assert.equal(again.activeId, "a");
  const copy = desktopReducer(again, {
    type: "open-tool",
    id: "b",
    slug: "hash-calculator",
    instance: 2,
    bounds: box,
    fresh: true,
  });
  assert.equal(copy.windows.length, 2);
  assert.equal(copy.activeId, "b");
  assert.deepEqual(copy.windows.map((window) => window.z), [1, 2]);
});

test("grouped tools share geometry, switch tabs, and ungroup without losing records", () => {
  let state = desktopReducer(emptyDesk, {
    type: "open-tool",
    id: "a",
    slug: "hash-calculator",
    instance: 1,
    bounds: box,
    fresh: true,
  });
  state = desktopReducer(state, {
    type: "open-tool",
    id: "b",
    slug: "base64-encoder",
    instance: 1,
    bounds: { ...box, x: 700 },
    fresh: true,
  });
  state = desktopReducer(state, { type: "group", id: "a", targetId: "b" });
  assert.equal(state.activeId, "a");
  assert.equal(state.windows[0]?.groupId, state.windows[1]?.groupId);
  assert.deepEqual(state.windows[0]?.bounds, state.windows[1]?.bounds);
  state = desktopReducer(state, { type: "move", id: "a", bounds: { ...box, x: 300 } });
  assert.ok(state.windows.every((window) => window.bounds.x === 300));
  state = desktopReducer(state, { type: "activate", id: "b" });
  assert.equal(state.activeId, "b");
  assert.equal(state.windows.find((window) => window.id === "b")?.tabActive, true);
  assert.equal(state.windows.find((window) => window.id === "a")?.tabActive, false);
  state = desktopReducer(state, { type: "ungroup", id: "b", bounds: { ...box, x: 340 } });
  assert.ok(state.windows.every((window) => window.groupId === undefined));
  assert.equal(state.windows.find((window) => window.id === "b")?.bounds.x, 340);
});

test("a category folder stays single-instance and minimize remembers maximize", () => {
  const opened = desktopReducer(emptyDesk, { type: "open-folder", id: "f", category: "hashing", bounds: box });
  const again = desktopReducer(opened, { type: "open-folder", id: "f2", category: "hashing", bounds: box });
  assert.equal(again.windows.length, 1);
  const max = desktopReducer(again, { type: "maximize", id: "f" });
  const min = desktopReducer(max, { type: "minimize", id: "f" });
  assert.equal(min.windows[0].mode, "minimized");
  assert.equal(min.windows[0].modeBeforeMinimize, "maximized");
  const back = desktopReducer(min, { type: "activate", id: "f" });
  assert.equal(back.windows[0].mode, "maximized");
  assert.equal(back.concealed, false);
});

test("show desktop conceals frames and hydrate never restores that flag", () => {
  const opened = desktopReducer(emptyDesk, {
    type: "open-tool",
    id: "a",
    slug: "hash-calculator",
    instance: 1,
    bounds: box,
    fresh: false,
  });
  const hidden = desktopReducer(opened, { type: "conceal" });
  assert.equal(hidden.concealed, true);
  assert.equal(hidden.windows.length, 1);
  const hydrated = desktopReducer(emptyDesk, { type: "hydrate", state: { ...hidden, concealed: true } });
  assert.equal(hydrated.concealed, false);
  assert.equal(hydrated.windows.length, 1);
});

test("late initial-height fitting does not steal focus or reveal hidden windows", () => {
  const state = { windows: [tool("a", "hash-calculator"), tool("b", "base64-encoder", { z: 2 })], activeId: "b", concealed: true };
  const bounds = { ...box, height: 700 };
  const fitted = desktopReducer(state, { type: "fit-content", id: "a", bounds });
  assert.deepEqual(fitted.windows[0].bounds, bounds);
  assert.equal(fitted.windows[0].z, state.windows[0].z);
  assert.equal(fitted.activeId, "b");
  assert.equal(fitted.concealed, true);
  assert.equal(fitted.windows[1], state.windows[1]);
});

test("initial fitting cannot overwrite a minimized, maximized or snapped window", () => {
  for (const override of [{ mode: "minimized" as const }, { mode: "maximized" as const }, { dock: "left" as const }]) {
    const state = { windows: [tool("a", "hash-calculator", override)], activeId: "a", concealed: false };
    assert.equal(desktopReducer(state, { type: "fit-content", id: "a", bounds: { ...box, height: 700 } }), state);
  }
});

test("dock and tile leave other windows where they are", () => {
  let state = desktopReducer(emptyDesk, {
    type: "open-tool",
    id: "a",
    slug: "hash-calculator",
    instance: 1,
    bounds: box,
    fresh: false,
  });
  state = desktopReducer(state, {
    type: "open-tool",
    id: "b",
    slug: "base64-encoder",
    instance: 1,
    bounds: { ...box, x: 200 },
    fresh: false,
  });
  const tiled = desktopReducer(state, { type: "tile", id: "a", companionId: "b", ratio: "1:1", desk });
  const other = state.windows.find((window) => window.id === "b")!;
  const moved = tiled.windows.find((window) => window.id === "b")!;
  assert.notDeepEqual(moved.bounds, other.bounds);
  const untouched = desktopReducer(state, { type: "dock", id: "a", side: "left", desk });
  assert.deepEqual(untouched.windows.find((window) => window.id === "b")!.bounds, other.bounds);
  assert.deepEqual(untouched.windows.find((window) => window.id === "a")!.bounds, dockBounds(desk, "left"));
});

test("close drops the window and a repeated move is a no-op", () => {
  const opened = desktopReducer(emptyDesk, {
    type: "open-tool",
    id: "a",
    slug: "hash-calculator",
    instance: 1,
    bounds: box,
    fresh: false,
  });
  assert.equal(desktopReducer(opened, { type: "move", id: "a", bounds: box }), opened);
  const closed = desktopReducer(opened, { type: "close", id: "a" });
  assert.equal(closed.windows.length, 0);
  assert.equal(closed.activeId, null);
});

test("shortcut grid is column-major and a hidden cell stays reserved", () => {
  const layout = arrangeShortcuts(["a", "b", "c"], {}, 2, 2);
  assert.deepEqual(layout.positions.a, { column: 0, row: 0 });
  assert.deepEqual(layout.positions.b, { column: 0, row: 1 });
  assert.deepEqual(layout.positions.c, { column: 1, row: 0 });
  const reserved = arrangeShortcuts(
    ["visible"],
    { visible: { column: 0, row: 0 } },
    2,
    2,
    { hidden: { column: 0, row: 0 }, visible: { column: 0, row: 0 } },
  );
  assert.notDeepEqual(reserved.positions.visible, { column: 0, row: 0 });
  const blocked = moveShortcut(
    { visible: { column: 1, row: 0 }, hidden: { column: 0, row: 0 } },
    ["visible"],
    "visible",
    { column: 0, row: 0 },
  );
  assert.deepEqual(blocked.visible, { column: 1, row: 0 });
  const swapped = moveShortcut(
    { a: { column: 0, row: 0 }, b: { column: 0, row: 1 } },
    ["a", "b"],
    "a",
    { column: 0, row: 1 },
  );
  assert.deepEqual(swapped.a, { column: 0, row: 1 });
  assert.deepEqual(swapped.b, { column: 0, row: 0 });
  assert.deepEqual(packedPositions(["a", "b"], 1, 2).b, { column: 0, row: 1 });
});

test("preferences and layout drop unknown versions, slugs and duplicate ids", () => {
  assert.equal(parsePrefs("nope", slugs, categories), null);
  assert.equal(parsePrefs(JSON.stringify({ v: 2 }), slugs, categories), null);
  const prefs = parsePrefs(
    JSON.stringify({
      v: 1,
      shortcuts: ["tool:hash-calculator", "tool:missing", "cat:encoding", "cat:encoding"],
      positions: { "tool:missing": { column: 1, row: 1 }, "tool:hash-calculator": { column: 0, row: 2 } },
      pinned: ["tool:missing"],
      hasImage: true,
    }),
    slugs,
    categories,
  );
  assert.deepEqual(prefs?.shortcuts, ["tool:hash-calculator", "cat:encoding"]);
  assert.deepEqual(prefs?.positions["tool:hash-calculator"], { column: 0, row: 2 });
  assert.equal(prefs?.positions["tool:missing"], undefined);
  assert.deepEqual(prefs?.pinned, []);
  assert.equal(prefs?.density, "comfortable");
  assert.equal(prefs?.hintDismissed, false);
  assert.deepEqual(prefs?.widgets, ["favorites", "recent", "clipboard"]);
  assert.deepEqual(prefs?.workspaces, []);
  assert.deepEqual(prefs?.folders, []);
  assert.equal(prefs?.focusMode, false);
  const custom = parsePrefs(JSON.stringify({
    v: 1,
    shortcuts: ["folder:pair"],
    folders: [{ id: "pair", name: "Pair", items: ["tool:hash-calculator", "tool:missing"] }],
    focusMode: true,
  }), slugs, categories);
  assert.deepEqual(custom?.shortcuts, ["folder:pair"]);
  assert.deepEqual(custom?.folders, [{ id: "pair", name: "Pair", items: ["tool:hash-calculator"] }]);
  assert.equal(custom?.focusMode, true);
  assert.equal(parsePrefs(JSON.stringify({ v: 1, shortcuts: [] }), slugs, categories)?.shortcuts.length, 0);
  const compact = parsePrefs(JSON.stringify({ v: 1, density: "compact", hintDismissed: true, shortcuts: [] }), slugs, categories);
  assert.equal(compact?.density, "compact");
  assert.equal(compact?.hintDismissed, true);
  assert.ok(cellSize("regular", "compact").w < cellSize("regular", "comfortable").w);
  assert.deepEqual(cellSize("large"), { w: 136, h: 132 });
  assert.equal(parseLayout("{", slugs, categories), null);
  assert.equal(parseLayout(JSON.stringify({ v: 9, windows: [] }), slugs, categories), null);
  const layout = parseLayout(
    JSON.stringify({
      v: 1,
      activeId: "gone",
      windows: [
        tool("a", "hash-calculator"),
        tool("a", "base64-encoder"),
        tool("b", "missing"),
        { ...tool("c", "hash-calculator", { instance: 2 }), kind: "tool" },
      ],
    }),
    slugs,
    categories,
  );
  assert.deepEqual(layout?.windows.map((window) => window.id), ["a", "c"]);
  assert.equal(layout?.activeId, null);
  assert.equal(layout?.concealed, false);
  const saved = JSON.parse(serializeLayout({ windows: [tool("a", "hash-calculator")], activeId: "a", concealed: true }));
  assert.equal(saved.concealed, undefined);
  assert.equal(JSON.parse(serializePrefs(defaultPrefs(["encoding"]))).v, 1);
});

test("a newly introduced category is added once without resetting customized folders", () => {
  const currentCategories = new Set([...categories, "networking"]);
  const legacy = parsePrefs(JSON.stringify({
    v: 1,
    shortcuts: ["folder:pair", "tool:hash-calculator"],
    folders: [{ id: "pair", name: "Pair", items: ["tool:base64-encoder"] }],
  }), slugs, currentCategories);
  assert.deepEqual(legacy?.shortcuts, ["folder:pair", "tool:hash-calculator", "cat:networking"]);
  assert.deepEqual(legacy?.folders, [{ id: "pair", name: "Pair", items: ["tool:base64-encoder"] }]);
  assert.deepEqual(legacy?.catalogCategories, [...currentCategories]);

  const withoutNetworking = { ...legacy!, shortcuts: legacy!.shortcuts.filter((id) => id !== "cat:networking") };
  const reloaded = parsePrefs(serializePrefs(withoutNetworking), slugs, currentCategories);
  assert.deepEqual(reloaded?.shortcuts, ["folder:pair", "tool:hash-calculator"]);
  assert.deepEqual(reloaded?.folders, legacy?.folders);
});

test("a saved layout keeps slug and stage shares and drops typed text", () => {
  const raw = JSON.stringify({
    v: 1,
    shortcuts: [],
    widgets: ["recent"],
    widgetsCollapsed: ["favorites", "nope"],
    workspaces: [
      {
        id: "pair",
        name: "  Pair  ",
        windows: [
          { slug: "hash-calculator", bounds: { x: 0, y: 0, width: 0.5, height: 1 }, mode: "normal", query: "secret", text: "hello" },
          { slug: "missing", bounds: { x: 0.5, y: 0, width: 0.5, height: 1 }, mode: "normal" },
          { slug: "hash-calculator", bounds: { x: 0, y: 0, width: 1, height: 1 }, mode: "maximized" },
        ],
      },
      { id: "pair", name: "Again", windows: [{ slug: "base64-encoder", bounds: { x: 0, y: 0, width: 1, height: 1 }, mode: "normal" }] },
      { id: "bad", name: "a\nb", windows: [{ slug: "base64-encoder", bounds: { x: 0, y: 0, width: 1, height: 1 }, mode: "normal" }] },
      { id: "wide", name: "Wide", windows: [{ slug: "base64-encoder", bounds: { x: 0.2, y: 0, width: 0.9, height: 1 }, mode: "normal" }] },
    ],
  });
  const prefs = parsePrefs(raw, slugs, categories);
  // A desk saved before the clipboard widget existed gets it once, at the bottom.
  assert.deepEqual(prefs?.widgets, ["recent", "clipboard"]);
  assert.deepEqual(prefs?.widgetsCollapsed, ["favorites"]);
  assert.equal(prefs?.workspaces.length, 1);
  assert.equal(prefs?.workspaces[0]?.name, "Pair");
  assert.deepEqual(prefs?.workspaces[0]?.windows, [
    { slug: "hash-calculator", bounds: { x: 0, y: 0, width: 0.5, height: 1 }, mode: "normal" },
  ]);
  const saved = JSON.parse(serializePrefs(prefs!));
  assert.equal(saved.workspaces[0].windows[0].query, undefined);
  assert.equal(saved.workspaces[0].windows[0].text, undefined);

  const captured = captureWorkspace(
    [
      tool("back", "hash-calculator", { z: 1, bounds: { x: 0, y: 0, width: 720, height: 900 } }),
      tool("front", "hash-calculator", { z: 3, instance: 2, groupId: "tabs", tabActive: true, bounds: { x: 720, y: 0, width: 720, height: 900 } }),
      tool("other", "base64-encoder", {
        z: 2,
        groupId: "tabs",
        tabActive: false,
        mode: "maximized",
        bounds: { x: 40, y: 40, width: 500, height: 400 },
        previousBounds: { x: 40, y: 40, width: 500, height: 400 },
      }),
      { ...tool("folder", "encoding", { z: 4 }), kind: "folder" },
    ],
    desk,
  );
  assert.deepEqual(captured.map(({ slug, instance }) => [slug, instance]), [
    ["hash-calculator", 1], ["base64-encoder", 1], ["hash-calculator", 2],
  ]);
  assert.equal(captured[1]?.mode, "maximized");
  assert.equal(captured[2]?.bounds.x, 0.5);
  assert.equal(captured[1]?.groupId, "group-1");
  assert.equal(captured[2]?.groupId, "group-1");
  const shares = normalizeBounds({ x: 0, y: 0, width: 720, height: 900 }, desk);
  assert.ok(shares);
  const placed = denormalizeBounds(shares, desk);
  assert.equal(placed.x, 0);
  assert.ok(placed.width >= 360);

  const added = desktopReducer(
    { windows: [tool("keep", "hash-calculator", { z: 1 }), tool("copy", "hash-calculator", { z: 2, instance: 2 }), tool("folder", "encoding", { kind: "folder", z: 3 })], activeId: "keep", concealed: true },
    {
      type: "apply-workspace",
      replace: false,
      windows: [
        { id: "new-hash", slug: "hash-calculator", instance: 1, bounds: { x: 10, y: 20, width: 400, height: 300 }, mode: "normal" },
        { id: "new-b64", slug: "base64-encoder", instance: 1, bounds: { x: 500, y: 20, width: 400, height: 300 }, mode: "maximized" },
      ],
    },
  );
  assert.equal(added.windows.find((window) => window.id === "keep")?.bounds.x, 10);
  assert.equal(added.windows.find((window) => window.id === "copy")?.instance, 2);
  assert.equal(added.windows.find((window) => window.id === "new-b64")?.mode, "maximized");
  assert.equal(added.concealed, false);
  const replaced = desktopReducer(added, {
    type: "apply-workspace",
    replace: true,
    windows: [{ id: "only", slug: "base64-encoder", instance: 9, bounds: box, mode: "normal" }],
  });
  assert.deepEqual(replaced.windows.map((window) => window.id), ["only"]);
  assert.equal(replaced.activeId, "only");

  assert.deepEqual(moveWidget(["favorites", "recent"], "recent", "favorites", false), ["recent", "favorites"]);
  assert.deepEqual(moveWidget(["favorites", "recent"], "favorites", "favorites", true), ["favorites", "recent"]);
  assert.deepEqual(shiftWidget(["favorites", "recent"], "favorites", -1), ["favorites", "recent"]);
  assert.deepEqual(shiftWidget(["favorites", "recent"], "favorites", 1), ["recent", "favorites"]);
});

test("untouched defaults are not input to discard, but changed values are", () => {
  const color = {};
  const size = {};
  const initial = { fileCount: 0, values: new Map([[color, "#000000"], [size, "512"]]) };
  assert.equal(hasUserInput(initial, initial), false);
  assert.equal(hasUserInput({ fileCount: 0, values: new Map([[size, "512"], [color, "#000000"]]) }, initial), false);
  assert.equal(hasUserInput({ fileCount: 0, values: new Map([[color, "#123456"]]) }, initial), true);
  assert.equal(hasUserInput({ fileCount: 0, values: new Map([[color, "  "]]) }, initial), false);
});

test("new content and selected files warn; cleared or restored input does not", () => {
  const field = {};
  const initial = { fileCount: 0, values: new Map<object, string>() };
  assert.equal(hasUserInput({ fileCount: 0, values: new Map([[field, "my input"]]) }, initial), true);
  assert.equal(hasUserInput({ fileCount: 0, values: new Map([[field, ""]]) }, initial), false);
  assert.equal(hasUserInput({ fileCount: 1, values: new Map() }, initial), true);
  assert.equal(hasUserInput({ fileCount: 0, values: new Map() }, initial), false);
});

test("editor undo compares full documents, including content outside the viewport", () => {
  const editor = {};
  const doc = Text.of(Array.from({ length: 300 }, (_, i) => `line ${i}`));
  const initial = { fileCount: 0, values: new Map([[editor, doc]]) };
  const restored = Text.of(Array.from({ length: 300 }, (_, i) => `line ${i}`));
  assert.equal(hasUserInput({ fileCount: 0, values: new Map([[editor, restored]]) }, initial), false);
  const changed = doc.replace(doc.length - 1, doc.length, Text.of(["changed"]));
  assert.equal(hasUserInput({ fileCount: 0, values: new Map([[editor, changed]]) }, initial), true);
  assert.equal(hasUserInput({ fileCount: 0, values: new Map([[editor, Text.of(["", "  "])]]) }, initial), false);
});

test("a desk clipboard copy of exactly 1000000 characters is kept and one extra character is left out", () => {
  assert.equal(CLIP_MAX_CHARS, 1_000_000);
  const atCap = `${"x".repeat(CLIP_MAX_CHARS - 1)}☃`;
  assert.equal(atCap.length, CLIP_MAX_CHARS);
  assert.equal(clipboardTextRejected(atCap), false);
  assert.equal(clipboardTextRejected(`${atCap}y`), true);
  assert.equal(clipboardTextRejected(""), true);
  assert.equal(clipboardTextRejected("   "), true);
});

test("a wallpaper of exactly 12 MiB is accepted and one extra byte is refused", () => {
  assert.equal(WALLPAPER_MAX_BYTES, 12 * 1024 * 1024);
  for (const type of ["image/jpeg", "image/png", "image/webp"]) {
    assert.equal(wallpaperFileRejected(type, WALLPAPER_MAX_BYTES), false);
    assert.equal(wallpaperFileRejected(type, WALLPAPER_MAX_BYTES + 1), true);
    assert.equal(wallpaperFileRejected(type, 0), true);
  }
  assert.equal(wallpaperFileRejected("image/gif", 32), true);
  assert.equal(wallpaperFileRejected("", WALLPAPER_MAX_BYTES), true);
});

test("fitted wallpaper size caps the long side at 2560 and the short side at 1920", () => {
  assert.deepEqual(fittedSize(4000, 2000), { width: 2560, height: 1280 });
  assert.deepEqual(fittedSize(3000, 3000), { width: 1920, height: 1920 });
  assert.equal(wallpaperTooSmall(1599, 2000), true);
  assert.equal(wallpaperTooSmall(1600, 1600), false);
});
