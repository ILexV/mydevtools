/**
 * Checksum manifest support for the Hash Calculator (DOM-free; unit-tested in
 * test/hash-manifest.test.ts): parse SHA256SUMS / *.sha256 / md5sum output
 * (GNU `digest  name`, `digest *name`, escaped `\` lines) and BSD tagged lines
 * (`SHA256 (name) = digest`), then verify computed file digests against it —
 * release artifacts and distribution images checked by file name.
 * The algorithm comes from the BSD tag or the manifest file name
 * (`SHA512SUMS`, `app.sha256`); otherwise any selected algorithm whose digest
 * has the same length may match, and the matching one is reported.
 * A checksum file of exactly 16 MiB is still parsed; one extra byte is left unread.
 */

export interface ManifestEntry {
  /** 1-based line number in the manifest. */
  line: number;
  /** File name as written (may include a directory). */
  path: string;
  /** Lower-case hex digest. */
  hex: string;
  /** Hash Calculator algorithm id when the manifest names it, else null. */
  algo: string | null;
}

export interface Manifest {
  entries: ManifestEntry[];
  /** Line numbers that are neither checksum lines, comments nor blank. */
  invalidLines: number[];
}

/** Checksum lists stay at or under 16 MiB. A larger drop is not a manifest. */
export const MANIFEST_MAX_BYTES = 16 * 1024 * 1024;

/**
 * A checksum file one byte over 16 MiB is left unread.
 * A file of exactly the cap is still parsed. Zero bytes are not this error.
 */
export function hashManifestTooLarge(fileSize: number): boolean {
  return fileSize > MANIFEST_MAX_BYTES;
}

/** Problem lines shown under the checksum summary. Exactly 50 are kept. One more adds an ellipsis and leaves that line out. */
export const MANIFEST_MAX_ISSUES = 50;

/** Visible checksum problems. Exactly 50 lines are kept. One more adds an ellipsis and leaves that line out. An empty list stays empty. */
export function manifestIssueList(issues: readonly string[]): string[] {
  const shown = issues.slice(0, MANIFEST_MAX_ISSUES);
  if (issues.length > shown.length) shown.push("…");
  return shown;
}

/** BSD tag (upper-cased, without `-`) → algorithm id. */
const BSD_TAGS: Record<string, string> = {
  MD5: "md5",
  SHA1: "sha1",
  SHA224: "sha224",
  SHA256: "sha256",
  SHA384: "sha384",
  SHA512: "sha512",
  "SHA512/224": "sha512-224",
  "SHA512/256": "sha512-256",
  SHA3224: "sha3-224",
  SHA3256: "sha3-256",
  SHA3384: "sha3-384",
  SHA3512: "sha3-512",
  BLAKE2B: "blake2b",
  BLAKE2B512: "blake2b",
  BLAKE2S: "blake2s",
  BLAKE2S256: "blake2s",
  BLAKE3: "blake3",
  RMD160: "ripemd160",
  RIPEMD160: "ripemd160",
};

/** Hex length of the algorithms a manifest name or BSD tag can imply. */
const HEX_LENGTH: Record<string, number> = {
  md5: 32,
  sha1: 40,
  sha224: 56,
  sha256: 64,
  sha384: 96,
  sha512: 128,
  "sha512-224": 56,
  "sha512-256": 64,
  "sha3-224": 56,
  "sha3-256": 64,
  "sha3-384": 96,
  "sha3-512": 128,
  blake2b: 128,
  blake2s: 64,
  blake3: 64,
  ripemd160: 40,
};

/** Most common algorithm per digest length, auto-selected for untagged manifests. */
const COMMON_BY_LENGTH: Record<number, string> = { 32: "md5", 40: "sha1", 56: "sha224", 64: "sha256", 96: "sha384", 128: "sha512" };

/** Algorithm implied by a manifest file name: `SHA256SUMS`, `app.sha512`, `CHECKSUMS.md5`, `file.b3`. */
export function algoFromManifestName(name: string): string | null {
  const lower = name.toLowerCase();
  const sha = /sha-?(1|224|256|384|512)(?![0-9])/.exec(lower);
  if (sha) return `sha${sha[1]}`;
  if (/md5/.test(lower)) return "md5";
  if (/blake3|\.b3$|b3sums/.test(lower)) return "blake3";
  return null;
}

