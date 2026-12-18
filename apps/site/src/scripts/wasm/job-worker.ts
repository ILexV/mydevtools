/**
 * Correlated job runner for reusable Web Workers. Successful workers stay
 * alive for consumers that keep worker-side sessions; cancellation or an
 * infrastructure failure terminates that exact instance and settles every
 * job posted to it.
 */
import { toWasmError, WasmError, type WasmErrorCode } from "./worker-protocol.ts";

export interface JobProgress {
  processed: number;
  total: number;
  elapsedMs: number;
}

interface JobProgressResponse extends JobProgress {
  id: number;
  type: "progress";
}

/**
 * Posted after the worker's WASM module is compiled and before file bytes move.
 * Does not settle the job. Pages use it to end "Preparing…" and start the file line.
 */
interface JobModuleReadyResponse {
  id: number;
  type: "module-ready";
}

/** Worker reply shape: module-ready, progress, a success payload, or a typed error. */
export type JobResponse<T> =
  | ({ id: number; ok: true } & T)
  | { id: number; ok: false; message: string; code?: WasmErrorCode }
  | JobProgressResponse
  | JobModuleReadyResponse;

export interface JobWorker<Req, Res> {
  /** Post `req` (an `id` is added) and resolve with the success reply. */
  run(
    req: Req,
    transfer?: Transferable[],
    signal?: AbortSignal,
    onProgress?: (info: JobProgress) => void,
    onModuleReady?: () => void,
  ): Promise<Res>;
  /** True when the live worker already compiled its module. A new worker after cancel is false. */
  moduleReady(): boolean;
  /** Terminate the current worker and reject all of its outstanding jobs. */
  terminate(): void;
}

interface PendingJob<Res> {
  resolve(value: Res): void;
  reject(reason: unknown): void;
  signal?: AbortSignal;
  onAbort(): void;
  onProgress?: (info: JobProgress) => void;
  onModuleReady?: () => void;
}

interface WorkerState<Res> {
  worker: Worker;
  pending: Map<number, PendingJob<Res>>;
  closed: boolean;
  /** This instance already posted module-ready. The next job can reveal file work immediately. */
  moduleReady: boolean;
  onMessage: (event: MessageEvent<JobResponse<Res>>) => void;
  onError: (event: ErrorEvent) => void;
  onMessageError: () => void;
}

function isModuleReadyResponse<T>(message: JobResponse<T>): message is JobModuleReadyResponse {
  return "type" in message && message.type === "module-ready";
}

function isProgressResponse<T>(message: JobResponse<T>): message is JobProgressResponse {
  return (
    "type" in message &&
    message.type === "progress" &&
    "processed" in message &&
    typeof message.processed === "number" &&
    "total" in message &&
    typeof message.total === "number" &&
    "elapsedMs" in message &&
    typeof message.elapsedMs === "number"
  );
}

