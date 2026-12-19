import { ACTIVITY_CONTROLS, frameActivity, type TransferDelivery } from "@/desktop/frame-bridge";
import { FLOW_BINARY_INPUTS, FLOW_ROOTS, linkPayloadTooLarge, SOURCES, STRUCTURED_TARGETS, TARGETS, type SourceSpec, type TargetSpec, type TransferMediaType } from "@/scripts/transfer-specs";
import { deliverFiles } from "@/desktop/file-delivery";
import { acceptsTextDrop, DROP_INPUT, setResultDrag } from "@/desktop/drop-data";
import { openTransferWindow, PALETTE_INPUT } from "./transfer-window.ts";

interface TransferTarget {
  slug: string;
  title: string;
  href: string;
}

interface TransferStrings {
  slug: string;
  openIn: string;
  dragResult?: string;
  received: string;
  popupBlocked: string;
  targets: TransferTarget[];
}

interface TransferRequest {
  type: "mdt:transfer-request";
  requestId: string;
  sourceSlug: string;
  targetSlug: string;
  mediaType: TransferMediaType;
  payload: string;
}

/** Paste actions are opt-in and do not expand the set of permitted live links. */
const PALETTE_TARGETS: Record<string, TargetSpec> = {
  "json-beautifier": TARGETS["json-beautifier"],
  "json-to-typescript": TARGETS["json-to-typescript"],
  "jsonpath-query": { ...TARGETS["jsonpath-query"], action: undefined },
  "data-format-converter": { root: "[data-converter-tool]", input: "[data-converter-file]", write: "value", action: "[data-converter-open]" },
  "jwt-decoder": TARGETS["jwt-decoder"],
  "base64-encoder": { ...TARGETS["base64-encoder"], action: "[data-b64-decode]" },
  "hex-encoder": FLOW_ROOTS["hex-encoder"],
  "url-encoder": TARGETS["url-encoder"],
  "qr-code-generator": { root: "[data-qrg-tool]", input: "[data-qrg-content]", write: "value" },
  "date-converter": FLOW_ROOTS["date-converter"],
  "xml-beautifier": TARGETS["xml-beautifier"],
  "color-converter": { root: "[data-color-tool]", input: "[data-color-hex]", write: "value" },
  "uuid-generator": { root: "[data-uuid-tool]", input: "[data-uuid-inspect]", write: "value" },
};

const ROOT_ACTIONS: Record<string, string> = {
  "lorem-ipsum-generator": "[data-li-generate]",
  "uuid-generator": "[data-uuid-generate]",
  "password-generator": "[data-pw-generate]",
  "pdf-to-text": "[data-pdft-extract]",
};

const LINK_DEBOUNCE_MS = 250;
/** Tools set result fields through `.value`, which no DOM event reports: a followed result is also re-read this often. */
const LINK_POLL_MS = 400;

interface EditorReadDetail {
  value?: string;
  length?: number;
  includeValue?: boolean;
}

interface EditorWriteDetail {
  value: string;
  accepted?: boolean;
}

const island = document.querySelector<HTMLScriptElement>("[data-transfer-strings]");
if (island) {
  try {
    init(JSON.parse(island.textContent || "{}") as TransferStrings);
  } catch {
    // A malformed build-time island disables this enhancement without affecting the tool.
  }
}

