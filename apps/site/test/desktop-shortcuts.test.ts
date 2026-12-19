import assert from "node:assert/strict";
import test from "node:test";
import { moveShortcut } from "../src/desktop/shortcuts.ts";
import { readUsage, sortedShortcuts } from "../src/desktop/surface.ts";

const positions = {
  a: { column: 0, row: 0 },
  b: { column: 0, row: 2 },
  c: { column: 2, row: 1 },
  d: { column: 2, row: 3 },
};

test("frequency sort credits tools inside folders and uses natural names for ties without mutating the undo snapshot", () => {
  const tools = new Map([["a", { category: "z" }], ["b", { category: "a" }], ["c", { category: "a" }]]);
  const counts = readUsage('{"a":2,"b":2,"c":-1,"removed":9}', new Set(tools.keys()));
  assert.deepEqual({ ...counts }, { a: 2, b: 2 });
  const prefs = {
    shortcuts: ["tool:a", "tool:b", "cat:a", "folder:x"],
    folders: [{ id: "x", name: "Folder", items: ["tool:a", "tool:b"] }],
  };
  const labels: Record<string, string> = { "tool:a": "Tool 10", "tool:b": "Tool 2", "cat:a": "Zebra", "folder:x": "Folder" };
  const catalog = {
    tools, lang: "en", folderLabel: "Folder",
    categories: new Map([["a", { label: "Zebra" }], ["z", { label: "Alpha" }]]),
    info: (id: string) => ({ label: labels[id]!, category: id === "tool:a" ? "z" : "a" }),
  };
  assert.deepEqual(sortedShortcuts("frequency", prefs, counts, catalog), ["folder:x", "tool:b", "tool:a", "cat:a"]);
  assert.deepEqual(sortedShortcuts("category", prefs, counts, catalog), ["tool:a", "folder:x", "cat:a", "tool:b"]);
  assert.deepEqual(sortedShortcuts("name", prefs, readUsage("invalid", new Set(tools.keys())), catalog), ["folder:x", "tool:b", "tool:a", "cat:a"]);
  assert.deepEqual(prefs.shortcuts, ["tool:a", "tool:b", "cat:a", "folder:x"]);
});

test("group drop preserves gaps and swaps displaced icons into vacated cells", () => {
  const next = moveShortcut(positions, Object.keys(positions), "a", { column: 2, row: 1 }, ["a", "b"]);
  assert.deepEqual(next, {
    a: { column: 2, row: 1 }, b: { column: 2, row: 3 },
    c: { column: 0, row: 0 }, d: { column: 0, row: 2 },
  });
  assert.deepEqual(positions.a, { column: 0, row: 0 });
  assert.deepEqual(positions.c, { column: 2, row: 1 });
});

test("overlapping group translation does not displace members of its own selection", () => {
  const source = { a: { column: 0, row: 0 }, b: { column: 0, row: 1 }, c: { column: 0, row: 2 } };
  assert.deepEqual(moveShortcut(source, ["a", "b", "c"], "a", { column: 0, row: 1 }, ["a", "b"]), {
    a: { column: 0, row: 1 }, b: { column: 0, row: 2 }, c: { column: 0, row: 0 },
  });
});

test("a hidden reserved cell rejects the entire group, not just its colliding member", () => {
  assert.equal(moveShortcut(positions, ["a", "b", "c"], "a", { column: 2, row: 1 }, ["a", "b"]), positions);
});

test("every member must fit coordinate bounds and belong to visible shortcuts", () => {
  const ids = Object.keys(positions);
  assert.equal(moveShortcut(positions, ids, "a", { column: 1, row: 255 }, ["a", "b"]), positions);
  assert.equal(moveShortcut(positions, ids, "b", { column: 0, row: 0 }, ["a", "b"]), positions);
  assert.equal(moveShortcut(positions, ["a"], "a", { column: 1, row: 1 }, ["a", "b"]), positions);
  assert.equal(moveShortcut(positions, ids, "a", { column: 1, row: 1 }, ["missing", "a"]), positions);
  assert.equal(moveShortcut(positions, ids, "a", { column: 1, row: 1 }, ["b"]), positions);
});

test("duplicate selection ids do not create extra occupants and a no-op retains identity", () => {
  const ids = Object.keys(positions);
  assert.deepEqual(
    moveShortcut(positions, ids, "a", { column: 3, row: 0 }, ["a", "a", "b"]),
    moveShortcut(positions, ids, "a", { column: 3, row: 0 }, ["a", "b"]),
  );
  assert.equal(moveShortcut(positions, ids, "a", positions.a, ["a", "b"]), positions);
});
