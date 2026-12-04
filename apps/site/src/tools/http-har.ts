/**
 * HAR 1.2 import and export for the HTTP client (DOM-free; unit-tested in test/http-har.test.ts).
 * Import: `log.entries[].request` becomes one folder of saved requests: method, URL,
 * query string, headers and body. Cookie and Authorization are left out of the
 * request and are not copied into the cookie jar or the secret vault; the count
 * is reported. A file of exactly 16 MiB is still parsed; one extra byte is left unread.
 * Export writes the saved folder (or the whole tree) as a HAR a browser can open.
 * It does not read the cookie jar and does not sign or resolve `{{var}}`.
 */
import { basicAuthorization, effectiveAuth } from "./http-auth.ts";
import { paramsFromUrl } from "./http-curl.ts";
import type { HttpFormDataRow, HttpSavedFolder, HttpSavedRequest, HttpSavedRow, HttpWorkspace } from "./http-workspace.ts";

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

/**
 * Fixed clock so a saved request does not look like a capture taken "now".
 * HAR 1.2 requires `startedDateTime`; this export is the request as stored, not an exchange.
 */
const SAVED_REQUEST_TIME = "1970-01-01T00:00:00.000Z";

const RAW_MIME: Record<HttpSavedRequest["bodyFormat"], string> = {
  text: "text/plain",
  json: "application/json",
  html: "text/html",
  xml: "application/xml",
};

/** Enabled rows only. A disabled header is saved in the workspace but must not be sent. */
function enabledPairs(rows: readonly HttpSavedRow[] | undefined): { name: string; value: string }[] {
  return (rows ?? []).filter((row) => row.enabled && row.name).map((row) => ({ name: row.name, value: row.value }));
}

function withoutNamed(headers: { name: string; value: string }[], name: string): { name: string; value: string }[] {
  const lower = name.toLowerCase();
  return headers.filter((header) => header.name.toLowerCase() !== lower);
}

/**
 * Basic of the typed username and password, including a `{{secret:…}}`.
 * `basicAuthorization` refuses to encode a placeholder (the agent fills it at send time);
 * the downloaded HAR keeps the text the user typed, inside the Base64 value.
 */
function basicHeaderValue(username: string, password: string): string {
  const built = basicAuthorization(username, password);
  if ("header" in built) return built.header.value;
  const bytes = new TextEncoder().encode(`${built.agent.username}:${built.agent.password}`);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return `Basic ${btoa(binary)}`;
}

/**
 * Flattens auth that is already stored. OAuth needs a token request, and AWS SigV4
 * invents `X-Amz-*` plus a clock. HAR 1.2 has no auth object, so those stay unexpanded.
 * An empty bearer token is left alone so a header the user typed is not stripped.
 */
function applyStoredAuth(
  headers: { name: string; value: string }[],
  query: { name: string; value: string }[],
  request: HttpSavedRequest,
  workspace: HttpWorkspace,
): { headers: { name: string; value: string }[]; query: { name: string; value: string }[] } {
  const auth = effectiveAuth(workspace, request).auth;
  if (auth.type === "basic") {
    headers = [...withoutNamed(headers, "Authorization"), { name: "Authorization", value: basicHeaderValue(auth.username, auth.password) }];
  } else if (auth.type === "bearer") {
    if (auth.token !== "") {
      headers = [...withoutNamed(headers, "Authorization"), { name: "Authorization", value: `Bearer ${auth.token}` }];
    }
  } else if (auth.type === "apikey" && auth.key !== "") {
    if (auth.in === "header") headers = [...withoutNamed(headers, auth.key), { name: auth.key, value: auth.value }];
    else query = [...query, { name: auth.key, value: auth.value }];
  }
  return { headers, query };
}

