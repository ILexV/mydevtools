/**
 * Recent tool visits kept on the home page.
 * Exactly 10 stay. One more is dropped. The list is not read here.
 */
export const RECENT_CAP = 10;

/** True when the recent list has grown past the kept visits. Exactly 10 stay. One more is dropped. */
export function recentToolsOverflow(count: number): boolean {
  return count > RECENT_CAP;
}
