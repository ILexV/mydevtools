import "./taskbar.css";

const HIDE_KEY = "mdt.desktop.taskbar-hide.v1";
const ORDER_KEY = "mdt.desktop.taskbar-order.v1";

export function createTaskbar(host: HTMLElement, options: {
  settings: HTMLElement;
  text(key: string): string;
  readKey(key: string): string | null;
  writeKey(key: string, value: string): void;
  hidePreview(): void;
}) {
  const bar = host.closest<HTMLElement>(".desk-taskbar")!;
  const autoHide = document.createElement("input");
  autoHide.type = "checkbox";
  autoHide.className = "ds-switch";
  autoHide.dataset.taskbarAutohide = "";
  const row = document.createElement("label");
  row.className = "desk-set-row";
  const label = document.createElement("span");
  label.className = "desk-set-label";
  const hint = document.createElement("small");
  hint.textContent = options.text("TaskbarHideHint");
  label.append(options.text("TaskbarHide"), hint);
  row.append(label, autoHide);
  options.settings.querySelector("[data-lock]")!.closest("label")!.after(row);
  bar.classList.toggle("is-auto-hide", options.readKey(HIDE_KEY) === "1");

  // Key by shortcut, never by title, window ID or tool data. Opening a pinned
  // tool replaces its launcher in place; fresh instances share that position.
  const ranks = new Map<string, number>();
  const saved = options.readKey(ORDER_KEY);
  if (saved) {
    try {
      const order: unknown = JSON.parse(saved);
      if (Array.isArray(order)) for (const key of order) if (typeof key === "string") ranks.set(key, ranks.size);
    } catch { /* Ignore a damaged order without losing the other settings. */ }
  }

  function move(button: HTMLElement, target: Element, after: boolean) {
    const next = after ? target.nextElementSibling : target;
    if (next === button || next === button.nextElementSibling) return;
    options.hidePreview();
    host.insertBefore(button, next);
    const order = Array.from(host.children, (child) => (child as HTMLElement).dataset.taskKey!);
    ranks.clear();
    for (const key of order) ranks.set(key, ranks.size);
    options.writeKey(ORDER_KEY, JSON.stringify(order));
    button.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  host.addEventListener("keydown", (event) => {
    if (!event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    const button = (event.target as Element).closest<HTMLElement>(".desk-task");
    if (!button) return;
    event.preventDefault();
    const after = event.key === "ArrowRight";
    const target = after ? button.nextElementSibling : button.previousElementSibling;
    if (target) move(button, target, after);
    button.focus({ preventScroll: true });
  });

  host.addEventListener("wheel", (event) => {
    if (event.ctrlKey || event.deltaX || !event.deltaY || host.scrollWidth <= host.clientWidth) return;
    event.preventDefault();
    host.scrollLeft += event.deltaY * (event.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? 1 : 16);
  }, { passive: false });

  let cancelDrag: (() => void) | undefined;
  host.addEventListener("pointerdown", (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>(".desk-task");
    if (!button || event.button !== 0 || !event.isPrimary || host.childElementCount < 2) return;
    cancelDrag?.();
    const source = button;
    const listeners = new AbortController();
    const { signal } = listeners;
    let dragging = false;
    let target: HTMLElement | null = null;
    let after = false;
    let scrollFrame = 0;
    let x = event.clientX;
    let y = event.clientY;

    function mark() {
      const box = host.getBoundingClientRect();
      const inside = y >= box.top && y < box.bottom && x >= box.left && x < box.right;
      let hit: HTMLElement | null = null;
      if (inside) {
        const direction = x < box.left + 20 ? -1 : x > box.right - 20 ? 1 : 0;
        const offset = host.scrollLeft;
        if (direction) host.scrollLeft += direction * 8;
        if (offset !== host.scrollLeft) scrollFrame = requestAnimationFrame(mark);
        // Crossing a neighbour swaps places even when its button is much wider.
        for (const node of host.children) {
          hit = node as HTMLElement;
          if (x <= hit.getBoundingClientRect().right) break;
        }
      }
      if (hit === source) hit = null;
      if (hit === target) return;
      target?.classList.remove("is-task-before", "is-task-after");
      target = hit;
      if (!hit) return;
      after = !!(source.compareDocumentPosition(hit) & Node.DOCUMENT_POSITION_FOLLOWING);
      hit.classList.add(after ? "is-task-after" : "is-task-before");
    }

    function clear() {
      cancelDrag = undefined;
      listeners.abort();
      cancelAnimationFrame(scrollFrame);
      if (source.hasPointerCapture(event.pointerId)) source.releasePointerCapture(event.pointerId);
      if (!dragging) return;
      source.classList.remove("is-reordering");
      target?.classList.remove("is-task-before", "is-task-after");
      host.classList.remove("is-reordering");
    }

    cancelDrag = clear;
    source.setPointerCapture(event.pointerId);
    source.addEventListener("pointermove", (pointer) => {
      if (pointer.pointerId !== event.pointerId) return;
      x = pointer.clientX;
      y = pointer.clientY;
      if (!dragging) {
        if (Math.hypot(x - event.clientX, y - event.clientY) < 5) return;
        dragging = true;
        options.hidePreview();
        host.classList.add("is-reordering");
        source.classList.add("is-reordering");
      }
      cancelAnimationFrame(scrollFrame);
      mark();
    }, { signal });
    source.addEventListener("pointerup", (pointer) => {
      if (pointer.pointerId !== event.pointerId) return;
      clear();
      if (!dragging) return;
      source.addEventListener("click", (click) => click.stopImmediatePropagation(), {
        capture: true, once: true, signal: AbortSignal.timeout(100),
      });
      if (target) move(source, target, after);
    }, { signal });
    source.addEventListener("pointercancel", clear, { signal });
    source.addEventListener("lostpointercapture", clear, { signal });
    window.addEventListener("blur", clear, { signal });
    window.addEventListener("keydown", (key) => {
      if (key.key === "Escape") clear();
    }, { signal });
  });

  return {
    cancelDrag: () => cancelDrag?.(),
    rank: (key: string) => ranks.get(key) ?? ranks.size,
    reflectSettings() {
      autoHide.checked = bar.classList.contains("is-auto-hide");
    },
    applySettings() {
      if (autoHide.checked === bar.classList.contains("is-auto-hide")) return false;
      bar.classList.toggle("is-auto-hide", autoHide.checked);
      options.writeKey(HIDE_KEY, autoHide.checked ? "1" : "0");
      return true;
    },
  };
}
