import { dockBounds } from "./bounds.ts";
import { placeBox } from "./shared-resize.ts";
import type { Bounds, DeskSize, Dock } from "./types.ts";
import { MIN_WINDOW_OPACITY } from "./window-meta.ts";
import "./window-placement.css";

export const WINDOW_LAYOUTS: readonly { dock?: Dock; key: string }[] = [
  { key: "LayoutMaximize" },
  { dock: "left", key: "LayoutLeft" },
  { dock: "right", key: "LayoutRight" },
  { dock: "top-left", key: "LayoutTopLeft" },
  { dock: "top-right", key: "LayoutTopRight" },
  { dock: "bottom-left", key: "LayoutBottomLeft" },
  { dock: "bottom-right", key: "LayoutBottomRight" },
];

interface PlacementActions {
  text(key: string): string;
  size(): DeskSize;
  choose(id: string, dock?: Dock): void;
  more(id: string, x: number, y: number): void;
}

/** One flyout for the entire desktop. Hover must not steal focus from a tool or cover the maximize button. */
export function createWindowPlacement(snap: HTMLElement, actions: PlacementActions) {
  const flyout = document.createElement("div");
  flyout.className = "desk-menu desk-layout-flyout";
  flyout.hidden = true;
  flyout.role = "group";
  flyout.setAttribute("aria-label", actions.text("LayoutPicker"));
  const badge = document.createElement("span");
  badge.className = "desk-placement-badge";
  snap.append(badge);
  snap.setAttribute("aria-hidden", "true");
  let anchor: HTMLButtonElement | undefined;
  let owner = "";
  let timer = 0;

  function preview(box: Bounds, kind: "free" | "snap" | "group", label: string): void {
    placeBox(snap, box);
    if (snap.dataset.placement !== kind) snap.dataset.placement = kind;
    const value = `${label} · ${Math.round(box.width)} × ${Math.round(box.height)}`;
    if (badge.textContent !== value) badge.textContent = value;
    snap.hidden = false;
  }

  function zone(dock: Dock | "max", desk: DeskSize): void {
    const box = dock === "max" ? { x: 0, y: 0, width: desk.width, height: desk.height } : dockBounds(desk, dock);
    const layout = WINDOW_LAYOUTS.find((item) => (item.dock ?? "max") === dock)!;
    preview(box, "snap", actions.text(layout.key));
  }

  function close(): void {
    window.clearTimeout(timer);
    if (!flyout.hidden) snap.hidden = true;
    flyout.hidden = true;
    anchor?.setAttribute("aria-expanded", "false");
    anchor = undefined;
  }

  function leave(): void {
    window.clearTimeout(timer);
    if (!flyout.hidden && !flyout.matches(":focus-within")) timer = window.setTimeout(close, 220);
  }

  const buttons: HTMLButtonElement[] = [];
  for (const { dock, key } of WINDOW_LAYOUTS) {
    const button = document.createElement("button");
    button.type = "button";
    button.title = actions.text(key);
    button.setAttribute("aria-label", button.title);
    button.dataset.layoutZone = dock ?? "max";
    const show = () => zone(dock ?? "max", actions.size());
    button.addEventListener("pointerenter", show);
    button.addEventListener("focus", show);
    button.addEventListener("pointerleave", () => { snap.hidden = true; });
    button.addEventListener("click", () => {
      close();
      actions.choose(owner, dock);
    });
    buttons.push(button);
    flyout.append(button);
  }
  const more = document.createElement("button");
  more.type = "button";
  more.className = "desk-menu-item";
  more.textContent = actions.text("SplitArrange");
  more.addEventListener("focus", () => { snap.hidden = true; });
  more.addEventListener("click", () => {
    const box = flyout.getBoundingClientRect();
    close();
    actions.more(owner, box.left, box.top);
  });
  buttons.push(more);
  flyout.append(more);
  document.body.append(flyout);
  flyout.addEventListener("pointerenter", () => window.clearTimeout(timer));
  flyout.addEventListener("pointerleave", leave);
  flyout.addEventListener("focusout", (event) => {
    if (!flyout.contains(event.relatedTarget as Node | null)) close();
  });
  flyout.addEventListener("keydown", (event) => {
    if (!event.key.startsWith("Arrow")) return;
    event.preventDefault();
    event.stopPropagation();
    const index = buttons.indexOf(event.target as HTMLButtonElement);
    const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : -1;
    buttons[(index + buttons.length + step) % buttons.length]!.focus();
  });
  document.addEventListener("pointerdown", (event) => {
    if (anchor && !flyout.contains(event.target as Node)) close();
  }, true);
  document.addEventListener("keydown", (event) => {
    if (!anchor || event.key !== "Escape") return;
    const returnFocus = flyout.contains(event.target as Node);
    const button = anchor;
    close();
    if (returnFocus) button.focus({ preventScroll: true });
  });
  window.addEventListener("resize", close);
  window.addEventListener("blur", close);

  function bind(button: HTMLButtonElement, id: string): void {
    button.setAttribute("aria-keyshortcuts", "Alt+ArrowDown");
    button.setAttribute("aria-expanded", "false");
    function open(keyboard: boolean): void {
      if (!button.getClientRects().length || document.querySelector("[data-desk-menu]:not([hidden]), dialog[open]")) return;
      anchor = button;
      owner = id;
      button.setAttribute("aria-expanded", "true");
      const box = button.getBoundingClientRect();
      const below = window.innerHeight - box.bottom;
      flyout.style.maxHeight = `${Math.max(below, box.top) - 8}px`;
      flyout.hidden = false;
      const width = flyout.offsetWidth;
      const height = flyout.offsetHeight;
      const top = below >= height + 8 ? box.bottom + 4 : box.top - height - 4;
      flyout.style.left = `${Math.max(4, Math.min(box.right - width, window.innerWidth - width - 4))}px`;
      flyout.style.top = `${Math.max(4, top)}px`;
      if (keyboard) buttons[0]!.focus({ preventScroll: true });
    }
    button.addEventListener("pointerenter", (event) => {
      if (event.pointerType === "touch" || event.buttons) return;
      window.clearTimeout(timer);
      if (anchor === button) return;
      close();
      timer = window.setTimeout(() => open(false), 380);
    });
    button.addEventListener("pointerleave", leave);
    button.addEventListener("pointerdown", close);
    button.addEventListener("keydown", (event) => {
      if (!event.altKey || event.shiftKey || event.key !== "ArrowDown") return;
      event.preventDefault();
      event.stopPropagation();
      close();
      open(true);
    });
  }
  return { bind, close, preview, zone };
}

