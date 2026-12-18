/**
 * postMessage protocol between the desktop shell and tool iframes. The shell
 * accepts only messages whose slug matches the frame that sent them; result
 * transfers carry text of an allow-listed media type and never reach storage.
 */

export const TRANSFER_MEDIA_TYPES: ReadonlySet<string> = new Set([
  "text/plain",
  "text/html",
  "application/json",
  "application/xml",
  "application/yaml",
  "application/jwt",
  "application/cron",
]);

/** Local to a same-origin tool document. Never sent over postMessage or persisted. */
export interface FrameFileOffer {
  host: HTMLDetailsElement;
  name: string;
  type: string;
  getBlob: () => Blob;
  getHandle?: () => FileSystemFileHandle | null;
  /** A derived export (e.g. a ZIP) that is expensive to construct. */
  buildOnDemand?: boolean;
}

// Most tools put cancel inside Progress. Some expose it before the first
// progress event, or run a request without a measurable total.
export const ACTIVITY_CONTROLS = [
  ".ds-progress-block", "[data-hash-cancel]", "[data-json-explorer-cancel]",
  "[data-http-runner-stop]", "[data-http-cancel]", "[data-trace-stop]",
  "[data-nscan-stop]", "[data-pscan-stop]",
].join(", ");

export function frameActivity(controls: Iterable<HTMLElement>): {
  block: HTMLElement | null;
  bar: HTMLElement | null;
  cancel: HTMLButtonElement | null;
} | null {
  let block: HTMLElement | null = null;
  let cancel: HTMLButtonElement | null = null;
  for (const control of controls) {
    if (control.hidden) continue;
    if (control.matches("button")) cancel ??= control as HTMLButtonElement;
    else if (!block) block = control;
  }
  const bar = block?.querySelector<HTMLElement>("[role=progressbar]");
  const localCancel = block?.querySelector<HTMLButtonElement>(".ds-progress-head button:not([hidden])");
  cancel = localCancel ?? cancel;
  // A hidden bar with a visible cancel button means the worker is loading;
  // a hidden bar on its own is a completed job's final status.
  if ((!bar || bar.hidden) && !cancel) return null;
  return { block, bar: bar && !bar.hidden ? bar : null, cancel };
}

export type FrameMessage =
  | { type: "mdt:frame-interactive" }
  | { type: "mdt:transfer-ready" }
  | { type: "mdt:tool-activity"; active: false }
  | { type: "mdt:tool-activity"; active: true; value: number | null; label: string }
  | { type: "mdt:transfer-request"; requestId: string; targetSlug: string; mediaType: string; payload: string }
  /** A tool with a linkable result finished wiring; the shell (re)sends its watch state. */
  | { type: "mdt:link-source-ready" }
  /** A watched result changed; the shell forwards it to every linked window. */
  | { type: "mdt:link-update"; mediaType: string; payload: string }
  | { type: "mdt:link-state"; state: "error" | "large" | "empty" | "done"; detail: string }
  /** "Return to desk" from a window moved into its own browser window. */
  | { type: "mdt:popout-return" };

export interface TransferDelivery {
  type: "mdt:transfer-deliver";
  requestId: string;
  targetSlug: string;
  mediaType: string;
  payload: string;
  /** Live link update: the target replaces its input without taking focus. */
  live?: boolean;
}

