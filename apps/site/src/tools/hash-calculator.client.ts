/**
 * Hash Calculator client controller. Drives the `HashCalculator.astro` shell,
 * calling the worker-backed `hash-client` so hashing never blocks the UI.
 *
 * Loads ONLY on the hash tool page (the component imports this script), so the
 * WASM module is fetched only there (Stage 7 Gate 7 — network check). SSR-safe:
 * no-ops when the shell is absent.
 *
 * Checksum verification: the optional "Expected hash" is compared against the
 * cached digests of the last calculation (selected algorithms only, never
 * rehashed). Editing the source text/file or the algorithm selection marks the
 * cache stale, which clears match marks until the next result arrives.
 * A checksum file (SHA256SUMS, *.sha256, md5sum or BSD list; `hash-manifest.ts`)
 * is verified against the same cached digests by file name: per-file OK /
 * mismatch badges, a summary and the list of problems. Loading it selects the
 * algorithms it needs. Dropping that list together with a file it names starts
 * Calculate; a list on its own stays pending until the button is clicked.
 */
import { startToolOperation, type ToolOperation } from "@/scripts/analytics/instrumentation";
import { hashFile, hashModuleReady, hashText, type ProgressInfo } from "@/scripts/wasm/hash-client";
import { localizeResourceError, WasmError } from "@/scripts/wasm/worker-protocol";
import { HASH_ALGORITHMS, DEFAULT_HASH_ALGORITHMS } from "@/tools/hash-algorithms";
import { formatBytes, formatMs, formatString, progressPercent } from "@/lib/format";
import { matchingDigests, parseExpectedHash } from "@/tools/hash-compare";
import { algorithmsToSelect, hashManifestTooLarge, manifestIssueList, manifestNamesPayload, parseManifest, takeChecksumManifest, verifyManifest, type Manifest, type ManifestRow } from "@/tools/hash-manifest";
import { rememberZoneFiles } from "@/scripts/page-files";
import { formatDuration } from "@/tools/aead-file-helpers";
import { exportHashResults, HASH_EXPORT_TYPES, type HashExportFormat, type HashResultGroup } from "@/tools/hash-results";
import { appendMeta, badge, buildFileRow, iconButton, PDF_ICONS, spinner } from "@/tools/pdf-file-ui";
import { downloadText } from "@/scripts/codemirror-loader";
import { attachResultOpenWith, clearResultOpenWith } from "@/scripts/result-open-with";
import {
  bindEmptyState,
  bindDropzone,
  bindLoadExample,
  copyWithFeedback,
  prepareCopyButton,
  revealOutput,
  separateWasmLoad,
  setFieldValue,
  setLiveText,
  syncEmptyState,
} from "@/scripts/tool-ui";

const ALGO_STORAGE = "mdt.tools.hash-calculator.algos.v1";
const LEGACY_ALGO_STORAGE = "mydevtools.tools.hash-calculator.selectedAlgorithms.v1";
/** "Load example" input: the classic pangram test vector (well-known MD5/SHA digests). */
const EXAMPLE = "The quick brown fox jumps over the lazy dog";

interface Strings {
  copy: string;
  copied: string;
  algorithmsSelected: string;
  selectAtLeastOne: string;
  preparing?: string;
  expectedErrorWhitespace: string;
  expectedErrorNonHex: string;
  compareMatches: string;
  compareNoMatch: string;
  comparePending: string;
  compareStale: string;
  rowMatches: string;
  selectedFiles: string;
  removeFile: string;
  textResult: string;
  statusReady: string;
  statusHashing: string;
  statusDone: string;
  statusCanceled: string;
  statusError: string;
  processingError: string;
  memoryExhausted: string;
  storageQuota: string;
  resourceExhausted: string;
  invalidFormat: string;
  corruptInput: string;
  progressStats: string;
  resultStats: string;
  manifestLoaded: string;
  manifestInvalid: string;
  manifestSummary: string;
  manifestAllOk: string;
  manifestRowFailed: string;
  manifestRowMissing: string;
  manifestRowNoAlgorithm: string;
  manifestRowError: string;
  manifestRowUnlisted: string;
  manifestDigestLength: string;
  manifestBadgeOk: string;
  manifestBadgeFailed: string;
  manifestBadgeUnlisted: string;
}

