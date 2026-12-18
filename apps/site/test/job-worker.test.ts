import { test } from "node:test";
import assert from "node:assert/strict";
import { createJobWorker } from "../src/scripts/wasm/job-worker.ts";
import { classifyWorkerError, localizeResourceLimit, WasmError } from "../src/scripts/wasm/worker-protocol.ts";
import { StreamSaveError } from "../src/scripts/stream-save.ts";

type WorkerEventType = "message" | "error" | "messageerror";
type WorkerListener = (event: { data?: unknown; message?: string }) => void;

class FakeWorker {
  readonly sent: unknown[] = [];
  readonly listeners: Record<WorkerEventType, Set<WorkerListener>> = {
    message: new Set(),
    error: new Set(),
    messageerror: new Set(),
  };
  terminated = false;
  postFailure: Error | null = null;

  addEventListener(type: WorkerEventType, listener: WorkerListener): void {
    this.listeners[type].add(listener);
  }

  removeEventListener(type: WorkerEventType, listener: WorkerListener): void {
    this.listeners[type].delete(listener);
  }

  postMessage(message: unknown): void {
    if (this.postFailure) throw this.postFailure;
    this.sent.push(message);
  }

  terminate(): void {
    this.terminated = true;
  }

  emitMessage(data: unknown): void {
    for (const listener of [...this.listeners.message]) listener({ data });
  }

  emitFailure(type: "error" | "messageerror", message = "worker crashed"): void {
    for (const listener of [...this.listeners[type]]) listener({ message });
  }

  get listenerCount(): number {
    return this.listeners.message.size + this.listeners.error.size + this.listeners.messageerror.size;
  }
}

function asWorker(worker: FakeWorker): Worker {
  return worker as unknown as Worker;
}

function requestId(message: unknown): number {
  assert.ok(message && typeof message === "object" && "id" in message && typeof message.id === "number");
  return message.id;
}

function expectCode(code: WasmError["code"]): (error: unknown) => boolean {
  return (error) => error instanceof WasmError && error.code === code;
}

test("idle release waits for concurrent jobs and never interrupts a new job", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const workers: FakeWorker[] = [];
  const client = createJobWorker(() => {
    const worker = new FakeWorker();
    workers.push(worker);
    return asWorker(worker);
  }, { idleMs: 500 });
  const a = client.run({});
  const b = client.run({});
  const first = workers[0]!;
  first.emitMessage({ id: requestId(first.sent[0]), ok: true });
  await a;
  t.mock.timers.tick(1000);
  assert.equal(first.terminated, false);
  first.emitMessage({ id: requestId(first.sent[1]), ok: true });
  await b;
  t.mock.timers.tick(450);
  const c = client.run({});
  t.mock.timers.tick(500);
  assert.equal(first.terminated, false);
  first.emitMessage({ id: requestId(first.sent[2]), ok: true });
  await c;
  t.mock.timers.tick(500);
  assert.equal(first.terminated, true);
  const d = client.run({});
  workers[1]!.emitMessage({ id: requestId(workers[1]!.sent[0]), ok: true, text: "fresh" });
  assert.equal((await d as { text: string }).text, "fresh");
  client.terminate();
});

test("progress does not settle a job and successful sessions remain reusable", async () => {
  const worker = new FakeWorker();
  const jobs = createJobWorker<{ value: number }, { value: number }>(() => asWorker(worker));
  let settled = false;
  const first = jobs.run({ value: 1 });
  first.finally(() => { settled = true; }).catch(() => undefined);
  const firstId = requestId(worker.sent[0]);

  worker.emitMessage({ id: firstId, type: "progress", processed: 4, total: 10, elapsedMs: 8 });
  await Promise.resolve();
  assert.equal(settled, false);

  worker.emitMessage({ id: firstId, ok: true, value: 11 });
  await first;
  assert.equal(settled, true);
  const second = jobs.run({ value: 2 });
  const secondId = requestId(worker.sent[1]);
  worker.emitMessage({ id: secondId, ok: false, code: "input-too-large", message: "too large" });
  await assert.rejects(second, expectCode("input-too-large"));
  assert.equal(worker.terminated, false);
});

