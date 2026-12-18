/**
 * UUID Generator client. Reads settings, generates UUID, ULID or NanoID via
 * `uuid.ts`, renders the list (ds-result-row) with per-row copy + copy-all +
 * download .txt + clear. Version and format apply only to UUID; case applies
 * to UUID and ULID; the length slider applies only to NanoID.
 * SSR-safe; one-time init guard on the tool root.
 */
import { startToolOperation } from "@/scripts/analytics/instrumentation";
import { canonicalUuid, generateIds, v7Timestamp, type IdKind, type UuidVersion, type UuidFormat, type UuidCase } from "@/tools/uuid";
import { copyWithFeedback, prepareCopyButton, revealOutput, syncEmptyState } from "@/scripts/tool-ui";

interface Strings {
  copy: string;
  copied: string;
  copyFailed: string;
  outputLabel: string;
  outputUlid: string;
  outputNanoid: string;
  invalidUuid: string;
  countLabel: string;
  countUlid: string;
  countNanoid: string;
}

function readStrings(): Strings | null {
  const el = document.querySelector<HTMLScriptElement>("[data-uuid-strings]");
  if (!el) return null;
  try {
    return JSON.parse(el.textContent || "{}") as Strings;
  } catch {
    return null;
  }
}

function init() {
  const rootEl = document.querySelector<HTMLElement>("[data-uuid-tool]");
  if (!rootEl || rootEl.dataset.initialized) return;
  rootEl.dataset.initialized = "1";
  const root: HTMLElement = rootEl;
  const raw = readStrings();
  if (!raw) return;
  const strings: Strings = raw;

  const list = root.querySelector<HTMLOListElement>("[data-uuid-list]");
  const output = root.querySelector<HTMLElement>("[data-uuid-output]");
  const countInput = root.querySelector<HTMLInputElement>("[data-uuid-count]");
  const countVal = root.querySelector<HTMLElement>("[data-uuid-count-val]");
  const countLabel = root.querySelector<HTMLElement>("[data-uuid-count-label]");
  const nanoInput = root.querySelector<HTMLInputElement>("[data-uuid-nano]");
  const nanoVal = root.querySelector<HTMLElement>("[data-uuid-nano-val]");
  const outputLabel = output?.querySelector<HTMLElement>(".ds-panel-title") ?? null;
  const genBtn = root.querySelector<HTMLButtonElement>("[data-uuid-generate]");
  const copyAllBtn = root.querySelector<HTMLButtonElement>("[data-uuid-copyall]");
  const downloadBtn = root.querySelector<HTMLButtonElement>("[data-uuid-download]");
  const clearBtn = root.querySelector<HTMLButtonElement>("[data-uuid-clear]");
  const errorEl = root.querySelector<HTMLElement>("[data-uuid-error]");

  const inspect = root.querySelector<HTMLInputElement>("[data-uuid-inspect]")!;
  const info = root.querySelector<HTMLOutputElement>("[data-uuid-info]")!;
  inspect.addEventListener("input", () => {
    inspect.closest("details")!.open = true;
    const uuid = canonicalUuid(inspect.value);
    if (!uuid) {
      info.value = inspect.value.trim() ? strings.invalidUuid : "";
      return;
    }
    const version = uuid[14] === "0" ? "Nil" : uuid[14] === "f" ? "Max" : `v${uuid[14]}`;
    const time = v7Timestamp(uuid);
    info.value = `UUID ${version}${time === null ? "" : ` · ${new Date(time).toISOString()}`}`;
  });

  let items: string[] = [];

  const radio = (name: string): string =>
    root.querySelector<HTMLInputElement>(`input[name="${name}"]:checked`)?.value ?? "";

  function currentKind(): IdKind {
    const kind = radio("uuid-kind");
    return kind === "ulid" || kind === "nanoid" ? kind : "uuid";
  }

  /** Hide version/format for ULID and NanoID, and case for NanoID. Labels follow the kind. */
  function syncKind(): void {
    const kind = currentKind();
    for (const el of root.querySelectorAll<HTMLElement>("[data-uuid-when]")) {
      const allow = (el.dataset.uuidWhen ?? "").split(/\s+/);
      el.hidden = !allow.includes(kind);
    }
    if (countLabel) {
      countLabel.textContent = kind === "ulid" ? strings.countUlid : kind === "nanoid" ? strings.countNanoid : strings.countLabel;
    }
    if (outputLabel) {
      outputLabel.textContent = kind === "ulid" ? strings.outputUlid : kind === "nanoid" ? strings.outputNanoid : strings.outputLabel;
    }
  }

  function showError(msg: string): void {
    if (!errorEl) return;
    errorEl.textContent = msg;
    errorEl.hidden = !msg;
  }

  function render(next: string[]) {
    items = next;
    const has = items.length > 0;
    if (list) {
      list.replaceChildren(
        ...items.map((u, i) => {
          const li = document.createElement("li");
          li.className = "ds-result-row ds-result-row-index";
          const idx = document.createElement("span");
          idx.className = "ds-result-key";
          idx.textContent = String(i + 1);
          const val = document.createElement("span");
          val.className = "ds-result-value";
          val.textContent = u;
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "ds-icon-btn";
          btn.dataset.copy = u;
          btn.setAttribute("aria-label", `${strings.copy} #${i + 1}`);
          btn.title = strings.copy;
          prepareCopyButton(btn, strings.copied);
          li.append(idx, val, btn);
          return li;
        }),
      );
    }
    if (output) syncEmptyState(output, !has);
    if (copyAllBtn) copyAllBtn.hidden = !has;
    if (downloadBtn) downloadBtn.hidden = !has;
    if (clearBtn) clearBtn.hidden = !has;
    showError("");
  }

  list?.addEventListener("click", async (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-copy]");
    if (!btn) return;
    if (!(await copyWithFeedback(btn, btn.dataset.copy ?? "", strings.copied))) showError(strings.copyFailed);
  });

  countInput?.addEventListener("input", () => {
    if (countVal) countVal.textContent = countInput.value;
  });

  nanoInput?.addEventListener("input", () => {
    if (nanoVal) nanoVal.textContent = nanoInput.value;
  });

  root.querySelectorAll<HTMLInputElement>('input[name="uuid-kind"]').forEach((input) => {
    input.addEventListener("change", syncKind);
  });
  syncKind();

  genBtn?.addEventListener("click", () => {
    const operation = startToolOperation("uuid-generator");
    try {
      const kind = currentKind();
      render(
        generateIds({
          kind,
          version: radio("uuid-version") as UuidVersion,
          format: radio("uuid-format") as UuidFormat,
          casing: radio("uuid-case") as UuidCase,
          count: countInput ? Number(countInput.value) : 1,
          nanoLength: nanoInput ? Number(nanoInput.value) : undefined,
        }),
      );
      revealOutput(output);
      operation.complete();
    } catch (error) {
      operation.fail("processing_error");
      throw error;
    }
  });

  copyAllBtn?.addEventListener("click", async () => {
    if (!(await copyWithFeedback(copyAllBtn, items.join("\n"), strings.copied))) showError(strings.copyFailed);
  });

  downloadBtn?.addEventListener("click", () => {
    const blob = new Blob([items.join("\n") + "\n"], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const kind = currentKind();
    const stem = kind === "ulid" ? "ulids" : kind === "nanoid" ? "nanoids" : "uuids";
    a.download = `${stem}-${Date.now()}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    // Revoke after the download has started (Firefox/Safari need the URL alive).
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  clearBtn?.addEventListener("click", () => {
    render([]);
    genBtn?.focus();
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init, { once: true });
} else {
  init();
}
