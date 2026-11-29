import { test } from "node:test";
import assert from "node:assert/strict";
import { parsePrefs } from "../src/desktop/persistence.ts";
import { MAX_WORKSPACE_WINDOWS, captureWorkspace, workspaceWindowListFull } from "../src/desktop/workspaces.ts";
import type { DeskWindow } from "../src/desktop/types.ts";

test("one layout keeps exactly 16 windows and leaves one more out", () => {
  assert.equal(MAX_WORKSPACE_WINDOWS, 16);
  assert.equal(workspaceWindowListFull(0), false);
  assert.equal(workspaceWindowListFull(15), false);
  assert.equal(workspaceWindowListFull(16), true);

  const slugs = Array.from({ length: MAX_WORKSPACE_WINDOWS + 1 }, (_, index) => `tool-${index + 1}`);
  const windows = slugs.map((slug) => ({
    slug,
    bounds: { x: 0, y: 0, width: 1, height: 1 },
    mode: "normal" as const,
  }));
  const prefs = parsePrefs(JSON.stringify({
    v: 1,
    shortcuts: [],
    workspaces: [{ id: "desk", name: "Desk", windows }],
  }), new Set(slugs), new Set(["encoding"]));
  assert.equal(prefs?.workspaces.length, 1);
  assert.equal(prefs?.workspaces[0]?.windows.length, MAX_WORKSPACE_WINDOWS);
  assert.equal(prefs?.workspaces[0]?.windows[0]?.slug, "tool-1");
  assert.equal(prefs?.workspaces[0]?.windows[MAX_WORKSPACE_WINDOWS - 1]?.slug, "tool-16");
  assert.equal(prefs?.workspaces[0]?.windows.some((window) => window.slug === "tool-17"), false);

  const desk = { width: 1440, height: 900 };
  const open = slugs.map((slug, index): DeskWindow => ({
    id: slug,
    kind: "tool",
    slug,
    instance: 1,
    bounds: { x: 80, y: 60, width: 520, height: 360 },
    mode: "normal",
    z: index,
  }));
  const captured = captureWorkspace(open, desk);
  assert.equal(captured.length, MAX_WORKSPACE_WINDOWS);
  assert.equal(captured[0]?.slug, "tool-1");
  assert.equal(captured[MAX_WORKSPACE_WINDOWS - 1]?.slug, "tool-16");
  assert.equal(captured.some((window) => window.slug === "tool-17"), false);
});
