import type { WindowMetadata } from "./types.ts";
import { isWorkspaceName } from "./workspaces.ts";

/** Keep the title bar and its controls reachable even in an imported layout. */
export const MIN_WINDOW_OPACITY = 30;

/** Store palette ids, not arbitrary CSS from an imported layout. */
export const TAB_COLORS: Readonly<Record<string, string>> = {
  blue: "var(--mdt-cat-networking)",
  violet: "var(--mdt-cat-encoding)",
  pink: "var(--mdt-cat-images)",
  red: "var(--mdt-cat-cryptography)",
  orange: "var(--mdt-cat-jwt)",
  green: "var(--mdt-cat-regex)",
};

export function windowMetadata(value: unknown): WindowMetadata {
  const meta: WindowMetadata = {};
  if (!value || typeof value !== "object") return meta;
  const { customTitle, tabColor, tabPinned, alwaysOnTop, opacity } = value as Record<string, unknown>;
  if (typeof customTitle === "string" && isWorkspaceName(customTitle)) meta.customTitle = customTitle;
  if (typeof tabColor === "string" && Object.hasOwn(TAB_COLORS, tabColor)) meta.tabColor = tabColor;
  if (tabPinned === true) meta.tabPinned = true;
  if (alwaysOnTop === true) meta.alwaysOnTop = true;
  if (typeof opacity === "number" && Number.isInteger(opacity) && opacity >= MIN_WINDOW_OPACITY && opacity <= 100) meta.opacity = opacity;
  return meta;
}