test("module-ready does not settle a job and a warm worker reveals before the next post", async () => {
  const worker = new FakeWorker();
  const jobs = createJobWorker<{ value: number }, { value: number }>(() => asWorker(worker));
  let settled = false;
  let readyCount = 0;
  const first = jobs.run({ value: 1 }, [], undefined, undefined, () => { readyCount += 1; });
  first.finally(() => { settled = true; }).catch(() => undefined);
  const firstId = requestId(worker.sent[0]);
  assert.equal(jobs.moduleReady(), false);

  worker.emitMessage({ id: firstId, type: "module-ready" });
  await Promise.resolve();
  assert.equal(settled, false);
  assert.equal(readyCount, 1);
  assert.equal(jobs.moduleReady(), true);
  assert.equal(worker.terminated, false);

  // The callback runs in this turn, before postMessage, so the second request is not queued yet.
  let sentWhenReady = -1;
  const second = jobs.run({ value: 2 }, [], undefined, undefined, () => {
    sentWhenReady = worker.sent.length;
    readyCount += 1;
  });
  assert.equal(sentWhenReady, 1);
  assert.equal(readyCount, 2);
  assert.equal(worker.sent.length, 2);

  const secondId = requestId(worker.sent[1]);
  worker.emitMessage({ id: secondId, type: "module-ready" });
  await Promise.resolve();
  assert.equal(settled, false);
  worker.emitMessage({ id: firstId, ok: true, value: 11 });
  worker.emitMessage({ id: secondId, ok: true, value: 22 });
  assert.deepEqual(await first, { id: firstId, ok: true, value: 11 });
  assert.deepEqual(await second, { id: secondId, ok: true, value: 22 });
  assert.equal(settled, true);
});

test("aborting one shared-worker job settles every pending job and a fresh run is isolated from late events", async () => {
  const workers: FakeWorker[] = [];
  const jobs = createJobWorker<{ value: number }, { value: number }>(() => {
    const worker = new FakeWorker();
    workers.push(worker);
    return asWorker(worker);
  });
  const controller = new AbortController();
  const first = jobs.run({ value: 1 }, [], controller.signal);
  const peer = jobs.run({ value: 2 });
  const oldErrorHandler = workers[0]!.listeners.error.values().next().value!;
  controller.abort();

  await Promise.all([
    assert.rejects(first, expectCode("aborted")),
    assert.rejects(peer, expectCode("aborted")),
  ]);
  assert.equal(workers[0]?.terminated, true);
  assert.equal(workers[0]?.listenerCount, 0);

  const rerun = jobs.run({ value: 3 });
  const replacement = workers[1]!;
  const rerunId = requestId(replacement.sent[0]);
  oldErrorHandler({ message: "late old failure" });
  assert.equal(replacement.terminated, false);
  replacement.emitMessage({ id: rerunId, ok: true, value: 30 });
  await rerun;
});

test("typed initialization failure drops the poisoned instance and reruns on a replacement", async () => {
  const workers: FakeWorker[] = [];
  const jobs = createJobWorker<{ value: number }, { value: number }>(() => {
    const worker = new FakeWorker();
    workers.push(worker);
    return asWorker(worker);
  });
  const first = jobs.run({ value: 1 });
  const firstWorker = workers[0]!;
  firstWorker.emitMessage({
    id: requestId(firstWorker.sent[0]),
    ok: false,
    code: "init-failed",
    message: "WASM initialization failed",
  });
  await assert.rejects(first, expectCode("init-failed"));
  assert.equal(firstWorker.terminated, true);

  const rerun = jobs.run({ value: 2 });
  const replacement = workers[1]!;
  replacement.emitMessage({ id: requestId(replacement.sent[0]), ok: true, value: 20 });
  await rerun;
  assert.equal(replacement.terminated, false);
});

test("native error and messageerror reject all affected work and permit rerun", async () => {
  const workers: FakeWorker[] = [];
  const jobs = createJobWorker<{ value: number }, { value: number }>(() => {
    const worker = new FakeWorker();
    workers.push(worker);
    return asWorker(worker);
  });
  const first = jobs.run({ value: 1 });
  const peer = jobs.run({ value: 2 });
  workers[0]!.emitFailure("error", "startup trap");
  await Promise.all([
    assert.rejects(first, expectCode("worker-failed")),
    assert.rejects(peer, expectCode("worker-failed")),
  ]);

  const rerun = jobs.run({ value: 3 });
  workers[1]!.emitFailure("messageerror");
  await assert.rejects(rerun, expectCode("worker-failed"));
  assert.equal(workers[1]?.terminated, true);
  assert.equal(workers[1]?.listenerCount, 0);
});

