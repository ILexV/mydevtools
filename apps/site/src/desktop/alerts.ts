import "./alerts.css";

const DND_KEY = "mdt.desktop.dnd.v1";
const HISTORY_LIMIT = 50;

type AlertKind = "info" | "done" | "error";
type Source = { id: string } | "tasks" | "update";

export interface DeskAlerts {
  notify(message: string, kind?: AlertKind, source?: Source, transient?: string): void;
  attach(doc: Document, id: string, markFailed: () => void): void;
}

interface Options {
  text(key: string): string;
  svgWrap(body: string, size: number): string;
  readKey(key: string): string | null;
  writeKey(key: string, value: string): void;
  title(id: string): string | undefined;
  activate(id: string): void;
}

/** The list itself is the entire history. Only the quiet-mode preference leaves this document. */
export function createDesktopAlerts({ text, svgWrap, readKey, writeKey, title, activate }: Options): DeskAlerts {
  const toast = document.querySelector<HTMLElement>("[data-desk-toast]")!;
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "desk-tray-btn";
  toggle.dataset.deskAlerts = "";
  toggle.setAttribute("aria-controls", "desk-alerts");
  toggle.setAttribute("aria-expanded", "false");
  toggle.innerHTML = svgWrap('<path d="M5 8a5 5 0 0 1 10 0c0 4 2 5 2 6H3c0-1 2-2 2-6Zm3.4 9a2 2 0 0 0 3.2 0"/><path class="desk-bell-slash" d="M2 2l16 16"/>', 18);
  const badge = document.createElement("span");
  badge.className = "desk-count";
  badge.dataset.alertCount = "";
  toggle.append(badge);

  const panel = document.createElement("aside");
  panel.id = "desk-alerts";
  panel.className = "desk-alerts";
  panel.dataset.alertPanel = "";
  panel.hidden = true;
  panel.setAttribute("aria-labelledby", "desk-alert-title");
  panel.innerHTML = `<header><h2 id="desk-alert-title"></h2>
    <button type="button" class="desk-win-btn" data-alert-close>${svgWrap('<path d="M5 5l10 10M15 5 5 15"/>', 16)}</button></header>
    <div class="desk-alert-actions"><label><input type="checkbox" data-alert-dnd></label>
    <button type="button" class="ds-btn ds-btn-small ds-btn-ghost" data-alert-clear disabled></button></div>
    <p class="desk-muted" data-alert-empty></p><ol data-alert-list aria-live="polite"></ol>`;
  panel.querySelector("h2")!.textContent = text("AlertsTitle");
  const close = panel.querySelector<HTMLButtonElement>("[data-alert-close]")!;
  close.setAttribute("aria-label", text("Close"));
  close.title = text("Close");
  const dnd = panel.querySelector<HTMLInputElement>("[data-alert-dnd]")!;
  dnd.after(text("AlertsDnd"));
  dnd.checked = readKey(DND_KEY) === "1";
  const clear = panel.querySelector<HTMLButtonElement>("[data-alert-clear]")!;
  clear.textContent = text("AlertsClear");
  const empty = panel.querySelector<HTMLElement>("[data-alert-empty]")!;
  empty.textContent = text("AlertsEmpty");
  const list = panel.querySelector("ol")!;
  document.querySelector("[data-desk-clock]")!.before(toggle, panel);

  const clock = new Intl.DateTimeFormat(document.documentElement.lang, { timeStyle: "short" });
  let unread = 0;
  let toastTimer = 0;
  function hideToast() {
    window.clearTimeout(toastTimer);
    toast.hidden = true;
    toast.textContent = "";
  }
  function updateBadge() {
    badge.hidden = !unread;
    badge.textContent = String(unread);
    toggle.classList.toggle("is-muted", dnd.checked);
    toggle.title = text("AlertsTitle") + (unread ? ` (${unread})` : "") + (dnd.checked ? ` · ${text("AlertsDnd")}` : "");
    toggle.setAttribute("aria-label", toggle.title);
    list.setAttribute("aria-live", dnd.checked ? "off" : "polite");
  }
  updateBadge();
  dnd.addEventListener("change", () => {
    writeKey(DND_KEY, dnd.checked ? "1" : "0");
    updateBadge();
  });
  window.addEventListener("storage", (event) => {
    if (event.key !== DND_KEY && event.key !== null) return;
    dnd.checked = event.newValue === "1";
    if (dnd.checked) hideToast();
    updateBadge();
  });
  clear.addEventListener("click", () => {
    list.replaceChildren();
    empty.hidden = false;
    clear.disabled = true;
    dnd.focus();
  });

  function show(open: boolean) {
    panel.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    if (!open) return;
    hideToast();
    unread = 0;
    updateBadge();
    for (const button of list.querySelectorAll<HTMLButtonElement>("[data-alert-window]")) {
      button.hidden = !title(button.dataset.alertWindow!);
    }
    list.scrollTop = 0;
    close.focus({ preventScroll: true });
  }
  toggle.addEventListener("click", () => show(!!panel.hidden));
  close.addEventListener("click", () => { show(false); toggle.focus(); });
  panel.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      close.click();
    }
  });
  function dismissOutside(event: Event) {
    if (!panel.hidden && !panel.contains(event.target as Node) && !toggle.contains(event.target as Node)) show(false);
  }
  document.addEventListener("pointerdown", dismissOutside, true);
  document.addEventListener("focusin", dismissOutside);
  window.addEventListener("blur", () => { if (!panel.hidden) show(false); });
  list.addEventListener("click", (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>("[data-alert-action]");
    if (!button) return;
    const id = button.dataset.alertWindow;
    if (id && !title(id)) { button.hidden = true; return; }
    show(false);
    if (id) activate(id);
    else if (button.dataset.alertAction === "tasks") document.dispatchEvent(new CustomEvent("mdt:shelf-open", { detail: "tasks" }));
    else document.dispatchEvent(new Event("mdt:open-offline"));
  });

  // Summaries use catalog titles and localized statuses, never error details, file names or progress labels.
  function notify(message: string, kind: AlertKind = "info", source?: Source, transient = message) {
    const row = document.createElement("li");
    row.dataset.alertKind = kind;
    const time = document.createElement("time");
    time.textContent = clock.format();
    const summary = document.createElement("span");
    summary.textContent = message;
    row.append(time, summary);
    if (source) {
      const action = document.createElement("button");
      action.type = "button";
      action.className = "ds-btn ds-btn-small ds-btn-ghost";
      action.dataset.alertAction = typeof source === "string" ? source : "window";
      if (typeof source === "object") action.dataset.alertWindow = source.id;
      action.textContent = text(source === "tasks" ? "ShelfQueue" : source === "update" ? "AlertsReview" : "AlertsFocus");
      row.append(action);
    }
    list.prepend(row);
    if (list.childElementCount > HISTORY_LIMIT) list.lastElementChild!.remove();
    empty.hidden = true;
    clear.disabled = false;
    if (panel.hidden) {
      unread = Math.min(unread + 1, HISTORY_LIMIT);
      updateBadge();
      if (!dnd.checked) {
        window.clearTimeout(toastTimer);
        toast.textContent = transient;
        toast.hidden = false;
        toastTimer = window.setTimeout(hideToast, 4000);
      }
    }
    if (typeof source === "object" && kind !== "info") {
      document.dispatchEvent(new CustomEvent("mdt:window-alert", { detail: { id: source.id, kind } }));
    }
  }
  document.addEventListener("mdt:update-ready", () => notify(text("AlertsUpdate"), "info", "update"));

  /** Observe the tool's own indicators; never poll the local agent or copy error text. */
  function attach(doc: Document, id: string, markFailed: () => void) {
    const name = title(id);
    if (!name) return;
    const agent = doc.querySelector("[data-agent-popover]");
    let connected = false;
    const statuses = doc.querySelectorAll<HTMLElement>("main.tool :is([role=alert], .ds-alert-error, [data-http-response-status], [data-http-runner-summary])");
    const results = doc.querySelector("[data-hash-results]");
    if (!statuses.length && !agent && !results) return;
    const visibleErrors = new Set<Element>();
    function appeared(node: Element, active: boolean): boolean {
      if (!active) {
        visibleErrors.delete(node);
        return false;
      }
      if (visibleErrors.has(node)) return false;
      visibleErrors.add(node);
      return true;
    }
    function sync() {
      const online = !!agent?.classList.contains("is-connected");
      if (online !== connected) {
        connected = online;
        notify(`${name} · ${text(online ? "AlertsConnected" : "AlertsDisconnected")}`, "info", { id });
      }
      let newError = results && appeared(results, !!results.querySelector(".ds-alert-error:not([hidden])"));
      for (const status of statuses) {
        const active = !status.hidden && status.hasChildNodes() && status.matches("[role=alert], .ds-alert-error, .is-error");
        if (appeared(status, active)) newError = true;
      }
      if (newError) {
        markFailed();
        notify(`${name} · ${text("AlertsError")}`, "error", { id });
      }
    }
    const observer = new MutationObserver(sync);
    if (agent) observer.observe(agent, { attributeFilter: ["class"] });
    for (const status of statuses) observer.observe(status, { attributeFilter: ["hidden", "class"], childList: true });
    if (results) observer.observe(results, { childList: true });
    doc.defaultView?.addEventListener("pagehide", () => observer.disconnect(), { once: true });
    sync();
  }
  return { notify, attach };
}
