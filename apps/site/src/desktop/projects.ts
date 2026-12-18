import { defaultPrefs, type DeskPrefs } from "./persistence.ts";
import { PROJECT_ICONS, projectSettings, projectStyle, sanitizeProfile, type ProjectProfile, type ProjectSettings, type ProjectStyle } from "./project-profile.ts";
import { orderedDesktops, type DeskAction } from "./reducer.ts";
import { MAX_DESKTOPS, type DeskState, type DeskWindow } from "./types.ts";
import { clearWallpaperBlob } from "./wallpaper.ts";
import { isWorkspaceName } from "./workspaces.ts";
import "./projects.css";

const COLORS = ["#7664ed", "#1585d1", "#0b997a", "#d77a19", "#d94680", "#9a55d8"];
const KEYS = "Alt+Shift+PageUp Alt+Shift+PageDown";
type EditMode = "new-desktop" | "rename-desktop" | "duplicate";
interface Project extends ProjectStyle {
  settings: ProjectSettings;
  image: string | null;
}
interface ProjectActions {
  state(): DeskState;
  prefs(): DeskPrefs;
  slugs: ReadonlySet<string>;
  categories: ReadonlySet<string>;
  text(key: string): string;
  glyph(icon: string, size?: number): string;
  dispatch(action: DeskAction): void;
  showDialog(dialog: HTMLDialogElement): void;
  duplicate(name: string): void;
  save(): void;
  picker: HTMLButtonElement;
  stage: HTMLElement;
}

function defaultStyle(index: number): ProjectStyle {
  return { icon: index ? "folder" : "desktop", color: COLORS[index % COLORS.length]! };
}

/** A tab group is a single frame, including when minimized. */
function frameCount(windows: DeskWindow[]): number {
  let count = 0;
  for (const record of windows) if (!record.groupId || record.tabActive) count++;
  return count;
}

