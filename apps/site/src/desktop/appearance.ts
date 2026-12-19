import { contrastRatio, parseHex } from "../tools/color.ts";
import { APPEARANCE_RANGES, readProjectTheme, type DeskAppearance, type ProjectTheme } from "./appearance-prefs.ts";
import type { DeskPrefs } from "./persistence.ts";
import sharedStyles from "./appearance-shared.css?inline";
import "./appearance.css";

type Settings = Pick<DeskPrefs, "appearance" | "projectTheme">;
interface Palette {
  mode: "light" | "dark";
  accent: string;
  contrast: string;
}
type RangeKey = keyof typeof APPEARANCE_RANGES;
const THEMES: Record<string, ProjectTheme> = {
  Prism: readProjectTheme(),
  Lagoon: { mode: "dark", accent: "#50d9c1", transparency: 21, blur: 32 },
  Linen: { mode: "light", accent: "#a34722", transparency: 3, blur: 8 },
  Iris: { mode: "dark", accent: "#c4a2ff", transparency: 0, blur: 0 },
};

/** Keep the chosen hue, but give accent text and focus rings enough contrast on the active surface. */
function palette(theme: ProjectTheme, siteMode: Palette["mode"]): Palette {
  const mode = theme.mode === "site" ? siteMode : theme.mode;
  const dark = mode === "dark";
  const rgb = parseHex(theme.accent);
  const surface = dark ? { r: 19, g: 23, b: 34 } : { r: 255, g: 255, b: 255 };
  const accent = rgb && contrastRatio(rgb, surface) < 4.5
    ? `color-mix(in srgb, ${theme.accent} 40%, ${dark ? "white" : "black"})` : theme.accent;
  return { mode, accent, contrast: dark ? "#090c12" : "#ffffff" };
}

/** Scale rem-based controls, never transform the stage: client and pointer coordinates stay in CSS pixels. */
function paint(doc: Document, colors: Palette, options: DeskAppearance) {
  const root = doc.documentElement;
  if (!root.hasAttribute("data-desk-theme")) {
    const style = doc.createElement("style");
    style.textContent = sharedStyles;
    doc.head.append(style);
  }
  root.dataset.deskTheme = root.dataset.theme = colors.mode;
  root.toggleAttribute("data-desk-tint", !!colors.accent);
  root.toggleAttribute("data-desk-motion-off", options.reduceMotion);
  root.style.fontSize = `${options.scale}%`;
  root.style.setProperty("--desk-editor-font", `${options.fontSize / 16}rem`);
  root.style.setProperty("--mdt-accent", colors.accent);
  root.style.setProperty("--mdt-focus-ring", colors.accent);
  root.style.setProperty("--mdt-accent-contrast", colors.accent ? colors.contrast : "");
  root.style.setProperty("--mdt-accent-2", colors.accent ? "color-mix(in srgb, var(--mdt-accent) 80%, var(--mdt-text))" : "");
}

