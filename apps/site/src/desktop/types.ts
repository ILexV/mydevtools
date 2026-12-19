/**
 * Desktop shell model: floating tool windows on a computer workspace.
 * A window is either a tool (loaded in its own iframe) or a category folder.
 * Geometry is in pixels of the stage above the taskbar. Nothing here is persisted
 * except what `persistence.ts` explicitly copies — field text and files are not.
 */

export type Bounds = { x: number; y: number; width: number; height: number };

export type DeskSize = { width: number; height: number };

export type WindowMode = "normal" | "minimized" | "maximized";

/** Edge/corner snap. Maximized is `mode`, not a dock. */
export type Dock = "left" | "right" | "top-left" | "top-right" | "bottom-left" | "bottom-right";

export type ResizeEdge = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

export type SplitRatio = "1:1" | "2:1" | "1:2";

/** User-defined window chrome, never the tool's document or input. */
export interface WindowMetadata {
  customTitle?: string;
  tabColor?: string;
  tabPinned?: boolean;
  /** Shared by all tabs of this frame. Opacity is a percentage. */
  alwaysOnTop?: boolean;
  opacity?: number;
}

export interface DeskWindow extends WindowMetadata {
  id: string;
  kind: "tool" | "folder";
  /** Tool slug or category id. */
  slug: string;
  /** Windows with the same group id share one frame and appear as tabs. */
  groupId?: string;
  /** Selected tab within a group; independent from the globally active frame. */
  tabActive?: boolean;
  /** Copies of one tool. Folders are always 1. */
  instance: number;
  bounds: Bounds;
  /** Geometry to return to after maximize, dock, or a drag-restore. */
  previousBounds?: Bounds;
  mode: WindowMode;
  modeBeforeMinimize?: Exclude<WindowMode, "minimized">;
  dock?: Dock;
  z: number;
}

export interface WindowSet {
  windows: DeskWindow[];
  activeId: string | null;
  /** "Show desktop" hides frames without unmounting them. Not persisted. */
  concealed: boolean;
}

export interface VirtualDesktop extends WindowSet {
  name: string;
}

export const MAX_DESKTOPS = 16;

/** The selected desktop stays at the root so window operations only see its tools. */
export interface DeskState extends WindowSet {
  virtual?: { name: string; index: number; others: VirtualDesktop[] };
}

export const emptyDesk: DeskState = { windows: [], activeId: null, concealed: false };

export type ShortcutCell = { column: number; row: number };

export type ShortcutPositions = Record<string, ShortcutCell>;