export function createProjects(actions: ProjectActions) {
  const { state, text, glyph, picker, stage, slugs, categories } = actions;
  const current = () => state().virtual?.index ?? 0;
  const profiles: Project[] = [];
  let pending: Project | undefined;
  let hovered: HTMLButtonElement | null = null;
  let rendered: DeskState["virtual"];
  let dirty = true;

  // The first desk stays at the root of the preferences record for older saves
  // and cross-tab updates. Changing tabs alone never rewrites preferences.
  function adopt(raw: string | null, prefs: DeskPrefs): DeskPrefs {
    const saved = raw ? JSON.parse(raw)?.projects : null; // already validated by parsePrefs
    const entries = Array.isArray(saved) ? saved.slice(0, MAX_DESKTOPS) : [];
    const desks = orderedDesktops(state());
    const prior = profiles.splice(0);
    for (const [index, desk] of desks.entries()) {
      const slot = entries.findIndex((item) => item?.name === desk.name);
      const item = entries[slot];
      if (!item && entries.length && prior[index]) {
        profiles.push(prior[index]);
        continue;
      }
      const profile = slot > 0 ? sanitizeProfile(item, slugs, categories) : null;
      const style = projectStyle(item) ?? defaultStyle(index);
      const settings = projectSettings(profile ?? prefs);
      // Existing desktops used to share the same wallpaper. They retain it
      // until a user chooses a different picture on one of them.
      const image = typeof item?.image === "string" && /^(wallpaper|wallpaper-[0-9a-f-]{36})$/.test(item.image)
        ? item.image : slot <= 0 && prefs.hasImage ? "wallpaper" : null;
      profiles.push({ ...style, settings, image });
    }
    dirty = true;
    return selectedPrefs(prefs);
  }

  function selectedPrefs(prefs: DeskPrefs): DeskPrefs {
    const project = profiles[current()]!;
    return { ...prefs, ...project.settings, hasImage: !!project.image };
  }

  function storedPrefs(prefs: DeskPrefs) {
    profiles[current()]!.settings = projectSettings(prefs);
    const first = profiles[0]!;
    const projects = orderedDesktops(state()).map(({ name }, index) => {
      const { icon, color, settings, image } = profiles[index]!;
      return { name, icon, color, image, ...(index ? settings : {}) };
    });
    return { ...prefs, ...first.settings, hasImage: !!first.image, projects };
  }

  function exportProfile(prefs: DeskPrefs, index = current()): ProjectProfile {
    const { icon, color, settings } = profiles[index]!;
    return { icon, color, ...(index === current() ? projectSettings(prefs) : settings) };
  }

  function importProfile(value: unknown, prefs: DeskPrefs, index = current()): DeskPrefs {
    const profile = sanitizeProfile(value, slugs, categories);
    if (!profile || !profiles[index]) return prefs;
    const { icon, color } = profile;
    const previous = profiles[index].image;
    profiles[index] = { icon, color, settings: projectSettings(profile), image: null };
    release(previous);
    dirty = true;
    return index === current() ? selectedPrefs(prefs) : prefs;
  }

  // Duplicates share an immutable image until one desk changes it. Never
  // overwrite or delete a blob that another project still references.
  function release(image: string | null): void {
    if (image && !profiles.some((project) => project.image === image)) void clearWallpaperBlob(image).catch(() => undefined);
  }

  function setImage(image: string | null): void {
    const project = profiles[current()]!;
    const previous = project.image;
    project.image = image;
    release(previous);
  }

  function switchProject(previous: DeskState, action: DeskAction, prefs: DeskPrefs): DeskPrefs {
    const old = previous.virtual?.index ?? 0;
    profiles[old]!.settings = projectSettings(prefs);
    if (action.type === "new-desktop") {
      profiles.push(pending ?? { ...defaultStyle(current()), settings: projectSettings(defaultPrefs([...categories])), image: null });
      pending = undefined;
    } else if (action.type === "remove-desktop") {
      const [removed] = profiles.splice(old, 1);
      release(removed!.image);
    }
    return selectedPrefs(prefs);
  }

  const tabs = document.createElement("div");
  tabs.className = "desk-projects";
  tabs.role = "tablist";
  tabs.setAttribute("aria-label", text("Desktops"));
  tabs.setAttribute("aria-keyshortcuts", KEYS);
  stage.id ||= "desk-project-panel";
  stage.role = "tabpanel";
  const add = document.createElement("button");
  add.type = "button";
  add.className = "desk-top-btn desk-project-add";
  add.dataset.projectAdd = "";
  add.title = text("NewDesktop");
  add.setAttribute("aria-label", add.title);
  add.innerHTML = glyph("plus");
  add.addEventListener("click", () => edit("new-desktop"));
  picker.innerHTML = glyph("more");
  const bar = document.createElement("div");
  bar.className = "desk-project-bar";
  picker.before(bar);
  bar.append(tabs, add, picker);
  bar.after(document.querySelector<HTMLElement>("[data-desk-search]")!);
  const help = document.createElement("div");
  help.className = "desk-keys-row";
  const description = document.createElement("dt");
  description.textContent = text("ProjectSwitch");
  const shortcut = document.createElement("dd");
  const kbd = document.createElement("kbd");
  kbd.textContent = "Alt Shift PgUp / PgDn";
  shortcut.append(kbd);
  help.append(description, shortcut);
  document.querySelector(".desk-keys")?.append(help);

  function select(index: number): void {
    actions.dispatch({ type: "switch-desktop", index });
    focusTab();
  }

  function focusTab(): void {
    const tab = tabs.children[current()] as HTMLButtonElement;
    tab.scrollIntoView({ inline: "nearest", block: "nearest" });
    tab.focus({ preventScroll: true });
  }

  function tabButton(index: number): HTMLButtonElement {
    const tab = document.createElement("button");
    tab.type = "button";
    tab.className = "desk-project";
    tab.role = "tab";
    tab.id = `desk-project-${index}`;
    tab.dataset.projectTab = String(index);
    tab.setAttribute("aria-controls", stage.id);
    tab.addEventListener("click", () => select(index));
    tab.addEventListener("dblclick", () => edit("rename-desktop"));
    tab.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      select(index);
      picker.click();
    });
    const icon = document.createElement("span");
    const title = document.createElement("span");
    const count = document.createElement("span");
    count.dataset.projectCount = "";
    tab.append(icon, title, count);
    tabs.append(tab);
    return tab;
  }

  function render(): void {
    const desk = state();
    const active = current();
    if (!dirty && rendered === desk.virtual) {
      const count = tabs.children[active]!.lastElementChild!;
      const total = String(frameCount(desk.windows));
      if (count.textContent !== total) count.textContent = total;
      return;
    }
    dirty = false;
    rendered = desk.virtual;
    const desks = orderedDesktops(desk);
    while (tabs.childElementCount > desks.length) tabs.lastElementChild!.remove();
    for (const [index, project] of desks.entries()) {
      const tab = (tabs.children[index] as HTMLButtonElement | undefined) ?? tabButton(index);
      const { color, icon } = profiles[index]!;
      const title = project.name || text("Title");
      tab.style.setProperty("--project-color", color);
      tab.firstElementChild!.innerHTML = glyph(icon, 15);
      tab.children[1]!.textContent = title;
      tab.lastElementChild!.textContent = String(frameCount(project.windows));
      tab.title = `${title} · ${text("ProjectTabHint")}`;
      tab.setAttribute("aria-selected", String(index === active));
      tab.tabIndex = index === active ? 0 : -1;
    }
    const selected = tabs.children[active]!;
    stage.setAttribute("aria-labelledby", selected.id);
    selected.scrollIntoView({ inline: "nearest", block: "nearest" });
    picker.title = `${text("Desktops")}: ${desk.virtual?.name || text("Title")}`;
    picker.setAttribute("aria-label", picker.title);
    add.hidden = desks.length >= MAX_DESKTOPS;
  }

  function key(event: KeyboardEvent): boolean {
    if (event.isComposing || event.ctrlKey || event.metaKey || event.defaultPrevented) return false;
    const index = current();
    const length = profiles.length;
    let next: number;
    if (event.altKey && event.shiftKey && length > 1 && (event.key === "PageUp" || event.key === "PageDown")) {
      if (document.querySelector("dialog[open]")) return false;
      next = (index + (event.key === "PageUp" ? -1 : 1) + length) % length;
    } else if (!event.altKey && !event.shiftKey && event.target instanceof HTMLElement && tabs.contains(event.target)) {
      if (event.key === "ArrowLeft") next = (index - 1 + length) % length;
      else if (event.key === "ArrowRight") next = (index + 1) % length;
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = length - 1;
      else if (event.key === "F2") {
        event.preventDefault();
        edit("rename-desktop");
        return true;
      } else return false;
    } else return false;
    event.preventDefault();
    event.stopPropagation();
    select(next);
    return true;
  }

  function target(event: PointerEvent): HTMLButtonElement | null {
    const tab = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLButtonElement>("[data-project-tab]");
    return tab && tab.tabIndex < 0 ? tab : null;
  }

  function dragOver(event: PointerEvent): boolean {
    const tab = target(event);
    if (tab !== hovered) {
      hovered?.classList.remove("is-drop-target");
      hovered = tab;
      hovered?.classList.add("is-drop-target");
    }
    return !!tab;
  }

  function drop(event: PointerEvent, id: string, dragging: boolean): boolean {
    hovered?.classList.remove("is-drop-target");
    hovered = null;
    const tab = dragging && event.type === "pointerup" && target(event);
    if (!tab) return false;
    actions.dispatch({ type: "move-to-desktop", index: Number(tab.dataset.projectTab), id });
    return true;
  }

  const dialog = document.querySelector<HTMLDialogElement>("[data-desktop-name-dialog]")!;
  const title = dialog.querySelector<HTMLElement>("[data-desktop-name-title]")!;
  const input = dialog.querySelector<HTMLInputElement>("[data-desktop-name]")!;
  const apply = dialog.querySelector<HTMLButtonElement>("[data-desktop-apply]")!;
  const hint = dialog.querySelector<HTMLElement>(".desk-muted")!;
  const options = document.createElement("div");
  options.className = "desk-project-options";
  const color = document.createElement("input");
  color.type = "color";
  color.dataset.projectColor = "";
  color.title = text("ProjectColor");
  color.setAttribute("aria-label", color.title);
  const choices = document.createElement("div");
  choices.role = "group";
  choices.setAttribute("aria-label", text("ProjectIcon"));
  options.append(choices, color);
  hint.before(options);
  let mode: EditMode;
  let icon: ProjectStyle["icon"];
  for (const id of Object.keys(PROJECT_ICONS) as ProjectStyle["icon"][]) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "desk-win-btn";
    button.dataset.projectIcon = id;
    button.title = text(PROJECT_ICONS[id]);
    button.setAttribute("aria-label", button.title);
    button.innerHTML = glyph(id, 17);
    button.addEventListener("click", () => { icon = id; validate(); });
    choices.append(button);
  }

  function validate(): void {
    const name = input.value.trim();
    const original = profiles[current()]!;
    const rename = mode === "rename-desktop";
    const unchanged = rename && name === (state().virtual?.name || text("Title")) && original.icon === icon && original.color === color.value;
    apply.disabled = unchanged || !isWorkspaceName(name) || orderedDesktops(state()).some((desk, index) =>
      (!rename || index !== current()) && (desk.name || text("Title")) === name);
    options.style.setProperty("--project-color", color.value);
    for (const button of choices.children) button.setAttribute("aria-pressed", String((button as HTMLElement).dataset.projectIcon === icon));
  }

  function edit(next: EditMode): void {
    mode = next;
    const style = mode === "new-desktop" ? defaultStyle(profiles.length) : profiles[current()]!;
    icon = style.icon;
    color.value = style.color;
    const name = state().virtual?.name || text("Title");
    title.textContent = text(mode === "new-desktop" ? "NewDesktop" : mode === "duplicate" ? "ProjectDuplicate" : "RenameDesktop");
    hint.textContent = text(mode === "duplicate" ? "ProjectCopyHint" : "DesktopHint");
    input.value = mode === "new-desktop" ? "" : name;
    if (mode === "duplicate") {
      const used = new Set(orderedDesktops(state()).map((desk) => desk.name));
      for (let n = 2; ; n++) {
        const suffix = ` (${n})`;
        const candidate = name.slice(0, input.maxLength - suffix.length) + suffix;
        if (!used.has(candidate)) {
          input.value = candidate;
          break;
        }
      }
    }
    validate();
    actions.showDialog(dialog);
    input.select();
  }
  color.addEventListener("input", validate);
  input.addEventListener("input", validate);
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.isComposing) apply.click();
  });
  apply.addEventListener("click", () => {
    const name = input.value.trim();
    const style = { icon, color: color.value };
    if (mode === "rename-desktop") {
      Object.assign(profiles[current()]!, style);
      dirty = true;
      if (name !== (state().virtual?.name || text("Title"))) actions.dispatch({ type: "rename-desktop", name });
      else { render(); actions.save(); }
    } else {
      const copy = mode === "duplicate";
      pending = { ...style, settings: projectSettings(copy ? actions.prefs() : defaultPrefs([...categories])), image: copy ? profiles[current()]!.image : null };
      if (copy) actions.duplicate(name);
      else actions.dispatch({ type: "new-desktop", name });
      pending = undefined;
    }
    dialog.close();
    focusTab();
  });

  return { render, key, edit, dragOver, drop, adopt, storedPrefs, switchProject, exportProfile, importProfile, setImage,
    imageKey: () => profiles[current()]!.image,
    icon: (index: number) => profiles[index]!.icon,
    frameCount,
  };
}