export function createJobWorker<Req extends object, Res extends object>(
  spawn: () => Worker,
  { idleMs }: { idleMs?: number } = {},
): JobWorker<Req, Res> {
  let active: WorkerState<Res> | null = null;
  let nextId = 1;
  // Opt in only for stateless jobs. Explorers keep the open document in their worker.
  let idleTimer: ReturnType<typeof setTimeout> | undefined;

  function cleanupJob(state: WorkerState<Res>, id: number, pending: PendingJob<Res>): void {
    state.pending.delete(id);
    pending.signal?.removeEventListener("abort", pending.onAbort);
    if (idleMs && !state.pending.size) idleTimer = setTimeout(terminate, idleMs);
  }

  function detach(state: WorkerState<Res>): void {
    state.worker.removeEventListener("message", state.onMessage);
    state.worker.removeEventListener("error", state.onError);
    state.worker.removeEventListener("messageerror", state.onMessageError);
  }

  function discard(state: WorkerState<Res>, error: WasmError): void {
    if (state.closed) return;
    state.closed = true;
    if (active === state) {
      active = null;
      clearTimeout(idleTimer);
    }
    detach(state);
    try {
      state.worker.terminate();
    } catch {
      // Promise settlement and listener cleanup still must complete.
    }
    const jobs = [...state.pending.values()];
    state.pending.clear();
    for (const pending of jobs) {
      pending.signal?.removeEventListener("abort", pending.onAbort);
      pending.reject(error);
    }
  }

  function spawnState(): WorkerState<Res> {
    let instance: Worker;
    try {
      instance = spawn();
    } catch (error) {
      throw toWasmError(error, "worker-failed", "Worker could not be started");
    }

    function onMessage(event: MessageEvent<JobResponse<Res>>): void {
      const message = event.data;
      if (!message || typeof message.id !== "number") return;
      const pending = state.pending.get(message.id);
      if (!pending) return;

      if (isModuleReadyResponse(message)) {
        state.moduleReady = true;
        pending.onModuleReady?.();
        return;
      }
      if (isProgressResponse(message)) {
        pending.onProgress?.({
          processed: message.processed,
          total: message.total,
          elapsedMs: message.elapsedMs,
        });
        return;
      }
      if ("ok" in message && message.ok) {
        cleanupJob(state, message.id, pending);
        pending.resolve(message as unknown as Res);
        return;
      }
      if ("ok" in message && !message.ok) {
        const error = toWasmError(message.message, message.code ?? "unknown", message.message);
        if (
          error.code === "worker-failed" ||
          error.code === "init-failed" ||
          error.code === "memory-exhausted" ||
          error.code === "storage-quota" ||
          error.code === "resource-exhausted"
        ) {
          discard(state, error);
        } else {
          cleanupJob(state, message.id, pending);
          pending.reject(error);
        }
        return;
      }
      discard(state, new WasmError("worker-failed", "Worker returned an invalid response"));
    }
    function onError(event: ErrorEvent): void {
      discard(state, toWasmError(event.message, "worker-failed", "Worker failed"));
    }
    function onMessageError(): void {
      discard(state, new WasmError("worker-failed", "Worker response could not be decoded"));
    }

    const state: WorkerState<Res> = {
      worker: instance,
      pending: new Map(),
      closed: false,
      moduleReady: false,
      onMessage,
      onError,
      onMessageError,
    };

    try {
      instance.addEventListener("message", state.onMessage);
      instance.addEventListener("error", state.onError);
      instance.addEventListener("messageerror", state.onMessageError);
    } catch (error) {
      detach(state);
      instance.terminate();
      throw toWasmError(error, "worker-failed", "Worker could not be started");
    }
    return state;
  }

  function run(
    req: Req,
    transfer: Transferable[] = [],
    signal?: AbortSignal,
    onProgress?: (info: JobProgress) => void,
    onModuleReady?: () => void,
  ): Promise<Res> {
    if (signal?.aborted) return Promise.reject(new WasmError("aborted", "Aborted"));

    let state = active;
    if (!state) {
      try {
        state = spawnState();
        active = state;
      } catch (error) {
        return Promise.reject(toWasmError(error, "worker-failed", "Worker could not be started"));
      }
    }
    clearTimeout(idleTimer);
    const current = state;
    const id = nextId++;
    const { promise, resolve, reject } = Promise.withResolvers<Res>();
    const onAbort = () => discard(current, new WasmError("aborted", "Aborted"));
    const pending: PendingJob<Res> = { resolve, reject, signal, onAbort, onProgress, onModuleReady };
    current.pending.set(id, pending);
    signal?.addEventListener("abort", onAbort, { once: true });

    // Cover an abort racing with listener installation without posting work to
    // an instance that has already been discarded.
    if (signal?.aborted) {
      onAbort();
      return promise;
    }

    // A worker that already compiled its module can reveal the file line in this turn,
    // before the worker posts module-ready again.
    if (current.moduleReady) onModuleReady?.();

    try {
      current.worker.postMessage({ ...req, id }, transfer);
    } catch (error) {
      discard(current, toWasmError(error, "worker-failed", "Worker request could not be sent"));
    }
    return promise;
  }

  function moduleReady(): boolean {
    return active !== null && !active.closed && active.moduleReady;
  }

  function terminate(): void {
    if (active) discard(active, new WasmError("aborted", "Aborted"));
  }

  return { run, moduleReady, terminate };
}

/** Copy bytes into a standalone ArrayBuffer that can be transferred safely. */
export function transferableCopy(bytes: Uint8Array): ArrayBuffer {
  return bytes.slice().buffer as ArrayBuffer;
}