/** Body as HAR postData. File rows keep the name only; the bytes are not in the workspace. */
function postDataOf(request: HttpSavedRequest): Record<string, unknown> | undefined {
  const mode = request.bodyMode ?? "raw";
  if (mode === "none") return undefined;
  if (mode === "raw") {
    if (!request.body && request.bodyMode === undefined) return undefined;
    return { mimeType: RAW_MIME[request.bodyFormat] ?? "text/plain", text: request.body };
  }
  if (mode === "urlencoded") {
    return {
      mimeType: "application/x-www-form-urlencoded",
      params: enabledPairs(request.urlencoded),
    };
  }
  if (mode === "formdata") {
    return {
      mimeType: "multipart/form-data",
      params: (request.formdata ?? []).filter((row) => row.enabled && (row.name || row.kind === "file")).map((row) => (
        row.kind === "file"
          ? { name: row.name, fileName: row.file?.name ?? "" }
          : { name: row.name, value: row.value }
      )),
    };
  }
  if (mode === "binary") {
    if (!request.binary?.name) return undefined;
    return {
      mimeType: request.binary.type || "application/octet-stream",
      params: [{ name: "file", fileName: request.binary.name }],
    };
  }
  if (mode === "graphql") {
    return {
      mimeType: "application/json",
      text: JSON.stringify({ query: request.graphql?.query ?? "", variables: request.graphql?.variables ?? "" }),
    };
  }
  return undefined;
}

/**
 * Requests in `parent`, child folders first (depth-first), then this level.
 * `parent` null is the whole tree. A folder export starts at that folder, so a
 * request outside it is left out and a request in a nested folder is included.
 */
function requestsIn(workspace: HttpWorkspace, parent: string | null): HttpSavedRequest[] {
  const out: HttpSavedRequest[] = [];
  for (const folder of workspace.folders.filter((entry) => entry.parentId === parent)) {
    out.push(...requestsIn(workspace, folder.id));
  }
  out.push(...workspace.requests.filter((entry) => entry.folderId === parent));
  return out;
}

function harEntry(workspace: HttpWorkspace, request: HttpSavedRequest): Record<string, unknown> {
  const applied = applyStoredAuth(enabledPairs(request.headers), enabledPairs(request.params), request, workspace);
  const post = postDataOf(request);
  return {
    startedDateTime: SAVED_REQUEST_TIME,
    time: 0,
    request: {
      method: request.method,
      url: request.url,
      httpVersion: "HTTP/1.1",
      cookies: [],
      headers: applied.headers,
      queryString: applied.query,
      ...(post ? { postData: post } : {}),
      headersSize: -1,
      bodySize: -1,
    },
    response: {
      status: 0,
      statusText: "",
      httpVersion: "HTTP/1.1",
      cookies: [],
      headers: [],
      content: { size: 0, mimeType: "" },
      redirectURL: "",
      headersSize: -1,
      bodySize: -1,
    },
    cache: {},
    timings: { send: 0, wait: 0, receive: 0 },
  };
}

/** HAR 1.2 log. The creator version is the field Chrome expects, not a release. */
function harLog(workspace: HttpWorkspace, requests: readonly HttpSavedRequest[]): Record<string, unknown> {
  return {
    log: {
      version: "1.2",
      creator: { name: "MyDevTools", version: "1.0" },
      entries: requests.map((request) => harEntry(workspace, request)),
    },
  };
}

/**
 * Exports a folder, or the whole tree when `folderId` is null, as HAR 1.2.
 * The cookie jar is not an argument: only headers the user saved are written.
 * `{{var}}` and `{{secret:…}}` stay as typed. The creator version is the HAR
 * field Chrome expects, not a MyDevTools release.
 */
export function exportHar(workspace: HttpWorkspace, folderId: string | null): Record<string, unknown> {
  return harLog(workspace, requestsIn(workspace, folderId));
}

/**
 * Exports one saved request as HAR 1.2. A missing id writes an empty log.
 * Folder auth still applies. The cookie jar is not read, and `{{var}}` plus
 * `{{secret:…}}` stay as typed, the same rules as a folder export.
 */
export function exportHarRequest(workspace: HttpWorkspace, requestId: string): Record<string, unknown> {
  return harLog(workspace, workspace.requests.filter((request) => request.id === requestId));
}
