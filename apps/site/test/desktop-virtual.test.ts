import { test } from "node:test";
import assert from "node:assert/strict";
import { defaultPrefs, parseLayout, parsePrefs, parseWorkspace, serializeLayout, serializePrefs, serializeWorkspace } from "../src/desktop/persistence.ts";
import { parseSession, serializeSession, snapshotLayout } from "../src/desktop/session.ts";
import { canSaveDraft } from "../src/desktop/session-drafts.ts";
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

test("two copies keep their own tab labels and links when applying over already open tools", () => {
  const state = pair();
  const copy = {
    ...state.windows[0]!, id: "second-copy", instance: 2, customTitle: "Alternate",
    tabColor: "green", tabPinned: true, tabActive: false,
  };
  state.windows.push(copy);
  const layout = snapshotLayout(state, { width: 1280, height: 920 }, "Data", [
    { id: "session-id", sourceId: "b", targetId: copy.id, paused: true },
  ]);
  const raw = serializeWorkspace(layout);
  assert.doesNotMatch(raw, /second-copy|session-id/);
  const saved = parseWorkspace(raw, slugs)!;
  const opened = desktopReducer(state, {
    type: "apply-workspace", replace: false, activeIndex: saved.activeIndex,
    windows: saved.windows.map((item, index) => ({ ...item, id: `fresh-${index}`, instance: item.instance! })),
  });
  assert.deepEqual(opened.windows.map((window) => window.id), ["a", "b", "second-copy"]);
  const target = opened.windows[saved.links![0]!.target]!;
  assert.equal(target.customTitle, "Alternate");
  assert.equal(target.tabColor, "green");
  assert.equal(target.tabPinned, true);
  assert.equal(saved.links![0]!.paused, true);
  assert.equal(opened.activeId, "a");
  const tampered = JSON.parse(raw);
  tampered.links[0].target = 4;
  assert.equal(parseWorkspace(JSON.stringify(tampered), slugs), null);
  tampered.links[0].target = 1;
  assert.equal(parseWorkspace(JSON.stringify(tampered), slugs), null);
  tampered.links = [];
  tampered.windows[2].instance = 1;
  assert.equal(parseWorkspace(JSON.stringify(tampered), slugs), null);
});

test("reload and portable project backups preserve links across desktops but not ids, input or wallpaper bytes", () => {
  let state = desktopReducer(pair(), { type: "rename-desktop", name: "First" });
  state = desktopReducer(state, { type: "new-desktop", name: "Second" });
  state = desktopReducer(state, { type: "open-tool", slug: "base64-encoder", id: "private-target", instance: 1, bounds, fresh: false });
  state.windows[0] = { ...state.windows[0]!, customTitle: "Encoded" };
  Object.assign(state.windows[0]!, { input: "private-text", result: "private-result" });
  const links = [{ id: "private-link", sourceId: "b", targetId: "private-target", payload: "private-payload" }];
  const live = parseLayout(serializeLayout(state, links), slugs, categories)!;
  assert.equal(live.links?.[0]?.sourceId, "b");
  assert.equal(live.links?.[0]?.targetId, "private-target");
  assert.equal(live.windows[0]?.customTitle, "Encoded");
  const profile = { ...defaultPrefs([]), icon: "desktop" as const, color: "#123456", image: "private-file" };
  const raw = serializeSession(state, { width: 1280, height: 920 }, links, "Desk", () => profile)!;
  assert.doesNotMatch(raw, /private-/);
  const restored = parseSession(raw, slugs, categories)!;
  assert.equal(restored.active, 1);
  assert.deepEqual(restored.projects.map((project) => project.name), ["First", "Second"]);
  assert.equal(restored.projects[1]!.profile.color, profile.color);
  assert.equal(restored.projects[1]!.windows[0]?.customTitle, "Encoded");
  assert.deepEqual(restored.links, [{ source: 1, target: 2 }]);
  const broken = JSON.parse(raw);
  broken.projects[0].windows[0].slug = "retired";
  assert.equal(parseSession(JSON.stringify(broken), slugs, categories), null);
});

test("project themes travel with sessions but local accessibility choices do not", () => {
  const prefs = defaultPrefs([]);
  prefs.appearance = { scale: 150, fontSize: 22, reduceMotion: true };
  prefs.projectTheme = { mode: "dark", accent: "#9be5c4", transparency: 0, blur: 0 };
  const saved = parsePrefs(serializePrefs(prefs), slugs, categories)!;
  assert.deepEqual(saved.appearance, prefs.appearance);
  const state = desktopReducer(pair(), { type: "new-desktop", name: "Second" });
  const raw = serializeSession(state, { width: 1280, height: 920 }, [], "Desk", (index) => ({
    ...saved, icon: "desktop", color: "#123456", projectTheme: { ...saved.projectTheme, mode: index ? "dark" : "light" },
  }))!;
  assert.doesNotMatch(raw, /"appearance"/);
  const session = parseSession(raw, slugs, categories)!;
  assert.equal(session.projects[0]!.profile.projectTheme.mode, "light");
  assert.deepEqual(session.projects[1]!.profile.projectTheme, prefs.projectTheme);
  const broken = JSON.parse(raw);
  broken.projects[1].profile.projectTheme = { mode: "dark", accent: "url(x)", transparency: 100, blur: -5 };
  const theme = parseSession(JSON.stringify(broken), slugs, categories)!.projects[1]!.profile.projectTheme;
  assert.deepEqual(theme, { ...defaultPrefs([]).projectTheme, mode: "dark" });
});

test("bad desktop scale and font size cannot make saved controls unreachable", () => {
  const prefs = parsePrefs(JSON.stringify({ v: 1, appearance: { scale: 0, fontSize: 900, reduceMotion: true } }), slugs, categories)!;
  assert.deepEqual(prefs.appearance, { ...defaultPrefs([]).appearance, reduceMotion: true });
});

test("local draft consent cannot opt sensitive tools or recognizable credentials into storage", () => {
  assert.equal(canSaveDraft("word-counter", "Release notes"), true);
  assert.equal(canSaveDraft("text-lines", "one\ntwo"), true);
  assert.equal(canSaveDraft("password-generator", "Release notes"), false);
  assert.equal(canSaveDraft("json-beautifier", "{}"), false);
  assert.equal(canSaveDraft("text-case-converter", "Authorization: Bearer abc"), false);
  assert.equal(canSaveDraft("word-counter", "notes\npassword=hunter2"), false);
  assert.equal(canSaveDraft("word-counter", "-----BEGIN RSA PRIVATE KEY-----"), false);
  assert.equal(canSaveDraft("word-counter", "eyJhbGciOiJIUzI1NiJ9.e30.signature"), false);
});
