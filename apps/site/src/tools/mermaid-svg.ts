/**
 * Strip active content from a Mermaid SVG before it is inserted into the preview.
 * The Markdown sanitizer drops `svg` entirely, so diagrams are a later DOM pass.
 * This predicate is string-only so unit tests can check it without a browser.
 */

const ACTIVE_TAG = /<\s*(script|foreignObject|iframe|object|embed)\b[\s\S]*?<\s*\/\s*\1\s*>/gi;
const ACTIVE_VOID = /<\s*(script|foreignObject|iframe|object|embed)\b[^>]*\/?\s*>/gi;
const ON_ATTR = /\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;
const JS_HREF = /\s(?:href|xlink:href)\s*=\s*(?:"\s*javascript:[^"]*"|'\s*javascript:[^']*')/gi;

/** Remove script, foreignObject, embeds, event handlers and javascript: links. */
export function scrubMermaidSvg(svg: string): string {
  return svg.replace(ACTIVE_TAG, "").replace(ACTIVE_VOID, "").replace(ON_ATTR, "").replace(JS_HREF, "");
}

/** True when a diagram SVG still has markup that must not be inserted. */
export function mermaidSvgHasActiveContent(svg: string): boolean {
  return /<\s*(script|foreignObject|iframe|object|embed)\b/i.test(svg)
    || /\son[a-z]+\s*=/i.test(svg)
    || /(?:href|xlink:href)\s*=\s*["']\s*javascript:/i.test(svg);
}
