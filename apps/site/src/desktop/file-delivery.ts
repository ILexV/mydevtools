/**
 * Hands files to a tool page as if the person had picked them: the shell finds
 * the page's main file input (drop zone first), fills it through the frame's own
 * DataTransfer and fires `input`/`change`. Used by "open with" on the desk,
 * drops anywhere inside a window and OS file launches. Files never leave the browser.
 */

import { fileExtension } from "./file-routes.ts";

/** `accept` attribute check: `.ext`, `type/*` and exact MIME tokens; an empty accept takes anything. */
export function acceptsFile(accept: string, file: { name: string; type: string }): boolean {
  const tokens = accept.split(",").map((token) => token.trim().toLowerCase()).filter(Boolean);
  if (tokens.length === 0) return true;
  const extension = fileExtension(file.name);
  const type = file.type.toLowerCase();
  return tokens.some((token) => {
    if (token.startsWith(".")) return token === extension;
    if (token.endsWith("/*")) return type.startsWith(token.slice(0, -1));
    return token === type || token === "application/octet-stream";
  });
}

export interface FileSlot {
  multiple: boolean;
  accept: string;
}

export interface DeliveryStep {
  inputIndex: number;
  fileIndexes: number[];
}

/**
 * Which inputs receive which dropped files.
 * A multiple input that accepts the whole set takes every file. Two or more
 * single inputs split one file per side, in order, when each side accepts its
 * file — that is how a two-file diff gets both sides. Otherwise the first
 * input that accepts every file keeps the whole set, or only the first file
 * when that input is single. Nothing fits → null.
 */
export function deliveryPlan(
  inputs: readonly FileSlot[],
  files: readonly { name: string; type: string }[],
): DeliveryStep[] | null {
  if (inputs.length === 0 || files.length === 0) return null;
  const allSingle = inputs.every((input) => !input.multiple);
  if (files.length >= 2 && allSingle && files.length <= inputs.length) {
    const pairs: DeliveryStep[] = [];
    for (let index = 0; index < files.length; index++) {
      const file = files[index];
      if (!file || !acceptsFile(inputs[index]?.accept ?? "", file)) {
        pairs.length = 0;
        break;
      }
      pairs.push({ inputIndex: index, fileIndexes: [index] });
    }
    if (pairs.length === files.length) return pairs;
  }
  const index = inputs.findIndex((input) => files.every((file) => acceptsFile(input.accept, file)));
  if (index < 0) return null;
  const fileIndexes = inputs[index]?.multiple ? files.map((_, fileIndex) => fileIndex) : [0];
  return [{ inputIndex: index, fileIndexes }];
}

/** File inputs a drop should consider: drop zones before other inputs, visible mode before a hidden panel. */
function orderedFileInputs(doc: Document): HTMLInputElement[] {
  const root = doc.querySelector("main.tool") ?? doc.body;
  const all = [...root.querySelectorAll<HTMLInputElement>("input[type=file]")].filter((input) => !input.disabled);
  const inputs = [...all.filter((input) => !input.closest("[hidden]")), ...all.filter((input) => input.closest("[hidden]"))];
  const zones = inputs.filter((input) => input.closest(".ds-dropzone"));
  return [...zones, ...inputs.filter((input) => !input.closest(".ds-dropzone"))];
}

/** Best file input of a tool page for these files, or null when none fits. */
export function pickFileInput(doc: Document, files: readonly File[]): HTMLInputElement | null {
  const inputs = orderedFileInputs(doc);
  const plan = deliveryPlan(inputs.map((input) => ({ multiple: input.multiple, accept: input.accept })), files);
  const first = plan?.[0];
  return first ? inputs[first.inputIndex] ?? null : null;
}

/**
 * Puts the files into the tool inputs and fires `input`/`change` on each.
 * A two-sided diff receives one file per side. A batch input receives the
 * whole set. A single input receives the first file.
 */
export function deliverFiles(doc: Document, files: readonly File[]): boolean {
  const view = doc.defaultView;
  if (!view || files.length === 0) return false;
  const inputs = orderedFileInputs(doc);
  const plan = deliveryPlan(inputs.map((input) => ({ multiple: input.multiple, accept: input.accept })), files);
  if (!plan) return false;
  for (const step of plan) {
    const input = inputs[step.inputIndex];
    if (!input) return false;
    const transfer = new view.DataTransfer();
    for (const index of step.fileIndexes) {
      const file = files[index];
      if (file) transfer.items.add(file);
    }
    input.files = transfer.files;
    input.dispatchEvent(new view.Event("input", { bubbles: true }));
    input.dispatchEvent(new view.Event("change", { bubbles: true }));
  }
  return true;
}
