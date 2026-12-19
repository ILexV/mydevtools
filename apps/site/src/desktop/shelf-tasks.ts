import { formatBytes, formatMs, formatString, progressPercent } from "@/lib/format";
import { ARCHIVE_EXPORT_FALLBACK_BYTES } from "@/tools/archive-format";
import { ACTIVITY_CONTROLS, frameActivity } from "./frame-bridge.ts";
import type { DeskAlerts } from "./alerts.ts";
import { ENCODING_MAX_BYTES, runShelfJob, type ShelfOperation } from "./shelf-jobs.ts";

interface TaskActions {
  toolActivity: ReadonlyMap<string, { value: number | null; label: string }>;
  frameFor(id: string): HTMLIFrameElement | null;
  activate(id: string): void;
  text(key: string): string;
  alerts: DeskAlerts;
  countChanged(count: number): void;
  result(file: File, source: string, inputs: File[], download: boolean): void;
}

interface Task {
  row: HTMLElement;
  title: string;
  started: number;
  value: number | null;
  canceled: boolean;
  failed?: boolean;
}
interface BatchTask extends Task {
  operation: ShelfOperation;
  files: File[];
  controller?: AbortController;
}

function updateTask(task: Task, value: number | null, label: string) {
  task.value = value;
  const bar = task.row.querySelector("progress")!;
  if (value === null) bar.removeAttribute("value");
  else bar.value = value;
  task.row.querySelector("[data-task-label]")!.textContent = label;
  task.row.querySelector("[data-task-percent]")!.textContent = value === null ? "" : `${Math.round(value)}%`;
}

