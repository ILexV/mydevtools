import "./task-preview.css";
import type { DeskWindow } from "./types.ts";
import { colorWindow } from "./window-controls.ts";

const HOVER_DELAY = 180;
const HIDE_DELAY = 140;
const VIEWPORT_GAP = 8;
const POPUP_GAP = 8;

/**
 * Miniaturise the live frame's visible layout and colours. Only draw geometry:
 * no field values, tool text, images or cloned documents ever leave the frame.
 * Bound the walk even for a large table or syntax-highlighted result.
 */
export function windowThumbnail(frame: HTMLIFrameElement | null): HTMLElement {
  const thumb = document.createElement("span");
  thumb.className = "desk-window-thumbnail";
  thumb.setAttribute("aria-hidden", "true");
  const doc = frame?.contentDocument;
  const root = doc?.body;
  const width = doc?.documentElement.clientWidth;
  const height = doc?.documentElement.clientHeight;
  // A tab restored in the background is not loaded until activation. Show its
  // actual position on the desktop rather than waking it for the preview.
  const position = () => {
    const owner = frame?.closest<HTMLElement>(".desk-window");
    const stage = frame?.closest<HTMLElement>("[data-desk-stage]");
    if (!owner || !stage?.clientWidth || !stage.clientHeight) return thumb;
    const marker = document.createElement("span");
    marker.className = "desk-window-footprint";
    if (!owner.classList.contains("is-max")) {
      marker.style.left = `${100 * parseFloat(owner.style.left) / stage.clientWidth}%`;
      marker.style.top = `${100 * parseFloat(owner.style.top) / stage.clientHeight}%`;
      marker.style.width = `${100 * parseFloat(owner.style.width) / stage.clientWidth}%`;
      marker.style.height = `${100 * parseFloat(owner.style.height) / stage.clientHeight}%`;
    }
    marker.textContent = frame?.title.slice(0, 2).toUpperCase() ?? "";
    thumb.append(marker);
    return thumb;
  };
  if (!doc || !root || !width || !height) return position();
  const canvas = document.createElement("canvas");
  canvas.width = 360;
  canvas.height = 200;
  const ctx = canvas.getContext("2d");
  if (!ctx) return position();
  const scale = Math.min(canvas.width / width, canvas.height / height);
  ctx.translate((canvas.width - width * scale) / 2, (canvas.height - height * scale) / 2);
  ctx.scale(scale, scale);
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
  let painted = false;
  for (let i = 0; i < 500; i++) {
    const element = walker.nextNode() as Element | null;
    if (!element) break;
    const box = element.getBoundingClientRect();
    if (!box.width || !box.height || box.bottom <= 0 || box.top >= height || box.right <= 0 || box.left >= width) continue;
    const style = getComputedStyle(element);
    if (style.visibility === "hidden" || style.opacity === "0") continue;
    const { x, y, width: w, height: h } = box;
    const field = element.matches("button, input, select, textarea, pre, canvas, .cm-editor, .ds-dropzone");
    const fill = style.backgroundColor !== "rgba(0, 0, 0, 0)";
    if (fill || field || parseFloat(style.borderTopWidth)) {
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, Math.min(parseFloat(style.borderTopLeftRadius) || 0, w / 2, h / 2));
      if (fill) {
        ctx.fillStyle = style.backgroundColor;
        ctx.fill();
      }
      if (field || parseFloat(style.borderTopWidth)) {
        ctx.lineWidth = Math.max(1, 1 / scale);
        ctx.strokeStyle = style.color;
        ctx.globalAlpha = 0.36;
        ctx.stroke();
        painted = true;
      }
    }
    if (element.matches("button, label, legend, h1, h2, h3, .cm-line, th, td, p, svg")) {
      ctx.fillStyle = style.color;
      ctx.globalAlpha = 0.5;
      const line = Math.min(h, 5);
      ctx.fillRect(x + w * 0.1, y + (Math.min(h, 40) - line) / 2, Math.min(112, w * 0.8), line);
      painted = true;
    }
  }
  if (!painted) return position();
  thumb.append(canvas);
  return thumb;
}

