/** Bounded scroll geometry: large datasets must not exceed browser CSS height limits. */
export interface ExplorerWindow {
  start: number;
  count: number;
  anchor: number;
  offset: number;
  trackHeight: number;
}

export const EXPLORER_ROW_HEIGHT = 40;
export const EXPLORER_MAX_TRACK_HEIGHT = 8_000_000;

/**
 * Virtual-table scroll is compressed once the rows pass the CSS track cap.
 * Exactly 200_000 rows, 8_000_000 px, stay linear. One more row compresses the mapping.
 * Zero and a negative count stay linear. The track-height clamp is a separate check.
 */
export function explorerTrackCompressed(rowCount: number): boolean {
  return rowCount * EXPLORER_ROW_HEIGHT > EXPLORER_MAX_TRACK_HEIGHT;
}

/**
 * CSS track height for a virtual table.
 * Exactly 8_000_000 px stays. One more row stays clamped at that cap.
 * A shorter table keeps its own height, including a fraction. Zero stays zero. A negative count stays negative.
 * Compressed scrolling is a separate check.
 */
export function explorerTrackHeight(rowCount: number): number {
  return Math.min(rowCount * EXPLORER_ROW_HEIGHT, EXPLORER_MAX_TRACK_HEIGHT);
}

const OVERSCAN = 5;

export function explorerWindow(
  rowCount: number,
  viewportHeight: number,
  scrollTop: number,
  anchorOverride?: number,
): ExplorerWindow {
  const height = Math.max(EXPLORER_ROW_HEIGHT, viewportHeight);
  const visible = Math.ceil(height / EXPLORER_ROW_HEIGHT);
  const count = Math.min(rowCount, visible + OVERSCAN * 2);
  const trackHeight = explorerTrackHeight(rowCount);
  const maxScroll = Math.max(0, trackHeight - height);
  const top = Math.max(0, Math.min(scrollTop, maxScroll));
  const maxAnchor = Math.max(0, rowCount - visible);
  const compressed = explorerTrackCompressed(rowCount);
  const projected = compressed
    ? (maxScroll > 0 ? Math.floor(top / maxScroll * maxAnchor) : 0)
    : Math.floor(top / EXPLORER_ROW_HEIGHT);
  const anchor = Math.max(0, Math.min(anchorOverride ?? projected, maxAnchor));
  const start = Math.max(0, Math.min(anchor - OVERSCAN, rowCount - count));
  const offset = compressed
    ? Math.max(0, Math.min(top - (anchor - start) * EXPLORER_ROW_HEIGHT, trackHeight - count * EXPLORER_ROW_HEIGHT))
    : start * EXPLORER_ROW_HEIGHT;
  return { start, count, anchor, offset, trackHeight };
}

export function explorerScrollTop(rowCount: number, viewportHeight: number, row: number): number {
  const height = Math.max(EXPLORER_ROW_HEIGHT, viewportHeight);
  const visible = Math.ceil(height / EXPLORER_ROW_HEIGHT);
  const trackHeight = explorerTrackHeight(rowCount);
  const maxScroll = Math.max(0, trackHeight - height);
  const maxAnchor = Math.max(0, rowCount - visible);
  const anchor = Math.max(0, Math.min(row, maxAnchor));
  return explorerTrackCompressed(rowCount)
    ? (maxAnchor > 0 ? anchor / maxAnchor * maxScroll : 0)
    : Math.min(anchor * EXPLORER_ROW_HEIGHT, maxScroll);
}
