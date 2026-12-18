import type { TransferDelivery } from "../desktop/frame-bridge.ts";

/** Only a one-time routing ID goes in the URL. Drop undelivered data on timeout or navigation. */
export function openTransferWindow(href: string, delivery: TransferDelivery): boolean {
  const url = new URL(href, location.href);
  url.searchParams.set("transfer", delivery.requestId);
  const target = window.open(url.href, "_blank");
  if (!target) return false;

  function release(): void {
    window.clearTimeout(timeout);
    window.removeEventListener("message", ready);
    window.removeEventListener("pagehide", release);
  }
  function ready(event: MessageEvent): void {
    if (event.origin !== location.origin || event.source !== target || event.data?.type !== "mdt:transfer-ready") return;
    if (event.data.requestId !== delivery.requestId || event.data.slug !== delivery.targetSlug) return;
    release();
    target?.postMessage(delivery, location.origin);
  }
  const timeout = window.setTimeout(release, 60_000);
  window.addEventListener("message", ready);
  window.addEventListener("pagehide", release);
  return true;
}

/** The palette chooses the receiving action; it is not a live link or an output media type. */
export const PALETTE_INPUT = "application/x-mdt-palette";
