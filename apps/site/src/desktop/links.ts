/**
 * Live window links ("pipelines"): one window's result keeps flowing into another
 * window's input, e.g. JSON → TypeScript → hash. Each target follows at most one
 * source; a source can feed several windows; cycles are refused so an update
 * never loops. Sessions and templates store topology only, never result data.
 */

import { canReceive, SOURCES } from "../scripts/transfer-specs.ts";
import { MAX_WORKSPACE_WINDOWS } from "./workspaces.ts";

export interface WindowLink {
  id: string;
  sourceId: string;
  targetId: string;
  paused?: boolean;
}

/** A saved tree is in parent-first order. No window names, IDs, files or inputs. */
export interface FlowTemplate {
  version: 1;
  steps: { slug: string; from?: number; paused?: true }[];
}

/** Walk up to the root, then collect the whole branching chain, not just one path. */
export function flowIds(links: readonly WindowLink[], id: string): string[] {
  let root = id;
  let parent: WindowLink | undefined;
  while ((parent = incoming(links, root))) root = parent.sourceId;
  const ids = [root];
  for (const source of ids) {
    for (const link of links) if (link.sourceId === source) ids.push(link.targetId);
  }
  return ids;
}

export function captureFlow(links: readonly WindowLink[], id: string, slug: (id: string) => string): FlowTemplate {
  const ids = flowIds(links, id);
  return {
    version: 1,
    steps: ids.map((step) => {
      const link = incoming(links, step);
      return link
        ? { slug: slug(step), from: ids.indexOf(link.sourceId), ...(link.paused && { paused: true as const }) }
        : { slug: slug(step) };
    }),
  };
}

/** Rebuild only the allow-listed fields; backward references rule out imported cycles. */
export function parseFlow(value: unknown, tools: ReadonlySet<string>): FlowTemplate | null {
  if (!value || typeof value !== "object" || !("version" in value) || value.version !== 1 ||
    !("steps" in value) || !Array.isArray(value.steps) || value.steps.length < 2 || value.steps.length > MAX_WORKSPACE_WINDOWS) return null;
  const steps: FlowTemplate["steps"] = [];
  for (const raw of value.steps) {
    if (!raw || typeof raw.slug !== "string" || !tools.has(raw.slug)) return null;
    if (!steps.length) {
      if (raw.from !== undefined || raw.paused !== undefined || !Object.hasOwn(SOURCES, raw.slug)) return null;
      steps.push({ slug: raw.slug });
    } else {
      if (!Number.isInteger(raw.from) || raw.from < 0 || raw.from >= steps.length ||
        !canReceive(steps[raw.from].slug, raw.slug) || (raw.paused !== undefined && typeof raw.paused !== "boolean")) return null;
      steps.push({ slug: raw.slug, from: raw.from, ...(raw.paused && { paused: true }) });
    }
  }
  return { version: 1, steps };
}

/** Why a link cannot be made, or null when it can. */
export function linkProblem(links: readonly WindowLink[], sourceId: string, targetId: string): "self" | "taken" | "cycle" | null {
  if (sourceId === targetId) return "self";
  if (links.some((link) => link.targetId === targetId)) return "taken";
  // The new edge closes a loop when the source already follows the target, directly or through others.
  let current: string | undefined = sourceId;
  const seen = new Set<string>();
  while (current && !seen.has(current)) {
    if (current === targetId) return "cycle";
    seen.add(current);
    current = links.find((link) => link.targetId === current)?.sourceId;
  }
  return null;
}

export function addLink(links: readonly WindowLink[], link: WindowLink): WindowLink[] {
  return linkProblem(links, link.sourceId, link.targetId) ? [...links] : [...links, link];
}

/** Drops every link that starts or ends at one of these windows. */
export function dropWindows(links: readonly WindowLink[], ids: Iterable<string>): WindowLink[] {
  const gone = new Set(ids);
  return links.filter((link) => !gone.has(link.sourceId) && !gone.has(link.targetId));
}

export function outgoing(links: readonly WindowLink[], sourceId: string): WindowLink[] {
  return links.filter((link) => link.sourceId === sourceId);
}

export function incoming(links: readonly WindowLink[], targetId: string): WindowLink | undefined {
  return links.find((link) => link.targetId === targetId);
}
