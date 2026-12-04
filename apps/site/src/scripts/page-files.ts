/**
 * Files the open tool page is already working on, for "Open this file on desktop".
 * Memory only: nothing is written to localStorage, and typed text is not kept here.
 * Holders are drop zones and editor hosts. Order is document order, so a two-sided
 * diff stays side A then side B even if the second side was filled first.
 */

const zones = new Map<HTMLElement, File[]>();
const listeners = new Set<() => void>();
let revision = 0;

/** Generation counter. A tool that publishes during a drop bumps this so the dropzone fallback does not replace that list. */
export function pageFileRevision(): number {
  return revision;
}

function notify(): void {
  revision += 1;
  for (const listener of listeners) listener();
}

/**
 * Replace the files remembered for one drop zone or editor host.
 * Always notifies, even when the list is unchanged or empty, so a drop that
 * the tool rejected is not kept by the dropzone fallback.
 */
export function rememberZoneFiles(zone: HTMLElement, files: readonly File[]): void {
  if (files.length === 0) zones.delete(zone);
  else zones.set(zone, files.slice());
  notify();
}

/** Drop one holder. A holder that was never published does not notify. */
export function forgetZoneFiles(zone: HTMLElement): void {
  if (!zones.delete(zone)) return;
  notify();
}

/**
 * Files in document order. A disconnected holder is dropped so a removed
 * zone cannot keep offering a file after the tool cleared its markup.
 */
export function pageWorkFiles(): File[] {
  const holders = [...zones.keys()];
  const connected = holders.filter((zone) => zone.isConnected);
  for (const zone of holders) if (!zone.isConnected) zones.delete(zone);
  connected.sort((a, b) => {
    if (a === b) return 0;
    const position = a.compareDocumentPosition(b);
    if (position & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
    if (position & Node.DOCUMENT_POSITION_PRECEDING) return 1;
    return 0;
  });
  return connected.flatMap((zone) => zones.get(zone) ?? []);
}

/** Fires when a holder publishes or forgets its files. */
export function onPageWorkFiles(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
