import { isMacPlatform } from "@/desktop/shell-keys";

const workspace = document.querySelector<HTMLElement>("[data-workspace]");
if (workspace && !workspace.dataset.initialized) {
  workspace.dataset.initialized = "true";
  bindWorkspace(workspace);
}

function bindWorkspace(bar: HTMLElement): void {
  const body = bar.closest<HTMLElement>(".tool-body")!;
  const page = document.documentElement;
  const focus = bar.querySelector<HTMLButtonElement>("[data-workspace-focus]")!;
  const full = bar.querySelector<HTMLButtonElement>("[data-workspace-fullscreen]")!;
  const help = bar.querySelector<HTMLDialogElement>("dialog")!;
  const views = bindPanelViews(body, bar);
  const main = body.querySelectorAll<HTMLButtonElement>(
    "button.ds-btn-primary:not(dialog *, .ds-output *), [data-md-pdf-print]",
  );
  for (const action of main) {
    action.setAttribute("aria-keyshortcuts", "Control+Enter Meta+Enter");
    action.closest(".ds-action-row, .ds-panel-head, .http-compose")?.classList.add("ds-main-actions");
  }
  help.querySelector<HTMLElement>("[data-shortcut=Run]")!.hidden = !main.length;
  help.querySelector<HTMLElement>("[data-shortcut=Split]")!.hidden = !views;
  const modifier = isMacPlatform(navigator.platform) ? "⌘" : "Ctrl";
  for (const key of help.querySelectorAll("kbd")) key.textContent = key.textContent!.replace("Ctrl/⌘", modifier);
  bar.hidden = false;
  bar.querySelector("[data-workspace-shortcuts]")!.addEventListener("click", () => help.showModal());

  // Both rows can wrap in long locales. Keep sticky actions and keyboard focus
  // below their actual height, including when the desktop hides the site header.
  const header = document.querySelector<HTMLElement>(".site-header");
  const observer = new ResizeObserver((entries) => {
    for (const { target } of entries) {
      const name = target === bar ? "--workspace-height" : "--workspace-header";
      page.style.setProperty(name, `${target.getBoundingClientRect().height}px`);
    }
  });
  observer.observe(bar);
  if (header) observer.observe(header);

  focus.addEventListener("click", () => {
    focus.setAttribute("aria-pressed", String(body.closest(".tool")!.classList.toggle("is-focused")));
  });

  // Fill the window even where native fullscreen isn't available (e.g. a
  // restricted iframe). Neither path reparents the editors or resets history.
  function showFullScreen(active: boolean): void {
    page.classList.toggle("is-tool-fullscreen", active);
    const label = active ? full.dataset.exit! : full.dataset.enter!;
    full.title = label;
    full.setAttribute("aria-label", label);
    full.querySelector("span")!.textContent = label;
    if (active) body.scrollTop = 0;
  }
  full.addEventListener("click", () => {
    if (document.fullscreenElement === body) {
      void document.exitFullscreen();
    } else if (page.classList.contains("is-tool-fullscreen")) {
      showFullScreen(false);
    } else {
      showFullScreen(true);
      if (document.fullscreenEnabled) {
        void body.requestFullscreen().catch(() => {
          // The window-filling layout stays usable if browser policy denies the request.
        });
      }
    }
  });
  document.addEventListener("fullscreenchange", () => showFullScreen(document.fullscreenElement === body));

  document.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || event.isComposing || event.repeat || event.altKey || document.querySelector("dialog[open]")) return;
    if (event.key === "Escape" && page.classList.contains("is-tool-fullscreen") && !document.fullscreenElement) {
      event.preventDefault();
      showFullScreen(false);
      return;
    }
    if (!event.ctrlKey && !event.metaKey) return;
    if (event.shiftKey) {
      if (event.key === "Enter") full.click();
      else if (event.code === "Period") focus.click();
      else if (event.code === "Comma" && views) views();
      else return;
    } else {
      if (event.key !== "Enter" || !(event.target instanceof Element)) return;
      if (event.target !== document.body && !body.contains(event.target)) return;
      // Respect the current form (e.g. SQL editor vs import panel). Never
      // fall through a disabled action to a different operation or download.
      const panel = event.target.closest(".ds-card");
      let action: HTMLButtonElement | undefined;
      for (const button of main) {
        if (!button.getClientRects().length) continue;
        if (!action) action = button;
        if (panel?.contains(button)) {
          action = button;
          break;
        }
      }
      if (!action || action.disabled || action.getAttribute("aria-disabled") === "true") return;
      action.click();
    }
    event.preventDefault();
  });
}

/** A pair of editors has three views. In-place tools instead keep their
 * original, editable single-pane behavior and add a separate result on demand. */
function bindPanelViews(body: HTMLElement, bar: HTMLElement): (() => void) | undefined {
  const grid = body.querySelector<HTMLElement>(".ds-workbench");
  if (!grid || grid.children.length !== 2) return;
  const input = grid.firstElementChild as HTMLElement;
  const output = grid.lastElementChild as HTMLElement;
  const inPlace = output.hasAttribute("data-transform-panel");
  if (!inPlace && (grid.classList.contains("ds-workbench-single") || input.hidden || output.hidden ||
      !input.querySelector("textarea:not([readonly], [hidden] *), .mdt-cm"))) return;
  const controls = bar.querySelector<HTMLElement>("[data-workspace-views]")!;
  const buttons = controls.querySelectorAll<HTMLButtonElement>("[data-view]");
  const divider = bar.querySelector<HTMLTemplateElement>("[data-workspace-divider]")!.content.firstElementChild as HTMLElement;
  output.before(divider);
  bindDivider(grid, divider);
  controls.hidden = false;
  const single = inPlace ? "single" : "input";
  const select = (view: string) => {
    const split = view === "split";
    grid.dataset.editorView = view;
    grid.classList.remove("ds-workbench-single");
    input.hidden = view === "result";
    output.hidden = !split && view !== "result";
    divider.hidden = !split;
    for (const button of buttons) button.setAttribute("aria-pressed", String(button.dataset.view === view));
    grid.dispatchEvent(new Event("mdt:editor-view"));
  };
  for (const button of buttons) {
    const view = button.dataset.view!;
    button.hidden = inPlace ? view === "input" || view === "result" : view === "single";
    button.addEventListener("click", () => select(view));
  }
  select(inPlace ? single : "split");
  document.addEventListener("mdt:transferred-input", () => {
    if (input.hidden) select("input");
  });
  return () => select(grid.dataset.editorView === "split" ? single : "split");
}

function bindDivider(grid: HTMLElement, divider: HTMLElement): void {
  let percent = 50;
  const resize = (next: number) => {
    percent = Math.min(75, Math.max(25, next));
    grid.style.setProperty("--editor-share", `${percent}%`);
    divider.setAttribute("aria-valuenow", String(Math.round(percent)));
  };
  divider.addEventListener("pointerdown", (event) => {
    if (event.button === 0 && event.isPrimary) divider.setPointerCapture(event.pointerId);
  });
  divider.addEventListener("pointermove", (event) => {
    if (!divider.hasPointerCapture(event.pointerId)) return;
    const bounds = grid.getBoundingClientRect();
    resize(100 * (event.clientX - bounds.left) / bounds.width);
  });
  divider.addEventListener("dblclick", () => resize(50));
  divider.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft") resize(percent - 5);
    else if (event.key === "ArrowRight") resize(percent + 5);
    else if (event.key === "Home") resize(25);
    else if (event.key === "End") resize(75);
    else if (event.key === "Enter") resize(50);
    else return;
    event.preventDefault();
  });
}
