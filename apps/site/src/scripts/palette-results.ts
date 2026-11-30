/**
 * Search hits shown in the command palette.
 * Exactly 12 are kept. One more is left off the list.
 * An empty query shows favorites, recent tools, and the popular set without this cap.
 */
export const PALETTE_MAX_RESULTS = 12;

/** How many search hits the palette lists. Exactly 12 are kept. One more is cut back to 12. */
export function paletteVisibleCount(count: number): number {
  return Math.min(count, PALETTE_MAX_RESULTS);
}
