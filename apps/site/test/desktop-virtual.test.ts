import { test } from "node:test";
import assert from "node:assert/strict";
import { parseLayout, parseWorkspace, serializeLayout, serializeWorkspace } from "../src/desktop/persistence.ts";
import { desktopReducer, orderedDesktops } from "../src/desktop/reducer.ts";
import { emptyDesk, type DeskState } from "../src/desktop/types.ts";
import { captureWorkspace } from "../src/desktop/workspaces.ts";

const bounds = { x: 12, y: 8, width: 640, height: 460 };
const slugs = new Set(["base64-encoder", "json-beautifier"]);
const categories = new Set<string>();

function pair(): DeskState {
  const first = desktopReducer(emptyDesk, {
    type: "open-tool", slug: "base64-encoder", id: "a", fresh: false, instance: 1, bounds,
  });
  const second = desktopReducer(first, {
    type: "open-tool", slug: "json-beautifier", id: "b", fresh: false, instance: 1, bounds,
  });
  return desktopReducer(second, { type: "group", id: "a", targetId: "b" });
}

test("switching and merging desktops preserves selected tabs and two copies of the same tool across reload", () => {
  let state = desktopReducer(pair(), { type: "rename-desktop", name: "API" });
  state = desktopReducer(state, { type: "new-desktop", name: "Reports" });
  state = desktopReducer(state, {
    type: "open-tool", slug: "base64-encoder", id: "c", fresh: false, instance: 1, bounds,
  });
  state = parseLayout(serializeLayout(state), slugs, categories)!;
  assert.equal(state.activeId, "c");
  assert.deepEqual(orderedDesktops(state).map((desk) => desk.name), ["API", "Reports"]);
  state = desktopReducer(state, { type: "switch-desktop", index: 0 });
  assert.equal(state.activeId, "a");
  assert.equal(state.windows.find((window) => window.tabActive)?.id, "a");
  state = desktopReducer(state, { type: "move-to-desktop", index: 1, id: "a" });
  assert.deepEqual(orderedDesktops(state)[0]?.windows, []);
  assert.deepEqual(state.windows.filter((window) => window.groupId).map((window) => window.id), ["a", "b"]);
  state = desktopReducer(state, { type: "remove-desktop" });
  state = parseLayout(serializeLayout(state), slugs, categories)!;
  assert.equal(state.virtual?.name, "API");
  assert.deepEqual(state.windows.map((window) => window.id), ["c", "a", "b"]);
  assert.equal(state.activeId, "a");
});

test("activating a background job selects its desktop and its tab, without exposing hidden windows to local replace", () => {
  let state = desktopReducer(pair(), { type: "new-desktop", name: "Other" });
  state = desktopReducer(state, { type: "apply-workspace", replace: true, windows: [
    { slug: "json-beautifier", id: "c", instance: 1, mode: "normal", bounds },
  ] });
  state = desktopReducer(state, { type: "activate", id: "b" });
  assert.equal(state.activeId, "b");
  assert.equal(state.windows.find((window) => window.tabActive)?.id, "b");
  assert.equal(state.virtual?.others[0]?.activeId, "c");
});

test("grouping into a previously detached tab does not pull its old group across desktops", () => {
  let state = pair();
  state = desktopReducer(state, { type: "open-tool", slug: "base64-encoder", id: "c", instance: 2, bounds, fresh: true });
  state = desktopReducer(state, { type: "group", id: "c", targetId: "a" });
  state = desktopReducer(state, { type: "ungroup", id: "b", bounds });
  state = desktopReducer(state, { type: "new-desktop", name: "Other" });
  state = desktopReducer(state, { type: "open-tool", slug: "base64-encoder", id: "d", instance: 1, bounds, fresh: true });
  state = desktopReducer(state, { type: "switch-desktop", index: 0 });
  state = desktopReducer(state, { type: "move-to-desktop", id: "b", index: 1 });
  state = desktopReducer(state, { type: "group", id: "d", targetId: "b" });
  state = desktopReducer(state, { type: "remove-desktop" });
  state = desktopReducer(state, { type: "minimize", id: "b" });
  assert.deepEqual(state.windows.filter((window) => window.mode === "normal").map((window) => window.id), ["a", "c"]);
});

test("portable layouts preserve the selected tab but never include iframe data or trust foreign window ids", () => {
  const windows = captureWorkspace(pair().windows, { width: 1280, height: 920 });
  const saved = {
    name: "API", id: "secret-id", files: ["secret-file"],
    windows: windows.map((window) => ({
      ...window, groupId: "secret-group", text: "secret-input", bounds: { ...window.bounds, data: "secret-value" },
    })),
  };
  const raw = serializeWorkspace(saved);
  assert.doesNotMatch(raw, /secret/);
  const imported = parseWorkspace(raw, slugs)!;
  assert.deepEqual(imported.windows, windows);
  const applied = desktopReducer(emptyDesk, {
    type: "apply-workspace", replace: true,
    windows: imported.windows.map((window) => ({ ...window, id: window.slug, instance: 1 })),
  });
  assert.equal(applied.activeId, "base64-encoder");
  const tampered = JSON.parse(raw);
  tampered.id = "secret-id";
  tampered.windows[0].input = "secret-input";
  const sanitized = parseWorkspace(JSON.stringify(tampered), slugs);
  assert.ok(sanitized);
  assert.doesNotMatch(JSON.stringify(sanitized), /secret/);
  tampered.windows[1].slug = "unknown";
  assert.equal(parseWorkspace(JSON.stringify(tampered), slugs), null);
  assert.equal(parseWorkspace(JSON.stringify({ ...JSON.parse(raw), v: 2 }), slugs), null);
});
