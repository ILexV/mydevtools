/**
 * Undo snapshots for the desk shortcut layout.
 * Exactly 20 stay. One more drops the oldest snapshot.
 * The check runs once after a snapshot is pushed.
 */
export const DESK_UNDO_LIMIT = 20;

/** True when the undo list is past 20 snapshots. Exactly 20 stay. One more is too many. */
export function deskUndoOverflow(count: number): boolean {
  return count > DESK_UNDO_LIMIT;
}
