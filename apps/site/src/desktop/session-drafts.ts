import { isSensitiveClip } from "./clips.ts";

const DRAFT_KEY = "mdt.desktop.drafts.v1";
const MAX_DRAFTS = 12;
const MAX_CHARS = 65_536;
const fields: Record<string, string> = {
  "word-counter": "textarea[data-wc-textarea]",
  "text-case-converter": "textarea[data-tcc-textarea]",
  "text-lines": "textarea[data-lines-input]",
};

interface Draft {
  id: string;
  slug: string;
  saved: number;
  text: string;
}

/** This is never an autosave filter. Even safe text needs a separate opt-in for every snapshot. */
export function canSaveDraft(slug: string, text: string): boolean {
  return Object.hasOwn(fields, slug) && text.length <= MAX_CHARS && !!text.trim() && !isSensitiveClip(text, slug);
}

function loadDrafts(): Draft[] {
  const raw = localStorage.getItem(DRAFT_KEY);
  if (!raw) return [];
  const records: unknown = JSON.parse(raw);
  if (!Array.isArray(records)) return [];
  const result: Draft[] = [];
  for (const item of records) {
    if (result.length >= MAX_DRAFTS) break;
    if (!item || typeof item.id !== "string" || typeof item.slug !== "string" || typeof item.text !== "string" ||
        !Number.isSafeInteger(item.saved) || item.saved < 0 || item.saved > 8.64e15 || !canSaveDraft(item.slug, item.text)) continue;
    result.push({ id: item.id, slug: item.slug, saved: item.saved, text: item.text });
  }
  return result;
}

interface DraftOptions {
  text(key: string): string;
  title(slug: string): string;
  active(): HTMLIFrameElement | undefined;
  open(slug: string): HTMLIFrameElement | undefined;
  failed(): void;
}

/** Restore only to a new, unlinked instance. Never rewrite an existing document. */
function openDraft(draft: Draft, options: DraftOptions): void {
  const frame = options.open(draft.slug);
  if (!frame) return options.failed();
  const restore = () => {
    if (!frame.getAttribute("src") || frame.contentDocument?.URL === "about:blank") return;
    frame.removeEventListener("load", restore);
    const field = frame.contentDocument?.querySelector<HTMLTextAreaElement>(fields[draft.slug]!);
    if (!field || field.value) return options.failed();
    field.dispatchEvent(new CustomEvent("mdt:transferred-input", { bubbles: true }));
    field.value = draft.text;
    field.dispatchEvent(new Event("input", { bubbles: true }));
    field.focus();
  };
  frame.addEventListener("load", restore);
}

export function createDraftPanel(options: DraftOptions) {
  const { text } = options;
  const panel = document.createElement("details");
  panel.dataset.sessionDrafts = "";
  const summary = document.createElement("summary");
  summary.textContent = text("SessionDrafts");
  const hint = document.createElement("p");
  hint.className = "desk-muted";
  hint.textContent = text("SessionDraftHint");
  const consent = document.createElement("label");
  consent.className = "ds-check-row";
  const check = document.createElement("input");
  check.type = "checkbox";
  check.className = "ds-check";
  check.dataset.draftConsent = "";
  check.autocomplete = "off";
  consent.append(check, text("SessionConsent"));
  const save = document.createElement("button");
  save.className = "ds-btn ds-btn-small";
  save.type = "button";
  save.dataset.draftSave = "";
  const status = document.createElement("p");
  status.role = "status";
  status.className = "desk-muted";
  const list = document.createElement("div");
  list.className = "desk-workspace-list";
  panel.append(summary, hint, consent, save, status, list);
  let activeId: string | undefined;

  function render(): void {
    list.replaceChildren();
    check.checked = false;
    save.disabled = true;
    const frame = options.active();
    activeId = frame?.dataset.toolId;
    const slug = frame?.dataset.toolSlug;
    const eligible = !!slug && Object.hasOwn(fields, slug);
    consent.hidden = save.hidden = !eligible;
    save.textContent = eligible ? `${text("SessionDraftSave")} · ${options.title(slug)}` : "";
    status.textContent = "";
    let records: Draft[];
    try {
      records = loadDrafts();
    } catch {
      status.textContent = text("SessionStorageError");
      return;
    }
    for (const { id, slug, saved } of records) {
      const row = document.createElement("div");
      row.className = "desk-workspace-card";
      const label = document.createElement("strong");
      label.textContent = `${options.title(slug)} · ${new Date(saved).toLocaleString(document.documentElement.lang)}`;
      const actions = document.createElement("div");
      actions.className = "desk-workspace-actions";
      const open = document.createElement("button");
      open.className = "ds-btn ds-btn-small";
      open.type = "button";
      open.dataset.draftOpen = "";
      open.textContent = text("SessionDraftOpen");
      const remove = document.createElement("button");
      remove.className = "ds-btn ds-btn-small";
      remove.type = "button";
      remove.dataset.draftDelete = "";
      remove.textContent = text("SessionDraftDelete");
      open.addEventListener("click", () => {
        let draft: Draft | undefined;
        try {
          draft = loadDrafts().find((item) => item.id === id);
        } catch {
          status.textContent = text("SessionStorageError");
          return;
        }
        if (draft) openDraft(draft, options);
        else render();
      });
      remove.addEventListener("click", () => {
        try {
          const next = loadDrafts().filter((item) => item.id !== id);
          if (next.length) localStorage.setItem(DRAFT_KEY, JSON.stringify(next));
          else localStorage.removeItem(DRAFT_KEY);
        } catch {
          status.textContent = text("SessionStorageError");
          return;
        }
        render();
      });
      actions.append(open, remove);
      row.append(label, actions);
      list.append(row);
    }
  }

  check.addEventListener("change", () => { save.disabled = !check.checked; });
  save.addEventListener("click", () => {
    if (!check.checked) return;
    check.checked = false;
    save.disabled = true;
    const frame = options.active();
    if (!frame || frame.dataset.toolId !== activeId) {
      render();
      return;
    }
    const slug = frame.dataset.toolSlug;
    const selector = slug && Object.hasOwn(fields, slug) && fields[slug];
    const field = selector && frame.contentDocument?.querySelector<HTMLTextAreaElement>(selector);
    if (!slug || !field || !canSaveDraft(slug, field.value)) {
      status.textContent = text("SessionDraftRejected");
      return;
    }
    try {
      const records = loadDrafts();
      if (records.length >= MAX_DRAFTS) {
        status.textContent = text("SessionDraftFull");
        return;
      }
      records.unshift({ id: crypto.randomUUID(), slug, saved: Date.now(), text: field.value });
      localStorage.setItem(DRAFT_KEY, JSON.stringify(records));
    } catch {
      status.textContent = text("SessionStorageError");
      return;
    }
    render();
    status.textContent = text("SessionDraftSaved");
  });
  panel.addEventListener("toggle", () => {
    if (panel.open) render();
    else list.replaceChildren();
  });
  return panel;
}
