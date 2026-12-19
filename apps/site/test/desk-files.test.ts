import assert from "node:assert/strict";
import { test } from "node:test";
import { DeskFileTree } from "../src/desktop/desk-file-tree.ts";

test("keeping a file stores its path but neither siblings nor future drops", () => {
  const desk = new DeskFileTree();
  const folder = desk.add(["Docs"], null)!;
  const nested = desk.add(["Reports"], folder.id)!;
  const first = desk.add([new File(["a"], "a.txt"), new File(["b"], "b.txt")], nested.id)!;
  assert.deepEqual([...desk.kept], []);
  desk.keep(first, true);
  assert.deepEqual([...desk.kept], [folder.id, nested.id, first.id]);
  desk.keep(folder, true);
  const later = desk.add([new File(["private"], "later.txt")], nested.id)!;
  const reopened = new DeskFileTree();
  reopened.restore(Array.from(desk.kept, (id) => desk.entries.get(id)!));
  assert.deepEqual(reopened.children(nested.id).map((item) => item.name), ["a.txt", "b.txt"]);
  assert.equal(reopened.entries.has(later.id), false);
  desk.keep(folder, false);
  assert.deepEqual([...desk.kept], []);
  assert.equal(desk.entries.get(later.id)?.file, later.file);
});

test("a parent cannot be dragged into a descendant and undo restores the entire branch despite a name collision", () => {
  const desk = new DeskFileTree();
  const parent = desk.add(["Reports"], null)!;
  const child = desk.add(["Q1"], parent.id)!;
  const file = desk.add([new File(["data"], "summary.csv")], child.id)!;
  assert.equal(desk.move(parent, child.id), false);
  assert.equal(desk.entries.get(parent.id)?.parent, null);
  desk.keep(file, true);
  desk.remove(parent);
  assert.equal(desk.entries.has(file.id), false);
  assert.equal(desk.kept.has(file.id), false);
  const replacement = desk.add(["reports"], null)!;
  const restored = desk.undo()!;
  assert.equal(restored.name, "Reports (2)");
  assert.equal(desk.entries.get(replacement.id)?.name, "reports");
  assert.deepEqual(desk.parents(file.parent).map((part) => part.name), ["Reports (2)", "Q1"]);
  assert.equal(desk.entries.get(file.id)?.file, file.file);
  assert.ok(desk.kept.has(file.id));
});

test("saving an editor tab after deletion creates a separate temporary file and subsequent saves update that copy", async () => {
  const desk = new DeskFileTree();
  const original = desk.add([new File(["old"], "note.txt")], null)!;
  desk.keep(original, true);
  desk.remove(original);
  const other = desk.add([new File(["other"], "note.txt")], null)!;
  const next = new File(["edit"], "note.txt");
  const copy = desk.save(original.file, next);
  assert.equal(copy.name, "note (2).txt");
  assert.ok(!desk.kept.has(copy.id));
  const saved = desk.save(next, new File(["new"], "note.txt"));
  assert.equal(saved.id, copy.id);
  assert.equal(await desk.entries.get(saved.id)?.file?.text(), "new");
  assert.equal(await desk.entries.get(other.id)?.file?.text(), "other");
});

test("the same shelf file in two folders edits only the opened copy", async () => {
  const desk = new DeskFileTree();
  const input = new File(["initial"], "shared.txt");
  const first = desk.add([input], null)!;
  const folder = desk.add(["Other"], null)!;
  const second = desk.add([input], folder.id)!;
  desk.save(second.file, new File(["changed"], input.name));
  assert.equal(await desk.entries.get(first.id)?.file?.text(), "initial");
  assert.equal(await desk.entries.get(second.id)?.file?.text(), "changed");
});

test("cross-tab moves cannot hide files in a cycle or a deleted folder on reload", () => {
  const desk = new DeskFileTree();
  desk.restore([
    { id: "a", parent: "b", name: "A", opens: 0 },
    { id: "b", parent: "a", name: "B", opens: 0 },
    { id: "orphan", parent: "gone", name: "C", opens: 0 },
  ]);
  assert.deepEqual(desk.children(null).map((item) => item.name), ["A", "C"]);
  assert.deepEqual(desk.parents("b").map((item) => item.name), ["A", "B"]);
});