function init(strings: TransferStrings): void {
  if (!strings.slug || !Array.isArray(strings.targets)) return;
  const exactOrigin = window.location.origin;
  const params = new URLSearchParams(window.location.search);
  const embedded = window.parent !== window && params.get("embed") === "1";
  // A desktop window moved into its own browser window keeps talking to the desk that opened it.
  const popout = !embedded && params.get("embed") === "1" && params.get("popout") === "1" && sameOriginOpener();
  const shell: Window | null = embedded ? window.parent : popout ? window.opener as Window : null;
  const targetBySlug: Record<string, TransferTarget> = Object.fromEntries(strings.targets.map((target) => [target.slug, target]));
  const source = SOURCES[strings.slug];
  const target = TARGETS[strings.slug];
  const transferToken = new URLSearchParams(window.location.search).get("transfer");
  const receiver = target ?? PALETTE_TARGETS[strings.slug] ?? (shell ? FLOW_ROOTS[strings.slug] : undefined);
  const live = document.createElement("p");
  live.className = "visually-hidden";
  live.setAttribute("role", "status");
  live.setAttribute("aria-live", "polite");
  document.body.append(live);

  if (transferToken) {
    const url = new URL(window.location.href);
    url.searchParams.delete("transfer");
    history.replaceState(history.state, "", `${url.pathname}${url.search}${url.hash}`);
  }

  const announce = (message: string) => {
    live.textContent = "";
    window.setTimeout(() => { live.textContent = message; }, 0);
  };

  const adapter = target ?? FLOW_ROOTS[strings.slug];
  const action = adapter?.action ?? ROOT_ACTIONS[strings.slug];
  const actionButton = action ? document.querySelector<HTMLButtonElement>(action) : null;
  const scanner = document.querySelector<HTMLElement>("[data-qrs-busy]");
  const busy = () => (actionButton?.disabled && strings.slug !== "pdf-to-text") ||
    actionButton?.getAttribute("aria-busy") === "true" || scanner?.hidden === false;
  const report = (state: "error" | "large" | "empty" | "done", detail = "") =>
    shell?.postMessage({
      type: "mdt:link-state", slug: strings.slug, state,
      detail: detail.length > 4096 ? `${detail.slice(0, 4095)}…` : detail,
    }, exactOrigin);
  const stepError = () => document.querySelector<HTMLElement>(
    "main.tool .ds-alert-error:not([hidden]), main.tool .ds-hint-error[role=alert]:not([hidden])",
  )?.textContent?.trim();

  // Serialize writes to a busy worker. Like the shell's pre-load queue, only
  // the latest live update needs to run when several arrive in succession.
  let revision = 0;
  let running = false;
  let finishSource: (() => void) | undefined;
  async function runStep(payload?: string, file?: File): Promise<void> {
    const current = ++revision;
    running = true;
    try {
      if (file && !FLOW_BINARY_INPUTS[strings.slug]) {
        if (!adapter || linkPayloadTooLarge(file.size)) return report("large");
        try {
          payload = await file.text();
        } catch {
          if (current === revision) report("error");
          return;
        }
      }
      const idle = async () => {
        if (busy()) {
          const { promise, resolve } = Promise.withResolvers<void>();
          const observer = new MutationObserver(() => {
            if (!busy() || current !== revision) {
              observer.disconnect();
              resolve();
            }
          });
          if (actionButton) observer.observe(actionButton, { attributeFilter: ["disabled", "aria-busy"] });
          if (scanner) observer.observe(scanner, { attributeFilter: ["hidden"] });
          await promise;
        }
        return current === revision;
      };
      if (!await idle()) return;
      if (payload !== undefined) {
        if (!adapter || !applyTransfer(adapter, payload, true)) return report("error");
      } else {
        if (file && !deliverFiles(document, [file])) return report("error");
        if (strings.slug === "jsonpath-query") defaultJsonPath();
        actionButton?.click();
      }
      if (!await idle()) return;
      if (file && strings.slug === "pdf-to-text") {
        const pick = document.querySelector<HTMLSelectElement>("[data-pdft-preview-file]");
        if (pick && pick.options.length > 1) {
          pick.selectedIndex = pick.options.length - 1;
          pick.dispatchEvent(new Event("change"));
        }
      }
      if (finishSource) {
        finishSource();
      } else {
        const error = stepError();
        const result = strings.slug === "hash-calculator"
          ? [...document.querySelectorAll("[data-hash-results] .ds-result-row")].map((row) =>
            `${row.querySelector(".ds-result-key")?.textContent?.trim()}: ${row.querySelector(".ds-result-value")?.textContent?.trim()}`,
          ).join("\n")
          : document.querySelector("[data-cronp-human]")?.textContent?.trim();
        if (error) report("error", error);
        else if (result) report("done", result);
        else report("empty");
      }
    } finally {
      if (current === revision) running = false;
    }
  }

  const onMessage = (event: MessageEvent<unknown>) => {
    if (event.origin !== exactOrigin || !isObject(event.data)) return;
    if (event.data.type === "mdt:link-watch") {
      if (shell && event.source === shell) {
        linkWatch?.(event.data.watching === true);
        if (event.data.run === true && source) void runStep(undefined, event.data.file instanceof File ? event.data.file : undefined);
      }
      return;
    }
    if (event.data.type !== "mdt:transfer-deliver") return;
    const delivery = parseDelivery(event.data, strings.slug);
    if (!delivery) return;
    const trustedDesktop = Boolean(shell) && event.source === shell;
    const trustedPopup = Boolean(transferToken && event.source === window.opener && delivery.requestId === transferToken);
    if (!trustedDesktop && !trustedPopup) return;
    if (delivery.mediaType === DROP_INPUT && !trustedDesktop) return;
    if (trustedDesktop && delivery.live) {
      if (linkPayloadTooLarge(delivery.payload.length)) report("large");
      else void runStep(delivery.payload);
      return;
    }
    const applied = delivery.mediaType === PALETTE_INPUT
      ? applyPaletteInput(strings.slug, delivery.payload)
      : applyTransfer(delivery.mediaType === DROP_INPUT ? adapter : target, delivery.payload);
    if (applied) announce(strings.received);
  };
  window.addEventListener("message", onMessage);

  if (receiver) {
    whenTargetReady(receiver, () => {
      const postReady = () => {
        const ready = { type: "mdt:transfer-ready", slug: strings.slug, requestId: transferToken ?? undefined };
        if (shell) shell.postMessage(ready, exactOrigin);
        else if (transferToken && window.opener) window.opener.postMessage(ready, exactOrigin);
      };
      if (document.readyState === "complete") {
        postReady();
      } else {
        // Wait one task beyond load: the shell's iframe load handler installs
        // dirty tracking before queued transfer payloads can be delivered.
        window.addEventListener("load", () => window.setTimeout(postReady, 0), { once: true });
      }
    });
  }

  /** Set while a desktop window links this tool's result to another window's input. */
  let linkWatch: ((watching: boolean) => void) | null = null;
  if (source) installSourceAction(source);
  if (embedded) observeProgress(strings.slug, exactOrigin);

  function installSourceAction(spec: SourceSpec): void {
    const panel = document.querySelector<HTMLElement>(spec.panel);
    const valueNode = document.querySelector<HTMLElement>(spec.value);
    if (!panel || !valueNode) return;
    const workbench = panel.closest<HTMLElement>(".ds-workbench");
    const result = workbench?.querySelector<HTMLElement>("[data-transform-result]");
    const activeValue = () => result && workbench?.dataset.editorView === "split" ? result : valueNode;
    let actions = workbench?.querySelector<HTMLElement>("[data-result-actions]")
      ?? (spec.actions ? document.querySelector<HTMLElement>(spec.actions) : panel.querySelector<HTMLElement>(".ds-panel-actions, .ds-actions"));
    if (!actions) {
      const head = panel.querySelector<HTMLElement>(".ds-panel-head, .ds-output-head");
      if (!head) return;
      actions = document.createElement("div");
      actions.className = head.classList.contains("ds-panel-head") ? "ds-panel-actions" : "ds-actions";
      head.append(actions);
    }

    const slugs = STRUCTURED_TARGETS[spec.mediaType];
    const options = slugs
      .filter((slug) => slug !== strings.slug)
      .map((slug) => targetBySlug[slug])
      .filter((item): item is TransferTarget => Boolean(item));
    if (options.length === 0) return;

    const details = document.createElement("details");
    details.className = "mdt-transfer";
    const summary = document.createElement("summary");
    summary.className = "ds-btn ds-btn-small ds-btn-ghost";
    summary.textContent = strings.openIn;
    const menu = document.createElement("div");
    menu.className = "mdt-transfer-menu";
    for (const option of options) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "mdt-transfer-option";
      button.textContent = option.title;
      button.addEventListener("click", () => {
        const payload = readSource(spec, activeValue());
        if (!payload) return;
        details.open = false;
        send(option, spec.mediaType, payload);
      });
      menu.append(button);
    }
    details.append(summary, menu);
    actions.append(details);

    // Desktop windows: drag the result onto another window's field or onto the desk.
    let grip: HTMLButtonElement | null = null;
    if (shell && strings.dragResult) {
      grip = document.createElement("button");
      grip.type = "button";
      grip.className = "ds-btn ds-btn-small ds-btn-ghost mdt-transfer-drag";
      grip.draggable = true;
      grip.textContent = "⠿";
      grip.title = strings.dragResult;
      grip.setAttribute("aria-label", strings.dragResult);
      grip.addEventListener("dragstart", (event) => {
        const payload = readSource(spec, activeValue());
        if (!payload || !event.dataTransfer) {
          event.preventDefault();
          return;
        }
        setResultDrag(event.dataTransfer, strings.slug, spec.mediaType, payload);
      });
      actions.append(grip);
    }

    if (shell) {
      let watching = false;
      let lastSent: string | null = null;
      let lastProblem = "";
      let timer = 0;
      const push = (forced = false) => {
        if (!forced && (!watching || running || busy())) return;
        const error = stepError();
        const node = activeValue();
        const payload = !error && hasSourceValue(spec, node) ? readSource(spec, node) : "";
        if (!payload || linkPayloadTooLarge(payload.length)) {
          // Empty or invalid results never erase a follower's last valid input.
          const problem = error ? "error" : payload ? "large" : "empty";
          if (forced || lastProblem !== problem + error) report(problem, error);
          lastProblem = problem + error;
          lastSent = null;
          return;
        }
        lastProblem = "";
        if (!forced && payload === lastSent) return;
        lastSent = watching ? payload : null;
        if (watching) shell.postMessage({ type: "mdt:link-update", slug: strings.slug, mediaType: spec.mediaType, payload }, exactOrigin);
        else report("done", payload);
      };
      // A manual rerun must propagate even if this step returned identical bytes.
      finishSource = () => push(true);
      const schedulePush = () => {
        if (!watching) return;
        window.clearTimeout(timer);
        timer = window.setTimeout(push, LINK_DEBOUNCE_MS);
      };
      let poll = 0;
      linkWatch = (next) => {
        watching = next;
        lastSent = null;
        lastProblem = "";
        window.clearInterval(poll);
        poll = next ? window.setInterval(push, LINK_POLL_MS) : 0;
        if (next) schedulePush();
      };
      const linkObserver = new MutationObserver(schedulePush);
      const changes = { attributes: true, childList: true, characterData: true, subtree: true };
      linkObserver.observe(valueNode, changes);
      if (result) {
        linkObserver.observe(result, changes);
        workbench?.addEventListener("mdt:editor-view", schedulePush);
      }
      panel.addEventListener("input", schedulePush);
      const sourceReady = () => shell.postMessage({ type: "mdt:link-source-ready", slug: strings.slug }, exactOrigin);
      if (target) whenTargetReady(target, sourceReady);
      else if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", sourceReady, { once: true });
      else sourceReady();
    }

    let syncScheduled = false;
    const sync = () => {
      syncScheduled = false;
      const disabled = !hasSourceValue(spec, activeValue());
      if (summary.getAttribute("aria-disabled") !== String(disabled)) {
        summary.setAttribute("aria-disabled", String(disabled));
      }
      if (details.classList.contains("is-disabled") !== disabled) details.classList.toggle("is-disabled", disabled);
      if (grip && grip.draggable === disabled) {
        grip.draggable = !disabled;
        grip.disabled = disabled;
      }
      if (disabled && details.open) details.open = false;
    };
    const scheduleSync = () => {
      if (syncScheduled) return;
      syncScheduled = true;
      requestAnimationFrame(sync);
    };
    summary.addEventListener("click", (event) => {
      sync();
      if (summary.getAttribute("aria-disabled") === "true") event.preventDefault();
    });
    // Other panels' actions can set a textarea's .value without an input event.
    // Async tools also change the availability of their copy/download actions.
    const tool = panel.closest(".tool-body") ?? panel;
    tool.addEventListener("input", scheduleSync);
    tool.addEventListener("click", scheduleSync);
    const observer = new MutationObserver(scheduleSync);
    observer.observe(panel, { attributes: true, attributeFilter: ["class", "hidden"] });
    observer.observe(actions, { attributes: true, subtree: true, attributeFilter: ["disabled"] });
    const changes = { attributes: true, childList: true, characterData: true, subtree: true };
    observer.observe(valueNode, changes);
    if (result) {
      observer.observe(result, changes);
      workbench?.addEventListener("mdt:editor-view", scheduleSync);
    }
    sync();
  }

  function send(option: TransferTarget, mediaType: TransferMediaType, payload: string): void {
    const request: TransferRequest = {
      type: "mdt:transfer-request",
      requestId: crypto.randomUUID(),
      sourceSlug: strings.slug,
      targetSlug: option.slug,
      mediaType,
      payload,
    };
    if (shell) {
      shell.postMessage(request, exactOrigin);
      return;
    }
    if (!openTransferWindow(option.href, {
      type: "mdt:transfer-deliver", requestId: request.requestId, targetSlug: option.slug, mediaType, payload,
    })) announce(strings.popupBlocked);
  }
}