export function createAppearance(dialog: HTMLDialogElement, text: (key: string) => string, readKey: (key: string) => string | null) {
  let current: DeskAppearance;
  let theme: ProjectTheme;
  let colors: Palette;
  function siteMode(): Palette["mode"] {
    const mode = readKey("theme");
    if (mode === "dark" || mode === "light") return mode;
    return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  const body = dialog.querySelector<HTMLElement>(".desk-dialog-body")!;
  const project = section("LookProject");
  const device = section("LookDevice");
  body.prepend(project, device);

  function section(key: string) {
    const host = document.createElement("section");
    host.className = "desk-set-section desk-look";
    const title = document.createElement("h3");
    title.textContent = text(key);
    host.append(title);
    return host;
  }

  function row(host: HTMLElement, key: string, control: HTMLElement) {
    const label = document.createElement("label");
    label.className = "desk-set-row";
    const caption = document.createElement("span");
    caption.className = "desk-set-label";
    caption.textContent = text(key);
    label.append(caption, control);
    host.append(label);
  }

  function range(host: HTMLElement, field: RangeKey, key: string) {
    const group = document.createElement("span");
    group.className = "desk-set-control desk-range";
    const input = document.createElement("input");
    const { min, max, unit } = APPEARANCE_RANGES[field];
    input.type = "range";
    input.dataset.appearance = field;
    input.min = String(min);
    input.max = String(max);
    input.setAttribute("aria-label", text(key));
    const output = document.createElement("output");
    const reflect = () => { output.value = `${input.value}${unit}`; };
    input.addEventListener("input", reflect);
    group.append(input, output);
    row(host, key, group);
    return {
      set(value: number) { input.valueAsNumber = value; reflect(); },
      get value() { return input.valueAsNumber; },
    };
  }

  const previews = document.createElement("div");
  previews.className = "desk-look-presets";
  project.append(previews);
  for (const [name, preset] of Object.entries(THEMES)) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "desk-swatch";
    button.dataset.lookPreset = name;
    const preview = document.createElement("span");
    preview.className = "desk-swatch-art";
    preview.style.setProperty("--look-accent", preset.accent || "#6a5af9");
    preview.style.setProperty("--look-panel", preset.mode === "dark" ? "#131722" : "#fff");
    button.append(preview, text(name === "Prism" ? "PresetPrism" : `Look${name}`));
    button.addEventListener("click", () => { setTheme(preset); previewProject(); });
    previews.append(button);
  }

  const mode = document.createElement("select");
  mode.className = "ds-field-select";
  mode.dataset.appearance = "mode";
  for (const [value, key] of [["site", "LookSite"], ["light", "LookLight"], ["dark", "LookDark"]] as const) {
    mode.add(new Option(text(key), value));
  }
  row(project, "LookMode", mode);
  const color = document.createElement("input");
  color.type = "color";
  color.dataset.appearance = "accent";
  row(project, "LookAccent", color);
  let accent = "";
  color.addEventListener("input", () => { accent = color.value; });
  const transparency = range(project, "transparency", "LookTransparency");
  const blur = range(project, "blur", "LookBlur");
  project.addEventListener("input", previewProject);

  const scale = range(device, "scale", "LookScale");
  const font = range(device, "fontSize", "LookFont");
  const sample = document.createElement("code");
  sample.className = "desk-look-sample";
  sample.textContent = "{ \"Aa\": 123.45 }";
  sample.setAttribute("aria-hidden", "true");
  device.append(sample);
  const motion = document.createElement("input");
  motion.type = "checkbox";
  motion.className = "ds-switch";
  motion.dataset.appearance = "reduceMotion";
  row(device, "LookReduceMotion", motion);
  device.addEventListener("input", previewDevice);

  function previewDevice() {
    // Preview the resulting font size without moving the slider under the pointer.
    sample.style.fontSize = `${font.value * scale.value / (16 * current.scale)}rem`;
    document.documentElement.toggleAttribute("data-desk-motion-off", motion.checked);
  }

  function setTheme(value: ProjectTheme) {
    mode.value = value.mode;
    accent = value.accent;
    transparency.set(value.transparency);
    blur.set(value.blur);
    reflectTheme(value);
  }

  function reflectTheme(value: ProjectTheme) {
    color.value = value.accent || ((value.mode === "site" ? siteMode() : value.mode) === "dark" ? "#7c6cff" : "#6a5af9");
    for (const button of previews.querySelectorAll<HTMLButtonElement>("button")) {
      const preset = THEMES[button.dataset.lookPreset!]!;
      button.setAttribute("aria-pressed", String(preset.mode === value.mode && preset.accent === value.accent
        && preset.transparency === value.transparency && preset.blur === value.blur));
    }
  }

  function readTheme(): ProjectTheme {
    return { mode: mode.value as ProjectTheme["mode"], accent, transparency: transparency.value, blur: blur.value };
  }

  function previewProject() {
    const draft = readTheme();
    reflectTheme(draft);
    paint(document, palette(draft, siteMode()), { ...current, reduceMotion: motion.checked });
    panels(draft);
  }

  function panels(value: ProjectTheme) {
    document.body.style.setProperty("--desk-opacity", `${100 - value.transparency}%`);
    document.body.style.setProperty("--desk-blur", `${value.blur}px`);
  }

  function restore() {
    paint(document, colors, current);
    panels(theme);
  }

  function attach(doc: Document) {
    paint(doc, colors, current);
  }

  function attachPopout({ win, frame }: { win: Window; frame?: HTMLIFrameElement }) {
    if (win.closed) return;
    let doc: Document | null;
    try {
      doc = frame ? frame.contentDocument : win.document;
    } catch (error) {
      // A detached tab may have navigated to another origin since opening.
      if (error instanceof DOMException && error.name === "SecurityError") return;
      throw error;
    }
    if (doc?.documentElement.classList.contains("is-embed")) attach(doc);
  }

  return {
    attach, attachPopout, restore,
    apply(prefs: DeskPrefs) {
      const resized = current?.scale !== prefs.appearance.scale || document.body.dataset.density !== prefs.density;
      document.body.dataset.density = prefs.density;
      current = prefs.appearance;
      theme = prefs.projectTheme;
      colors = palette(theme, siteMode());
      restore();
      return resized;
    },
    open(prefs: Settings) {
      setTheme(prefs.projectTheme);
      scale.set(prefs.appearance.scale);
      font.set(prefs.appearance.fontSize);
      motion.checked = prefs.appearance.reduceMotion;
      previewDevice();
    },
    read(): Settings {
      return {
        projectTheme: readTheme(),
        appearance: { scale: scale.value, fontSize: font.value, reduceMotion: motion.checked },
      };
    },
  };
}