export function createShelfTasks(panel: HTMLElement, actions: TaskActions) {
  const { text } = actions;
  const template = panel.querySelector<HTMLTemplateElement>("[data-shelf-task]")!;
  const tasks = panel.querySelector<HTMLElement>("[data-shelf-tasks]")!;
  const active = panel.querySelector<HTMLElement>("[data-shelf-running]")!;
  const idle = panel.querySelector<HTMLElement>("[data-shelf-idle]")!;
  const percent = panel.querySelector<HTMLElement>("[data-shelf-percent]")!;
  const limit = panel.querySelector<HTMLSelectElement>("[data-shelf-limit]")!;
  const history = panel.querySelector<HTMLElement>("[data-task-history]")!;
  const clear = panel.querySelector<HTMLButtonElement>("[data-task-clear]")!;
  const totalBar = document.querySelector<HTMLProgressElement>("[data-shelf-progress]")!;
  const frames = new Map<string, Task>();
  const pending = new Set<BatchTask>();
  const running = new Set<BatchTask>();
  const time = new Intl.DateTimeFormat(document.documentElement.lang, { timeStyle: "medium" });
  let completed = 0;
  let count = 0;

  function aggregate() {
    const size = pending.size + running.size + frames.size;
    if (count !== size) {
      count = size;
      active.textContent = String(size);
      idle.hidden = size > 0;
      totalBar.hidden = !size;
      actions.countChanged(size);
    }
    if (!size) {
      percent.textContent = "";
      completed = 0;
      return;
    }
    // Keep completed operations in the denominator until this queue drains.
    let sum = completed * 100;
    let measurable = completed > 0;
    for (const group of [running.values(), frames.values()]) {
      for (const task of group) {
        if (task.value !== null) {
          measurable = true;
          sum += task.value;
        }
      }
    }
    if (measurable) totalBar.value = sum / (size + completed);
    else totalBar.removeAttribute("value");
    percent.textContent = measurable ? `${Math.round(totalBar.value)}%` : "";
  }

  function createRow(title: string, name: string) {
    const row = template.content.firstElementChild!.cloneNode(true) as HTMLElement;
    row.querySelector("bdi")!.textContent = name;
    row.querySelector("progress")!.setAttribute("aria-label", name);
    tasks.append(row);
    return { row, title, started: performance.now(), value: null, canceled: false };
  }
  function finish(task: Task, status: string, kind: "done" | "error" | "info" = "info", id?: string) {
    task.row.remove();
    completed++;
    const item = document.createElement("li");
    // Never retain a File, DOM handle, progress message or worker error in history.
    item.textContent = `${time.format()} · ${task.row.querySelector("bdi")!.textContent} · ${status} · ${formatMs(performance.now() - task.started)}`;
    history.prepend(item);
    if (history.childElementCount > 50) history.lastElementChild!.remove();
    clear.disabled = false;
    // A tool error is reported when it appears, before the progress bridge goes idle.
    if (!task.failed) actions.alerts.notify(`${task.title} · ${status}`, kind, id ? { id } : "tasks");
  }
  clear.addEventListener("click", () => { history.replaceChildren(); clear.disabled = true; });

  async function start(job: BatchTask) {
    pending.delete(job);
    running.add(job);
    const controller = job.controller = new AbortController();
    const { signal } = controller;
    job.started = performance.now();
    job.row.dataset.state = "running";
    updateTask(job, null, text("ShelfRunning"));
    let status = text("ShelfDone");
    let kind: "done" | "error" | "info" = "done";
    try {
      const result = await runShelfJob(job.operation, job.files, signal, ({ processed, total, elapsedMs }) => {
        if (signal.aborted) return;
        let info = `${formatBytes(processed)} / ${formatBytes(total)}`;
        if (processed > 0 && elapsedMs > 0 && processed < total) {
          const rate = processed * 1000 / elapsedMs;
          info += ` · ${formatString(text("ShelfSpeed"), formatBytes(rate), Math.ceil((total - processed) / rate))}`;
        }
        updateTask(job, progressPercent(processed, total), info);
        aggregate();
      });
      signal.throwIfAborted();
      actions.result(result, job.title, job.files, job.operation === "zip");
    } catch (error) {
      kind = signal.aborted ? "info" : "error";
      if (signal.aborted) status = text("ShelfCanceled");
      else if (error instanceof RangeError) {
        status = formatString(text("ShelfTooLarge"), formatBytes(job.operation === "zip" ? ARCHIVE_EXPORT_FALLBACK_BYTES : ENCODING_MAX_BYTES));
      } else status = text("ShelfFailed");
    } finally {
      running.delete(job);
      finish(job, status, kind);
      pump();
    }
  }

  // In-progress user actions in tools also consume slots; never interrupt
  // them just because the user lowers the queue's concurrency setting.
  function pump() {
    for (const job of pending) {
      if (running.size + frames.size >= Number(limit.value)) break;
      void start(job);
    }
    aggregate();
  }
  limit.addEventListener("change", pump);

  function enqueue(operation: ShelfOperation, files: File[]) {
    const title = { hash: "SHA-256", zip: "ZIP", encode: text("ShelfEncode"), decode: text("ShelfDecode") }[operation];
    function queue(inputs: File[]) {
      const name = operation === "zip" ? `${title} · ${inputs.length}` : `${inputs[0]!.name} · ${title}`;
      const job: BatchTask = { ...createRow(title, name), operation, files: inputs };
      pending.add(job);
      job.row.dataset.state = "queued";
      updateTask(job, 0, text("ShelfQueued"));
      job.row.querySelector<HTMLButtonElement>("[data-task-activate]")!.disabled = true;
      job.row.querySelector("[data-task-cancel]")!.addEventListener("click", () => {
        if (pending.delete(job)) {
          finish(job, text("ShelfCanceled"));
          pump();
        } else job.controller?.abort();
      });
    }
    if (operation === "zip") queue(files);
    else for (const file of files) queue([file]);
    pump();
  }

  function sync() {
    for (const [id, job] of frames) {
      if (actions.toolActivity.has(id) && actions.frameFor(id)) continue;
      frames.delete(id);
      const canceled = job.canceled || !actions.frameFor(id);
      finish(job, text(canceled ? "ShelfCanceled" : job.failed ? "ShelfFailed" : "ShelfEnded"), canceled ? "info" : "done", id);
    }
    for (const [id, { value, label }] of actions.toolActivity) {
      const frame = actions.frameFor(id);
      if (!frame) continue;
      let job = frames.get(id);
      if (!job) {
        job = createRow(frame.title, frame.title);
        frames.set(id, job);
        job.row.querySelector("[data-task-activate]")!.addEventListener("click", () => actions.activate(id));
        job.row.querySelector("[data-task-cancel]")!.addEventListener("click", () => {
          const doc = actions.frameFor(id)?.contentDocument;
          if (doc) frameActivity(doc.querySelectorAll<HTMLElement>(ACTIVITY_CONTROLS))?.cancel?.click();
        });
      }
      const cancel = job.row.querySelector<HTMLButtonElement>("[data-task-cancel]")!;
      const control = frame.contentDocument && frameActivity(frame.contentDocument.querySelectorAll<HTMLElement>(ACTIVITY_CONTROLS))?.cancel;
      cancel.hidden = !control;
      cancel.disabled = !control || control.disabled;
      updateTask(job, value, label);
    }
    pump();
  }

  function attach(doc: Document, id: string) {
    actions.alerts.attach(doc, id, () => {
      const job = frames.get(id);
      if (job) job.failed = true;
    });
    doc.addEventListener("click", (event) => {
      const job = frames.get(id);
      if (!job) return;
      const cancel = frameActivity(doc.querySelectorAll<HTMLElement>(ACTIVITY_CONTROLS))?.cancel;
      if (cancel?.contains(event.target as Node)) job.canceled = true;
    }, true);
  }
  function discard(file?: File) {
    for (const job of pending) {
      if (!file || job.files.includes(file)) {
        pending.delete(job);
        finish(job, text("ShelfCanceled"));
      }
    }
    for (const job of running) if (!file || job.files.includes(file)) job.controller!.abort();
    aggregate();
  }
  return { enqueue, sync, attach, discard };
}
