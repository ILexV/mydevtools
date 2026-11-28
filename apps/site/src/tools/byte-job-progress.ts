/**
 * Paint the shared long-job line onto a tool Progress block: state, bytes
 * done, speed, and elapsed time. `indeterminate` is for a WASM call that
 * already holds the bytes and cannot report an inner percent — the label
 * keeps moving, the bar slides instead of sitting at 100%.
 */
import { formatByteJob } from "@/lib/job-status";

export function paintByteJob(
  bar: HTMLElement | null,
  fill: HTMLElement | null,
  label: HTMLElement | null,
  template: string,
  state: string,
  processed: number,
  total: number,
  elapsedMs: number,
  indeterminate: boolean,
): void {
  const view = formatByteJob(template, state, processed, total, elapsedMs);
  bar?.classList.toggle("is-indeterminate", indeterminate);
  if (indeterminate) {
    bar?.removeAttribute("aria-valuenow");
    // An inline width beats `.is-indeterminate > i { width: 35% }`, so the
    // sliding chunk would stay stuck at the last determinate percent.
    if (fill) fill.style.width = "";
  } else {
    bar?.setAttribute("aria-valuenow", String(Math.round(view.percent)));
    if (fill) fill.style.width = `${view.percent}%`;
  }
  if (label) label.textContent = view.text;
}
