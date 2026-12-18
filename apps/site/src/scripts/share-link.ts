/**
 * v1 encodes fixed choices as zero-based positions and checkbox groups as bits.
 * No option labels, field text, filenames, or DOM-provided values go into a link.
 * Preserve option order across locales; use a new key if choices are reordered.
 */
const PREFIX = "#settings=1&";

type Control = HTMLInputElement | HTMLSelectElement | HTMLButtonElement;

function boundedInteger(field: HTMLInputElement, value: number): boolean {
  return field.min !== "" && field.max !== "" && Number.isSafeInteger(value)
    && value >= Number(field.min) && value <= Number(field.max);
}

function readOption(fields: Control[]): string | null {
  const first = fields[0];
  if (first instanceof HTMLSelectElement) return first.selectedIndex < 0 ? null : String(first.selectedIndex);
  if (first instanceof HTMLInputElement && first.type === "checkbox") {
    return fields.map(field => field instanceof HTMLInputElement && field.checked ? "1" : "0").join("");
  }
  if (first instanceof HTMLInputElement && (first.type === "range" || first.type === "number")) {
    return boundedInteger(first, first.valueAsNumber) ? String(first.valueAsNumber) : null;
  }
  const index = fields.findIndex(field => field instanceof HTMLInputElement
    ? field.type === "radio" && field.checked
    : field instanceof HTMLButtonElement && field.getAttribute("aria-pressed") === "true");
  return index < 0 ? null : String(index);
}

function applyOption(fields: Control[], value: string, notify: boolean): void {
  let field = fields[0];
  if (!field) return;
  if (field instanceof HTMLInputElement && field.type === "checkbox") {
    if (value.length !== fields.length || /[^01]/.test(value)) return;
    fields.forEach((input, i) => {
      if (input instanceof HTMLInputElement && input.type === "checkbox") input.checked = value[i] === "1";
    });
  } else {
    if (!/^(?:0|[1-9]\d{0,8})$/.test(value)) return;
    const n = Number(value);
    if (field instanceof HTMLSelectElement) {
      if (!field.options[n] || field.options[n].disabled) return;
      field.selectedIndex = n;
    } else if (field instanceof HTMLInputElement && (field.type === "range" || field.type === "number")) {
      if (!boundedInteger(field, n)) return;
      field.valueAsNumber = n;
      if (field.type === "range") field.dispatchEvent(new Event("input"));
    } else {
      field = fields[n];
      if (field instanceof HTMLButtonElement && field.type === "button" && field.hasAttribute("aria-pressed")) {
        if (field.getAttribute("aria-pressed") !== "true") field.click();
        return;
      }
      if (!(field instanceof HTMLInputElement) || field.type !== "radio") return;
      field.checked = true;
    }
  }
  if (notify) field.dispatchEvent(new Event("change", { bubbles: true }));
}

function controls(root: HTMLElement, key: string): Control[] {
  // Only build-time keys form selectors. The fragment can supply numbers, not keys.
  return Array.from(root.querySelectorAll<Control>(`[data-${key}],input[type="radio"][name="${key}"]`));
}

export function toolShareUrl(options: string | undefined): string {
  // Neither embed/handoff parameters nor a pre-existing fragment may be forwarded.
  const base = location.origin + location.pathname;
  if (!options) return base;
  const root = document.querySelector<HTMLElement>(".tool-body");
  if (!root) return base;
  const params = new URLSearchParams();
  for (const option of options.split(" ")) {
    const key = option.replace(/\+$/, "");
    const value = readOption(controls(root, key));
    if (value !== null) params.set(key, value);
  }
  return params.size ? base + PREFIX + params : base;
}

export function restoreToolOptions(options: string): void {
  const { hash } = location;
  if (!hash.startsWith(PREFIX) || hash.length > 2048) return;
  const root = document.querySelector<HTMLElement>(".tool-body");
  if (!root) return;
  const params = new URLSearchParams(hash.slice(PREFIX.length));
  for (const option of options.split(" ")) {
    const key = option.replace(/\+$/, "");
    const value = params.get(key);
    if (value !== null) applyOption(controls(root, key), value, option.endsWith("+"));
  }
}
