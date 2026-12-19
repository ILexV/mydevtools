import { parsePrefs, type DeskPrefs } from "./persistence.ts";

export const PROJECT_ICONS = {
  desktop: "Title", folder: "Folder", apps: "AllTools", star: "Favorites",
  lock: "ScenarioKeys", link: "ScenarioApi", clipboard: "Clipboard", zap: "ProjectBolt",
} as const;

export interface ProjectStyle {
  icon: keyof typeof PROJECT_ICONS;
  color: string;
}

export type ProjectSettings = Pick<DeskPrefs,
  "projectTheme" | "preset" | "fit" | "dim" | "shortcuts" | "catalogCategories" | "positions" | "pinned" | "folders" | "iconSize" | "locked"
>;
export type ProjectProfile = ProjectStyle & ProjectSettings;

export function projectSettings(prefs: ProjectSettings): ProjectSettings {
  const { projectTheme, preset, fit, dim, shortcuts, catalogCategories, positions, pinned, folders, iconSize, locked } = prefs;
  return { projectTheme, preset, fit, dim, shortcuts, catalogCategories, positions, pinned, folders, iconSize, locked };
}

/** No IndexedDB key, wallpaper bytes, or unrelated application preferences travel with a layout. */
export function portableProfile(profile: ProjectProfile): ProjectProfile {
  return { icon: profile.icon, color: profile.color, ...projectSettings(profile) };
}

export function projectStyle(value: unknown): ProjectStyle | null {
  if (!value || typeof value !== "object") return null;
  const { icon, color } = value as Partial<ProjectStyle>;
  if (typeof icon !== "string" || !Object.hasOwn(PROJECT_ICONS, icon) || typeof color !== "string" || !/^#[0-9a-f]{6}$/i.test(color)) return null;
  return { icon, color };
}

export function sanitizeProfile(value: unknown, slugs: ReadonlySet<string>, categories: ReadonlySet<string>): ProjectProfile | null {
  const style = projectStyle(value);
  if (!style || !value || typeof value !== "object" || !("shortcuts" in value) || !Array.isArray(value.shortcuts)) return null;
  // Use the same slug, folder, position and size checks as local preferences.
  const prefs = parsePrefs(JSON.stringify({ v: 1, ...projectSettings(value as ProjectSettings) }), slugs, categories);
  return prefs && { ...style, ...projectSettings(prefs) };
}