/**
 * File names that are checksum lists: coreutils `SHA256SUMS` / `sha256sum`,
 * `CHECKSUMS.md5`, and extensions such as `.sha256` or `.sha512` on
 * `app-1.0.tar.gz.sha512`. Tighter than `algoFromManifestName`, which also
 * matches a payload whose name merely contains an algorithm (`readme-sha256.txt`).
 * Those stay ordinary files so the `.txt` route is not skipped.
 */
const CHECKSUM_SUMS_NAME = /^(md5|sha1|sha224|sha256|sha384|sha512|sha3|blake2b|blake2s|blake3|b2|b3)sums?(?:\.txt)?$/i;
const CHECKSUM_EXTENSIONS = new Set([
  ".md5", ".sha1", ".sha224", ".sha256", ".sha384", ".sha512",
  ".sha3", ".b2", ".b3", ".blake2b", ".blake2s", ".blake3",
]);

export function checksumManifestName(name: string): boolean {
  const base = (name.split(/[\\/]/).pop() ?? name).trim();
  if (!base || base === "." || base === "..") return false;
  if (CHECKSUM_SUMS_NAME.test(base)) return true;
  const dot = base.lastIndexOf(".");
  if (dot <= 0) return false;
  return CHECKSUM_EXTENSIONS.has(base.slice(dot).toLowerCase());
}

/**
 * A checksum list is a matching name whose text actually parses into entries.
 * A right-looking name with no checksum lines is not a manifest.
 */
export function checksumListText(name: string, text: string): boolean {
  if (!checksumManifestName(name)) return false;
  return parseManifest(text, name).entries.length > 0;
}

/**
 * First file in a drop that is a checksum list: the name matches, the size is
 * at most 16 MiB, and `parseManifest` returns entries. A matching name that
 * does not parse stays in the caller's file list. Two lists: the first wins
 * and the second stays a payload. Files whose names do not match are not read.
 */
export async function takeChecksumManifest(files: readonly File[]): Promise<File | null> {
  for (const file of files) {
    if (!checksumManifestName(file.name) || hashManifestTooLarge(file.size)) continue;
    let text = "";
    try {
      text = await file.text();
    } catch {
      continue;
    }
    if (parseManifest(text, file.name).entries.length > 0) return file;
  }
  return null;
}

function unescapeGnuName(name: string): string {
  return name.replace(/\\(\\|n|r)/g, (_, c: string) => (c === "n" ? "\n" : c === "r" ? "\r" : "\\"));
}

/**
 * Parse a checksum list. GNU lines may start with `\` (escaped name); the
 * separator is two spaces or ` *` (binary mode). Comments (`#`) and blank
 * lines are skipped; anything else is reported in `invalidLines`.
 */
export function parseManifest(text: string, manifestName = ""): Manifest {
  const hinted = algoFromManifestName(manifestName);
  const entries: ManifestEntry[] = [];
  const invalidLines: number[] = [];
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.replace(/^﻿/, "").trimEnd();
    if (!line.trim() || line.trimStart().startsWith("#")) return;
    const bsd = /^([A-Za-z0-9/-]+) ?\((.+)\) ?= ?([0-9a-fA-F]+)$/.exec(line);
    if (bsd) {
      const algo = BSD_TAGS[bsd[1].toUpperCase().replace(/-/g, "")] ?? null;
      entries.push({ line: i + 1, path: bsd[2], hex: bsd[3].toLowerCase(), algo });
      return;
    }
    const gnu = /^(\\?)([0-9a-fA-F]{8,}) [ *](.+)$/.exec(line);
    if (gnu) {
      const hex = gnu[2].toLowerCase();
      const path = gnu[1] ? unescapeGnuName(gnu[3]) : gnu[3];
      entries.push({ line: i + 1, path, hex, algo: hinted && HEX_LENGTH[hinted] === hex.length ? hinted : null });
      return;
    }
    invalidLines.push(i + 1);
  });
  return { entries, invalidLines };
}

