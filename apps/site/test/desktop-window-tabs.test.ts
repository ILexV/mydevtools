import { test } from "node:test";
import assert from "node:assert/strict";
import { parseLayout, serializeLayout } from "../src/desktop/persistence.ts";
import { moveTab, reopenWindows } from "../src/desktop/window-tabs.ts";
import { windowMetadata } from "../src/desktop/window-meta.ts";
import type { DeskState, DeskWindow } from "../src/desktop/types.ts";

const bounds = { x: 30, y: 10, width: 560, height: 400 };
const desk = { width: 1200, height: 800 };

function tab(id: string, instance: number, groupId?: string): DeskWindow {
  return { id, groupId, kind: "tool", slug: "json-beautifier", instance, bounds, mode: "normal", z: 1 };
}

test("dragging a background tab transfers only that tool and keeps the other group's selected tool", () => {
  const state: DeskState = {
    windows: [
      { ...tab("a", 1, "left"), tabActive: true },
      { ...tab("b", 2, "left"), customTitle: "Request", tabColor: "blue" },
      tab("c", 3, "left"),
      { ...tab("d", 4, "right"), tabActive: true, bounds: { ...bounds, x: 620 } },
      tab("e", 5, "right"),
    ],
    activeId: "a", concealed: false,
  };
  const moved = moveTab(state, "b", "d", true);
  const left = moved.windows.filter((item) => item.groupId === "left");
  const right = moved.windows.filter((item) => item.groupId === "right");
  assert.deepEqual(left.map((item) => item.id), ["a", "c"]);
  assert.deepEqual(left.filter((item) => item.tabActive).map((item) => item.id), ["a"]);
  assert.deepEqual(right.map((item) => item.id), ["d", "b", "e"]);
  assert.deepEqual(right.filter((item) => item.tabActive).map((item) => item.id), ["b"]);
  assert.equal(right[1]?.bounds.x, 620);
  assert.equal(right[1]?.customTitle, "Request");
  assert.equal(right[1]?.tabColor, "blue");
  assert.equal(moved.activeId, "b");
});

test("restoring a closed group after opening another copy keeps every copy after reload", () => {
  const state = { windows: [tab("new", 1)], activeId: "new", concealed: false };
  const restored = reopenWindows(state, [
    { ...tab("before", 1, "pair"), tabActive: true, customTitle: "Before", tabPinned: true },
    tab("after", 2, "pair"),
  ], desk);
  const saved = parseLayout(serializeLayout(restored), new Set(["json-beautifier"]), new Set())!;
  assert.deepEqual(saved.windows.map((item) => item.id), ["new", "before", "after"]);
  assert.equal(saved.activeId, "before");
  assert.equal(saved.windows[1]?.customTitle, "Before");
  assert.equal(saved.windows[1]?.tabPinned, true);
  assert.equal(saved.windows[1]?.groupId, "pair");
  assert.equal(saved.windows[2]?.groupId, "pair");
});

test("imported window chrome cannot smuggle tool data or arbitrary CSS into the next layout", () => {
  assert.deepEqual(windowMetadata({
    customTitle: "QA", input: "secret", tabColor: "url(example)", tabPinned: "false",
  }), { customTitle: "QA" });
  assert.deepEqual(windowMetadata({ customTitle: "line\nbreak", tabColor: "constructor" }), {});
});