/** Validates a message from the frame showing `sourceSlug`; anything else is null. */
export function parseFrameMessage(data: unknown, sourceSlug: string, isTool: (slug: string) => boolean): FrameMessage | null {
  if (!data || typeof data !== "object") return null;
  const message = data as Record<string, unknown>;
  switch (message.type) {
    case "mdt:frame-interactive":
      return { type: "mdt:frame-interactive" };
    case "mdt:transfer-ready":
      return message.slug === sourceSlug ? { type: "mdt:transfer-ready" } : null;
    case "mdt:tool-activity":
      if (message.slug !== sourceSlug) return null;
      if (message.active !== true) return { type: "mdt:tool-activity", active: false };
      return {
        type: "mdt:tool-activity",
        active: true,
        value: typeof message.value === "number" && Number.isFinite(message.value) ? message.value : null,
        label: typeof message.label === "string" ? message.label.slice(0, 160) : "",
      };
    case "mdt:transfer-request":
      if (
        message.sourceSlug !== sourceSlug ||
        typeof message.requestId !== "string" ||
        typeof message.targetSlug !== "string" ||
        !isTool(message.targetSlug) ||
        typeof message.payload !== "string" ||
        typeof message.mediaType !== "string" ||
        !TRANSFER_MEDIA_TYPES.has(message.mediaType)
      ) {
        return null;
      }
      return {
        type: "mdt:transfer-request",
        requestId: message.requestId,
        targetSlug: message.targetSlug,
        mediaType: message.mediaType,
        payload: message.payload,
      };
    case "mdt:link-source-ready":
      return message.slug === sourceSlug ? { type: "mdt:link-source-ready" } : null;
    case "mdt:link-state":
      if (message.slug !== sourceSlug || typeof message.detail !== "string" ||
        (message.state !== "error" && message.state !== "large" && message.state !== "empty" && message.state !== "done")) return null;
      return { type: "mdt:link-state", state: message.state, detail: message.detail.slice(0, 4096) };
    case "mdt:link-update":
      if (
        message.slug !== sourceSlug ||
        typeof message.payload !== "string" ||
        typeof message.mediaType !== "string" ||
        !TRANSFER_MEDIA_TYPES.has(message.mediaType)
      ) {
        return null;
      }
      return { type: "mdt:link-update", mediaType: message.mediaType, payload: message.payload };
    case "mdt:popout-return":
      return message.slug === sourceSlug ? { type: "mdt:popout-return" } : null;
    default:
      return null;
  }
}

/** Delivery of a live link update to the window that follows `sourceSlug`'s result. */
export function linkDelivery(linkId: string, targetSlug: string, update: Extract<FrameMessage, { type: "mdt:link-update" }>): TransferDelivery {
  return { type: "mdt:transfer-deliver", requestId: linkId, targetSlug, mediaType: update.mediaType, payload: update.payload, live: true };
}

export function transferDelivery(request: Extract<FrameMessage, { type: "mdt:transfer-request" }>): TransferDelivery {
  return {
    type: "mdt:transfer-deliver",
    requestId: request.requestId,
    targetSlug: request.targetSlug,
    mediaType: request.mediaType,
    payload: request.payload,
  };
}

/**
 * Where a saved file handle goes. An embedded desktop window posts the handle
 * to the shell. A full page parks it. Without a handle the bytes are copied
 * under the hand-off cap. The 64 MiB check applies only to that copy.
 */
export function resultHandoffKind(hasHandle: boolean, embedded: boolean): "post-handle" | "park-handle" | "copy-blob" {
  if (hasHandle && embedded) return "post-handle";
  if (hasHandle) return "park-handle";
  return "copy-blob";
}

export type OpenWithMessage =
  | { type: "files"; slug: string; files: File[] }
  | { type: "handles"; slug: string; handles: FileSystemFileHandle[] };

/**
 * "Open with" from a tool window. `files` is the blob fallback. `handles` is
 * a saved file-picker reference: the shell calls getFile() later and does not
 * copy the bytes through IndexedDB. An unknown tool or an empty list is dropped.
 */
export function parseOpenWithMessage(data: unknown, isTool: (slug: string) => boolean): OpenWithMessage | null {
  if (!data || typeof data !== "object") return null;
  const record = data as { type?: unknown; slug?: unknown; files?: unknown; handles?: unknown };
  if (typeof record.slug !== "string" || !isTool(record.slug)) return null;
  if (record.type === "mdt:open-with-files" && Array.isArray(record.files)) {
    const files = record.files.filter((file): file is File => file instanceof File);
    return files.length > 0 ? { type: "files", slug: record.slug, files } : null;
  }
  if (record.type === "mdt:open-with-handles" && Array.isArray(record.handles) && typeof FileSystemFileHandle !== "undefined") {
    const handles = record.handles.filter((handle): handle is FileSystemFileHandle => handle instanceof FileSystemFileHandle);
    return handles.length > 0 ? { type: "handles", slug: record.slug, handles } : null;
  }
  return null;
}