/** Only the visible frame is repainted while dragging; commit the final value for the whole tab group. */
export function windowOpacityControl(label: string, node: HTMLElement, value: number, commit: (value: number) => void): HTMLElement {
  const row = document.createElement("label");
  row.className = "desk-opacity-control";
  const amount = document.createElement("span");
  amount.setAttribute("aria-hidden", "true");
  const input = document.createElement("input");
  input.type = "range";
  input.min = String(MIN_WINDOW_OPACITY);
  input.max = "100";
  input.value = String(value);
  input.dataset.windowOpacity = "";
  function reflect(): void {
    amount.textContent = `${input.value}%`;
    input.setAttribute("aria-valuetext", amount.textContent);
  }
  reflect();
  input.addEventListener("input", () => {
    reflect();
    node.style.setProperty("--desk-window-opacity", String(input.valueAsNumber / 100));
  });
  input.addEventListener("change", () => commit(input.valueAsNumber));
  row.append(label, amount, input);
  return row;
}

export function addReopenShortcut(label: string, mac: boolean): void {
  const row = document.createElement("div");
  row.className = "desk-keys-row";
  const title = document.createElement("dt");
  title.textContent = label;
  const keys = document.createElement("dd");
  const kbd = document.createElement("kbd");
  kbd.textContent = mac ? "⌘ ⇧ T / ⌥ ⇧ R" : "Ctrl Shift T / Alt Shift R";
  keys.append(kbd);
  row.append(title, keys);
  document.querySelector(".desk-keys")?.append(row);
  const undo = document.querySelector<HTMLElement>("[data-close-undo]");
  if (undo) undo.title = `${label} · ${kbd.textContent}`;
}
