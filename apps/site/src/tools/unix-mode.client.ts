/**
 * Unix mode controller. Apply parses octal or symbolic text. The checkbox
 * grid rebuilds the same bits without a second analytics event.
 */
import { startToolOperation } from "@/scripts/analytics/instrumentation";
import { copyWithFeedback, syncEmptyState } from "@/scripts/tool-ui";
import { LocalToolError } from "@/tools/local-tool-error";
import { parseUnixMode, unixModeFromBits, type UnixMode } from "@/tools/unix-mode";

interface Strings {
  copied: string;
  copyFailed: string;
  empty: string;
  invalid: string;
}

const PERM_BITS: Record<string, number> = {
  "owner-read": 0o400,
  "owner-write": 0o200,
  "owner-execute": 0o100,
  "group-read": 0o40,
  "group-write": 0o20,
  "group-execute": 0o10,
  "other-read": 0o4,
  "other-write": 0o2,
  "other-execute": 0o1,
};

function readStrings(): Strings | null {
  const el = document.querySelector<HTMLScriptElement>("[data-unix-strings]");
  if (!el?.textContent) return null;
  try {
    return JSON.parse(el.textContent) as Strings;
  } catch {
    return null;
  }
}

function init() {
  const root = document.querySelector<HTMLElement>("[data-unix-tool]");
  if (!root || root.dataset.initialized) return;
  const strings = readStrings();
  const input = root.querySelector<HTMLInputElement>("[data-unix-input]");
  const apply = root.querySelector<HTMLButtonElement>("[data-unix-apply]");
  const error = root.querySelector<HTMLElement>("[data-unix-error]");
  const panel = root.querySelector<HTMLElement>("[data-unix-panel]");
  const octal = root.querySelector<HTMLElement>("[data-unix-octal]");
  const symbolic = root.querySelector<HTMLElement>("[data-unix-symbolic]");
  const perms = [...root.querySelectorAll<HTMLInputElement>("[data-unix-perm]")];
  const specials = [...root.querySelectorAll<HTMLInputElement>("[data-unix-special]")];
  if (!strings || !input || !apply || !error || !panel || !octal || !symbolic) return;
  root.dataset.initialized = "1";

  let painting = false;
  const showError = (value: string) => {
    error.textContent = value;
    error.hidden = value.length === 0;
  };
  const paint = (mode: UnixMode) => {
    painting = true;
    octal.textContent = mode.octal;
    symbolic.textContent = mode.symbolic;
    const triad = { owner: mode.owner, group: mode.group, other: mode.other };
    for (const box of perms) {
      const [who, what] = (box.dataset.unixPerm ?? "").split("-");
      const part = who === "owner" || who === "group" || who === "other" ? triad[who] : null;
      box.checked = Boolean(part && what && part[what as "read" | "write" | "execute"]);
    }
    for (const box of specials) {
      const name = box.dataset.unixSpecial;
      box.checked = name === "setuid" ? mode.setuid : name === "setgid" ? mode.setgid : mode.sticky;
    }
    painting = false;
    syncEmptyState(panel, false);
  };
  const clearView = () => {
    painting = true;
    octal.textContent = "";
    symbolic.textContent = "";
    for (const box of perms) box.checked = false;
    for (const box of specials) box.checked = false;
    painting = false;
    syncEmptyState(panel, true);
  };
  const bitsFromBoxes = (): number => {
    let bits = 0;
    for (const box of perms) if (box.checked) bits |= PERM_BITS[box.dataset.unixPerm ?? ""] ?? 0;
    for (const box of specials) {
      if (!box.checked) continue;
      if (box.dataset.unixSpecial === "setuid") bits |= 0o4000;
      if (box.dataset.unixSpecial === "setgid") bits |= 0o2000;
      if (box.dataset.unixSpecial === "sticky") bits |= 0o1000;
    }
    return bits;
  };

  apply.addEventListener("click", () => {
    showError("");
    if (!input.value.trim()) {
      clearView();
      showError(strings.empty);
      return;
    }
    const operation = startToolOperation("unix-mode");
    try {
      paint(parseUnixMode(input.value));
      operation.complete();
    } catch (caught) {
      operation.fail("invalid_input");
      clearView();
      showError(caught instanceof LocalToolError && caught.code === "empty" ? strings.empty : strings.invalid);
    }
  });

  const onBox = () => {
    if (painting) return;
    showError("");
    paint(unixModeFromBits(bitsFromBoxes()));
  };
  for (const box of [...perms, ...specials]) box.addEventListener("change", onBox);

  for (const button of root.querySelectorAll<HTMLButtonElement>("[data-unix-copy]")) {
    button.addEventListener("click", () => {
      const value = button.dataset.unixCopy === "octal" ? octal.textContent ?? "" : symbolic.textContent ?? "";
      void copyWithFeedback(button, value, strings.copied, 1500, { failedLabel: strings.copyFailed });
    });
  }

  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") apply.click();
  });
  syncEmptyState(panel, true);
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
else init();