/** File name without directories or a leading `./`. */
export function baseName(path: string): string {
  return path.replace(/^\.\//, "").split(/[\\/]/).pop() ?? path;
}

/**
 * Whether a dropped payload is named by this checksum list.
 * Exact base name first, then case-insensitive — the same match `verifyManifest`
 * uses. Directories and a leading `./` are stripped. The hash page starts
 * Calculate on its own only when one drop holds both the list and such a file.
 */
export function manifestNamesPayload(manifest: Manifest, fileName: string): boolean {
  const name = baseName(fileName);
  if (manifest.entries.some((entry) => baseName(entry.path) === name)) return true;
  const lower = name.toLowerCase();
  return manifest.entries.some((entry) => baseName(entry.path).toLowerCase() === lower);
}

/**
 * Algorithms to select so every entry can be checked: the named algorithm,
 * or for untagged entries the most common one of that digest length — only
 * when no selected algorithm already yields that length (by `HEX_LENGTH`).
 */
export function algorithmsToSelect(manifest: Manifest, selected: readonly string[]): string[] {
  const add = new Set<string>();
  const selectedLengths = new Set(selected.map((id) => HEX_LENGTH[id]).filter((n) => n !== undefined));
  for (const e of manifest.entries) {
    if (e.algo) {
      if (!selected.includes(e.algo)) add.add(e.algo);
    } else if (!selectedLengths.has(e.hex.length) && COMMON_BY_LENGTH[e.hex.length]) {
      add.add(COMMON_BY_LENGTH[e.hex.length]);
    }
  }
  return [...add];
}

export type ManifestStatus = "ok" | "failed" | "missing" | "pending" | "error" | "no-algorithm";

export interface ManifestGroup {
  source: "text" | "file";
  name: string | null;
  status: "ready" | "hashing" | "done" | "error" | "canceled";
  hashes: readonly { id: string; hex: string }[];
}

export interface ManifestRow {
  entry: ManifestEntry;
  status: ManifestStatus;
  /** Index of the selected file this entry refers to, or null when missing. */
  groupIndex: number | null;
  /** Algorithm that matched (ok) or was compared (failed). */
  algo: string | null;
}

export interface ManifestReport {
  rows: ManifestRow[];
  /** Indexes of selected files that no manifest entry names. */
  unlisted: number[];
  counts: Record<ManifestStatus, number>;
}

/** Compare computed digests with the manifest; files are matched by base name (exact, then case-insensitive). */
export function verifyManifest(manifest: Manifest, groups: readonly ManifestGroup[]): ManifestReport {
  const files = groups.map((g, i) => ({ g, i })).filter(({ g }) => g.source === "file" && g.name !== null);
  const used = new Set<number>();
  const counts: Record<ManifestStatus, number> = { ok: 0, failed: 0, missing: 0, pending: 0, error: 0, "no-algorithm": 0 };
  const rows = manifest.entries.map((entry): ManifestRow => {
    const name = baseName(entry.path);
    const hit = files.find(({ g }) => g.name === name) ?? files.find(({ g }) => g.name?.toLowerCase() === name.toLowerCase());
    let row: ManifestRow;
    if (!hit) row = { entry, status: "missing", groupIndex: null, algo: entry.algo };
    else {
      used.add(hit.i);
      const g = hit.g;
      if (g.status === "error" || g.status === "canceled") row = { entry, status: "error", groupIndex: hit.i, algo: entry.algo };
      else if (g.status !== "done") row = { entry, status: "pending", groupIndex: hit.i, algo: entry.algo };
      else {
        const candidates = entry.algo
          ? g.hashes.filter((h) => h.id === entry.algo)
          : g.hashes.filter((h) => h.hex.trim().length === entry.hex.length);
        const match = candidates.find((h) => h.hex.trim().toLowerCase() === entry.hex);
        row = candidates.length === 0
          ? { entry, status: "no-algorithm", groupIndex: hit.i, algo: entry.algo }
          : { entry, status: match ? "ok" : "failed", groupIndex: hit.i, algo: (match ?? candidates[0]).id };
      }
    }
    counts[row.status]++;
    return row;
  });
  const unlisted = files.filter(({ i }) => !used.has(i)).map(({ i }) => i);
  return { rows, unlisted, counts };
}
