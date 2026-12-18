import { copyWithFeedback, prepareCopyButton } from "@/scripts/tool-ui";
import { parseHex, tintsAndShades, toHex, toHslString, toRgbString } from "@/tools/color";
import { toCamel, toKebab, toSnake } from "@/tools/text-case";
import { generateUuid } from "@/tools/uuid";

/** Use the tools' pure transforms, not embedded pages or the persistent desktop shell. */
export function initDesktopDemo(root: HTMLElement): void {
  if (!root.inert) return;
  bindDemoWindows(root);

  const result = (format: string) => {
    const row = root.querySelector<HTMLElement>(`[data-demo-row="${format}"]`)!;
    const output = row.querySelector("output")!;
    const copy = row.querySelector("button")!;
    const copied = root.dataset.copied!;
    prepareCopyButton(copy, copied);
    copy.addEventListener("click", () => void copyWithFeedback(copy, output.value, copied));
    return (value: string) => {
      output.value = value;
      copy.disabled = !value;
    };
  };

  const text = root.querySelector<HTMLInputElement>("[data-demo-text]")!;
  const camel = result("camelCase");
  const snake = result("snake_case");
  const kebab = result("kebab-case");
  const convert = () => {
    camel(toCamel(text.value));
    snake(toSnake(text.value));
    kebab(toKebab(text.value));
  };
  text.addEventListener("input", convert);
  convert();

  const v4 = result("v4");
  const v7 = result("v7");
  const generate = () => {
    v4(generateUuid("v4", "hyphenated", "lower"));
    v7(generateUuid("v7", "hyphenated", "lower"));
  };
  root.querySelector("[data-demo-generate]")!.addEventListener("click", generate);
  generate();

  const hex = root.querySelector<HTMLInputElement>("[data-demo-hex]")!;
  const picker = root.querySelector<HTMLInputElement>("[data-demo-picker]")!;
  const palette = root.querySelector<HTMLElement>("[data-demo-palette]")!;
  const error = root.querySelector<HTMLElement>("#demo-hex-error")!;
  const rgb = result("RGB");
  const hsl = result("HSL");
  const renderColor = () => {
    const color = parseHex(hex.value);
    hex.setAttribute("aria-invalid", String(!color));
    error.hidden = !!color;
    palette.hidden = !color;
    rgb(color ? toRgbString(color) : "");
    hsl(color ? toHslString(color) : "");
    if (!color) return;
    picker.value = toHex(color);
    tintsAndShades(color).forEach((shade, i) => {
      let button = palette.children[i] as HTMLButtonElement;
      if (!button) {
        button = document.createElement("button");
        button.type = "button";
        button.addEventListener("click", () => {
          hex.value = button.value;
          renderColor();
        });
        palette.append(button);
      }
      button.value = button.title = button.style.backgroundColor = shade.hex;
      button.setAttribute("aria-label", shade.hex);
    });
  };
  hex.addEventListener("input", renderColor);
  picker.addEventListener("input", () => {
    hex.value = picker.value;
    renderColor();
  });
  renderColor();
  root.inert = false;
}

function bindDemoWindows(root: HTMLElement): void {
  const stage = root.querySelector<HTMLElement>("[data-demo-stage]")!;
  const frames = Array.from(stage.querySelectorAll<HTMLElement>("[data-demo-window]"), (frame) => ({
    frame,
    grip: frame.querySelector<HTMLButtonElement>("[data-demo-grip]")!,
    task: root.querySelector<HTMLButtonElement>(`[data-demo-task="${frame.dataset.demoWindow}"]`)!,
  }));
  const stack = frames.slice();
  const paint = () => {
    for (const item of frames) {
      const depth = stack.indexOf(item);
      const active = item === stack.at(-1);
      item.frame.hidden = depth < 0;
      item.frame.style.zIndex = String(depth);
      item.frame.classList.toggle("is-active", active);
      item.task.setAttribute("aria-pressed", String(active));
      item.task.setAttribute("aria-expanded", String(depth >= 0));
    }
  };
  for (const item of frames) {
    const { frame, grip, task } = item;
    const activate = () => {
      if (item === stack.at(-1)) return;
      const index = stack.indexOf(item);
      if (index >= 0) stack.splice(index, 1);
      stack.push(item);
      paint();
    };
    const minimize = () => {
      stack.splice(stack.indexOf(item), 1);
      paint();
      task.focus({ preventScroll: true });
    };
    frame.addEventListener("pointerdown", activate);
    frame.addEventListener("focusin", activate);
    frame.querySelector("[data-demo-minimize]")!.addEventListener("click", minimize);
    task.addEventListener("click", () => {
      if (item === stack.at(-1)) return minimize();
      activate();
      grip.focus({ preventScroll: true });
    });
    bindDemoGrip(stage, frame, grip);
  }
  root.querySelector("[data-demo-reset]")!.addEventListener("click", () => {
    for (const { frame } of frames) {
      frame.style.removeProperty("--x");
      frame.style.removeProperty("--y");
    }
    stack.splice(0, stack.length, ...frames);
    paint();
  });
  paint();
}

function bindDemoGrip(stage: HTMLElement, frame: HTMLElement, grip: HTMLButtonElement): void {
  // Measure only on grab. Store fractions of the available travel, never viewport pixels.
  const start = () => {
    const area = stage.getBoundingClientRect();
    const rect = frame.getBoundingClientRect();
    const width = area.width - rect.width;
    const height = area.height - rect.height;
    const percent = (value: number) => `${Math.min(1, Math.max(0, value)) * 100}%`;
    return (dx: number, dy: number) => {
      if (width > 0) frame.style.setProperty("--x", percent((rect.left - area.left + dx) / width));
      if (height > 0) frame.style.setProperty("--y", percent((rect.top - area.top + dy) / height));
    };
  };
  grip.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    const { pointerId, clientX, clientY } = event;
    const move = start();
    const drag = (pointer: PointerEvent) => {
      if (pointer.pointerId === pointerId) move(pointer.clientX - clientX, pointer.clientY - clientY);
    };
    grip.setPointerCapture(pointerId);
    grip.addEventListener("pointermove", drag);
    grip.addEventListener("lostpointercapture", () => grip.removeEventListener("pointermove", drag), { once: true });
  });
  grip.addEventListener("keydown", (event) => {
    const dx = Number(event.key === "ArrowRight") - Number(event.key === "ArrowLeft");
    const dy = Number(event.key === "ArrowDown") - Number(event.key === "ArrowUp");
    if (!dx && !dy) return;
    event.preventDefault();
    start()(dx * 16, dy * 16);
  });
}