test("construction, postMessage, and explicit termination reject instead of leaving callers pending", async () => {
  let failConstruction = true;
  const workers: FakeWorker[] = [];
  const jobs = createJobWorker<{ value: number }, { value: number }>(() => {
    if (failConstruction) {
      failConstruction = false;
      throw new Error("worker unavailable");
    }
    const worker = new FakeWorker();
    workers.push(worker);
    return asWorker(worker);
  });

  await assert.rejects(jobs.run({ value: 1 }), expectCode("worker-failed"));
  const postingWorkers = [new FakeWorker(), new FakeWorker()];
  postingWorkers[0]!.postFailure = new Error("clone failed");
  let postingIndex = 0;
  const postJobs = createJobWorker<{ value: number }, { value: number }>(
    () => asWorker(postingWorkers[postingIndex++]!),
  );
  await assert.rejects(postJobs.run({ value: 2 }), expectCode("worker-failed"));
  assert.equal(postingWorkers[0]!.terminated, true);
  assert.equal(postingWorkers[0]!.listenerCount, 0);
  const postRerun = postJobs.run({ value: 20 });
  postingWorkers[1]!.emitMessage({
    id: requestId(postingWorkers[1]!.sent[0]),
    ok: true,
    value: 200,
  });
  await postRerun;
  assert.equal(postingWorkers[1]!.terminated, false);

  const pending = jobs.run({ value: 3 });
  jobs.terminate();
  await assert.rejects(pending, expectCode("aborted"));
  assert.equal(workers[0]?.terminated, true);
  assert.equal(workers[0]?.listenerCount, 0);
});

const RESOURCE_MESSAGES = {
  memoryExhausted: "memory",
  storageQuota: "quota",
  resourceExhausted: "resources",
  invalidFormat: "format",
  corruptInput: "corrupt",
};

test("resource classification prioritizes runtime memory evidence over format fallbacks", () => {
  assert.deepEqual(
    classifyWorkerError(new RangeError("WebAssembly.Memory(): could not allocate memory"), "invalid-format"),
    { code: "memory-exhausted", message: "WebAssembly.Memory(): could not allocate memory" },
  );
  assert.equal(classifyWorkerError(new Error("verified decoder rejection"), "corrupt-input").code, "corrupt-input");
  assert.equal(classifyWorkerError(new Error("unclassified failure")).code, "unknown");
  assert.equal(classifyWorkerError(new RangeError("invalid array length")).code, "memory-exhausted");
  assert.equal(classifyWorkerError(new Error("too many open files")).code, "resource-exhausted");
  assert.equal(
    classifyWorkerError(new DOMException("The quota has been exceeded.", "QuotaExceededError")).code,
    "storage-quota",
  );
  assert.equal(
    classifyWorkerError(new DOMException("quota exceeded", "AbortError")).code,
    "aborted",
  );
  const saved = new StreamSaveError("storage-failed", "Could not write", {
    cause: new DOMException("The quota has been exceeded.", "QuotaExceededError"),
  });
  assert.equal(classifyWorkerError(saved, "unknown").code, "storage-quota");
  assert.equal(localizeResourceLimit(saved, RESOURCE_MESSAGES), "quota");
  assert.equal(localizeResourceLimit(new WasmError("invalid-format", "bad header"), RESOURCE_MESSAGES), null);
  assert.equal(
    classifyWorkerError(new WasmError("invalid-format", "out of memory")).code,
    "memory-exhausted",
  );
});

test("memory exhaustion discards the affected worker and permits a clean rerun", async () => {
  const workers: FakeWorker[] = [];
  const jobs = createJobWorker<{ value: number }, { value: number }>(() => {
    const worker = new FakeWorker();
    workers.push(worker);
    return asWorker(worker);
  });
  const first = jobs.run({ value: 1 });
  workers[0]!.emitMessage({
    id: requestId(workers[0]!.sent[0]),
    ok: false,
    code: "memory-exhausted",
    message: "out of memory",
  });
  await assert.rejects(first, expectCode("memory-exhausted"));
  assert.equal(workers[0]!.terminated, true);

  const rerun = jobs.run({ value: 2 });
  workers[1]!.emitMessage({ id: requestId(workers[1]!.sent[0]), ok: true, value: 20 });
  assert.deepEqual(await rerun, { id: requestId(workers[1]!.sent[0]), ok: true, value: 20 });
});