function hasSourceValue(spec: SourceSpec, node: HTMLElement): boolean {
  if (spec.read === "value") {
    return (node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement) && node.value.length > 0;
  }
  if (spec.read === "data-copy-lines") return node.querySelector("[data-copy]") !== null;
  if (spec.read === "html") return node.childNodes.length > 0;
  if (spec.read === "text") return (node.textContent?.length ?? 0) > 0;
  const detail: EditorReadDetail = {};
  node.dispatchEvent(new CustomEvent<EditorReadDetail>("mdt:transfer-read", { detail }));
  return (detail.length ?? 0) > 0;
}

function readSource(spec: SourceSpec, node: HTMLElement): string {
  if (spec.read === "value") return node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement ? node.value : "";
  if (spec.read === "text") return node.textContent ?? "";
  if (spec.read === "html") return node.innerHTML;
  if (spec.read === "data-copy-lines") {
    return [...node.querySelectorAll<HTMLElement>("[data-copy]")]
      .map((item) => item.dataset.copy ?? "")
      .filter(Boolean)
      .join("\n");
  }
  const detail: EditorReadDetail = { includeValue: true };
  node.dispatchEvent(new CustomEvent<EditorReadDetail>("mdt:transfer-read", { detail }));
  return detail.value ?? "";
}

