import { actions, detectPaste } from "../scripts/palette-search.ts";
import { PALETTE_INPUT } from "../scripts/transfer-window.ts";
import { STRUCTURED_TARGETS } from "../scripts/transfer-specs.ts";
import { clipboardTextRejected, DESK_CLIP_LIMIT } from "./workspaces.ts";

const SENSITIVE_LIFETIME = 60_000;
const PRIVATE_TOOLS = [
  "password-generator", "jwt-encoder", "jwt-decoder", "openssh-keys", "file-signature", "hmac-calculator", "aead-file",
];

/** Shared with opt-in drafts. Check the whole value, not just the visible preview. */
export function isSensitiveClip(value: string, slug: string): boolean {
  return PRIVATE_TOOLS.includes(slug)
    || /-----BEGIN [A-Z0-9 ]*(?:PRIVATE KEY|PGP PRIVATE KEY BLOCK)-----/i.test(value)
    || /\b(?:Bearer|Basic)\s+\S+|\beyJ[\w-]*\.[\w-]+\.[\w-]*/i.test(value)
    || /(?:authorization|cookie|pass(?:word|phrase|wd)?|pwd|token|secret|api[-_ ]?key|private[-_ ]?key|access[-_ ]?key(?:[-_ ]?id)?|session[-_ ]?id|пароль|токен)["']?\s*[:=>]/i.test(value)
    || /\b(?:gh[pousr]_|github_pat_|sk-(?:proj-)?|sk_live_|xox[baprs]-|AKIA|ASIA)[\w-]{12,}/.test(value)
    || /:\/\/[^\s/:@]+:[^\s/@]+@/.test(value);
}

type PasteKind = keyof typeof actions;
export interface Clip {
  text: string;
  slug: string;
  kind: PasteKind | "Code" | "Text" | "HTML";
  pinned: boolean;
  expiresAt: number;
}

/** Type-specific actions first, followed by all registered text receivers. */
export function clipTargets(kind: Clip["kind"]): Map<string, string> {
  const targets = new Map<string, string>();
  if (kind === "HTML") {
    for (const slug of STRUCTURED_TARGETS["text/html"]) targets.set(slug, "text/html");
  } else if (kind !== "Text" && kind !== "Code") {
    for (const slug of actions[kind]) targets.set(slug, PALETTE_INPUT);
  }
  for (const [type, slugs] of Object.entries(STRUCTURED_TARGETS)) {
    for (const slug of slugs) if (!targets.has(slug)) targets.set(slug, type);
  }
  return targets;
}

function clipKind(value: string): Clip["kind"] {
  const start = value.trimStart().slice(0, 1024);
  if (/^<(?:!doctype html|html|body|div|span|p|a|img|script|style|section|button|input)\b/i.test(start)) return "HTML";
  const detected = detectPaste(value);
  if (detected) return detected.kind;
  return /\b(?:const|let|var|function|interface|class|def|fn|import|export|return|public|private|package|struct|enum)\s+\S|=>|\b(?:if|for|while|switch|print|console\.log)\s*\(|\b\w+\([^)]*\)\s*[;{]|^#!|\b(?:SELECT\b.*\bFROM|INSERT INTO|CREATE TABLE|DELETE FROM)\b/im.test(start)
    ? "Code" : "Text";
}

// Tokenize only the bounded preview. Neither markup nor copied code becomes HTML.
const MARKUP = /(<!--.*?-->)|("[^"]*"|'[^']*')|(<[!?/]?[\w:.-]+|\/?>)|([\w:.-]+(?=\s*=))/g;
const CODE = /(\/\/.*|\/\*.*?\*\/)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`[^`]*`)|(\b(?:const|let|var|function|interface|class|def|fn|import|export|return|public|private|package|struct|enum|if|else|for|while|switch|new|async|await|true|false|null|undefined|select|from|where|insert|into|create|table|delete)\b|=>)|(-?\b\d+(?:\.\d+)?(?:e[+-]?\d+)?\b)/gi;

export function paintClipPreview(host: HTMLElement, clip: Clip, hiddenLabel: string): void {
  if (clip.expiresAt) {
    host.textContent = hiddenLabel;
    return;
  }
  const preview = clip.text.trimStart().slice(0, 240);
  const pattern = clip.kind === "XML" || clip.kind === "HTML" ? MARKUP : clip.kind === "JSON" || clip.kind === "Code" ? CODE : null;
  if (!pattern) {
    host.textContent = preview;
    return;
  }
  let cursor = 0;
  for (const match of preview.matchAll(pattern)) {
    const start = match.index;
    if (start > cursor) host.append(preview.slice(cursor, start));
    cursor = start + match[0].length;
    const token = document.createElement("span");
    const key = clip.kind === "JSON" && match[2] && /^\s*:/.test(preview.slice(cursor));
    token.className = match[1] ? "clip-comment" : match[2] && !key ? "clip-string" : match[4] ? "clip-value" : "clip-key";
    token.textContent = match[0];
    host.append(token);
  }
  if (cursor < preview.length) host.append(preview.slice(cursor));
}

/** One history per desktop tab. The sidebar can be detached and rebuilt independently. */
export function createClipHistory(host: HTMLElement, text: (key: string) => string, makeRow: (clip: Clip) => HTMLElement) {
  const entries: Clip[] = [];
  let selected: Clip | null = null;
  let timer = 0;
  const controls = document.createElement("li");
  controls.className = "desk-clip-controls";
  const search = document.createElement("input");
  search.type = "search";
  search.maxLength = 256;
  search.className = "ds-field";
  search.dataset.clipSearch = "";
  search.autocomplete = "off";
  search.spellcheck = false;
  search.placeholder = text("ClipSearch");
  search.setAttribute("aria-label", search.placeholder);
  const hint = document.createElement("span");
  hint.role = "status";
  hint.textContent = text("ClipChooseSecond");
  controls.append(search, hint);
  const empty = document.createElement("li");
  empty.className = "desk-widget-empty";
  const rows = new Map<Clip, HTMLElement>();

  function filter(): void {
    const query = search.value.trim();
    const pattern = query ? new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "iu") : null;
    let found = false;
    for (const [clip, row] of rows) {
      row.hidden = !!pattern && !pattern.test(clip.kind) && !pattern.test(row.textContent ?? "") && (!!clip.expiresAt || !pattern.test(clip.text));
      if (!row.hidden) found = true;
    }
    empty.hidden = found;
    empty.textContent = text(entries.length ? "ClipNoMatches" : "ClipboardEmpty");
  }
  search.addEventListener("input", filter);

  function mount(list: HTMLElement): void {
    if (entries.length === 0) search.value = "";
    controls.hidden = entries.length === 0;
    hint.hidden = !selected;
    if (controls.parentElement !== list) list.append(controls);
    for (const pinned of [true, false]) {
      for (const clip of entries) {
        if (clip.pinned !== pinned) continue;
        let row = rows.get(clip);
        if (!row) {
          row = makeRow(clip);
          rows.set(clip, row);
        }
        list.append(row);
      }
    }
    list.append(empty);
    filter();
  }

  function refresh(): void {
    const widget = host.querySelector<HTMLElement>('[data-widget="clipboard"]');
    const peek = widget?.querySelector<HTMLElement>(".desk-widget-peek");
    if (peek) peek.textContent = String(entries.length);
    const list = widget?.querySelector<HTMLElement>(".desk-widget-body");
    if (list) mount(list);
  }

  function invalidate(clip: Clip): void {
    rows.get(clip)?.remove();
    rows.delete(clip);
  }

  function forget(clip: Clip): void {
    invalidate(clip);
    entries.splice(entries.indexOf(clip), 1);
    if (selected === clip) selected = null;
    // A dismissed target menu can still hold a callback for this entry.
    clip.text = "";
  }

  function scheduleExpiry(): void {
    window.clearTimeout(timer);
    let next = Infinity;
    for (const clip of entries) if (clip.expiresAt) next = Math.min(next, clip.expiresAt);
    if (next !== Infinity) timer = window.setTimeout(expire, Math.max(0, next - Date.now()));
  }

  function expire(): void {
    const now = Date.now();
    const count = entries.length;
    for (let i = count - 1; i >= 0; i--) {
      const clip = entries[i];
      if (clip.expiresAt && clip.expiresAt <= now) forget(clip);
    }
    scheduleExpiry();
    if (entries.length !== count) refresh();
  }
  document.addEventListener("visibilitychange", expire);
  window.addEventListener("pageshow", expire);

  function add(value: string, slug: string): void {
    if (clipboardTextRejected(value)) return;
    const existing = entries.find((clip) => clip.text === value);
    if (existing) {
      if (existing.slug === slug && entries[0] === existing) return;
      entries.splice(entries.indexOf(existing), 1);
      existing.slug = slug;
      invalidate(existing);
    } else if (entries.length === DESK_CLIP_LIMIT) {
      const oldest = entries.findLast((clip) => !clip.pinned);
      if (!oldest) return;
      forget(oldest);
    }
    const clip: Clip = existing ?? { text: value, slug, kind: clipKind(value), pinned: false, expiresAt: 0 };
    if (!clip.expiresAt && (clip.kind === "JWT" || isSensitiveClip(value, slug))) clip.expiresAt = Date.now() + SENSITIVE_LIFETIME;
    entries.unshift(clip);
    scheduleExpiry();
    refresh();
  }

  return {
    get length() { return entries.length; },
    get selected() { return selected; },
    add,
    mount,
    pin(clip: Clip) {
      clip.pinned = !clip.pinned;
      invalidate(clip);
      refresh();
    },
    select(clip: Clip | null) {
      if (selected) invalidate(selected);
      selected = clip;
      if (clip) invalidate(clip);
      refresh();
    },
    remove(clip: Clip) {
      forget(clip);
      scheduleExpiry();
      refresh();
    },
    clear() {
      while (entries.length) forget(entries[entries.length - 1]);
      window.clearTimeout(timer);
      search.value = "";
      refresh();
    },
  };
}
