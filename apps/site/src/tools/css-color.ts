import { parseColor, parseHex, type RGB } from "./color.ts";

/** Additional static CSS syntax, without page-dependent custom properties or external resources. */
export function isStaticCssColor(text: string): boolean {
  if (text.length > 256) return false;
  if (/^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(text)) return true;
  if (/^(?:rgba?|hsla?)\(/i.test(text)) return !!parseColor(text);
  return /^(?:[a-z]+|(?:hwb|lab|lch|oklab|oklch|color)\([\w.,%+\s/-]+\))$/i.test(text)
    && !/^(?:currentcolor|inherit|initial|revert|unset)$/i.test(text)
    && typeof CSS !== "undefined" && CSS.supports("color", text);
}

/** Keep the user's original notation in the field. Only the converter needs sRGB values. */
export function parseInputColor(input: string): { rgb: RGB; alpha: number } | null {
  const direct = parseColor(input);
  if (direct) return direct;
  const text = input.trim();
  if (!isStaticCssColor(text)) return null;
  if (text.startsWith("#")) {
    const size = text.length === 5 ? 1 : 2;
    const rgb = parseHex(text.slice(0, -size))!;
    return { rgb, alpha: parseInt(text.slice(-size), 16) / (size === 1 ? 15 : 255) };
  }
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = text;
  const normalized = parseColor(ctx.fillStyle);
  if (normalized) return normalized;
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
  return { rgb: { r, g, b }, alpha: a / 255 };
}
