import type { WindowMetadata } from "./types.ts";
import { TAB_COLORS, windowMetadata } from "./window-meta.ts";
import { isWorkspaceName, MAX_WORKSPACE_NAME } from "./workspaces.ts";
import "./window-controls.css";

export function colorWindow(element: HTMLElement, meta: WindowMetadata): void {
  element.classList.toggle("has-tab-color", !!meta.tabColor);
  if (meta.tabColor) element.style.setProperty("--desk-tab-color", TAB_COLORS[meta.tabColor]!);
  else element.style.removeProperty("--desk-tab-color");
}

export function editWindowChrome(
  meta: WindowMetadata,
  tool: string,
  text: (key: string) => string,
  apply: (next: WindowMetadata) => void,
): void {
  const dialog = document.createElement("dialog");
  dialog.className = "desk-dialog desk-dialog-narrow desk-window-editor";
  dialog.setAttribute("aria-labelledby", "desk-window-editor-title");
  const head = document.createElement("div");
  head.className = "desk-dialog-head";
  const title = document.createElement("h2");
  title.id = "desk-window-editor-title";
  title.textContent = text("WinEdit");
  head.append(title);
  const form = document.createElement("form");
  const body = document.createElement("div");
  body.className = "desk-dialog-body";
  const label = document.createElement("label");
  label.className = "desk-field";
  label.textContent = text("WinName");
  const input = document.createElement("input");
  input.name = "customTitle";
  input.className = "ds-field";
  input.maxLength = MAX_WORKSPACE_NAME;
  input.autocomplete = "off";
  input.value = meta.customTitle ?? "";
  input.placeholder = tool;
  label.append(input);
  const swatches = document.createElement("fieldset");
  swatches.className = "desk-tab-colors";
  const legend = document.createElement("legend");
  legend.textContent = text("WinColor");
  swatches.append(legend);
  for (const color of ["", ...Object.keys(TAB_COLORS)]) {
    const choice = document.createElement("input");
    choice.type = "radio";
    choice.name = "tabColor";
    choice.value = color;
    choice.checked = color === (meta.tabColor ?? "");
    choice.title = text(`WinColor_${color || "none"}`);
    choice.setAttribute("aria-label", choice.title);
    if (color) colorWindow(choice, { tabColor: color });
    swatches.append(choice);
  }
  const pin = document.createElement("label");
  pin.className = "desk-window-pin";
  const pinned = document.createElement("input");
  pinned.type = "checkbox";
  pinned.name = "tabPinned";
  pinned.checked = !!meta.tabPinned;
  pin.append(pinned, text("WinPin"));
  const hint = document.createElement("p");
  hint.className = "desk-muted";
  hint.textContent = text("WinHint");
  body.append(label, swatches, pin, hint);
  const actions = document.createElement("div");
  actions.className = "desk-dialog-actions";
  const cancel = document.createElement("button");
  cancel.className = "ds-btn";
  cancel.type = "button";
  cancel.textContent = text("Cancel");
  cancel.addEventListener("click", () => dialog.close());
  const save = document.createElement("button");
  save.className = "ds-btn ds-btn-primary";
  save.type = "submit";
  save.textContent = text("Apply");
  input.addEventListener("input", () => {
    const name = input.value.trim();
    save.disabled = !!name && !isWorkspaceName(name);
  });
  actions.append(cancel, save);
  form.append(body, actions);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    dialog.close();
    apply(windowMetadata({
      customTitle: input.value.trim(),
      tabColor: form.querySelector<HTMLInputElement>('input[name="tabColor"]:checked')!.value,
      tabPinned: pinned.checked,
    }));
  });
  dialog.append(head, form);
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
  input.select();
}

/** Capture on press so crossing an iframe never loses the gesture. The iframe itself stays put. */
export function startTabDrag(
  event: PointerEvent,
  source: HTMLButtonElement,
  drop: (targetId: string | undefined, after: boolean, x: number, y: number) => void,
): void {
  if (event.button !== 0 || !event.isPrimary) return;
  const owner = source.closest(".desk-window")!;
  const origin = source.closest(".desk-window-tab");
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  let ghost: HTMLElement | undefined;
  let target: HTMLElement | null = null;
  let targetId: string | undefined;
  let after = false;
  function clear() {
    listeners.abort();
    target?.classList.remove("is-tab-target", "is-drop-before", "is-drop-after");
    ghost?.remove();
    if (source.hasPointerCapture(event.pointerId)) source.releasePointerCapture(event.pointerId);
  }
  function move(pointer: PointerEvent) {
    if (pointer.pointerId !== event.pointerId) return;
    const { clientX: x, clientY: y } = pointer;
    if (!ghost) {
      if (Math.hypot(x - event.clientX, y - event.clientY) < 5) return;
      ghost = document.createElement("span");
      ghost.className = "desk-tab-ghost";
      ghost.textContent = source.textContent;
      ghost.setAttribute("aria-hidden", "true");
      document.body.append(ghost);
    }
    ghost.style.transform = `translate(${x + 10}px, ${y + 10}px)`;
    const hit = document.elementFromPoint(x, y);
    const tab = hit?.closest<HTMLElement>(".desk-window-tab");
    const frame = hit?.closest<HTMLElement>(".desk-window");
    target?.classList.remove("is-tab-target", "is-drop-before", "is-drop-after");
    if (tab) {
      const box = tab.getBoundingClientRect();
      target = tab;
      targetId = tab.dataset.tabId;
      after = x > box.left + box.width / 2;
      if (tab !== origin) tab.classList.add(after ? "is-drop-after" : "is-drop-before");
    } else {
      target = frame && frame !== owner ? frame : null;
      targetId = target?.dataset.activeId;
      after = true;
      target?.classList.add("is-tab-target");
    }
  }
  source.setPointerCapture(event.pointerId);
  source.addEventListener("pointermove", move, options);
  source.addEventListener("pointerup", (pointer) => {
    if (pointer.pointerId !== event.pointerId) return;
    clear();
    if (!ghost) return;
    source.addEventListener("click", (click) => click.stopImmediatePropagation(), { once: true, capture: true, signal: AbortSignal.timeout(100) });
    const hit = document.elementFromPoint(pointer.clientX, pointer.clientY);
    if (!targetId && (!hit?.closest("[data-desk-stage]") || hit.closest(".desk-window-title, .desk-window-tabs"))) return;
    drop(targetId, after, pointer.clientX, pointer.clientY);
  }, options);
  source.addEventListener("lostpointercapture", clear, options);
  source.addEventListener("pointercancel", clear, options);
  window.addEventListener("blur", clear, options);
  window.addEventListener("keydown", (key) => {
    if (key.key === "Escape") clear();
  }, options);
}
