import { readWorkspaceData, readWorkspaceLinks } from "./persistence.ts";
import { portableProfile, sanitizeProfile, type ProjectProfile } from "./project-profile.ts";
import { orderedDesktops } from "./reducer.ts";
import { MAX_DESKTOPS, type DeskSize, type DeskState, type WindowSet } from "./types.ts";
import { captureLinks, captureWorkspace, MAX_WORKSPACE_NAME, type SavedWorkspace, type WorkspaceLink } from "./workspaces.ts";
import type { WindowLink } from "./links.ts";

export const SESSION_FILE_LIMIT = 2 * 1024 * 1024;
const SESSION_WINDOW_LIMIT = 512;

type Layout = Omit<SavedWorkspace, "id">;
interface ProjectSession {
  active: number;
  projects: (Layout & { profile: ProjectProfile })[];
  links: WorkspaceLink[];
}

/** A named layout has local links; full backups also preserve links across projects. */
export function snapshotLayout(
  desk: WindowSet, size: DeskSize, name: string, links: readonly WindowLink[], ids: string[] = [],
): Layout {
  const start = ids.length;
  const windows = captureWorkspace(desk.windows, size, ids, desk.windows.length);
  const activeIndex = desk.activeId ? ids.indexOf(desk.activeId, start) - start : -1;
  const edges = captureLinks(links, ids);
  return {
    name, windows,
    ...(activeIndex >= 0 && { activeIndex }),
    ...(edges.length && { links: edges }),
  };
}

export function serializeSession(
  state: DeskState, size: DeskSize, links: readonly WindowLink[], title: string, profile: (index: number) => ProjectProfile,
): string | null {
  const desks = orderedDesktops(state);
  if (desks.reduce((sum, desk) => sum + desk.windows.length, 0) > SESSION_WINDOW_LIMIT || size.width <= 0 || size.height <= 0) return null;
  const ids: string[] = [];
  const projects = desks.map((desk, index) => ({
    ...snapshotLayout(desk, size, desk.name || title, [], ids),
    profile: portableProfile(profile(index)),
  }));
  const raw = JSON.stringify({
    format: "mydevtools.projects", v: 1, active: state.virtual?.index ?? 0, projects, links: captureLinks(links, ids),
  });
  return new Blob([raw]).size <= SESSION_FILE_LIMIT ? raw : null;
}

/** Validate all projects before creating any of them. Do not accept per-project links in a global graph. */
export function parseSession(raw: string, slugs: ReadonlySet<string>, categories: ReadonlySet<string>): ProjectSession | null {
  if (raw.length > SESSION_FILE_LIMIT) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!value || typeof value !== "object" || !("format" in value) || value.format !== "mydevtools.projects" ||
      !("v" in value) || value.v !== 1 || !("projects" in value) || !Array.isArray(value.projects) ||
      !value.projects.length || value.projects.length > MAX_DESKTOPS || !("active" in value) || typeof value.active !== "number" ||
      !Number.isInteger(value.active) || value.active < 0 || value.active >= value.projects.length || !("links" in value)) return null;
  const projects: ProjectSession["projects"] = [];
  let count = 0;
  for (const candidate of value.projects) {
    if (!candidate || candidate.links !== undefined) return null;
    const layout = readWorkspaceData(candidate, slugs, SESSION_WINDOW_LIMIT - count);
    const profile = sanitizeProfile(candidate.profile, slugs, categories);
    if (!layout || !profile) return null;
    projects.push({ ...layout, profile });
    count += layout.windows.length;
  }
  const links = readWorkspaceLinks(value.links, projects.flatMap((project) => project.windows));
  return links && { active: value.active, projects, links };
}

/** Import beside existing projects, even when reopening a backup on its original device. */
export function importedProjectName(name: string, taken: ReadonlySet<string>): string {
  let candidate = name;
  for (let copy = 2; taken.has(candidate); copy++) {
    const suffix = ` (${copy})`;
    candidate = name.slice(0, MAX_WORKSPACE_NAME - suffix.length).trimEnd() + suffix;
  }
  return candidate;
}