const ICON_MATCH =
  '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" width="16" height="16" stroke-width="2.25" stroke="currentColor" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="m4.5 12.75 6 6 9-13.5" /></svg>';
const ICON_MISMATCH =
  '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" width="16" height="16" stroke-width="2" stroke="currentColor" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="m9.75 9.75 4.5 4.5m0-4.5-4.5 4.5M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" /></svg>';

function readStrings(): Strings | null {
  const island = document.querySelector<HTMLScriptElement>("[data-hash-strings]");
  if (!island) return null;
  try {
    return JSON.parse(island.textContent || "{}") as Strings;
  } catch {
    return null;
  }
}

function loadStoredAlgos(): Record<string, true> | null {
  try {
    let raw = localStorage.getItem(ALGO_STORAGE);
    if (!raw) {
      // One-time import from the legacy site key (favorites/recent pattern).
      const legacy = localStorage.getItem(LEGACY_ALGO_STORAGE);
      if (legacy) {
        localStorage.setItem(ALGO_STORAGE, legacy);
        raw = legacy;
      }
    }
    if (!raw) return null;
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return null;
    const valid: Record<string, true> = Object.fromEntries(HASH_ALGORITHMS.map((a) => [a.id, true]));
    const filtered = arr.filter((s): s is string => typeof s === "string" && valid[s] === true);
    return filtered.length > 0 ? Object.fromEntries(filtered.map((id) => [id, true])) : null;
  } catch {
    return null;
  }
}

