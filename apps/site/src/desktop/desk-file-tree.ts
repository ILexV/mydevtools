import { uniquePath } from "../tools/archive-format.ts";
import type { DeskEntry } from "./desk-file-store.ts";
import type { ShortcutCell } from "./types.ts";
import { deskUndoOverflow } from "./shortcut-history.ts";

function named(entry: DeskEntry, name: string): DeskEntry {
  const file = entry.file;
  if (!file || file.name === name) return { ...entry, name };
  return { ...entry, name, file: new File([file], name, { type: file.type, lastModified: file.lastModified }) };
}

/** The shelf, workspace exports and tool shortcuts do not own these entries. */
export class DeskFileTree {
  readonly entries = new Map<string, DeskEntry>();
  readonly kept = new Set<string>();
  readonly history: { branch: DeskEntry[]; kept: string[] }[] = [];
  // When saving creates a uniquely named copy the editor still holds the original File object.
  private readonly edited = new WeakMap<File, File>();

  restore(records: DeskEntry[]) {
    for (const entry of records) {
      this.entries.set(entry.id, entry);
      this.kept.add(entry.id);
    }
    // Two tabs can move or delete parts of the same tree independently. Keep the files reachable.
    for (const entry of records) {
      if (entry.parent && (!this.entries.has(entry.parent) || this.parents(entry.parent).includes(entry))) entry.parent = null;
    }
  }

  children(parent: string | null) {
    const children: DeskEntry[] = [];
    for (const entry of this.entries.values()) if (entry.parent === parent) children.push(entry);
    return children;
  }

  parents(parent: string | null) {
    const path: DeskEntry[] = [];
    while (parent) {
      const entry = this.entries.get(parent);
      if (!entry || path.includes(entry)) break;
      path.push(entry);
      parent = entry.parent;
    }
    return path.reverse();
  }

  private branch(root: DeskEntry) {
    const result = [root];
    if (!root.file) {
      const children = new Map<string, DeskEntry[]>();
      for (const item of this.entries.values()) {
        if (!item.parent) continue;
        const group = children.get(item.parent);
        if (group) group.push(item);
        else children.set(item.parent, [item]);
      }
      for (const item of result) {
        const group = children.get(item.id);
        if (group) for (const child of group) result.push(child);
      }
    }
    return result;
  }

  names(parent: string | null, except?: string) {
    const used = new Set<string>();
    for (const item of this.entries.values()) {
      if (item.parent === parent && item.id !== except) used.add(item.name.toLowerCase());
    }
    return used;
  }

  add(inputs: readonly (File | string)[], parent: string | null, cell?: ShortcutCell) {
    const used = this.names(parent);
    const sources = new Set<File>();
    for (const item of this.entries.values()) if (item.file) sources.add(item.file);
    let first: DeskEntry | undefined;
    for (const input of inputs) {
      const name = uniquePath(typeof input === "string" ? input : input.name, used);
      // Two icons pinned from the same shelf row need distinct editor identities.
      let file = typeof input === "string" ? undefined : input;
      if (file && (sources.has(file) || name !== file.name)) {
        file = new File([file], name, { type: file.type, lastModified: file.lastModified });
      }
      if (file) sources.add(file);
      const entry = { id: crypto.randomUUID(), name, parent, file, cell: first ? undefined : cell, opens: 0 };
      this.entries.set(entry.id, entry);
      first ??= entry;
    }
    return first;
  }

  save(original: File | undefined, next: File) {
    const source = original && (this.edited.get(original) ?? original);
    let item: DeskEntry | undefined;
    if (source) {
      for (const entry of this.entries.values()) {
        if (entry.file === source) { item = entry; break; }
      }
    }
    const entry = item ? named({ ...item, file: next }, uniquePath(next.name, this.names(item.parent, item.id))) : this.add([next], null)!;
    if (item) this.entries.set(entry.id, entry);
    if (entry.file !== next) this.edited.set(next, entry.file!);
    return entry;
  }

  rename(item: DeskEntry, name: string) {
    this.entries.set(item.id, named(item, name));
  }

  move(item: DeskEntry, parent: string | null, cell?: ShortcutCell) {
    const path = this.parents(parent);
    if (path.includes(item)) return false;
    const name = uniquePath(item.name, this.names(parent, item.id));
    this.entries.set(item.id, named({ ...item, parent, cell }, name));
    if (this.kept.has(item.id)) for (const folder of path) this.kept.add(folder.id);
    return true;
  }

  /** Opt-in includes only this branch as it exists now, plus the folder names needed to reach it. */
  keep(item: DeskEntry, value: boolean) {
    if (value) for (const folder of this.parents(item.parent)) this.kept.add(folder.id);
    for (const entry of this.branch(item)) {
      if (value) this.kept.add(entry.id);
      else this.kept.delete(entry.id);
    }
  }

  remove(item: DeskEntry) {
    const branch = this.branch(item);
    const kept: string[] = [];
    for (const entry of branch) {
      if (this.kept.delete(entry.id)) kept.push(entry.id);
      this.entries.delete(entry.id);
    }
    this.history.push({ branch, kept });
    if (deskUndoOverflow(this.history.length)) this.history.shift();
  }

  undo() {
    const deleted = this.history.pop();
    if (!deleted) return;
    const root = deleted.branch[0]!;
    const restored = named(root, uniquePath(root.name, this.names(root.parent)));
    this.entries.set(root.id, restored);
    for (let i = 1; i < deleted.branch.length; i++) {
      const item = deleted.branch[i]!;
      this.entries.set(item.id, item);
    }
    for (const id of deleted.kept) this.kept.add(id);
    if (deleted.kept.length) for (const folder of this.parents(root.parent)) this.kept.add(folder.id);
    return restored;
  }
}