function applyPaletteInput(slug: string, payload: string): boolean {
  const spec = PALETTE_TARGETS[slug];
  if (slug === "data-format-converter") {
    document.dispatchEvent(new Event("mdt:transferred-input"));
    const file = new File([payload], "input.json", { type: "application/json" });
    if (!deliverFiles(document, [file])) return false;
    document.querySelector<HTMLButtonElement>(spec.action!)!.click();
    return true;
  }
  if (slug === "base64-encoder") {
    document.querySelector<HTMLSelectElement>("[data-b64-alphabet]")!.value = /[-_]/.test(payload) ? "urlsafe" : "standard";
    document.querySelector<HTMLSelectElement>("[data-b64-padding]")!.value = "optional";
  }
  const applied = applyTransfer(spec, payload);
  if (applied && slug === "jsonpath-query") {
    const expression = document.querySelector<HTMLInputElement>("[data-jsonpath-expression]")!;
    expression.value = "$";
    expression.focus();
  }
  return applied;
}

function defaultJsonPath(): void {
  const expression = document.querySelector<HTMLInputElement>("[data-jsonpath-expression]");
  if (expression && !expression.value.trim()) expression.value = "$";
}

function applyTransfer(spec: TargetSpec, payload: string, live = false): boolean {
  const input = document.querySelector<HTMLElement>(spec.input);
  if (!input) return false;
  if (spec === TARGETS["jsonpath-query"]) defaultJsonPath();
  // A file takes precedence over the visible text field in these tools.
  document.querySelector<HTMLButtonElement>(":is([data-b64-file-clear], [data-b32-file-clear], [data-b58-file-clear], [data-hex-file-clear]):not([hidden])")?.click();
  if (spec === TARGETS["hash-calculator"] && document.querySelector("[data-hash-remove]")) return false;
  if (spec.write === "codemirror") {
    if (input.dataset.transferEditorReady !== "true") return false;
    document.dispatchEvent(new Event("mdt:transferred-input"));
    const detail: EditorWriteDetail = { value: payload };
    input.dispatchEvent(new CustomEvent<EditorWriteDetail>("mdt:transfer-write", { detail }));
    if (!detail.accepted) return false;
  } else {
    if (!(input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement)) return false;
    document.dispatchEvent(new Event("mdt:transferred-input"));
    input.value = payload;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
    if (!live) input.focus({ preventScroll: true });
  }
  const action = spec.action ? document.querySelector<HTMLButtonElement>(spec.action) : null;
  if (action && !action.disabled) action.click();
  return true;
}