export function createTaskPreview(
  host: HTMLElement,
  options: {
    strings: Record<string, string>;
    thumbnail: (id: string) => HTMLElement;
    describe: (id: string) => { title: string; state: "active" | "minimized" | "open"; dirty: boolean } | null;
    activate: (id: string) => void;
    close: (id: string) => Promise<void>;
  },
): { bind(button: HTMLButtonElement, id: string, records: readonly DeskWindow[]): void; hide(): void } {
  const popup = document.createElement("section");
  popup.id = "desk-task-preview";
  popup.className = "desk-task-preview";
  popup.hidden = true;
  popup.setAttribute("role", "dialog");
  popup.setAttribute("aria-labelledby", "desk-task-preview-title");
  popup.setAttribute("aria-describedby", "desk-task-preview-state");

  const title = document.createElement("h2");
  title.id = "desk-task-preview-title";
  title.className = "desk-task-preview-title";

  const details = document.createElement("div");
  details.className = "desk-task-preview-details";

  const state = document.createElement("span");
  state.id = "desk-task-preview-state";
  state.className = "desk-task-preview-state";

  const dirty = document.createElement("span");
  dirty.className = "desk-task-preview-dirty";
  dirty.textContent = options.strings.UnsavedInput || "UnsavedInput";
  dirty.hidden = true;
  details.append(state, dirty);

  const actions = document.createElement("div");
  actions.className = "desk-task-preview-actions";

  const openButton = document.createElement("button");
  openButton.type = "button";
  openButton.className = "desk-task-preview-action ds-btn ds-btn-small ds-btn-primary";

  const closeButton = document.createElement("button");
  closeButton.type = "button";
  closeButton.className = "desk-task-preview-action ds-btn ds-btn-small";
  closeButton.textContent = options.strings.Close || "Close";
  actions.append(openButton, closeButton);
  const preview = document.createElement("div");
  preview.className = "desk-task-visual";
  const copies = document.createElement("div");
  copies.className = "desk-task-copies";
  popup.append(title, preview, details, actions, copies);
  document.body.append(popup);

  const ids = new WeakMap<HTMLButtonElement, string>();
  const groups = new WeakMap<HTMLButtonElement, readonly DeskWindow[]>();
  let activeTrigger: HTMLButtonElement | null = null;
  let activeId: string | null = null;
  let pointerTrigger: HTMLButtonElement | null = null;
  let pointerInPopup = false;
  let suppressedFocus: HTMLButtonElement | null = null;
  let openTimer = 0;
  let hideTimer = 0;

  function boundButton(target: EventTarget | null): HTMLButtonElement | null {
    if (!(target instanceof Element)) return null;
    const button = target.closest<HTMLButtonElement>("button");
    return button && host.contains(button) && ids.has(button) ? button : null;
  }

  function clearOpenTimer(): void {
    if (!openTimer) return;
    window.clearTimeout(openTimer);
    openTimer = 0;
  }

  function clearHideTimer(): void {
    if (!hideTimer) return;
    window.clearTimeout(hideTimer);
    hideTimer = 0;
  }

  function place(trigger: HTMLButtonElement): void {
    if (popup.hidden) return;
    const triggerBox = trigger.getBoundingClientRect();
    const popupBox = popup.getBoundingClientRect();
    const viewportWidth = document.documentElement.clientWidth;
    const viewportHeight = document.documentElement.clientHeight;
    const maxLeft = Math.max(VIEWPORT_GAP, viewportWidth - popupBox.width - VIEWPORT_GAP);
    const maxTop = Math.max(VIEWPORT_GAP, viewportHeight - popupBox.height - VIEWPORT_GAP);
    const centered = triggerBox.left + triggerBox.width / 2 - popupBox.width / 2;
    const above = triggerBox.top - popupBox.height - POPUP_GAP;
    popup.style.left = `${Math.min(maxLeft, Math.max(VIEWPORT_GAP, centered))}px`;
    popup.style.top = `${Math.min(maxTop, Math.max(VIEWPORT_GAP, above))}px`;
  }

  function dismiss(restoreFocus: boolean): void {
    clearOpenTimer();
    clearHideTimer();
    const trigger = activeTrigger;
    const focusWasInside = popup.contains(document.activeElement);
    trigger?.setAttribute("aria-expanded", "false");
    popup.hidden = true;
    if (preview.firstChild) preview.replaceChildren();
    if (copies.firstChild) copies.replaceChildren();
    activeTrigger = null;
    activeId = null;
    pointerInPopup = false;
    pointerTrigger = null;
    if (!restoreFocus || !focusWasInside || !trigger?.isConnected) return;
    suppressedFocus = trigger;
    trigger.focus({ preventScroll: true });
    queueMicrotask(() => {
      if (suppressedFocus === trigger) suppressedFocus = null;
    });
  }

  function hide(): void {
    dismiss(true);
  }

  function show(trigger: HTMLButtonElement, id: string, focusAction: boolean): void {
    clearOpenTimer();
    clearHideTimer();
    if (!trigger.isConnected || !host.contains(trigger)) {
      dismiss(false);
      return;
    }
    const description = options.describe(id);
    if (!description) {
      dismiss(false);
      return;
    }
    if (activeTrigger !== trigger) activeTrigger?.setAttribute("aria-expanded", "false");
    activeTrigger = trigger;
    activeId = id;
    trigger.setAttribute("aria-expanded", "true");
    title.textContent = description.title;
    preview.replaceChildren(options.thumbnail(id));
    copies.replaceChildren();
    for (const item of groups.get(trigger) ?? []) {
      if (item.id === id) continue;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "ds-btn ds-btn-small";
      colorWindow(button, item);
      button.textContent = item.customTitle ?? options.describe(item.id)?.title ?? "";
      button.addEventListener("click", () => {
        dismiss(true);
        options.activate(item.id);
      });
      copies.append(button);
    }
    state.textContent =
      options.strings[
        description.state === "active" ? "ActiveWindow" : description.state === "minimized" ? "Minimized" : "WindowOpen"
      ] || description.state;
    dirty.hidden = !description.dirty;
    openButton.textContent = options.strings[description.state === "minimized" ? "Restore" : "Open"] ||
      (description.state === "minimized" ? "Restore" : "Open");
    popup.hidden = false;
    place(trigger);
    if (!focusAction) return;
    queueMicrotask(() => {
      if (!popup.hidden && activeTrigger === trigger && activeId === id) openButton.focus({ preventScroll: true });
    });
  }

  function scheduleShow(trigger: HTMLButtonElement): void {
    clearOpenTimer();
    clearHideTimer();
    const id = ids.get(trigger);
    if (!id) return;
    openTimer = window.setTimeout(() => {
      openTimer = 0;
      if (pointerTrigger === trigger) show(trigger, id, false);
    }, HOVER_DELAY);
  }

  function scheduleHide(): void {
    clearHideTimer();
    hideTimer = window.setTimeout(() => {
      hideTimer = 0;
      const focus = document.activeElement;
      if (
        pointerTrigger === activeTrigger ||
        pointerInPopup ||
        focus === activeTrigger ||
        (focus instanceof Node && popup.contains(focus))
      ) {
        return;
      }
      dismiss(false);
    }, HIDE_DELAY);
  }

  host.addEventListener("pointerover", (event) => {
    const trigger = boundButton(event.target);
    if (!trigger) return;
    if (event.relatedTarget instanceof Node && trigger.contains(event.relatedTarget)) return;
    pointerTrigger = trigger;
    scheduleShow(trigger);
  });

  host.addEventListener("pointerout", (event) => {
    const trigger = boundButton(event.target);
    if (!trigger) return;
    if (event.relatedTarget instanceof Node && trigger.contains(event.relatedTarget)) return;
    if (pointerTrigger === trigger) pointerTrigger = null;
    clearOpenTimer();
    scheduleHide();
  });

  host.addEventListener("focusin", (event) => {
    const trigger = boundButton(event.target);
    if (!trigger) return;
    if (suppressedFocus === trigger) return;
    const id = ids.get(trigger);
    if (id) show(trigger, id, false);
  });

  host.addEventListener("focusout", (event) => {
    const trigger = boundButton(event.target);
    if (!trigger) return;
    if (event.relatedTarget instanceof Node && popup.contains(event.relatedTarget)) return;
    scheduleHide();
  });

  host.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowUp") return;
    const trigger = boundButton(event.target);
    if (!trigger) return;
    const id = ids.get(trigger);
    if (!id) return;
    event.preventDefault();
    show(trigger, id, true);
  });

  popup.addEventListener("pointerenter", () => {
    pointerInPopup = true;
    clearHideTimer();
  });

  popup.addEventListener("pointerleave", () => {
    pointerInPopup = false;
    scheduleHide();
  });

  popup.addEventListener("focusin", clearHideTimer);
  popup.addEventListener("focusout", (event) => {
    if (event.relatedTarget instanceof Node && popup.contains(event.relatedTarget)) return;
    scheduleHide();
  });

  popup.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown" || (event.key === "Tab" && event.shiftKey && document.activeElement === openButton)) {
      event.preventDefault();
      dismiss(true);
    }
  });

  openButton.addEventListener("click", () => {
    const id = activeId;
    if (!id || !options.describe(id)) {
      dismiss(false);
      return;
    }
    dismiss(true);
    options.activate(id);
  });

  closeButton.addEventListener("click", () => {
    const id = activeId;
    if (!id || !options.describe(id)) {
      dismiss(false);
      return;
    }
    dismiss(true);
    void options.close(id);
  });

  document.addEventListener(
    "pointerdown",
    (event) => {
      if (popup.hidden || !(event.target instanceof Node)) return;
      if (popup.contains(event.target) || activeTrigger?.contains(event.target)) return;
      dismiss(false);
    },
    true,
  );

  document.addEventListener("focusin", (event) => {
    if (popup.hidden || !(event.target instanceof Node)) return;
    if (popup.contains(event.target) || activeTrigger?.contains(event.target)) return;
    dismiss(false);
  });

  document.addEventListener(
    "keydown",
    (event) => {
      if (popup.hidden || event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      dismiss(true);
    },
    true,
  );

  return {
    bind(button, id, records) {
      ids.set(button, id);
      if (records.length > 1) groups.set(button, records);
      if (button.title && !button.hasAttribute("aria-label")) button.setAttribute("aria-label", button.title);
      button.removeAttribute("title");
      button.setAttribute("aria-haspopup", "dialog");
      button.setAttribute("aria-controls", popup.id);
      button.setAttribute("aria-expanded", "false");
    },
    hide,
  };
}
