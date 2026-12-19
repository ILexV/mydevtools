import { formatBytes } from "@/lib/format";
import { OFFLINE_ASSETS, OFFLINE_PAGES, packName, usesLocalAgent, validOfflinePlan, type OfflinePlan } from "@/lib/offline-storage";
import { BASE_URL, withBase } from "@/lib/url";
import "./offline.css";

export interface Monitor {
  label: string;
  availLeft: number;
  availTop: number;
  availWidth: number;
  availHeight: number;
}

interface OfflineTool {
  slug: string;
  category: string;
  title: string;
  href: string;
}

async function downloadPack(name: string, plan: OfflinePlan, signal: AbortSignal): Promise<void> {
  const cache = await caches.open(name);
  const old = await cache.keys();
  const requests = Object.entries(plan.files).map(([url, integrity]) => new Request(url, {
    integrity, signal, cache: "no-store", redirect: "error", credentials: "omit", mode: "same-origin",
  }));
  // Cache.addAll commits one atomic batch. An abort, quota error or a hash
  // mismatch mid-deploy leaves every entry of the last working pack intact.
  await cache.addAll(requests);
  for (const request of old) {
    if (!Object.hasOwn(plan.files, new URL(request.url).pathname)) await cache.delete(request);
  }
}

/** Inspect what the worker can actually serve, including lazy worker modules.
 * No page downloads, and no tool initialization just to populate this list. */
async function inspectTools(tools: OfflineTool[], name: string) {
  const available = new Set<string>();
  const pack = await caches.has(name) ? await caches.open(name) : null;
  const packed = new Set((await pack?.keys())?.map((request) => new URL(request.url).pathname));
  const assets = await caches.open(OFFLINE_ASSETS);
  const paths = new Set((await assets.keys()).map((request) => request.url));
  const pages = await caches.open(OFFLINE_PAGES);
  for (const tool of tools) {
    if (usesLocalAgent(tool)) continue;
    const page = packed.has(tool.href) ? await pack!.match(tool.href, { ignoreVary: true }) : await pages.match(tool.href);
    if (!page?.ok) continue;
    const manifest = /data-offline-assets="([^"]+)"/.exec(await page.text())?.[1];
    if (!manifest || manifest === "pending") continue;
    if (manifest.split(" ").every((item) => {
      const path = item.slice(0, item.lastIndexOf(":"));
      return packed.has(path) || paths.has(location.origin + path);
    })) available.add(tool.slug);
  }
  return { available, installed: packed.size > 0 };
}

