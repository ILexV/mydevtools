/**
 * Draw ```mermaid fences with vendored Mermaid 11.12.2 (`public/lib/mermaid.min.js`).
 * The script loads only after a `language-mermaid` block exists, so the service
 * worker does not precache it. The Markdown sanitizer drops svg; callers insert
 * the scrubbed diagram after sanitizing. Markdown preview follows the site
 * theme. Markdown to PDF uses the light theme because the sheet is white paper.
 */
import { mermaidSvgHasActiveContent, scrubMermaidSvg } from "@/tools/mermaid-svg";

export interface MermaidApi {
  initialize(config: Record<string, unknown>): void;
  render(id: string, text: string): Promise<{ svg: string }>;
}

declare global {
  interface Window {
    mermaid?: MermaidApi;
  }
}

export type MermaidTheme = "dark" | "default";

export interface MermaidDrawResult {
  /** The vendored script did not load. Every fence is in `failed`. */
  loadFailed: boolean;
  /** Hosts (the `<pre>`, or the `<code>` when it has no pre) left as source. */
  failed: Element[];
}

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

/** Fence text without a line-number gutter. `textContent` would include those digits. */
function fenceSource(code: HTMLElement): string {
  if (!code.querySelector(".md-ln")) return code.textContent ?? "";
  const clone = code.cloneNode(true) as HTMLElement;
  for (const gutter of clone.querySelectorAll(".md-ln")) gutter.remove();
  return clone.textContent ?? "";
}
let mermaidLoading: Promise<void> | null = null;

/** Load Mermaid once. A failed tag is removed so the next call can retry. */
export function ensureMermaid(): Promise<void> {
  if (window.mermaid) return Promise.resolve();
  if (!mermaidLoading) {
    mermaidLoading = new Promise<void>((resolve, reject) => {
      const src = `${BASE}/lib/mermaid.min.js`;
      const existing = document.querySelector<HTMLScriptElement>(`script[src="${src}"]`);
      const finish = () => {
        if (window.mermaid) resolve();
        else reject(new Error(`Failed to load ${src}`));
      };
      if (existing) {
        if (existing.dataset.loaded === "true") {
          finish();
          return;
        }
        existing.addEventListener("load", finish, { once: true });
        existing.addEventListener("error", () => reject(new Error(`Failed to load ${src}`)), { once: true });
        return;
      }
      const script = document.createElement("script");
      script.src = src;
      script.async = false;
      script.addEventListener("load", () => {
        script.dataset.loaded = "true";
        finish();
      }, { once: true });
      script.addEventListener("error", () => {
        script.remove();
        reject(new Error(`Failed to load ${src}`));
      }, { once: true });
      document.body.appendChild(script);
    }).catch((err: unknown) => {
      mermaidLoading = null;
      throw err;
    });
  }
  return mermaidLoading;
}

/**
 * Replace each `code.language-mermaid` with a sanitized SVG. A fence that
 * cannot be drawn stays in place so the source is still visible. `renderId`
 * must be unique per pass: Mermaid keeps the id in the document.
 * `stillCurrent` stops a stale pass from writing over a newer preview.
 */
export async function drawMermaidFences(
  root: ParentNode,
  theme: MermaidTheme,
  renderId: string,
  stillCurrent: () => boolean = () => true,
): Promise<MermaidDrawResult> {
  const codes = [...root.querySelectorAll<HTMLElement>("code.language-mermaid")];
  if (codes.length === 0 || !stillCurrent()) return { loadFailed: false, failed: [] };
  const hosts = codes.map((code) => code.closest("pre") ?? code);
  let api: MermaidApi;
  try {
    await ensureMermaid();
    if (!window.mermaid) throw new Error("mermaid");
    api = window.mermaid;
  } catch {
    return { loadFailed: true, failed: hosts.filter((host) => host.isConnected) };
  }
  if (!stillCurrent()) return { loadFailed: false, failed: [] };
  api.initialize({
    startOnLoad: false,
    securityLevel: "strict",
    suppressErrorRendering: true,
    theme,
  });
  const failed: Element[] = [];
  for (let index = 0; index < codes.length; index++) {
    if (!stillCurrent()) return { loadFailed: false, failed };
    const code = codes[index];
    const host = hosts[index];
    if (!code || !host || !host.isConnected) continue;
    // Line numbers sit in `.md-ln` inside the fence. They are not Mermaid source.
    const source = fenceSource(code);
    try {
      const rendered = await api.render(`${renderId}-${index}`, source);
      if (!stillCurrent() || !host.isConnected) return { loadFailed: false, failed };
      const clean = scrubMermaidSvg(rendered.svg);
      if (mermaidSvgHasActiveContent(clean)) throw new Error("svg");
      const parsed = new DOMParser().parseFromString(clean, "image/svg+xml");
      const svg = parsed.documentElement;
      if (svg.tagName.toLowerCase() !== "svg" || svg.querySelector("parsererror")) throw new Error("svg");
      const doc = host.ownerDocument;
      const wrap = doc.createElement("div");
      wrap.className = "md-mermaid";
      wrap.append(doc.importNode(svg, true));
      host.replaceWith(wrap);
    } catch {
      if (!stillCurrent()) return { loadFailed: false, failed };
      if (host.isConnected) failed.push(host);
    }
  }
  return { loadFailed: false, failed };
}
