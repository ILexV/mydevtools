/**
 * MessagePack and CBOR controller. Decode and encode start one operation
 * after the text is non-empty and within the cap. A dropped file only fills
 * the box with hex and does not decode or emit analytics.
 */
import { startToolOperation } from "@/scripts/analytics/instrumentation";
import { bindDropzone, copyWithFeedback, setDropzoneHasFile, syncEmptyState } from "@/scripts/tool-ui";
import { bytesFromBase64, bytesFromHex, bytesToBase64, bytesToHex } from "@/tools/codec-bytes";
import { decodeCbor, encodeCbor } from "@/tools/cbor";
import { parseJsonExact, stringifyJsonExact } from "@/tools/json-exact";
import { LocalToolError } from "@/tools/local-tool-error";
import { decodeMsgpack, encodeMsgpack } from "@/tools/msgpack";

interface Strings {
  copied: string;
  copyFailed: string;
  empty: string;
  tooLong: string;
  invalid: string;
  depth: string;
  range: string;
  readError: string;
}

const INPUT_CAP = 1_000_000;
const FILE_BYTES = 500_000;

function readStrings(): Strings | null {
  const el = document.querySelector<HTMLScriptElement>("[data-msgpack-strings]");
  if (!el?.textContent) return null;
  try {
    return JSON.parse(el.textContent) as Strings;
  } catch {
    return null;
  }
}

function init() {
  const root = document.querySelector<HTMLElement>("[data-msgpack-tool]");
  if (!root || root.dataset.initialized) return;
  const strings = readStrings();
  const input = root.querySelector<HTMLTextAreaElement>("[data-msgpack-input]");
  const output = root.querySelector<HTMLTextAreaElement>("[data-msgpack-output]");
  const base64 = root.querySelector<HTMLTextAreaElement>("[data-msgpack-base64]");
  const base64Panel = root.querySelector<HTMLElement>("[data-msgpack-base64-panel]");
  const decodeHex = root.querySelector<HTMLButtonElement>("[data-msgpack-decode-hex]");
  const decodeBase64 = root.querySelector<HTMLButtonElement>("[data-msgpack-decode-base64]");
  const encode = root.querySelector<HTMLButtonElement>("[data-msgpack-encode]");
  const error = root.querySelector<HTMLElement>("[data-msgpack-error]");
  const panel = root.querySelector<HTMLElement>("[data-msgpack-panel]");
  const copy = root.querySelector<HTMLButtonElement>("[data-msgpack-copy]");
  const copyBase64 = root.querySelector<HTMLButtonElement>("[data-msgpack-copy-base64]");
  const zone = root.querySelector<HTMLElement>("[data-msgpack-drop]");
  const file = root.querySelector<HTMLInputElement>("[data-msgpack-file]");
  const modeButtons = [...root.querySelectorAll<HTMLButtonElement>("[data-msgpack-mode]")];
  if (
    !strings || !input || !output || !base64 || !base64Panel || !decodeHex || !decodeBase64 || !encode
    || !error || !panel || !copy || !copyBase64 || !zone || !file || modeButtons.length === 0
  ) return;
  root.dataset.initialized = "1";

  let mode: "msgpack" | "cbor" = "msgpack";

  const showError = (value: string) => {
    error.textContent = value;
    error.hidden = value.length === 0;
  };
  const clearOutput = () => {
    output.value = "";
    base64.value = "";
    base64Panel.hidden = true;
    syncEmptyState(panel, true);
    syncEmptyState(base64Panel, true);
  };
  const messageFor = (caught: unknown): string => {
    if (!(caught instanceof LocalToolError)) return strings.invalid;
    if (caught.code === "too-long") return strings.tooLong;
    if (caught.code === "empty") return strings.empty;
    if (caught.code === "depth") return strings.depth;
    if (caught.code === "range") return strings.range;
    return strings.invalid;
  };
  const run = (action: "hex" | "base64" | "encode") => {
    showError("");
    const text = input.value;
    if (!text.trim()) {
      clearOutput();
      showError(strings.empty);
      return;
    }
    if (text.length > INPUT_CAP) {
      clearOutput();
      showError(strings.tooLong);
      return;
    }
    const operation = startToolOperation("msgpack-cbor");
    try {
      if (action === "encode") {
        const value = parseJsonExact(text);
        const bytes = mode === "msgpack" ? encodeMsgpack(value) : encodeCbor(value);
        output.value = bytesToHex(bytes);
        base64.value = bytesToBase64(bytes);
        base64Panel.hidden = false;
        syncEmptyState(panel, false);
        syncEmptyState(base64Panel, false);
      } else {
        const bytes = action === "hex" ? bytesFromHex(text) : bytesFromBase64(text);
        const value = mode === "msgpack" ? decodeMsgpack(bytes) : decodeCbor(bytes);
        output.value = stringifyJsonExact(value);
        base64.value = "";
        base64Panel.hidden = true;
        syncEmptyState(panel, false);
        syncEmptyState(base64Panel, true);
      }
      operation.complete();
    } catch (caught) {
      operation.fail(caught instanceof LocalToolError ? "invalid_input" : "processing_error");
      clearOutput();
      showError(messageFor(caught));
    }
  };

  decodeHex.addEventListener("click", () => run("hex"));
  decodeBase64.addEventListener("click", () => run("base64"));
  encode.addEventListener("click", () => run("encode"));
  for (const button of modeButtons) {
    button.addEventListener("click", () => {
      mode = button.dataset.msgpackMode === "cbor" ? "cbor" : "msgpack";
      for (const other of modeButtons) {
        other.setAttribute("aria-pressed", other === button ? "true" : "false");
      }
    });
  }
  copy.addEventListener("click", () => {
    if (!output.value) return;
    void copyWithFeedback(copy, output.value, strings.copied, 1500, { failedLabel: strings.copyFailed });
  });
  copyBase64.addEventListener("click", () => {
    if (!base64.value) return;
    void copyWithFeedback(copyBase64, base64.value, strings.copied, 1500, { failedLabel: strings.copyFailed });
  });
  bindDropzone(zone, file, (files) => {
    const chosen = files[0];
    if (!chosen) return;
    if (chosen.size > FILE_BYTES) {
      showError(strings.tooLong);
      return;
    }
    void chosen.arrayBuffer().then((buffer) => {
      input.value = bytesToHex(new Uint8Array(buffer));
      setDropzoneHasFile(zone, true);
      showError("");
    }).catch(() => {
      showError(strings.readError);
    });
  });
  syncEmptyState(panel, true);
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
else init();
document.addEventListener("astro:page-load", init);