export function bindDeskOffline(
  settings: HTMLDialogElement, tools: OfflineTool[], text: (key: string) => string, openSettings: () => void,
): void {
  const name = packName(document.documentElement.lang);
  const panel = document.createElement("details");
  panel.dataset.deskOffline = "";
  panel.className = "desk-resources desk-offline";
  const summary = document.createElement("summary");
  summary.textContent = text("OfflineTitle");
  const hint = document.createElement("p");
  hint.className = "desk-set-note";
  hint.textContent = text("OfflineHint");
  const status = document.createElement("output");
  const progress = document.createElement("progress");
  progress.setAttribute("aria-label", text("OfflineSaving"));
  progress.hidden = true;
  const actions = document.createElement("div");
  actions.className = "desk-set-actions";
  function button(key: string) {
    const node = document.createElement("button");
    node.type = "button";
    node.className = "ds-btn ds-btn-small";
    node.textContent = text(key);
    node.hidden = true;
    actions.append(node);
    return node;
  }
  const update = button("OfflineActivate");
  update.dataset.offlineActivate = "";
  const save = button("OfflineSave");
  save.dataset.offlineSave = "";
  save.classList.add("ds-btn-primary");
  const cancel = button("Cancel");
  const clear = button("OfflineClear");
  clear.dataset.offlineClear = "";
  const note = document.createElement("output");
  const list = document.createElement("ul");
  list.className = "desk-offline-tools";
  panel.append(summary, hint, actions, note, progress, status, list);
  settings.querySelector(".desk-dialog-body")!.prepend(panel);

  let waiting: ServiceWorker | undefined;
  document.addEventListener("mdt:update-ready", (event) => {
    waiting = (event as CustomEvent<ServiceWorker>).detail;
    update.hidden = false;
    update.disabled = false;
    summary.textContent = `${text("OfflineTitle")} · ${text("OfflineUpdate")}`;
  });
  document.addEventListener("mdt:open-offline", () => {
    if (!settings.open) openSettings();
    panel.open = true;
    summary.focus();
    summary.scrollIntoView({ block: "nearest" });
  });
  update.addEventListener("click", () => {
    // Never reload any document, even when activation was requested here.
    if (!waiting) return;
    update.disabled = true;
    waiting.postMessage("SKIP_WAITING");
  });
  if (!("caches" in window) || !("serviceWorker" in navigator)) {
    status.textContent = text("OfflineUnavailable");
    return;
  }

  const worker = new URL(withBase("sw.js"), location.origin).href;
  const localCount = tools.reduce((count, tool) => count + Number(!usesLocalAgent(tool)), 0);
  const pages = new Set(tools.map((tool) => tool.href));
  pages.add(location.pathname);
  pages.add(withBase("launch/"));
  const channel = typeof BroadcastChannel === "function" ? new BroadcastChannel("mdt-offline") : null;
  let running: AbortController | undefined;
  let revision = 0;
  let plan: OfflinePlan | undefined;
  let checkingPlan: Promise<OfflinePlan | undefined> | undefined;

  async function getPlan(): Promise<OfflinePlan | undefined> {
    try {
      const response = await fetch("offline.json", { cache: "no-store", credentials: "omit", redirect: "error" });
      if (!response.ok) return;
      const value: OfflinePlan = await response.json();
      return validOfflinePlan(value, BASE_URL, pages) ? value : undefined;
    } catch {
      // The list and removal still work when disconnected.
      return undefined;
    }
  }

  async function refresh(checkPlan = false): Promise<void> {
    if (!settings.open || !panel.open || running) return;
    const id = ++revision;
    const controlled = navigator.serviceWorker.controller?.scriptURL.split("?", 1)[0] === worker;
    if (checkPlan || !controlled) {
      plan = undefined;
      checkingPlan = controlled && navigator.onLine ? getPlan() : undefined;
      save.hidden = true;
    }
    try {
      const { available, installed } = await inspectTools(tools, name);
      if (revision !== id) return;
      clear.hidden = !installed;
      const rows = document.createDocumentFragment();
      for (const tool of tools) {
        const row = document.createElement("li");
        row.dataset.offlineTool = tool.slug;
        const badge = document.createElement("span");
        const ready = controlled && available.has(tool.slug);
        badge.classList.toggle("is-ready", ready);
        badge.textContent = text(usesLocalAgent(tool) ? "OfflineAgent" : ready ? "OfflineReady" : "OfflineMissing");
        row.append(tool.title, badge);
        rows.append(row);
      }
      list.replaceChildren(rows);
      status.textContent = controlled ? `${text("OfflineReady")} · ${available.size}/${localCount}` : text("OfflineUnavailable");
      if (!controlled) return;
      if (checkingPlan) {
        const next = await checkingPlan;
        if (revision !== id) return;
        plan = next;
        checkingPlan = undefined;
      }
      save.hidden = !plan;
      if (plan) save.textContent = `${text(installed ? "OfflineRefresh" : "OfflineSave")} · ${formatBytes(plan.bytes)}`;
      else status.textContent += ` · ${text("OfflineNoPlan")}`;
    } catch {
      if (revision === id) status.textContent = text("OfflineUnavailable");
    }
  }

  async function change(remove: boolean): Promise<void> {
    const current = plan;
    if (running || (!remove && !current)) return;
    const controller = new AbortController();
    running = controller;
    ++revision;
    save.disabled = clear.disabled = true;
    progress.hidden = cancel.hidden = remove;
    note.textContent = remove ? "" : text("OfflineSaving");
    const work = async () => {
      if (remove) await caches.delete(name);
      else await downloadPack(name, current!, controller.signal);
    };
    try {
      if (navigator.locks) await navigator.locks.request(name, { signal: controller.signal }, work);
      else await work();
      note.textContent = text(remove ? "OfflineCleared" : "OfflineSaved");
      channel?.postMessage("changed");
    } catch {
      note.textContent = controller.signal.aborted ? "" : text("OfflineFailed");
    } finally {
      running = undefined;
      save.disabled = clear.disabled = false;
      progress.hidden = cancel.hidden = true;
      void refresh(true);
    }
  }

  save.addEventListener("click", () => void change(false));
  cancel.addEventListener("click", () => running?.abort());
  clear.addEventListener("click", () => {
    if (window.confirm(text("OfflineConfirm"))) void change(true);
  });
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (waiting) {
      waiting = undefined;
      update.hidden = true;
      summary.textContent = text("OfflineTitle");
      note.textContent = text("OfflineActivated");
    }
    void refresh(true);
  });
  let timer = 0;
  channel?.addEventListener("message", () => {
    if (!panel.open || !settings.open || running) return;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => void refresh(), 250);
  });
  panel.addEventListener("toggle", () => void refresh(true));
  settings.addEventListener("close", () => { panel.open = false; });
  window.addEventListener("online", () => void refresh(true));
  window.addEventListener("offline", () => void refresh(true));
}