test("storage quota discards the affected worker and permits a clean rerun", async () => {
  const workers: FakeWorker[] = [];
  const jobs = createJobWorker<{ value: number }, { value: number }>(() => {
    const worker = new FakeWorker();
    workers.push(worker);
    return asWorker(worker);
  });
  const first = jobs.run({ value: 1 });
  workers[0]!.emitMessage({
    id: requestId(workers[0]!.sent[0]),
    ok: false,
    code: "storage-quota",
    message: "The quota has been exceeded.",
  });
  await assert.rejects(first, expectCode("storage-quota"));
  assert.equal(workers[0]!.terminated, true);
  assert.equal(workers[0]!.listenerCount, 0);

  const rerun = jobs.run({ value: 2 });
  workers[1]!.emitMessage({ id: requestId(workers[1]!.sent[0]), ok: true, value: 20 });
  assert.deepEqual(await rerun, { id: requestId(workers[1]!.sent[0]), ok: true, value: 20 });
});

test("worker crash memory evidence is not downgraded to an infrastructure error", async () => {
  const worker = new FakeWorker();
  const jobs = createJobWorker<{ value: number }, { value: number }>(() => asWorker(worker));
  const run = jobs.run({ value: 1 });
  worker.emitFailure("error", "WebAssembly.Memory(): could not allocate memory");
  await assert.rejects(run, expectCode("memory-exhausted"));
  assert.equal(worker.terminated, true);
  assert.equal(worker.listenerCount, 0);
});

test("an already aborted signal does not spawn a worker", async () => {
  let spawned = 0;
  const jobs = createJobWorker<{ value: number }, { value: number }>(() => {
    spawned += 1;
    return asWorker(new FakeWorker());
  });
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(jobs.run({ value: 1 }, [], controller.signal), expectCode("aborted"));
  assert.equal(spawned, 0);
  assert.equal(jobs.moduleReady(), false);
});

test("abort while installing the listener terminates the worker before any post", async () => {
  const workers: FakeWorker[] = [];
  const jobs = createJobWorker<{ value: number }, { value: number }>(() => {
    const worker = new FakeWorker();
    workers.push(worker);
    return asWorker(worker);
  });
  const controller = new AbortController();
  const signal = controller.signal;
  const original = signal.addEventListener.bind(signal);
  signal.addEventListener = ((type: string, listener: EventListener, options?: boolean | AddEventListenerOptions) => {
    original(type, listener, options);
    if (type === "abort") controller.abort();
  }) as typeof signal.addEventListener;
  let ready = 0;
  const run = jobs.run({ value: 1 }, [], signal, undefined, () => { ready += 1; });
  await assert.rejects(run, expectCode("aborted"));
  assert.equal(workers.length, 1);
  assert.equal(workers[0]!.sent.length, 0);
  assert.equal(workers[0]!.terminated, true);
  assert.equal(workers[0]!.listenerCount, 0);
  assert.equal(ready, 0);
  assert.equal(jobs.moduleReady(), false);
});

test("three cancels before module-ready leave each worker terminated and the next one cold", async () => {
  const workers: FakeWorker[] = [];
  const jobs = createJobWorker<{ value: number }, { value: number }>(() => {
    const worker = new FakeWorker();
    workers.push(worker);
    return asWorker(worker);
  });

  for (let cycle = 0; cycle < 3; cycle++) {
    const controller = new AbortController();
    let ready = 0;
    const run = jobs.run({ value: cycle }, [], controller.signal, undefined, () => { ready += 1; });
    const worker = workers[cycle]!;
    assert.equal(worker.sent.length, 1);
    assert.equal(jobs.moduleReady(), false);
    controller.abort();
    await assert.rejects(run, expectCode("aborted"));
    assert.equal(ready, 0);
    assert.equal(jobs.moduleReady(), false);
    assert.equal(worker.terminated, true);
    assert.equal(worker.listenerCount, 0);
    worker.emitMessage({ id: requestId(worker.sent[0]), type: "module-ready" });
    assert.equal(ready, 0);
    assert.equal(jobs.moduleReady(), false);
  }

  let ready = 0;
  const again = jobs.run({ value: 9 }, [], undefined, undefined, () => { ready += 1; });
  const current = workers[3]!;
  assert.equal(jobs.moduleReady(), false);
  assert.equal(ready, 0);
  current.emitMessage({ id: requestId(current.sent[0]), type: "module-ready" });
  assert.equal(ready, 1);
  assert.equal(jobs.moduleReady(), true);
  current.emitMessage({ id: requestId(current.sent[0]), ok: true, value: 9 });
  assert.deepEqual(await again, { id: requestId(current.sent[0]), ok: true, value: 9 });
  assert.equal(workers.filter((worker) => worker.terminated).length, 3);
  assert.equal(current.terminated, false);
});
