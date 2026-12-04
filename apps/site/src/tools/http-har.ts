/**
 * HAR 1.2 import for the HTTP client (DOM-free; unit-tested in test/http-har.test.ts).
 * `log.entries[].request` becomes one folder of saved requests: method, URL,
 * query string, headers and body. Cookie and Authorization are left out of the
 * request and are not copied into the cookie jar or the secret vault; the count
 * is reported. A file of exactly 16 MiB is still parsed; one extra byte is left unread.
 */
import { paramsFromUrl } from "./http-curl.ts";
import type { HttpFormDataRow, HttpSavedFolder, HttpSavedRequest, HttpSavedRow } from "./http-workspace.ts";

/** A HAR log stays at or under 16 MiB. A larger drop is not imported. */
export const HAR_IMPORT_MAX_BYTES = 16 * 1024 * 1024;

/**
 * A HAR one byte over 16 MiB is refused before the file is read.
 * A file of exactly the cap is still parsed. Zero bytes are not this error.
 */
export function harTooLarge(fileSize: number): boolean {
  return fileSize > HAR_IMPORT_MAX_BYTES;
}

export class HarError extends Error {
  readonly code = "format";
  constructor() {
    super("format");
  }
}

export interface HarImport {
  folders: HttpSavedFolder[];
  requests: HttpSavedRequest[];
  /** Methods the client does not send; each request was saved as GET. */
  unsupported: string[];
  /** Cookie and Authorization headers that were not stored. */
  omittedHeaders: number;
  /** Multipart file names the HAR did not include; they must be picked again. */
  files: string[];
}

type Json = Record<string, unknown>;
const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];
/** Header names a browser HAR would otherwise save as a session. Compared case-insensitively. */
const OMITTED_HEADERS = new Set(["cookie", "authorization"]);
const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown): string => typeof value === "string" ? value : typeof value === "number" || typeof value === "boolean" ? String(value) : "";
const list = (value: unknown): unknown[] => Array.isArray(value) ? value : [];

function blankRequest(id: string, folderId: string): HttpSavedRequest {
  return {
    id, folderId, name: "", method: "GET", url: "", params: [], headers: [], body: "", bodyFormat: "text",
    bodyMode: "none", timeoutMs: 30000, followRedirects: false,
  };
}

function requestName(method: string, url: string): string {
  let path = url;
  try {
    const parsed = new URL(url);
    path = `${parsed.pathname}${parsed.search}`;
  } catch {
    /* A relative or invalid URL keeps the raw text. */
  }
  return `${method} ${path}`.trim().slice(0, 120) || method;
}

function headerRows(value: unknown): { rows: HttpSavedRow[]; omitted: number } {
  let omitted = 0;
  const rows: HttpSavedRow[] = [];
  for (const row of list(value).filter(isObject)) {
    const name = text(row.name);
    const valueText = text(row.value);
    if (!name && !valueText) continue;
    if (OMITTED_HEADERS.has(name.trim().toLowerCase())) {
      omitted++;
      continue;
    }
    rows.push({ name, value: valueText, enabled: true });
  }
  return { rows, omitted };
}

function queryRows(request: Json, url: string): HttpSavedRow[] {
  const listed = list(request.queryString).filter(isObject);
  if (listed.length === 0) return paramsFromUrl(url);
  return listed
    .map((row) => ({ name: text(row.name), value: text(row.value), enabled: true }))
    .filter((row) => row.name || row.value);
}

function decodePart(value: string): string {
  try {
    return decodeURIComponent(value.replace(/\+/g, " "));
  } catch {
    return value;
  }
}

function rowsFromEncoded(body: string): HttpSavedRow[] {
  const rows: HttpSavedRow[] = [];
  for (const part of body.split("&")) {
    if (!part) continue;
    const eq = part.indexOf("=");
    const name = decodePart(eq < 0 ? part : part.slice(0, eq));
    const value = eq < 0 ? "" : decodePart(part.slice(eq + 1));
    rows.push({ name, value, enabled: true });
  }
  return rows;
}

function bodyFormat(mime: string): HttpSavedRequest["bodyFormat"] {
  if (mime.includes("json")) return "json";
  if (mime.includes("xml")) return "xml";
  if (mime.includes("html")) return "html";
  return "text";
}

/** postData.text / params / mimeType. File params keep the name only; the bytes are not in the HAR. */
function applyBody(entry: HttpSavedRequest, post: unknown, files: string[]): void {
  if (!isObject(post)) return;
  const mime = text(post.mimeType).toLowerCase();
  const bodyText = text(post.text);
  const params = list(post.params).filter(isObject);
  if (mime.includes("multipart/form-data")) {
    entry.bodyMode = "formdata";
    entry.formdata = params.map((row): HttpFormDataRow => {
      const fileName = text(row.fileName);
      if (fileName) {
        files.push(fileName);
        return { name: text(row.name), value: "", enabled: true, kind: "file", file: null };
      }
      return { name: text(row.name), value: text(row.value), enabled: true, kind: "text" };
    });
    return;
  }
  if (mime.includes("application/x-www-form-urlencoded") || (params.length > 0 && !bodyText)) {
    entry.bodyMode = "urlencoded";
    entry.urlencoded = params.length
      ? params.map((row) => ({ name: text(row.name), value: text(row.value), enabled: true }))
      : rowsFromEncoded(bodyText);
    return;
  }
  if (!bodyText) return;
  entry.bodyMode = "raw";
  entry.body = bodyText;
  entry.bodyFormat = bodyFormat(mime);
}

/**
 * Converts a HAR log into one folder under `parentId`.
 * Entries without a method or a URL are skipped. An unknown method is saved as GET and listed in `unsupported`.
 */
export function importHar(input: unknown, parentId: string | null, newId: () => string, fallbackName: string): HarImport {
  if (!isObject(input) || !isObject(input.log) || !Array.isArray(input.log.entries)) throw new HarError();
  const folderId = newId();
  const folder: HttpSavedFolder = {
    id: folderId,
    name: fallbackName.trim() || "HAR",
    parentId,
    expanded: true,
  };
  const result: HarImport = { folders: [folder], requests: [], unsupported: [], omittedHeaders: 0, files: [] };
  const unsupported = new Set<string>();
  for (const entry of input.log.entries) {
    if (!isObject(entry) || !isObject(entry.request)) continue;
    const request = entry.request;
    const rawMethod = text(request.method).trim();
    const url = text(request.url).trim();
    if (!rawMethod || !url) continue;
    const method = rawMethod.toUpperCase();
    const saved = blankRequest(newId(), folderId);
    if (METHODS.includes(method)) saved.method = method;
    else {
      saved.method = "GET";
      unsupported.add(method);
    }
    saved.url = url;
    saved.name = requestName(saved.method, url);
    saved.params = queryRows(request, url);
    const headers = headerRows(request.headers);
    saved.headers = headers.rows;
    result.omittedHeaders += headers.omitted;
    applyBody(saved, request.postData, result.files);
    result.requests.push(saved);
  }
  result.unsupported = [...unsupported];
  return result;
}
