import "./task-preview.css";
import type { WindowMetadata } from "./types.ts";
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
export function windowThumbnail(frame: HTMLIFrameElement | null, external?: Window): HTMLElement {
  const thumb = document.createElement("span");
  thumb.className = "desk-window-thumbnail";
  thumb.setAttribute("aria-hidden", "true");
  let doc = frame?.contentDocument;
  if (!frame && external) {
    try {
      doc = external.document;
    } catch {
      // The person may have navigated the pop-up to another origin.
      return thumb;
    }
  }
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

type AlertKind = "done" | "error";

export function createTaskPreview(
  host: HTMLElement,
  options: {
    text(key: string): string;
    busy(id: string): boolean;
    exists(id: string): boolean;
    active(): string | null;
    thumbnail(id: string): HTMLElement;
    describe(id: string): {
      title: string;
      state: "active" | "minimized" | "open" | "external";
      dirty: boolean;
      meta?: WindowMetadata;
    } | null;
    activate(id: string): void;
    minimize(id: string): void;
    close(id: string): Promise<void>;
  },
) {
  const { text } = options;
  const popup = document.createElement("section");
  popup.id = "desk-task-preview";
  popup.className = "desk-task-preview";
  popup.hidden = true;
  popup.setAttribute("role", "dialog");
  document.body.append(popup);

  const groups = new WeakMap<HTMLButtonElement, readonly string[]>();
  const buttons = new Map<string, HTMLButtonElement>();
  const unread = new Map<string, AlertKind>();
  const notices = new Map<string, HTMLElement>();
  const status = { done: text("TaskbarResult"), error: text("TaskbarError") };
  const states = { active: text("ActiveWindow"), minimized: text("Minimized"), open: text("WindowOpen"), external: text("PopoutTask") };
  // Don't walk offscreen documents for a large group until their cards scroll into view.
  const thumbnails = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting || !popup.contains(entry.target)) continue;
      thumbnails.unobserve(entry.target);
      entry.target.replaceChildren(options.thumbnail((entry.target as HTMLElement).dataset.thumbnail!));
    }
  }, { root: popup });

  function sync(id: string) {
    const button = buttons.get(id);
    if (!button) return;
    const ids = groups.get(button)!;
    button.classList.toggle("is-busy", ids.some(options.busy));
    const notice = notices.get(id);
    const kind = unread.get(id);
    if (notice && notice.dataset.unread !== kind) {
      notice.hidden = !kind;
      notice.textContent = kind ? status[kind] : "";
      if (kind) notice.dataset.unread = kind;
      else delete notice.dataset.unread;
      if (activeTrigger) place(activeTrigger);
    }
    const marker = ids.some((key) => unread.get(key) === "error") ? "error" : ids.some((key) => unread.has(key)) ? "done" : undefined;
    if (marker === button.dataset.unread) return;
    if (marker) {
      button.dataset.unread = marker;
      button.setAttribute("aria-description", status[marker]);
    } else {
      delete button.dataset.unread;
      button.removeAttribute("aria-description");
    }
  }

  function markActiveRead() {
    const id = options.active();
    if (!document.hidden && id && unread.delete(id)) sync(id);
  }

  document.addEventListener("mdt:window-alert", (event) => {
    const { id, kind } = (event as CustomEvent<{ id: string; kind: AlertKind }>).detail;
    if (!options.exists(id) || (!document.hidden && id === options.active())) return;
    unread.set(id, kind);
    sync(id);
  });
  document.addEventListener("visibilitychange", markActiveRead);

  let activeTrigger: HTMLButtonElement | null = null;
  let pointerTrigger: HTMLButtonElement | null = null;
  let pointerInPopup = false;
  let suppressedFocus: HTMLButtonElement | null = null;
  let openTimer = 0;
  let hideTimer = 0;

  function boundButton(target: EventTarget | null): HTMLButtonElement | null {
    if (!(target instanceof Element)) return null;
    const button = target.closest<HTMLButtonElement>("button");
    return button && host.contains(button) && groups.has(button) ? button : null;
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
    popup.style.maxHeight = `${Math.max(0, triggerBox.top - VIEWPORT_GAP - POPUP_GAP)}px`;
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
    thumbnails.disconnect();
    notices.clear();
    if (popup.firstChild) popup.replaceChildren();
    activeTrigger = null;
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

  function card(id: string, index: number, grouped: boolean) {
    const description = options.describe(id);
    if (!description) return;
    const item = document.createElement("section");
    item.className = "desk-task-preview-item";
    item.dataset.taskWindow = id;
    item.dataset.state = description.state;
    if (description.meta) colorWindow(item, description.meta);
    const title = document.createElement("h2");
    title.id = index ? `desk-task-preview-title-${index}` : "desk-task-preview-title";
    title.className = "desk-task-preview-title";
    title.textContent = description.state === "external" && grouped ? `${description.title} (${index + 1})` : description.title;
    item.setAttribute("aria-labelledby", title.id);
    const preview = document.createElement("button");
    preview.type = "button";
    preview.className = "desk-task-visual";
    preview.tabIndex = -1;
    preview.setAttribute("aria-labelledby", title.id);
    if (grouped) {
      preview.dataset.thumbnail = id;
      thumbnails.observe(preview);
    } else {
      preview.append(options.thumbnail(id));
    }
    const details = document.createElement("div");
    details.className = "desk-task-preview-details";
    const state = document.createElement("span");
    state.id = index ? `desk-task-preview-state-${index}` : "desk-task-preview-state";
    state.className = "desk-task-preview-state";
    state.textContent = states[description.state];
    const dirty = document.createElement("span");
    dirty.className = "desk-task-preview-dirty";
    dirty.textContent = text("UnsavedInput");
    dirty.hidden = !description.dirty;
    const notice = document.createElement("span");
    const kind = unread.get(id);
    notice.hidden = !kind;
    if (kind) {
      notice.dataset.unread = kind;
      notice.textContent = status[kind];
    }
    notices.set(id, notice);
    details.append(state, dirty, notice);

    const actions = document.createElement("div");
    actions.className = "desk-task-preview-actions";
    const open = document.createElement("button");
    open.type = "button";
    open.className = "desk-task-preview-action ds-btn ds-btn-small ds-btn-primary";
    open.textContent = text(description.state === "minimized" ? "Restore" : "Open");
    const close = document.createElement("button");
    close.type = "button";
    close.className = "desk-task-preview-action ds-btn ds-btn-small";
    close.textContent = text("Close");
    actions.append(open, close);
    item.append(title, preview, details, actions);
    const activate = () => {
      dismiss(false);
      options.activate(id);
    };
    preview.addEventListener("click", activate);
    open.addEventListener("click", activate);
    close.addEventListener("click", () => {
      hide();
      void options.close(id);
    });
    item.addEventListener("auxclick", (event) => {
      if (event.button !== 1) return;
      event.preventDefault();
      hide();
      void options.close(id);
    });
    popup.append(item);
  }

  function show(trigger: HTMLButtonElement, focusAction: boolean): void {
    clearOpenTimer();
    clearHideTimer();
    if (!host.contains(trigger) || host.classList.contains("is-reordering")) return;
    if (activeTrigger !== trigger) {
      activeTrigger?.setAttribute("aria-expanded", "false");
      activeTrigger = trigger;
      trigger.setAttribute("aria-expanded", "true");
      thumbnails.disconnect();
      notices.clear();
      popup.replaceChildren();
      const ids = groups.get(trigger)!;
      popup.setAttribute("aria-label", trigger.getAttribute("aria-label")!);
      popup.style.setProperty("--task-columns", String(Math.min(ids.length, 4)));
      ids.forEach((id, index) => card(id, index, ids.length > 1));
      popup.hidden = false;
      popup.scrollTop = 0;
      place(trigger);
    }
    if (focusAction) popup.querySelector<HTMLButtonElement>(".desk-task-preview-action")?.focus();
  }

  function scheduleShow(trigger: HTMLButtonElement): void {
    clearOpenTimer();
    clearHideTimer();
    openTimer = window.setTimeout(() => {
      openTimer = 0;
      if (pointerTrigger === trigger) show(trigger, false);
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
        (focus === activeTrigger && focus?.matches(":focus-visible")) ||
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
    if (suppressedFocus === trigger || !trigger.matches(":focus-visible")) return;
    show(trigger, false);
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
    event.preventDefault();
    show(trigger, true);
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
    if (event.key === "ArrowDown" || (event.key === "Tab" && event.shiftKey &&
      document.activeElement === popup.querySelector(".desk-task-preview-action"))) {
      event.preventDefault();
      dismiss(true);
    }
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      const item = (event.target as Element).closest(".desk-task-preview-item");
      const next = event.key === "ArrowLeft" ? item?.previousElementSibling : item?.nextElementSibling;
      event.preventDefault();
      next?.querySelector<HTMLButtonElement>(".desk-task-preview-action")?.focus();
    }
  });

  host.addEventListener("scroll", () => {
    if (!activeTrigger) return;
    const box = activeTrigger.getBoundingClientRect();
    const viewport = host.getBoundingClientRect();
    if (box.right <= viewport.left || box.left >= viewport.right) dismiss(false);
    else place(activeTrigger);
  });
  window.addEventListener("blur", () => dismiss(false));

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
    bind(button: HTMLButtonElement, ids: readonly string[], front: string, pressed: boolean) {
      groups.set(button, ids);
      for (const id of ids) buttons.set(id, button);
      sync(front);
      button.addEventListener("click", () => {
        if (ids.length > 1) show(button, true);
        else if (pressed) options.minimize(front);
        else options.activate(front);
      });
      button.addEventListener("auxclick", (event) => {
        if (event.button !== 1) return;
        event.preventDefault();
        hide();
        void options.close(front);
      });
      if (button.title && !button.hasAttribute("aria-label")) button.setAttribute("aria-label", button.title);
      button.removeAttribute("title");
      button.setAttribute("aria-haspopup", "dialog");
      button.setAttribute("aria-controls", popup.id);
      button.setAttribute("aria-expanded", "false");
    },
    reset() {
      dismiss(false);
      buttons.clear();
      markActiveRead();
      for (const id of unread.keys()) if (!options.exists(id)) unread.delete(id);
    },
    hide,
    sync,
  };
}
