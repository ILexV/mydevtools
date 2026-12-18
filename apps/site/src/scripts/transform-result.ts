import { loadEditorKit, type MdtEditor } from "@/scripts/codemirror-loader";
import { setFieldValue, syncEmptyState } from "@/scripts/tool-ui";

/** In single mode the input is also the result. In split mode only the
 * read-only result is exported, and editing the original invalidates it. */
export function bindTransformResult(
  grid: HTMLElement,
  input: MdtEditor | HTMLTextAreaElement,
  syntax?: { language: "json" | "xml"; phrases?: Record<string, string> },
) {
  const panel = grid.querySelector<HTMLElement>("[data-transform-panel]")!;
  const host = panel.querySelector<HTMLElement>("[data-transform-result]")!;
  const head = panel.querySelector<HTMLElement>(".ds-panel-head")!;
  const controls = grid.querySelector<HTMLElement>("[data-result-actions]")!;
  const home = controls.parentElement!;
  const buttons = controls.querySelectorAll<HTMLButtonElement>(":scope > button");
  let editor: MdtEditor | undefined;
  let loading = false;
  let pending = "";
  const split = () => grid.dataset.editorView === "split";
  const sync = () => {
    const empty = split() ? panel.classList.contains("is-empty")
      : input instanceof HTMLTextAreaElement ? !input.value : !input.view.state.doc.length;
    for (const button of buttons) if (button.disabled !== empty) button.disabled = empty;
  };
  const placeActions = () => {
    const destination = split() ? head : home;
    if (controls.parentElement !== destination) destination.append(controls);
    sync();
  };
  grid.addEventListener("mdt:editor-view", placeActions);
  placeActions();

  async function mountResult(): Promise<void> {
    loading = true;
    host.classList.add("mdt-cm");
    const kit = await loadEditorKit();
    editor = await kit.createEditor(host, { ...syntax!, label: host.getAttribute("aria-label")!, readOnly: true });
    editor.setValue(pending);
    pending = "";
  }

  function show(text: string): void {
    syncEmptyState(panel, !text);
    if (host instanceof HTMLTextAreaElement) host.value = text;
    else if (editor) editor.setValue(text);
    else {
      pending = text;
      if (text && !loading) void mountResult();
    }
    sync();
  }

  return {
    write(text: string): void {
      if (split()) show(text);
      else if (input instanceof HTMLTextAreaElement) setFieldValue(input, text);
      else input.setValue(text);
    },
    read(): string {
      if (!split()) return input instanceof HTMLTextAreaElement ? input.value : input.getValue();
      return host instanceof HTMLTextAreaElement ? host.value : editor?.getValue() ?? pending;
    },
    invalidate(): void {
      if (!panel.classList.contains("is-empty")) show("");
      else sync();
    },
  };
}
