import { computeLab, utf8Bytes, type LabKind, type LabResult } from "@/lib/hero-lab";
import { formatString } from "@/lib/format";
import { detectPaste } from "@/scripts/palette-search";
import { copyWithFeedback } from "@/scripts/tool-ui";
import { openTransferWindow, PALETTE_INPUT } from "@/scripts/transfer-window";

interface LabStrings {
  copied: string;
  bytes: string;
  samples: string[];
}

/** Match the palette's paste actions without putting the input into links or storage. */
export function initHeroLab(band: HTMLElement): void {
  const root = band.querySelector<HTMLElement>("[data-hero-lab]");
  const input = root?.querySelector<HTMLTextAreaElement>("[data-lab-input]");
  const island = root?.querySelector<HTMLScriptElement>("[data-lab-strings]");
  if (!root || !input || !island || root.dataset.bound) return;
  root.dataset.bound = "1";

  const strings = JSON.parse(island.textContent!) as LabStrings;
  const bytes = root.querySelector<HTMLElement>("[data-lab-bytes]")!;
  const kind = root.querySelector<HTMLElement>("[data-lab-kind]")!;
  const next = root.querySelector<HTMLButtonElement>("[data-lab-next]")!;
  const warning = root.querySelector<HTMLElement>("[data-lab-warning]")!;
  const limit = root.querySelector<HTMLElement>("[data-lab-limit]")!;
  const groups = root.querySelectorAll<HTMLElement>("[data-lab-group]");
  const outputs = root.querySelectorAll<HTMLOutputElement>("[data-lab-out]");
  const active = Array.from(root.querySelectorAll<HTMLElement>("[data-lab-row]"));
  let group = "JSON";
  let sampleIdx = 0;
  let seq = 0;
  let detected = detectPaste(input.value);
  let result: LabResult | undefined;

  const render = async () => {
    const id = ++seq;
    warning.hidden = limit.hidden = true;
    const text = input.value;
    detected = detectPaste(text);
    result = undefined;
    const current = detected?.kind ?? "text";
    if (current !== group) {
      group = current;
      kind.textContent = detected?.kind ?? "";
      kind.hidden = !detected;
      active.length = 0;
      for (const row of groups) {
        row.hidden = row.dataset.labGroup !== group;
        if (row.hidden) {
          delete row.dataset.labRow;
          row.classList.remove("is-hit");
        } else {
          row.dataset.labRow = row.querySelector<HTMLElement>("[data-lab-out]")?.dataset.labOut
            ?? row.querySelector<HTMLElement>("[data-lab-tool]")!.dataset.labTool;
          active.push(row);
        }
      }
    }
    for (const out of outputs) out.title = out.textContent = "";
    if (detected) {
      bytes.textContent = formatString(strings.bytes, utf8Bytes(text).length);
    } else {
      const computed = await computeLab(text);
      if (id !== seq) return;
      result = computed;
      bytes.textContent = formatString(strings.bytes, computed.bytes);
      for (const out of outputs) {
        const value = computed[out.dataset.labOut as LabKind] ?? "—";
        // Keep large pasted values out of layout; the copy button uses the full result.
        out.title = out.textContent = value.length > 512 ? value.slice(0, 512) + "…" : value;
      }
    }
    band.dispatchEvent(new CustomEvent("mdt:lab-input"));
  };

  input.readOnly = false;
  input.addEventListener("input", render);
  input.addEventListener("paste", (event) => {
    const text = event.clipboardData?.getData("text/plain");
    if (!text || text.length + input.value.length - (input.selectionEnd - input.selectionStart) <= input.maxLength) return;
    event.preventDefault();
    limit.hidden = false;
  });
  next.hidden = false;
  next.addEventListener("click", () => {
    sampleIdx = (sampleIdx + 1) % strings.samples.length;
    input.value = strings.samples[sampleIdx];
    void render();
  });
  root.addEventListener("click", (event) => {
    const target = event.target as Element;
    const copy = target.closest<HTMLButtonElement>("[data-lab-copy]");
    if (copy) {
      const value = result?.[copy.dataset.labCopy as LabKind];
      if (value) void copyWithFeedback(copy, value, strings.copied);
      return;
    }
    const link = target.closest<HTMLAnchorElement>("[data-lab-tool]");
    if (!link || !input.value || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const targetSlug = link.dataset.labTool!;
    // The palette decodes Base64. The plain-text row, by contrast, encodes it.
    warning.hidden = openTransferWindow(link.href, {
      type: "mdt:transfer-deliver",
      requestId: crypto.randomUUID(),
      targetSlug,
      mediaType: detected || targetSlug === "hex-encoder" ? PALETTE_INPUT : "text/plain",
      payload: detected?.payload ?? input.value,
    });
  });
  band.addEventListener("mdt:prism-hit", (event) => {
    const row = active[(event as CustomEvent<{ row: number }>).detail.row];
    if (!row) return;
    row.classList.remove("is-hit");
    void row.offsetWidth;
    row.classList.add("is-hit");
  });
  if (input.value !== strings.samples[0]) void render();
}