function whenTargetReady(spec: TargetSpec, apply: () => void): void {
  const ready = () => {
    const root = document.querySelector<HTMLElement>(spec.root);
    const input = document.querySelector<HTMLElement>(spec.input);
    if (!root || !input) return false;
    if (spec.write === "value") return true;
    const editors = [...root.querySelectorAll<HTMLElement>(".mdt-cm")];
    return editors.length > 0 && editors.every((editor) => editor.dataset.transferEditorReady === "true");
  };
  // Controllers bind their action listeners immediately after constructing
  // their editors. A task boundary lets that async continuation complete.
  const finish = () => window.setTimeout(apply, 0);
  if (ready()) {
    finish();
    return;
  }
  const observer = new MutationObserver(() => {
    if (!ready()) return;
    observer.disconnect();
    finish();
  });
  observer.observe(document.documentElement, { attributes: true, childList: true, subtree: true });
}

function parseDelivery(value: Record<string, unknown>, targetSlug: string): TransferDelivery | null {
  const requestId = stringField(value, "requestId");
  const slug = stringField(value, "targetSlug");
  const mediaType = stringField(value, "mediaType");
  const payload = stringField(value, "payload");
  if (!requestId || slug !== targetSlug || !mediaType || payload === null) return null;
  if (mediaType === DROP_INPUT) {
    if (!acceptsTextDrop(targetSlug) || value.live) return null;
  } else if (mediaType === PALETTE_INPUT) {
    if (!PALETTE_TARGETS[targetSlug] || value.live) return null;
  } else if (!Object.hasOwn(STRUCTURED_TARGETS, mediaType) ||
    !STRUCTURED_TARGETS[mediaType as TransferMediaType].includes(targetSlug)) return null;
  return { type: "mdt:transfer-deliver", requestId, targetSlug: slug, mediaType, payload, live: value.live === true };
}