function init() {
  const root = document.querySelector<HTMLElement>("[data-hash-tool]");
  if (!root || root.dataset.initialized) return;
  const raw = readStrings();
  if (!raw) return;
  const strings: Strings = raw;
  root.dataset.initialized = "true";

  const textarea = root.querySelector<HTMLTextAreaElement>("[data-hash-textarea]");
  const fileInput = root.querySelector<HTMLInputElement>("[data-hash-file]");
  const fileName = root.querySelector<HTMLElement>("[data-hash-filename]");
  const fileList = root.querySelector<HTMLElement>("[data-hash-files]");
  const algoSearch = root.querySelector<HTMLInputElement>("[data-hash-algo-search]");
  const algoList = root.querySelector<HTMLElement>("[data-hash-algo-list]");
  const algoCount = root.querySelector<HTMLElement>("[data-hash-algo-count]");
  const algoCheckboxes = Array.from(root.querySelectorAll<HTMLInputElement>("[data-hash-algo]"));
  const resetBtn = root.querySelector<HTMLButtonElement>("[data-hash-algo-reset]");
  const calcBtn = root.querySelector<HTMLButtonElement>("[data-hash-calculate]");
  const cancelBtn = root.querySelector<HTMLButtonElement>("[data-hash-cancel]");
  const clearBtn = root.querySelector<HTMLButtonElement>("[data-hash-clear]");
  const progress = root.querySelector<HTMLElement>("[data-hash-progress]");
  const progressBar = root.querySelector<HTMLElement>("[data-hash-progress-bar]");
  const progressFill = root.querySelector<HTMLElement>("[data-hash-progress-fill]");
  const progressLabel = root.querySelector<HTMLElement>("[data-hash-progress-label]");
  const errorBox = root.querySelector<HTMLElement>("[data-hash-error]");
  const results = root.querySelector<HTMLElement>("[data-hash-results]");
  const output = root.querySelector<HTMLElement>("[data-hash-output]");
  const inputHost = root.querySelector<HTMLElement>("[data-hash-input-host]");
  const exampleBtn = root.querySelector<HTMLButtonElement>("[data-hash-example]");
  const expectedInput = root.querySelector<HTMLInputElement>("[data-hash-expected]");
  const expectedError = root.querySelector<HTMLElement>("[data-hash-expected-error]");
  const compareSummary = root.querySelector<HTMLElement>("[data-hash-compare-summary]");
  const compareLive = root.querySelector<HTMLElement>("[data-hash-compare-live]");
  const exportBtn = root.querySelector<HTMLButtonElement>("[data-hash-export]");
  const exportFormat = root.querySelector<HTMLSelectElement>("[data-hash-export-format]");
  const manifestFile = root.querySelector<HTMLInputElement>("[data-hash-manifest-file]");
  const manifestNameEl = root.querySelector<HTMLElement>("[data-hash-manifest-name]");
  const manifestRemove = root.querySelector<HTMLButtonElement>("[data-hash-manifest-remove]");
  const manifestReport = root.querySelector<HTMLElement>("[data-hash-manifest-report]");
  const manifestSummary = root.querySelector<HTMLElement>("[data-hash-manifest-summary]");
  const manifestIssues = root.querySelector<HTMLElement>("[data-hash-manifest-issues]");

  const currentFiles: File[] = [];
  let abortController: AbortController | null = null;
  let activeOperation: ToolOperation | null = null;
  /** Per-source result snapshots, including terminal failures and cancellation. */
  let cachedDigests: HashResultGroup[] | null = null;
  let digestsStale = false;
  let calculating = false;
  // Clear can abort and immediately start another run; old continuations must not paint it.
  let generation = 0;
  let announceTimer: number | undefined;
  let lastAnnounced = "";
  let manifest: Manifest | null = null;
  /** The checksum file itself, kept so the desktop command can split it into the manifest slot again. */
  let manifestSource: File | null = null;
  const labelById: Record<string, string> = Object.fromEntries(HASH_ALGORITHMS.map((a) => [a.id, a.label]));
  const defaultSelection: Record<string, true> = Object.fromEntries(DEFAULT_HASH_ALGORITHMS.map((id) => [id, true]));
  const listFmt = new Intl.ListFormat(document.documentElement.lang || undefined, { type: "conjunction" });

  if (inputHost && textarea) bindEmptyState(inputHost, textarea);
  if (exampleBtn && textarea) bindLoadExample(exampleBtn, () => setFieldValue(textarea, EXAMPLE));

  function syncInput() {
    if (inputHost && textarea) syncEmptyState(inputHost, textarea.value === "" && currentFiles.length === 0);
  }

  function selectedAlgos(): string[] {
    return algoCheckboxes.filter((c) => c.checked).map((c) => c.value);
  }

  function updateCount() {
    if (algoCount) {
      const n = selectedAlgos().length;
      const tpl = strings.algorithmsSelected;
      algoCount.textContent = /\{n\}|%n/.test(tpl)
        ? tpl.replace("{n}", String(n)).replace("%n", String(n))
        : tpl ? `${tpl}: ${n}` : `${n}`;
    }
  }

  function setSelected(selected: Readonly<Record<string, true>>) {
    for (const c of algoCheckboxes) c.checked = selected[c.value] === true;
    updateCount();
    saveSelection();
    invalidateDigests();
  }

  function saveSelection() {
    try {
      localStorage.setItem(ALGO_STORAGE, JSON.stringify(selectedAlgos()));
    } catch {
      /* Settings are optional; inputs and results are never persisted. */
    }
  }

  function renderFiles() {
    if (fileName) fileName.textContent = currentFiles.length ? formatString(strings.selectedFiles, currentFiles.length) : "";
    if (fileList) {
      fileList.hidden = currentFiles.length === 0;
      fileList.replaceChildren(...currentFiles.map((file, index) => {
        const { li, meta, actions } = buildFileRow(file.name, index);
        appendMeta(meta, formatBytes(file.size));
        const remove = iconButton(PDF_ICONS.close, formatString(strings.removeFile, file.name));
        remove.dataset.hashRemove = String(index);
        remove.disabled = calculating;
        actions.append(remove);
        return li;
      }));
    }
    syncInput();
    // Manifest plus payloads, in that order. An empty page forgets the holder
    // so "Open this file on desktop" hides after Clear.
    if (inputHost) rememberZoneFiles(inputHost, manifestSource ? [manifestSource, ...currentFiles] : currentFiles);
  }

  fileList?.addEventListener("click", (e) => {
    const remove = (e.target as HTMLElement)?.closest?.<HTMLButtonElement>("[data-hash-remove]");
    if (!remove || calculating) return;
    currentFiles.splice(Number(remove.dataset.hashRemove), 1);
    renderFiles();
    invalidateDigests();
  });
  if (inputHost) {
    bindDropzone(inputHost, fileInput, (files) => {
      void acceptDroppedFiles(files);
    }, { clickToOpen: false });
  }
  /**
   * A checksum list in the file drop (SHA256SUMS, *.sha256) goes to the manifest
   * slot. Other files in the same drop stay the payloads to check. A matching
   * name that does not parse is hashed like any other file. Delivery stays generic;
   * the split is here because parsing the list is async.
   */
  async function acceptDroppedFiles(files: File[]) {
    if (files.length === 0) return;
    // Publish the current list before the await so this batch is not remembered
    // as the page file while it is still being split.
    renderFiles();
    if (calculating) return;
    const manifestHit = await takeChecksumManifest(files);
    const rest = manifestHit ? files.filter((file) => file !== manifestHit) : files;
    if (manifestHit) await loadManifest(manifestHit);
    if (rest.length > 0) {
      currentFiles.push(...rest);
      invalidateDigests();
    }
    renderFiles();
    // This drop held a parsed checksum list and a file it names: run the
    // existing Calculate path. A list alone, a later file drop, or a name
    // that did not parse stays on "Press Calculate to compare."
    const loaded = manifestHit && manifest && manifestSource === manifestHit ? manifest : null;
    if (loaded && rest.some((file) => manifestNamesPayload(loaded, file.name))) void handleCalculate();
  }

  textarea?.addEventListener("input", () => {
    syncInput();
    invalidateDigests();
  });

  function showError(msg: string) {
    if (errorBox) {
      errorBox.textContent = msg;
      errorBox.hidden = false;
    }
  }
  function clearError() {
    if (errorBox) {
      errorBox.hidden = true;
      errorBox.textContent = "";
    }
  }

  // Runtime DOM uses shared ds-* visuals; update only the source that changed.
  function renderResult(group: HashResultGroup, index: number) {
    if (!results) return;
    const section = document.createElement("section");
    section.className = "ds-stack";
    section.dataset.hashGroup = String(index);
    section.dataset.hashStatus = group.status;
    const title = group.source === "file" ? group.name ?? "" : strings.textResult;
    section.setAttribute("aria-label", `#${index + 1} ${title}`);
    const head = document.createElement("div");
    head.className = "ds-file-item";
    const main = document.createElement("div");
    const name = document.createElement("div");
    name.className = "ds-file-item-name";
    name.textContent = title;
    name.title = title;
    const meta = document.createElement("div");
    meta.className = "ds-file-item-meta";
    meta.textContent = `#${index + 1}`;
    appendMeta(meta, group.bytes === null ? "—" : formatBytes(group.bytes));
    if (group.status === "done" && group.bytes !== null && group.elapsedMs > 0) {
      appendMeta(meta, formatString(strings.resultStats, formatMs(group.elapsedMs),
        formatBytes(group.bytes * 1000 / group.elapsedMs)));
    } else if (group.elapsedMs > 0) appendMeta(meta, formatMs(group.elapsedMs));
    main.append(name, meta);
    const actions = document.createElement("div");
    actions.className = "ds-file-item-actions";
    if (group.status === "hashing") actions.append(spinner(strings.statusHashing));
    else if (group.status === "done") actions.append(badge(strings.statusDone, "success"));
    else if (group.status === "error") actions.append(badge(strings.statusError, "danger"));
    else if (group.status === "canceled") actions.append(badge(strings.statusCanceled, "warning"));
    else actions.append(badge(strings.statusReady));
    head.append(main, actions);
    section.append(head);

    if (group.error) {
      const error = document.createElement("p");
      error.className = "ds-alert ds-alert-error";
      error.textContent = group.error;
      section.append(error);
    }
    if (group.hashes.length) {
      const rows = document.createElement("div");
      rows.className = "ds-result-list";
      for (const h of group.hashes) {
        const row = document.createElement("div");
        row.className = "ds-result-row";
        row.dataset.hashId = h.id;
        row.dataset.hashSource = String(index);
        const key = document.createElement("span");
        key.className = "ds-result-key hash-row-key";
        const algo = document.createElement("span");
        algo.textContent = labelById[h.id] ?? h.id;
        const matchBadge = document.createElement("span");
        matchBadge.className = "ds-badge ds-badge-success hash-match-badge";
        matchBadge.hidden = true;
        matchBadge.innerHTML = ICON_MATCH;
        matchBadge.append(strings.rowMatches);
        key.append(algo, matchBadge);
        const hex = document.createElement("span");
        hex.className = "ds-result-value";
        hex.textContent = h.hex;
        const copy = document.createElement("button");
        copy.type = "button";
        copy.className = "ds-btn ds-btn-small ds-btn-ghost";
        copy.dataset.copy = h.hex;
        copy.textContent = strings.copy;
        copy.setAttribute("aria-label", `${strings.copy} ${algo.textContent}: ${title}`);
        prepareCopyButton(copy, strings.copied);
        row.append(key, hex, copy);
        rows.append(row);
      }
      section.append(rows);
    }
    const previous = results.querySelector(`[data-hash-group="${index}"]`);
    if (previous) previous.replaceWith(section);
    else results.append(section);
    if (output) syncEmptyState(output, false);
  }

  function updateExport() {
    if (exportBtn) exportBtn.disabled = calculating || digestsStale || !cachedDigests?.length;
  }

  function clearResults() {
    results?.replaceChildren();
    if (output) syncEmptyState(output, true);
    cachedDigests = null;
    digestsStale = false;
    if (progress) progress.hidden = true;
    updateExport();
    renderComparison();
  }

  function invalidateDigests() {
    if (!cachedDigests || digestsStale) return;
    digestsStale = true;
    if (progress) progress.hidden = true;
    updateExport();
    renderComparison();
  }

  function setSummary(text: string, icon: string, success: boolean) {
    if (!compareSummary) return;
    compareSummary.hidden = !text;
    compareSummary.classList.toggle("is-success", success);
    compareSummary.innerHTML = icon;
    compareSummary.append(text);
  }

  function announce(text: string) {
    if (announceTimer !== undefined) window.clearTimeout(announceTimer);
    announceTimer = window.setTimeout(() => {
      if (!compareLive || text === lastAnnounced) return;
      lastAnnounced = text;
      setLiveText(compareLive, text);
    }, 700);
  }

  // Algorithm IDs alone are not match identities: two files can have different SHA-256 digests.
  function renderComparison() {
    const parsed = parseExpectedHash(expectedInput?.value ?? "");
    const invalidMsg =
      parsed.kind === "invalid"
        ? parsed.reason === "whitespace" ? strings.expectedErrorWhitespace : strings.expectedErrorNonHex
        : "";
    if (expectedError) {
      expectedError.textContent = invalidMsg;
      expectedError.hidden = !invalidMsg;
    }
    if (invalidMsg) expectedInput?.setAttribute("aria-invalid", "true");
    else expectedInput?.removeAttribute("aria-invalid");

    const matches = new Set<string>();
    const names: string[] = [];
    if (parsed.kind === "ok" && cachedDigests && !digestsStale) {
      cachedDigests.forEach((group, index) => {
        for (const id of matchingDigests(parsed.hex, group.hashes)) {
          matches.add(`${index}:${id}`);
          const label = labelById[id] ?? id;
          names.push(group.source === "file" ? `${group.name} (${label})` : label);
        }
      });
    }
    const manifestText = renderManifest(matches);
    results?.querySelectorAll<HTMLElement>(".ds-result-row").forEach((row) => {
      const hit = matches.has(`${row.dataset.hashSource}:${row.dataset.hashId}`);
      row.classList.toggle("is-match", hit);
      const matchBadge = row.querySelector<HTMLElement>(".hash-match-badge");
      if (matchBadge) matchBadge.hidden = !hit;
    });

    let summary = "";
    let icon = "";
    if (parsed.kind === "ok") {
      if (!cachedDigests) summary = calculating ? "" : strings.comparePending;
      else if (digestsStale) summary = strings.compareStale;
      else if (names.length > 0) {
        summary = formatString(strings.compareMatches, listFmt.format(names));
        icon = ICON_MATCH;
      } else if (calculating) {
        summary = "";
      } else if (!cachedDigests.some((group) => group.status === "done")) {
        summary = strings.comparePending;
      } else {
        summary = strings.compareNoMatch;
        icon = ICON_MISMATCH;
      }
    }
    setSummary(summary, icon, names.length > 0);
    announce([invalidMsg || summary, manifestText].filter(Boolean).join(" "));
  }

  /** Per-file badge from the checksum file in the file row head (replaces the previous one). */
  function setManifestBadge(index: number, text: string | null, tone: "success" | "danger" | "") {
    const actions = results?.querySelector(`[data-hash-group="${index}"] .ds-file-item-actions`);
    actions?.querySelector(".hash-manifest-badge")?.remove();
    if (!actions || text === null) return;
    const el = badge(text, tone);
    el.classList.add("hash-manifest-badge");
    actions.prepend(el);
  }

  function manifestIssue(row: ManifestRow): string | null {
    const path = row.entry.path;
    const algo = row.algo ? labelById[row.algo] ?? row.algo : formatString(strings.manifestDigestLength, row.entry.hex.length);
    switch (row.status) {
      case "failed":
        return formatString(strings.manifestRowFailed, path, algo);
      case "missing":
        return formatString(strings.manifestRowMissing, path);
      case "no-algorithm":
        return formatString(strings.manifestRowNoAlgorithm, path, algo);
      case "error":
        return formatString(strings.manifestRowError, path);
      default:
        return null;
    }
  }

  /**
   * Checksum-file report: summary, problem list and per-file badges. Adds the
   * matching rows of OK files to `matches`; returns the summary for the live region.
   */
  function renderManifest(matches: Set<string>): string {
    results?.querySelectorAll(".hash-manifest-badge").forEach((el) => el.remove());
    if (!manifest || !manifestReport || !manifestSummary || !manifestIssues) {
      if (manifestReport) manifestReport.hidden = true;
      return "";
    }
    manifestReport.hidden = false;
    manifestSummary.classList.remove("is-success", "is-error");
    manifestSummary.replaceChildren();
    manifestIssues.hidden = true;
    if (!cachedDigests || digestsStale) {
      const text = calculating ? "" : digestsStale ? strings.compareStale : strings.comparePending;
      manifestSummary.textContent = text;
      return text;
    }
    const report = verifyManifest(manifest, cachedDigests);
    const issues: string[] = [];
    for (const row of report.rows) {
      if (row.groupIndex !== null) {
        if (row.status === "ok") {
          matches.add(`${row.groupIndex}:${row.algo}`);
          setManifestBadge(row.groupIndex, strings.manifestBadgeOk, "success");
        } else if (row.status === "failed") setManifestBadge(row.groupIndex, strings.manifestBadgeFailed, "danger");
      }
      const issue = manifestIssue(row);
      if (issue) issues.push(issue);
    }
    for (const index of report.unlisted) {
      setManifestBadge(index, strings.manifestBadgeUnlisted, "");
      issues.push(formatString(strings.manifestRowUnlisted, cachedDigests[index].name ?? ""));
    }
    const { ok, failed, missing } = report.counts;
    const notChecked = report.counts.pending + report.counts.error + report.counts["no-algorithm"];
    const allOk = ok === report.rows.length && report.rows.length > 0;
    const text = allOk
      ? formatString(strings.manifestAllOk, ok)
      : formatString(strings.manifestSummary, ok, failed, missing, notChecked);
    manifestSummary.innerHTML = allOk ? ICON_MATCH : failed > 0 ? ICON_MISMATCH : "";
    manifestSummary.append(text);
    manifestSummary.classList.toggle("is-success", allOk);
    manifestSummary.classList.toggle("is-error", failed > 0);
    const shown = manifestIssueList(issues);
    manifestIssues.replaceChildren(...shown.map((line) => {
      const li = document.createElement("li");
      li.textContent = line;
      return li;
    }));
    manifestIssues.hidden = shown.length === 0;
    return text;
  }

  function setManifestName(text: string, isError: boolean) {
    if (!manifestNameEl) return;
    manifestNameEl.textContent = text;
    manifestNameEl.classList.toggle("is-error", isError);
  }

  async function loadManifest(file: File) {
    let parsed: Manifest | null = null;
    if (!hashManifestTooLarge(file.size)) {
      try {
        parsed = parseManifest(await file.text(), file.name);
      } catch {
        parsed = null;
      }
    }
    if (!parsed || parsed.entries.length === 0) {
      manifest = null;
      manifestSource = null;
      setManifestName(formatString(strings.manifestInvalid, file.name), true);
    } else {
      manifest = parsed;
      manifestSource = file;
      setManifestName(formatString(strings.manifestLoaded, file.name, parsed.entries.length), false);
      const add = algorithmsToSelect(parsed, selectedAlgos());
      if (add.length > 0) {
        for (const c of algoCheckboxes) if (add.includes(c.value)) c.checked = true;
        updateCount();
        saveSelection();
        invalidateDigests();
      }
    }
    if (manifestRemove) manifestRemove.hidden = false;
    renderComparison();
    renderFiles();
  }

  manifestFile?.addEventListener("change", () => {
    const file = manifestFile.files?.[0];
    manifestFile.value = "";
    if (file) void loadManifest(file);
  });
  manifestRemove?.addEventListener("click", () => {
    manifest = null;
    manifestSource = null;
    setManifestName("", false);
    manifestRemove.hidden = true;
    renderComparison();
    renderFiles();
    manifestFile?.focus();
  });

  expectedInput?.addEventListener("input", () => renderComparison());
  results?.addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement)?.closest?.<HTMLButtonElement>("[data-copy]");
    if (btn) void copyWithFeedback(btn, btn.dataset.copy ?? "", strings.copied);
  });
  exportBtn?.addEventListener("click", () => {
    if (!cachedDigests || calculating || digestsStale || !exportFormat || !exportBtn) return;
    const format = exportFormat.value as HashExportFormat;
    const name = `hash-results.${format}`;
    const type = HASH_EXPORT_TYPES[format];
    const text = exportHashResults(cachedDigests, format);
    const host = exportBtn.parentElement;
    // .txt routes to the log analyzer. Only csv and json keep an Open file with menu.
    if (host) clearResultOpenWith(host);
    if (host && (format === "csv" || format === "json")) {
      const blob = new Blob([text], { type });
      attachResultOpenWith(host, name, type, () => blob);
    }
    downloadText(text, name, type);
  });

  function setBusy(busy: boolean) {
    calculating = busy;
    if (calcBtn) {
      calcBtn.disabled = busy;
      calcBtn.setAttribute("aria-busy", String(busy));
    }
    if (cancelBtn) cancelBtn.hidden = !busy;
    for (const control of [textarea, fileInput, manifestFile, manifestRemove, algoSearch, resetBtn, exampleBtn, ...algoCheckboxes]) {
      if (control) control.disabled = busy;
    }
    inputHost?.setAttribute("aria-disabled", String(busy));
    fileList?.querySelectorAll<HTMLButtonElement>("button").forEach((button) => { button.disabled = busy; });
    updateExport();
  }

  function updateProgress(processed: number, total: number, elapsedMs: number) {
    const percent = total === 0 ? 100 : progressPercent(processed, total);
    if (progressFill) progressFill.style.width = `${percent}%`;
    progressBar?.setAttribute("aria-valuenow", String(Math.round(percent)));
    const speed = elapsedMs > 0 ? processed * 1000 / elapsedMs : 0;
    const remaining = processed >= total ? 0
      : calculating && speed > 0 ? (total - processed) / speed : Number.NaN;
    if (progressLabel) {
      progressLabel.textContent = formatString(strings.progressStats,
        formatBytes(processed), formatBytes(total), formatBytes(speed), formatMs(elapsedMs),
        formatDuration(remaining));
    }
  }

  async function handleCalculate() {
    if (calculating) return;
    clearError();
    const algos = selectedAlgos();
    if (algos.length === 0) {
      showError(strings.selectAtLeastOne);
      return;
    }
    const operation = startToolOperation("hash-calculator");
    setBusy(true);
    clearResults();
    const run = ++generation;
    const controller = new AbortController();
    abortController = controller;
    activeOperation = operation;
    const files = currentFiles.slice();
    const text = textarea?.value ?? "";
    const groups: HashResultGroup[] = files.length
      ? files.map((file) => ({ source: "file", name: file.name, bytes: file.size, status: "ready", elapsedMs: 0, hashes: [] }))
      : [{ source: "text", name: null, bytes: null, status: "ready", elapsedMs: 0, hashes: [] }];
    cachedDigests = groups;
    groups.forEach(renderResult);
    let total = groups.reduce((sum, group) => sum + (group.bytes ?? 0), 0);
    let processedBytes = 0;
    const start = performance.now();
    const split = separateWasmLoad("hash", {
      host: calcBtn?.closest<HTMLElement>(".ds-action-row"),
      label: strings.preparing,
      alreadyReady: hashModuleReady(),
      showFileWork(visible) {
        if (!progress) return;
        progress.hidden = !visible;
        if (!visible) return;
        if (progressBar) {
          progressBar.hidden = false;
          progressBar.classList.toggle("is-indeterminate", files.length === 0);
        }
        updateProgress(processedBytes, total, performance.now() - start);
      },
    });
    try {
      for (let index = 0; index < groups.length; index++) {
        const group = groups[index];
        if (controller.signal.aborted) {
          group.status = "canceled";
          renderResult(group, index);
          continue;
        }
        group.status = "hashing";
        const fileStart = performance.now();
        let fileProcessed = 0;
        renderResult(group, index);
        try {
          const onProgress = (info: ProgressInfo) => {
            if (generation !== run) return;
            split.onModuleReady();
            group.bytes = info.total;
            if (group.source === "text") total = info.total;
            fileProcessed = info.processed;
            progressBar?.classList.remove("is-indeterminate");
            updateProgress(processedBytes + info.processed, total, performance.now() - start);
          };
          const options = { signal: controller.signal, onProgress, onModuleReady: split.onModuleReady };
          group.hashes = files.length
            ? await hashFile(files[index], algos, options)
            : await hashText(algos, text, options);
          if (generation !== run) return;
          group.status = "done";
          fileProcessed = group.bytes ?? 0;
        } catch (error) {
          if (generation !== run) return;
          // hash-client terminates the worker on every failure, including a bad algorithm.
          split.drop();
          if (error instanceof WasmError && error.code === "aborted") {
            group.status = "canceled";
          } else {
            group.status = "error";
            group.error = localizeResourceError(error, strings)
              ?? `${strings.processingError} ${error instanceof Error ? error.message : String(error)}`;
          }
        }
        group.elapsedMs = performance.now() - fileStart;
        processedBytes += fileProcessed;
        renderResult(group, index);
        renderComparison();
        updateProgress(processedBytes, total, performance.now() - start);
      }
      if (generation === run && !controller.signal.aborted) {
        if (groups.some((group) => group.status === "error")) operation.fail("processing_error");
        else operation.complete();
      }
    } catch (error) {
      if (generation === run && !controller.signal.aborted) operation.fail("processing_error");
      throw error;
    } finally {
      split.finish();
      if (generation === run) {
        if (progressBar) progressBar.hidden = true;
        setBusy(false);
        updateProgress(processedBytes, total, performance.now() - start);
        abortController = null;
        if (activeOperation === operation) activeOperation = null;
        renderComparison();
        if (!controller.signal.aborted) revealOutput(output);
      }
    }
  }

  calcBtn?.addEventListener("click", handleCalculate);
  cancelBtn?.addEventListener("click", () => {
    activeOperation?.cancel();
    abortController?.abort();
  });
  clearBtn?.addEventListener("click", () => {
    generation++;
    abortController?.abort();
    abortController = null;
    setBusy(false);
    if (textarea) textarea.value = "";
    if (fileInput) fileInput.value = "";
    currentFiles.length = 0;
    renderFiles();
    clearResults();
    clearError();
    textarea?.focus();
  });

  algoList?.addEventListener("change", (e) => {
    const cb = (e.target as HTMLElement)?.closest?.("[data-hash-algo]");
    if (cb) {
      updateCount();
      if (e.isTrusted) saveSelection();
      invalidateDigests();
    }
  });
  algoSearch?.addEventListener("input", () => {
    const q = algoSearch.value.trim().toLowerCase();
    algoList?.querySelectorAll<HTMLElement>(".algo-item").forEach((item) => {
      const label = item.querySelector("span")?.textContent?.toLowerCase() ?? "";
      item.hidden = !label.includes(q);
    });
  });
  resetBtn?.addEventListener("click", () => setSelected(defaultSelection));
  setSelected(loadStoredAlgos() ?? defaultSelection);
  renderFiles();
  updateExport();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init, { once: true });
} else {
  init();
}
