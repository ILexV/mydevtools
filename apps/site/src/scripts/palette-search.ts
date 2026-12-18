import type { TransferDelivery } from "../desktop/frame-bridge.ts";
import { formatBytes, formatString } from "../lib/format.ts";
import { isLikelyText } from "../tools/base64.ts";
import { isStaticCssColor } from "../tools/css-color.ts";
import { algFromHeader, base64UrlDecodeBytes, normalizeToken } from "../tools/jwt.ts";
import { canonicalUuid } from "../tools/uuid.ts";
import { PALETTE_INPUT } from "./transfer-window.ts";

export const actions = {
  JSON: ["json-beautifier", "json-to-typescript", "data-format-converter", "jsonpath-query"],
  JWT: ["jwt-decoder"],
  Base64: ["base64-encoder"],
  URL: ["url-encoder", "qr-code-generator"],
  Unix: ["date-converter"],
  XML: ["xml-beautifier"],
  CSS: ["color-converter"],
  UUID: ["uuid-generator"],
} as const;

type Strings = Record<string, string>;
type Kind = keyof typeof actions;
export const MAX_PASTE = 1_000_000;

/** Prefer an exact task over incidental mentions of it in other tool descriptions. */
export function paletteMatcher(strings: Strings, query: string) {
  const needle = query.trim().toLowerCase().replace(/\s+/g, " ");
  const terms = needle.split(" ");
  const exact = needle && Object.keys(strings).find((key) =>
    key.startsWith("Find_") && strings[key].toLowerCase().split("|").includes(needle),
  );
  return (slug: string, text: string): boolean => {
    if (exact) return exact === `Find_${slug}`;
    const index = `${text} ${slug} ${strings[`Find_${slug}`] ?? ""}`.toLowerCase();
    return terms.every((term) => index.includes(term));
  };
}

function isBase64(text: string): boolean {
  const compact = text.replace(/[\r\n]/g, "");
  if (compact.length < 4 || !/^[\w+/\-]+={0,2}$/.test(compact)) return false;
  if (/[+/]/.test(compact) && /[-_]/.test(compact)) return false;
  const padded = compact.endsWith("=");
  if (padded && compact.length % 4 !== 0) return false;
  const raw = compact.replace(/={1,2}$/, "");
  if (raw.length % 4 === 1) return false;
  // Reject nonzero pad bits (and avoid decoding a large binary paste just for recognition).
  const tail = raw.length % 4;
  if (tail === 2 && !/[AQgw]$/.test(raw)) return false;
  if (tail === 3 && !/[AEIMQUYcgkosw048]$/.test(raw)) return false;
  if (padded || /[+/]/.test(raw) || raw.length >= 32) return true;
  // Short unpadded strings overlap ordinary search words. Require plausible decoded text.
  const bytes = base64UrlDecodeBytes(raw);
  return !!bytes && isLikelyText(bytes);
}

/** Explicit paste only. Keep the original JSON lexemes, including integers beyond Number precision. */
export function detectPaste(raw: string): { kind: Kind; payload: string } | null {
  if (raw.length > MAX_PASTE) return null;
  const text = raw.trim();
  if (!text) return null;
  if (/^[+-]?(?:\d{9,10}|\d{12,13})(?:\.\d+)?$/.test(text)) return { kind: "Unix", payload: text };
  if (text.length >= 32 && text.length <= 45 && canonicalUuid(text)) return { kind: "UUID", payload: text };
  if (/^[{["\d-]|^(?:true|false|null)$/.test(text)) {
    try {
      JSON.parse(text);
      return { kind: "JSON", payload: raw };
    } catch { /* May be a UUID or another supported format. */ }
  }
  if (text.startsWith("<")) {
    if (!text.endsWith(">") || /<!ENTITY\s/i.test(text)) return null;
    const doc = new DOMParser().parseFromString(text, "application/xml");
    return doc.querySelector("parsererror") ? null : { kind: "XML", payload: text };
  }
  if (/^(?:(?:https?|ftp|wss?|file):\/\/|mailto:|tel:)\S+$/i.test(text) && URL.canParse(text)) {
    return { kind: "URL", payload: text };
  }
  if (text.includes(".")) {
    const token = normalizeToken(text);
    const match = /^([\w-]+)\.[\w-]+\.[\w-]*$/.exec(token);
    const header = match && base64UrlDecodeBytes(match[1]);
    if (header && algFromHeader(new TextDecoder().decode(header))) return { kind: "JWT", payload: token };
  }
  if (isStaticCssColor(text)) return { kind: "CSS", payload: text };
  return isBase64(text) ? { kind: "Base64", payload: text } : null;
}

/** Keep recognized text out of the searchable field, form history and rendered results. */
export function bindPalettePaste(
  input: HTMLInputElement,
  strings: Strings,
  render: () => void,
  extra?: (raw: string) => { kind: string; slugs: readonly string[]; payload: string } | null,
) {
  let pending: { title: string; slugs: readonly string[]; payload: string } | null = null;
  const clear = () => { pending = null; };
  input.addEventListener("input", clear);
  window.addEventListener("pagehide", clear);
  input.addEventListener("paste", (event) => {
    const text = event.clipboardData?.getData("text/plain");
    if (!text) return;
    const data = text.length > MAX_PASTE ? null : extra?.(text) ?? detectPaste(text);
    if (!data && text.length <= MAX_PASTE) return;
    event.preventDefault();
    input.value = data?.kind ?? "";
    input.select();
    pending = data ? {
      title: formatString(strings.Detected, data.kind, formatBytes(new Blob([text]).size)),
      slugs: "slugs" in data ? data.slugs : actions[data.kind],
      payload: data.payload,
    } : { title: strings.TooLarge, slugs: [], payload: "" };
    render();
  });
  return {
    clear,
    get current() { return pending; },
    delivery(targetSlug: string): TransferDelivery | null {
      if (!pending?.slugs.includes(targetSlug)) return null;
      return { type: "mdt:transfer-deliver", requestId: crypto.randomUUID(), mediaType: PALETTE_INPUT, targetSlug, payload: pending.payload };
    },
  };
}