function sameOriginOpener(): boolean {
  try {
    return Boolean(window.opener) && (window.opener as Window).location.origin === window.location.origin;
  } catch {
    return false;
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function stringField(value: Record<string, unknown>, key: string): string | null {
  return typeof value[key] === "string" ? value[key] : null;
}

function observeProgress(slug: string, exactOrigin: string): void {
  const controls = document.querySelectorAll<HTMLElement>(ACTIVITY_CONTROLS);
  if (!controls.length) return;
  let timer = 0;
  let previous = "";
  const publish = () => {
    timer = 0;
    const task = frameActivity(controls);
    const bar = task?.bar;
    const raw = bar && !bar.classList.contains("is-indeterminate")
      ? bar.getAttribute("aria-valuenow") ?? bar.querySelector("i")?.style.width
      : undefined;
    const parsed = Number.parseFloat(raw ?? "");
    const value = Number.isFinite(parsed) ? Math.max(0, Math.min(100, parsed)) : null;
    const label = task?.block?.querySelector<HTMLElement>(".ds-progress-title")?.textContent?.trim() ?? "";
    const message = { type: "mdt:tool-activity", slug, active: Boolean(task), value, label, cancellable: Boolean(task?.cancel && !task.cancel.disabled) };
    const serialized = JSON.stringify(message);
    if (serialized === previous) return;
    previous = serialized;
    window.parent.postMessage(message, exactOrigin);
  };
  const schedule = () => {
    // A minimized iframe can stop receiving animation frames entirely.
    if (!timer) timer = window.setTimeout(publish, 50);
  };
  const observer = new MutationObserver(schedule);
  for (const control of controls) observer.observe(control, { attributeFilter: ["hidden", "disabled", "aria-valuenow", "style", "class"], childList: true, characterData: true, subtree: true });
  window.addEventListener("pagehide", () => {
    window.clearTimeout(timer);
    window.parent.postMessage({ type: "mdt:tool-activity", slug, active: false, value: null, label: "" }, exactOrigin);
  }, { once: true });
  schedule();
}
