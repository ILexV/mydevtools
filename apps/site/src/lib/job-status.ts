/**
 * Status line for a long browser job: a localized state word (reading,
 * merging, compressing), the amount done, throughput, and elapsed time.
 * Byte jobs and count jobs (rows, files) share `Common_JobProgress`
 * (`{0} · {1} / {2} · {3}/s · {4}`). An opaque WASM call that cannot report
 * an inner percent still uses this line for the bytes already known and the
 * wall clock; the progress bar stays indeterminate.
 */
import { formatBytes, formatMs, formatString, progressPercent } from "./format.ts";

export interface ByteJobSnapshot {
  percent: number;
  /** Bytes per second over the elapsed wall clock. Zero until some time has passed. */
  bytesPerSecond: number;
  processed: number;
  total: number;
  elapsedMs: number;
}

function nonNegative(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/** Bytes, percent, and throughput for one progress sample. */
export function byteJobSnapshot(processed: number, total: number, elapsedMs: number): ByteJobSnapshot {
  const safeProcessed = nonNegative(processed);
  const safeTotal = nonNegative(total);
  const safeElapsed = nonNegative(elapsedMs);
  return {
    percent: progressPercent(safeProcessed, safeTotal),
    bytesPerSecond: safeElapsed > 0 ? (safeProcessed * 1000) / safeElapsed : 0,
    processed: safeProcessed,
    total: safeTotal,
    elapsedMs: safeElapsed,
  };
}

/**
 * Fill `Common_JobProgress`: state, done, total, rate, elapsed.
 * `rate` is already formatted (`2.0 MB` or `1,200`); the template adds `/s`.
 */
export function formatMeasuredJob(
  template: string,
  state: string,
  done: string,
  total: string,
  rate: string,
  elapsed: string,
): string {
  return formatString(template, state, done, total, rate, elapsed);
}

/** Byte progress line. Units follow `formatBytes` (binary steps). */
export function formatByteJob(
  template: string,
  state: string,
  processed: number,
  total: number,
  elapsedMs: number,
): { percent: number; text: string } {
  const snap = byteJobSnapshot(processed, total, elapsedMs);
  return {
    percent: snap.percent,
    text: formatMeasuredJob(
      template,
      state,
      formatBytes(snap.processed),
      formatBytes(snap.total),
      formatBytes(snap.bytesPerSecond),
      formatMs(snap.elapsedMs),
    ),
  };
}

/**
 * Count progress line (rows, groups, scanned items). `formatCount` is the
 * tool's locale number format; the rate is counts per second.
 */
export function formatCountJob(
  template: string,
  state: string,
  processed: number,
  total: number,
  elapsedMs: number,
  formatCount: (value: number) => string = (value) => String(Math.round(value)),
): { percent: number; text: string } {
  const done = nonNegative(processed);
  const all = nonNegative(total);
  const elapsed = nonNegative(elapsedMs);
  const rate = elapsed > 0 ? (done * 1000) / elapsed : 0;
  return {
    percent: progressPercent(done, all),
    text: formatMeasuredJob(template, state, formatCount(done), formatCount(all), formatCount(rate), formatMs(elapsed)),
  };
}

/**
 * Tick an opaque job (one image, a WASM call with no inner byte events).
 * Throughput is input size over wall-clock time. Call the returned function
 * to stop the timer and drop the interval.
 */
export function startWallClockJob(
  template: string,
  state: string,
  totalBytes: number,
  onText: (text: string) => void,
  intervalMs = 250,
): () => void {
  const started = performance.now();
  const paint = () => onText(formatByteJob(template, state, totalBytes, totalBytes, performance.now() - started).text);
  paint();
  const timer = setInterval(paint, intervalMs);
  return () => clearInterval(timer);
}
