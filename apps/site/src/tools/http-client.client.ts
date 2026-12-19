import { formatBytes } from "@/lib/format";
import type { ResponseDrag } from "@/desktop/drop-data";
import { syncEmptyState } from "@/scripts/tool-ui";
import { loadEditorKit, type MdtEditor, type EditorLanguage } from "@/scripts/codemirror-loader";
import { formatResponseJson, isTextContentType, RESPONSE_PREVIEW_MAX_BYTES, responsePreviewTruncated, textDecoderFor } from "@/tools/http-response";
import { sanitizeHtml } from "@/tools/markdown-sanitize";
import {
  LocalAgentClient,
  LocalAgentError,
  base64ToBytes,
  bytesToBase64,
  mergeCapabilities,
  type LocalAgentHeader,
  type LocalHttpResponse,
  type LocalWebSocketLine,
  type VaultCertificateInfo,
} from "@/scripts/local-agent";
import { bindAgentPopover, onAgentSessionSaved } from "@/scripts/agent-popover";
import {
  HTTP_WORKSPACE_LOCATION_KEY,
  HTTP_WORKSPACE_STORAGE_KEY,
  appendHttpWorkspace,
  canMoveHttpWorkspaceItem,
  isHttpWorkspace,
  loadHttpWorkspace,
  mergeHttpWorkspaceConflict,
  moveHttpWorkspaceItem,
  readHttpWorkspaceLocation,
  removeHttpWorkspace,
  sameHttpWorkspaceContent,
  saveHttpWorkspace,
  writeHttpWorkspaceLocation,
  type HttpFileRef,
  type HttpSavedRequest,
  type HttpSavedFolder,
  type HttpSavedRow,
  type HttpWorkspace,
  type HttpWorkspaceItemKind,
  type HttpVersionChoice,
} from "@/tools/http-workspace";
import { AgentWorkspaceStore } from "@/tools/http-workspace-agent";
import { bindSecretsDialog, type SecretsDialogStrings } from "@/tools/http-secrets-dialog";
import {
  buildHttpRequest,
  DEFAULT_REQUEST_BODY_BYTES,
  effectiveAuth,
  HttpBuildError,
  oauthCacheKey,
  oauthTokenRequest,
  oauthTokenValid,
  parseOAuthToken,
  requestBodyTooLarge,
  type OAuthClientConfig,
  type BuildInput,
  type OAuthToken,
} from "@/tools/http-auth";
import { createAuthEditor } from "@/tools/http-auth-editor";
import { codeRequest, generateCode } from "@/tools/http-codegen";
import { CurlParseError, looksLikeCurl, parseCurl, type CurlImport } from "@/tools/http-curl";
import { bindCodeDialog, bindImportDialog } from "@/tools/http-curl-dialogs";
import { AgentHistoryBackend, historyEntry, HTTP_HISTORY_STORAGE_KEY, LocalHistoryBackend, mergeHistory, parseHistory,
  type HistoryBackend } from "@/tools/http-history";
import { runHttpRequest, scriptAssignedNames, type RunDeps } from "@/tools/http-run";
import { ScriptSandbox, ScriptTimeoutError } from "@/tools/http-script-sandbox";
import { bindScriptsEditor, bindTestsPanel, type ScriptResults, type ScriptsPanelStrings } from "@/tools/http-scripts-panel";
import { exampleFromResponse, responseFromExample } from "@/tools/http-examples";
import { bindRunnerDialog, type RunnerStrings } from "@/tools/http-runner-dialog";
import { bindHistoryPanel, type HistoryPanelStrings } from "@/tools/http-history-panel";
import {
  AgentCookieStore, applyCookieChanges, compactCookie, cookieExpired, HTTP_COOKIES_FEATURE, HTTP_COOKIES_PERSIST_KEY, HTTP_COOKIES_STORAGE_KEY,
  LocalCookieStore, nowSeconds, parseCookies, type CookieStore, type HttpCookie,
} from "@/tools/http-cookies";
import { bindCookiesDialog, cookieItem, type CookiesDialogStrings } from "@/tools/http-cookies-dialog";
import { openTabIds, requestFingerprint, tabAfterClose, withOpenTab } from "@/tools/http-tabs";
import { exportPostman, exportPostmanRequest, importPostman, PostmanError, postmanCollectionTooLarge, type PostmanImport } from "@/tools/http-postman";
import { exportHar, exportHarRequest, HarError, harTooLarge, importHar, type HarImport } from "@/tools/http-har";
import { bodyTexts, hasBody, type BodyFields } from "@/tools/http-body";
import { createFileField, FileStore } from "@/tools/http-file-field";
import { createFormDataEditor, createRowsEditor, type FormDataStrings } from "@/tools/http-rows-editor";
import { bindEnvironmentsDialog, bindFolderDialog, type ScopeDialogStrings } from "@/tools/http-scope-dialogs";
import { collectVariables, encodeQueryComponent, variableNames } from "@/tools/http-variables";
import {
  certificateFor, formatPhaseMs, HTTP_CLIENT_CERTIFICATES_FEATURE, HTTP_OPTIONS_FEATURE, proxyUrlError, timingPhases, transportFields,
} from "@/tools/http-transport-options";
import { bindClientSettingsDialog } from "@/tools/http-settings-dialog";
import { bindCertificatesSection, type CertificatesStrings } from "@/tools/http-certificates-section";
import {
  bindEventsView, bindSocketView, handshakeResponse, isWebSocketUrl, splitWebSocketProtocols, SSE_CAPABILITY, WEBSOCKET_CAPABILITY,
  type StreamStrings,
} from "@/tools/http-streams";

interface Strings extends StreamStrings, CookiesDialogStrings, CertificatesStrings, SecretsDialogStrings, ScopeDialogStrings, FormDataStrings, HistoryPanelStrings, ScriptsPanelStrings, RunnerStrings {
  LastResponse: string;
  Send: string;
  WebSocketConnect: string;
  ExampleSaved: string;
  ExampleTooLarge: string;
  ExampleBinary: string;
  ExampleLimit: string;
  ExampleLabel: string;
  MediaPreviewLabel: string;
  RunCollection: string;
  ScriptTimeout: string;
  ScriptRunning: string;
  RequestSkipped: string;
  BodyBinary: string;
  ErrorFileMissing: string;
  ErrorFileUnset: string;
  ErrorBinaryUnset: string;
  ErrorGraphqlVariables: string;
  ImportCurl: string;
  CurlImported: string;
  CurlIgnored: string;
  CurlFiles: string;
  CurlErrorNotCurl: string;
  CurlErrorNoUrl: string;
  CurlErrorQuote: string;
  CodeCopied: string;
  ImportPostman: string;
  ImportHar: string;
  HarImported: string;
  HarErrorFormat: string;
  HarOmittedHeaders: string;
  HarUnsupported: string;
  ExportPostman: string;
  ExportHar: string;
  PostmanImported: string;
  PostmanEnvironmentImported: string;
  PostmanScripts: string;
  PostmanUnsupported: string;
  PostmanErrorFormat: string;
  PostmanErrorVersion: string;
  PostmanUntitled: string;
  CloseTab: string;
  UnsavedChanges: string;
  AuthInheritFrom: string;
  AuthInheritNone: string;
  AuthTokenFetching: string;
  AuthTokenReady: string;
  AuthTokenReadyNoExpiry: string;
  NoEnvironment: string;
  FolderSettings: string;
  UnresolvedVariables: string;
  ErrorAuthIncomplete: string;
  ErrorAwsSecret: string;
  ErrorOAuthToken: string;
  Lang: string;
  phrases: Record<string, string>;
  ResponseBody: string;
  EditorLoadError: string;
  BodyLabel: string;
  InvalidJson: string;
  BodyEditorError: string;
  ConnectionNotSaved: string;
  HtmlPreviewError: string;
  Connected: string;
  NotConnected: string;
  Disconnected: string;
  Connecting: string;
  Sending: string;
  Canceled: string;
  ResponseSummary: string;
  PrivateAllowed: string;
  PrivateBlocked: string;
  DownloadName: string;
  BinaryPreview: string;
  NoResponse: string;
  PreviewTruncated?: string;
  ErrorHeaders: string;
  ErrorUrl: string;
  ErrorBodyLimit: string;
  ErrorGeneric: string;
  SavedRequests: string;
  NewRequest: string;
  RequestName: string;
  UntitledRequest: string;
  RenameRequest: string;
  DeleteRequestConfirm: string;
  DeleteRequest: string;
  NewFolder: string;
  FolderName: string;
  RenameFolder: string;
  DeleteFolder: string;
  DeleteFolderConfirm: string;
  MoveItem: string;
  RootFolder: string;
  SelectFolder: string;
  ResizeSidebar: string;
  FolderNameRequired: string;
  WorkspacePrivacy: string;
  WorkspaceSaveError: string;
  WorkspaceLoadError: string;
  WorkspacePrivacyAgent: string;
  WorkspaceAgentLocked: string;
  WorkspaceAgentRepair: string;
  WorkspaceAgentLoadError: string;
  WorkspaceAgentSaveError: string;
  WorkspaceAgentMoved: string;
  WorkspaceMerged: string;
  WorkspaceImportedFolder: string;
  AgentConnectedShort: string;
  AgentDisconnectedShort: string;
  AgentSettings: string;
  TimingDns: string;
  TimingConnect: string;
  TimingTls: string;
  TimingFirstByte: string;
  TimingDownload: string;
  TimingOther: string;
  TimingTotal: string;
  ConnectionVersion: string;
  ConnectionRemote: string;
  ConnectionTls: string;
  ConnectionCertificate: string;
  CertificateVerified: string;
  CertificateNotVerified: string;
  ConnectionRedirects: string;
  ConnectionClientCertificate: string;
  ClientSettings: string;
  CookiesMenu: string;
  ProxyUrlInvalid: string;
  [key: `Error_${string}`]: string;
}

/** How Send follows an open WebSocket: the handshake, frames, then its end. */
interface StreamHooks {
  opened(response: LocalHttpResponse, protocol: string | null): void;
  line(line: LocalWebSocketLine): void;
  ended(error: unknown): void;
}

function readStrings(root: HTMLElement): Strings | null {
  const island = root.parentElement?.querySelector<HTMLScriptElement>("[data-http-strings]");
  if (!island) return null;
  try {
    return JSON.parse(island.textContent || "{}") as Strings;
  } catch {
    return null;
  }
}


function safeFilename(headers: LocalAgentHeader[], fallback: string): string {
  const disposition = headers.find((header) => header.name.toLowerCase() === "content-disposition")?.value;
  const utf8 = disposition && /filename\*=UTF-8''([^;]+)/iu.exec(disposition)?.[1];
  const basic = disposition && /filename\s*=\s*(?:"([^"]+)"|([^;\s]+))/iu.exec(disposition);
  let candidate = fallback;
  try {
    candidate = utf8 ? decodeURIComponent(utf8) : (basic?.[1] || basic?.[2] || fallback);
  } catch {
    candidate = fallback;
  }
  const cleaned = candidate.replace(/[\\/:*?"<>|\u0000-\u001f]/gu, "_").trim();
  return cleaned.slice(0, 180) || fallback;
}

function requestId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function createBlankRequest(folderId: string | null = null): HttpSavedRequest {
  return {
    id: requestId(),
    folderId,
    name: "",
    method: "GET",
    url: "",
    params: [],
    headers: [],
    body: "",
    bodyFormat: "text",
    bodyMode: "none",
    timeoutMs: 30000,
    followRedirects: false,
  };
}

function init(): void {
  const root = document.querySelector<HTMLElement>("[data-http-client]");
  if (!root || root.dataset.bound === "true") return;
  root.dataset.bound = "true";
  const strings = readStrings(root);
  if (!strings) return;

  const code = root.querySelector<HTMLInputElement>("[data-http-code]");
  const connect = root.querySelector<HTMLButtonElement>("[data-http-connect]");
  const disconnect = root.querySelector<HTMLButtonElement>("[data-http-disconnect]");
  const agentMeta = root.querySelector<HTMLElement>("[data-http-agent-meta]");
  const agentVersion = root.querySelector<HTMLElement>("[data-http-agent-version]");
  const capabilitiesLabel = root.querySelector<HTMLElement>("[data-http-capabilities]");
  const connectionStatus = root.querySelector<HTMLElement>("[data-http-connection-status]");
  const connectionError = root.querySelector<HTMLElement>("[data-http-connection-error]");
  const connectionState = root.querySelector<HTMLElement>("[data-http-connection-state]");
  const agentSettings = root.querySelector<HTMLDetailsElement>("[data-http-agent-settings]");
  const requestName = root.querySelector<HTMLInputElement>("[data-http-request-name]");
  const savedList = root.querySelector<HTMLElement>("[data-http-saved-list]");
  const newRequest = root.querySelector<HTMLButtonElement>("[data-http-new]");
  const newFolder = root.querySelector<HTMLButtonElement>("[data-http-new-folder]");
  const treeMenuButton = root.querySelector<HTMLButtonElement>("[data-http-tree-menu-button]");
  const treeMenu = root.querySelector<HTMLElement>("[data-http-tree-menu]");
  const moveDialog = root.querySelector<HTMLDialogElement>("[data-http-move-dialog]");
  const moveDestination = root.querySelector<HTMLSelectElement>("[data-http-move-destination]");
  const moveConfirm = root.querySelector<HTMLButtonElement>("[data-http-move-confirm]");
  const secretsButton = root.querySelector<HTMLButtonElement>("[data-http-secrets]")!;
  const secretsDialog = root.querySelector<HTMLDialogElement>("[data-http-secrets-dialog]")!;
  const envActive = root.querySelector<HTMLSelectElement>("[data-http-env-active]")!;
  const envOpen = root.querySelector<HTMLButtonElement>("[data-http-env-open]")!;
  const envDialog = root.querySelector<HTMLDialogElement>("[data-http-env-dialog]")!;
  const folderDialog = root.querySelector<HTMLDialogElement>("[data-http-folder-dialog]")!;
  const authHost = root.querySelector<HTMLElement>("[data-http-auth-host]")!;
  const bodyMode = root.querySelector<HTMLSelectElement>("[data-http-body-mode]")!;
  const bodyRawTools = root.querySelector<HTMLElement>("[data-http-body-raw-tools]")!;
  const bodySections = [...root.querySelectorAll<HTMLElement>("[data-http-body-section]")];
  const bodyMark = root.querySelector<HTMLElement>("[data-http-body-mark]")!;
  const graphqlQuery = root.querySelector<HTMLTextAreaElement>("[data-http-graphql-query]")!;
  const graphqlVariables = root.querySelector<HTMLTextAreaElement>("[data-http-graphql-variables]")!;
  const authMark = root.querySelector<HTMLElement>("[data-http-auth-mark]")!;
  const variablesWarning = root.querySelector<HTMLElement>("[data-http-variables-warning]")!;
  const sidebarResizer = root.querySelector<HTMLElement>("[data-http-sidebar-resizer]");
  const workspaceLoadError = root.querySelector<HTMLElement>("[data-http-workspace-load-error]");
  const workspaceSaveError = root.querySelector<HTMLElement>("[data-http-workspace-save-error]");
  const workspaceStatus = root.querySelector<HTMLElement>("[data-http-workspace-status]")!;
  const workspacePrivacy = root.querySelector<HTMLElement>("[data-http-workspace-privacy]")!;
  const method = root.querySelector<HTMLSelectElement>("[data-http-method]");
  const requestUrl = root.querySelector<HTMLInputElement>("[data-http-url]");
  const rowTemplate = root.querySelector<HTMLTemplateElement>("[data-http-row-template]");
  const requestBody = root.querySelector<HTMLTextAreaElement>("[data-http-body]");
  const bodyFormat = root.querySelector<HTMLSelectElement>("[data-http-body-format]")!;
  const formatJson = root.querySelector<HTMLButtonElement>("[data-http-format-json]")!;
  const bodyHost = root.querySelector<HTMLElement>("[data-http-body-editor]")!;
  const bodyError = root.querySelector<HTMLElement>("[data-http-body-error]")!;
  const bodyEditorError = root.querySelector<HTMLElement>("[data-http-body-editor-error]")!;
  const storageWarning = root.querySelector<HTMLElement>("[data-http-storage-warning]")!;
  const timeout = root.querySelector<HTMLInputElement>("[data-http-timeout]");
  const redirects = root.querySelector<HTMLInputElement>("[data-http-redirects]");
  const verifyTls = root.querySelector<HTMLInputElement>("[data-http-verify-tls]")!;
  const useCookies = root.querySelector<HTMLInputElement>("[data-http-use-cookies]")!;
  const httpVersion = root.querySelector<HTMLSelectElement>("[data-http-version]")!;
  const send = root.querySelector<HTMLButtonElement>("[data-http-send]");
  const cancel = root.querySelector<HTMLButtonElement>("[data-http-cancel]");
  const requestStatus = root.querySelector<HTMLElement>("[data-http-request-status]");
  const requestError = root.querySelector<HTMLElement>("[data-http-request-error]");
  const output = root.querySelector<HTMLElement>("[data-http-output]");
  const result = root.querySelector<HTMLElement>("[data-http-result]");
  const responseStatus = root.querySelector<HTMLElement>("[data-http-response-status]");
  const responseTime = root.querySelector<HTMLElement>("[data-http-response-time]");
  const responseSize = root.querySelector<HTMLElement>("[data-http-response-size]");
  const responseUrl = root.querySelector<HTMLElement>("[data-http-response-url]");
  const responseHeaders = root.querySelector<HTMLElement>("[data-http-response-headers]");
  const responsePreview = root.querySelector<HTMLElement>("[data-http-response-preview]");
  const responseMeta = root.querySelector<HTMLElement>("[data-http-response-meta]");
  const responseType = root.querySelector<HTMLElement>("[data-http-response-type]");
  const editorHost = root.querySelector<HTMLElement>("[data-http-response-editor]");
  const editorError = root.querySelector<HTMLElement>("[data-http-editor-error]");
  const prettyButton = root.querySelector<HTMLButtonElement>('[data-http-view="pretty"]');
  const rawButton = root.querySelector<HTMLButtonElement>('[data-http-view="raw"]');
  const htmlButton = root.querySelector<HTMLButtonElement>('[data-http-view="html"]')!;
  const htmlPreview = root.querySelector<HTMLElement>("[data-http-html-preview]")!;
  const htmlFrame = root.querySelector<HTMLIFrameElement>("[data-http-html-frame]")!;
  const download = root.querySelector<HTMLButtonElement>("[data-http-download]");
  const mediaButton = root.querySelector<HTMLButtonElement>('[data-http-view="media"]')!;
  const mediaPreview = root.querySelector<HTMLElement>("[data-http-media-preview]")!;
  const searchBody = root.querySelector<HTMLButtonElement>("[data-http-search-body]")!;
  const examplesBar = root.querySelector<HTMLElement>("[data-http-examples-bar]")!;
  const examplesSelect = root.querySelector<HTMLSelectElement>("[data-http-examples]")!;
  const exampleDelete = root.querySelector<HTMLButtonElement>("[data-http-example-delete]")!;
  const exampleSave = root.querySelector<HTMLButtonElement>("[data-http-example-save]")!;
  if (!code || !connect || !disconnect || !agentMeta || !agentVersion || !connectionStatus
    || !connectionError || !connectionState || !agentSettings || !requestName || !savedList || !newRequest
    || !newFolder || !treeMenuButton || !treeMenu || !moveDialog || !moveDestination || !moveConfirm
    || !sidebarResizer || !workspaceLoadError || !workspaceSaveError || !method || !requestUrl
    || !rowTemplate || !requestBody || !timeout || !redirects || !send || !cancel || !requestStatus || !requestError
    || !output || !result || !responseStatus || !responseTime || !responseSize || !responseUrl || !responseHeaders
    || !responsePreview || !download || !responseMeta || !responseType || !editorHost || !editorError
    || !prettyButton || !rawButton) return;

  const client = new LocalAgentClient();
  const popover = bindAgentPopover(agentSettings);
  /** The request in flight; `streaming` once its event stream or WebSocket is open. */
  let active: { id: string; abort: AbortController; streaming?: boolean } | null = null;
  let responseBlob: Blob | null = null;
  let responseName = "response.bin";
  let responseEditor: MdtEditor | null = null;
  let editorLanguage: EditorLanguage | null = null;
  let previewRevision = 0;
  let rawPreview = "";
  let prettyPreview: string | null = null;
  let sourceLanguage: EditorLanguage = "text";
  let htmlSource: string | null = null;
  /** Object URL of an image or PDF response for the Preview view. */
  let mediaUrl: string | null = null;
  let mediaKind: "image" | "pdf" | null = null;
  /** Id of the saved example on screen instead of the last response. */
  let shownExample: string | null = null;
  let bodyEditor: MdtEditor | null = null;
  let bodyRevision = 0;
  let mountedBodyLanguage: EditorLanguage | null = null;
  const s = strings;
  const timingTab = root.querySelector<HTMLButtonElement>("#http-response-timing-tab")!;
  const cookiesTab = root.querySelector<HTMLButtonElement>("#http-response-cookies-tab")!;
  const cookiesCount = root.querySelector<HTMLElement>("[data-http-response-cookies-count]")!;
  const responseCookies = root.querySelector<HTMLUListElement>("[data-http-response-cookies]")!;
  const responseCookiesEmpty = root.querySelector<HTMLElement>("[data-http-response-cookies-empty]")!;
  const manageCookies = root.querySelector<HTMLButtonElement>("[data-http-cookies-manage]")!;
  const responseBodyTab = root.querySelector<HTMLButtonElement>("#http-response-body-tab")!;
  const sendLabel = root.querySelector<HTMLElement>("[data-http-send-label]")!;
  const streamTab = (name: string) => ({
    tab: root.querySelector<HTMLButtonElement>(`#http-response-${name}-tab`)!,
    count: root.querySelector<HTMLElement>(`[data-http-${name}-count]`)!,
    list: root.querySelector<HTMLOListElement>(`[data-http-${name}-list]`)!,
    state: root.querySelector<HTMLElement>(`[data-http-${name}-state]`)!,
    truncated: root.querySelector<HTMLElement>(`[data-http-${name}-truncated]`)!,
  });
  const eventsView = bindEventsView(streamTab("events"), s);
  const socketView = bindSocketView({
    ...streamTab("messages"),
    form: root.querySelector<HTMLFormElement>("[data-http-socket-form]")!,
    message: root.querySelector<HTMLTextAreaElement>("[data-http-socket-message]")!,
    kind: root.querySelector<HTMLSelectElement>("[data-http-socket-kind]")!,
    sendButton: root.querySelector<HTMLButtonElement>("[data-http-socket-send]")!,
    closeButton: root.querySelector<HTMLButtonElement>("[data-http-socket-close]")!,
    error: root.querySelector<HTMLElement>("[data-http-socket-error]")!,
  }, s, {
    send: async (message) => {
      if (active?.streaming) await client.sendWebSocket(active.id, message);
    },
    close: async () => {
      if (active?.streaming) await client.closeWebSocket(active.id, 1000);
    },
    errorText: (error) => errorText(error),
  });
  const eventsTab = root.querySelector<HTMLButtonElement>("#http-response-events-tab")!;
  const messagesTab = root.querySelector<HTMLButtonElement>("#http-response-messages-tab")!;
  const codeText = (code: string): string => s[`Error_${code}`] || s.ErrorGeneric;
  const timingList = root.querySelector<HTMLElement>("[data-http-timing-list]")!;
  const connectionList = root.querySelector<HTMLElement>("[data-http-connection]")!;
  const PHASE_LABELS = {
    dns: s.TimingDns, connect: s.TimingConnect, tls: s.TimingTls, firstByte: s.TimingFirstByte, download: s.TimingDownload, other: s.TimingOther,
  } as const;
  const loadedWorkspace = loadHttpWorkspace();
  /** `agent` once the workspace moved to the agent vault; the browser then keeps no copy. */
  let storage = readHttpWorkspaceLocation();
  let agentStore: AgentWorkspaceStore | null = null;
  let attaching = false;
  const workspaceChannel = typeof BroadcastChannel === "function" ? new BroadcastChannel("mdt.http-workspace") : null;
  let workspace: HttpWorkspace = loadedWorkspace.workspace ?? {
    v: 1,
    selectedId: "",
    requests: [],
    folders: [],
    selectedFolderId: null,
    sidebarWidth: 240,
  };
  if (!workspace.requests.length) {
    const initial = createBlankRequest();
    workspace.selectedId = initial.id;
    workspace.requests.push(initial);
  }
  type TreeTarget = { kind: "root" } | { kind: HttpWorkspaceItemKind; id: string };
  type TreeAction = "new-request" | "new-folder" | "import-curl" | "import-postman" | "import-har" | "export-postman" | "export-har" | "run" | "cookies" | "client-settings" | "settings" | "rename"
    | "move" | "delete";
  let workspaceDirty = false;
  let currentRequest = workspace.requests.find((request) => request.id === workspace.selectedId)!;
  let treeSelection: TreeTarget = { kind: "request", id: currentRequest.id };
  /** Request content as storage last confirmed it, for the tabs' unsaved mark. */
  let savedFingerprints = new Map<string, string>();
  /** Fingerprints of the workspace waiting in the agent queue; confirmed when the queue empties. */
  let queuedFingerprints: Map<string, string> | null = null;
  const fingerprints = (source: HttpWorkspace): Map<string, string> =>
    new Map(source.requests.map((request) => [request.id, requestFingerprint(request)]));
  savedFingerprints = fingerprints(workspace);
  /** Last response per open tab, kept in page memory only. */
  const tabResponses = new Map<string, { response: LocalHttpResponse; scripts: ScriptResults | null }>();
  let activeTabId: string | null = null;
  let menuTarget: TreeTarget | null = null;
  let menuReturnFocus: HTMLElement | null = null;
  let moveTarget: Exclude<TreeTarget, { kind: "root" }> | null = null;
  let moveReturnFocus: HTMLElement | null = null;
  let dragItem: Exclude<TreeTarget, { kind: "root" }> | null = null;
  let dragHoverTimer = 0;
  let dragHoverFolderId: string | null = null;
  let markedDropTarget: HTMLElement | null = null;
  let saveTimer = 0;
  const responseUi = {
    output,
    result,
    meta: responseMeta,
    type: responseType,
    prettyButton,
    rawButton,
    status: responseStatus,
    time: responseTime,
    size: responseSize,
    url: responseUrl,
    headers: responseHeaders,
    preview: responsePreview,
    editorHost,
    editorError,
    download,
    requestStatus,
    requestError,
  };
  const workspaceUi = {
    root,
    strings: s,
    requestName,
    method,
    requestUrl,
    requestBody,
    timeout,
    redirects,
    savedList,
    newRequest,
    newFolder,
    treeMenuButton,
    treeMenu,
    moveDialog,
    moveDestination,
    moveConfirm,
    sidebarResizer,
    loadError: workspaceLoadError,
    saveError: workspaceSaveError,
  };

  const bindTable = (kind: "params" | "headers", onChange?: () => void) => {
    const body = root.querySelector<HTMLTableSectionElement>(`[data-http-table="${kind}"] tbody`)!;
    const count = root.querySelector<HTMLElement>(`[data-http-${kind}-count]`)!;
    const add = root.querySelector<HTMLButtonElement>(`[data-http-add-row="${kind}"]`)!;
    const rows: {
      enabled: HTMLInputElement;
      key: HTMLInputElement;
      value: HTMLInputElement;
      element: HTMLTableRowElement;
      dirty: boolean;
    }[] = [];
    const read = (): LocalAgentHeader[] => {
      const entries: LocalAgentHeader[] = [];
      for (const row of rows) {
        if (row.enabled.checked && (row.key.value !== "" || row.value.value !== "")) {
          entries.push({ name: row.key.value, value: row.value.value });
        }
      }
      return entries;
    };
    const readAll = (): HttpSavedRow[] => {
      const entries: HttpSavedRow[] = [];
      for (const row of rows) {
        if (row.dirty || row.key.value !== "" || row.value.value !== "") {
          entries.push({ name: row.key.value, value: row.value.value, enabled: row.enabled.checked });
        }
      }
      return entries;
    };
    const updateCount = (): void => {
      let size = 0;
      for (const row of rows) {
        if (row.enabled.checked && (row.key.value !== "" || row.value.value !== "")) size++;
      }
      count.textContent = size ? String(size) : "";
    };
    const append = (entry?: HttpSavedRow) => {
      const element = rowTemplate.content.firstElementChild!.cloneNode(true) as HTMLTableRowElement;
      const row = {
        enabled: element.querySelector<HTMLInputElement>("[data-row-enabled]")!,
        key: element.querySelector<HTMLInputElement>("[data-row-key]")!,
        value: element.querySelector<HTMLInputElement>("[data-row-value]")!,
        element,
        dirty: entry !== undefined,
      };
      row.enabled.checked = entry?.enabled ?? true;
      row.key.value = entry?.name ?? "";
      row.value.value = entry?.value ?? "";
      rows.push(row);
      body.append(element);
      element.addEventListener("input", () => {
        row.dirty = true;
        if (rows.at(-1) === row && (row.key.value || row.value.value || !row.enabled.checked)) append();
        updateCount();
        onChange?.();
      });
      element.querySelector("[data-row-remove]")!.addEventListener("click", () => {
        const index = rows.indexOf(row);
        rows.splice(index, 1);
        element.remove();
        if (!rows.length || rows.at(-1)?.dirty) append();
        rows[Math.min(index, rows.length - 1)]!.key.focus();
        updateCount();
        onChange?.();
      });
      return row;
    };
    add.addEventListener("click", () => {
      const last = rows.at(-1);
      (last && !last.dirty && !last.key.value && !last.value.value ? last : append()).key.focus();
    });
    const replace = (entries: Iterable<HttpSavedRow>): void => {
      rows.length = 0;
      body.replaceChildren();
      for (const entry of entries) append(entry);
      append();
      updateCount();
    };
    append();
    return { read, readAll, replace };
  };
  const paramsTable = bindTable("params", () => {
    const url = requestUrl.value;
    const hashAt = url.indexOf("#");
    const fragment = hashAt < 0 ? "" : url.slice(hashAt);
    const base = (hashAt < 0 ? url : url.slice(0, hashAt)).split("?", 1)[0]!;
    // Encoded by hand so `{{var}}` and `{{secret:name}}` stay readable in the URL.
    const query = paramsTable.read()
      .map(({ name, value }) => `${encodeQueryComponent(name)}=${encodeQueryComponent(value)}`).join("&");
    requestUrl.value = `${base}${query ? `?${query}` : ""}${fragment}`;
    updateSelectedListEntry();
    scheduleWorkspaceSave();
  });
  const headersTable = bindTable("headers", scheduleWorkspaceSave);
  const scriptsEditor = bindScriptsEditor(root, {
    strings: s, onChange: scheduleWorkspaceSave,
    onSubmit: () => { if (!send.disabled) send.click(); },
  });
  const testsPanel = bindTestsPanel(root, s);
  const scriptSandbox = new ScriptSandbox();

  /** OAuth 2.0 client-credentials tokens by config; kept in page memory only, never saved. */
  const oauthTokens = new Map<string, OAuthToken>();
  const requestAuth = createAuthEditor(s, "http-auth", () => {
    currentRequest.auth = requestAuth.get();
    scheduleWorkspaceSave();
  }, () => { void refreshRequestToken(); });
  authHost.replaceChildren(requestAuth.element);

  /** Picked body files, in page memory only; the workspace keeps their names. */
  const bodyFiles = new FileStore();
  async function readBodyFile(ref: HttpFileRef, limit: number): Promise<Uint8Array | null> {
    const file = bodyFiles.get(ref);
    if (!file) return null;
    // Checked before reading, so a large file is never loaded into memory.
    if (requestBodyTooLarge(file.size, limit)) throw new HttpBuildError("body_limit");
    return new Uint8Array(await file.arrayBuffer());
  }

  const codeOpen = root.querySelector<HTMLButtonElement>("[data-http-code-open]")!;
  const codeDialog = bindCodeDialog(root.querySelector<HTMLDialogElement>("[data-http-code-dialog]")!, s.CodeCopied, async (language) => {
    const signsBody = effectiveAuth(workspace, currentRequest).auth.type === "awsv4";
    try {
      const built = await buildHttpRequest(currentBuildInput({
        // Snippets name files; only a SigV4 signature needs their bytes.
        readFile: (ref) => signsBody ? readBodyFile(ref, client.info?.limits.maxRequestBodyBytes ?? DEFAULT_REQUEST_BODY_BYTES) : Promise.resolve(new Uint8Array()),
        // A snippet never fetches a token: a cached one or a placeholder.
        oauthToken: async (config) => {
          const cached = oauthTokens.get(oauthCacheKey(config));
          return oauthTokenValid(cached) ? cached : { accessToken: "<access-token>", tokenType: "Bearer", expiresAt: null };
        },
      }));
      return generateCode(language, codeRequest(built, requestTimeout(), workspaceUi.redirects.checked,
        { verifyTls: verifyTls.checked, httpVersion: httpVersion.value as HttpVersionChoice }));
    } catch (error) {
      throw new Error(buildErrorText(error));
    }
  });
  codeOpen.addEventListener("click", () => codeDialog.open(codeOpen));
  const urlencodedRows = createRowsEditor(s, "x-www-form-urlencoded", scheduleWorkspaceSave);
  const formdataRows = createFormDataEditor(s, "form-data", bodyFiles, scheduleWorkspaceSave);
  const binaryFile = createFileField(s, bodyFiles, s.BodyBinary, scheduleWorkspaceSave);
  root.querySelector("[data-http-body-urlencoded]")!.replaceChildren(urlencodedRows.element);
  root.querySelector("[data-http-body-formdata]")!.replaceChildren(formdataRows.element);
  root.querySelector("[data-http-body-binary]")!.replaceChildren(binaryFile.element);
  for (const field of [graphqlQuery, graphqlVariables]) field.addEventListener("input", scheduleWorkspaceSave);

  /** Body of the open request as edited, in every mode (only the chosen one is sent). */
  function currentBodyFields(): BodyFields {
    if (bodyEditor && !bodyHost.hidden) workspaceUi.requestBody.value = bodyEditor.getValue();
    return {
      body: workspaceUi.requestBody.value,
      bodyFormat: bodyFormat.value as HttpSavedRequest["bodyFormat"],
      bodyMode: bodyMode.value as NonNullable<HttpSavedRequest["bodyMode"]>,
      urlencoded: urlencodedRows.read(),
      formdata: formdataRows.read(),
      binary: binaryFile.get(),
      graphql: { query: graphqlQuery.value, variables: graphqlVariables.value },
    };
  }

  /** The open request as the builder takes it; send and the Code window add file and token access. */
  const currentBuildInput = (access: Pick<BuildInput, "readFile" | "oauthToken">): BuildInput => ({
    method: workspaceUi.method.value,
    url: workspaceUi.requestUrl.value,
    headers: headersTable.read(),
    ...currentBodyFields(),
    auth: effectiveAuth(workspace, currentRequest).auth,
    scope: collectVariables(workspace, currentRequest.folderId),
    ...access,
  });
  const requestTimeout = (): number =>
    Math.max(100, Math.min(client.info?.limits.maxTimeoutMs ?? 120000, Number(workspaceUi.timeout.value) || 30000));

  /** Shows the section of the chosen body mode; raw keeps its format select and editor. */
  function showBodyMode(): void {
    const mode = bodyMode.value;
    for (const section of bodySections) section.hidden = section.dataset.httpBodySection !== mode;
    bodyRawTools.hidden = mode !== "raw";
    const panel = workspaceUi.root.querySelector<HTMLElement>("#http-request-body-panel");
    if (mode === "raw" && panel && !panel.hidden) void mountBodyEditor();
  }
  bodyMode.addEventListener("change", () => {
    showBodyMode();
    scheduleWorkspaceSave();
  });
  const scopeOptions = {
    strings: s,
    workspace: () => workspace,
    newId: requestId,
    changed: () => {
      renderEnvironmentSwitcher();
      scheduleWorkspaceSave();
    },
  };
  const environments = bindEnvironmentsDialog(envDialog, scopeOptions);
  const folderSettings = bindFolderDialog(folderDialog, scopeOptions);
  const settingsDialog = root.querySelector<HTMLDialogElement>("[data-http-settings-dialog]")!;
  /** Vault client certificates, kept to pick one per request host. */
  let clientCertificates: VaultCertificateInfo[] = [];
  const certificatesAvailable = (): boolean => client.connected && client.capabilities.includes("vault.secrets")
    && !!client.info?.features?.includes(HTTP_CLIENT_CERTIFICATES_FEATURE);
  const certificatesSection = bindCertificatesSection(settingsDialog, {
    client, strings: s, errorText: (error) => errorText(error), requestUrl: () => workspaceUi.requestUrl.value,
    changed: (list) => { clientCertificates = list; },
  });
  const clientSettings = bindClientSettingsDialog(settingsDialog, {
    strings: s, workspace: () => workspace, changed: scheduleWorkspaceSave,
    opened: () => { void certificatesSection.refresh(certificatesAvailable()); },
  });
  /** Loads the certificate list quietly after connecting; the window shows errors. */
  async function loadClientCertificates(): Promise<void> {
    if (!certificatesAvailable()) {
      clientCertificates = [];
      return;
    }
    try {
      clientCertificates = await client.listCertificates();
    } catch {
      clientCertificates = [];
    }
  }

  /** Environment select in the request header: none or one of the workspace environments. */
  function renderEnvironmentSwitcher(): void {
    const list = workspace.environments ?? [];
    if (workspace.activeEnvironmentId && !list.some((entry) => entry.id === workspace.activeEnvironmentId)) {
      workspace.activeEnvironmentId = null;
    }
    envActive.replaceChildren(new Option(s.NoEnvironment, ""),
      ...list.map((entry) => new Option(entry.name || s.NewEnvironmentName, entry.id)));
    envActive.value = workspace.activeEnvironmentId ?? "";
  }
  envActive.addEventListener("change", () => {
    workspace.activeEnvironmentId = envActive.value || null;
    scheduleWorkspaceSave();
  });
  envOpen.addEventListener("click", () => environments.open(envOpen, workspace.activeEnvironmentId ?? null));

  const AUTH_TYPE_LABELS: Record<string, string> = {
    none: s.AuthNone, basic: s.AuthBasic, bearer: s.AuthBearer, apikey: s.AuthApiKey, oauth2: s.AuthOAuth2, awsv4: s.AuthAwsV4,
  };
  let hintFrame = 0;
  function queueHintRefresh(): void {
    if (hintFrame) return;
    hintFrame = requestAnimationFrame(() => {
      hintFrame = 0;
      refreshRequestHints();
    });
  }

  /** Inherited-auth note, the Auth tab mark and the list of `{{vars}}` with no value. */
  function refreshRequestHints(): void {
    renderOpenTabs();
    sendLabel.textContent = isWebSocketUrl(workspaceUi.requestUrl.value) ? s.WebSocketConnect : s.Send;
    const own = requestAuth.get();
    const { auth, source } = effectiveAuth(workspace, { auth: own, folderId: currentRequest.folderId });
    if (own.type === "inherit") {
      const folder = source.kind === "folder" ? workspace.folders.find((entry) => entry.id === source.id) : undefined;
      requestAuth.setNote(folder
        ? s.AuthInheritFrom.replace("{name}", folder.name).replace("{type}", AUTH_TYPE_LABELS[auth.type] ?? auth.type)
        : s.AuthInheritNone);
    } else {
      requestAuth.setNote("");
    }
    authMark.textContent = auth.type === "none" ? "" : "●";
    const scope = collectVariables(workspace, currentRequest.folderId);
    const scripts = scriptsEditor.get();
    const assigned = scriptAssignedNames(workspace, { ...currentRequest, ...(scripts ? { scripts } : { scripts: undefined }) });
    const body = currentBodyFields();
    bodyMark.textContent = hasBody(body) ? "●" : "";
    const texts = [workspaceUi.requestUrl.value, ...bodyTexts(body), ...headersTable.readAll().filter((row) => row.enabled)
      .flatMap((row) => [row.name, row.value]), ...Object.values(auth).filter((value) => typeof value === "string")];
    const missing = [...new Set(texts.flatMap(variableNames))]
      .filter((name) => !scope.has(name) && !assigned.has(name) && !["$guid", "$timestamp", "$isoTimestamp", "$randomInt"].includes(name));
    if (missing.length) {
      showMessage(variablesWarning, s.UnresolvedVariables.replace("{names}", missing.map((name) => `{{${name}}}`).join(", ")));
    } else {
      hideMessage(variablesWarning);
    }
  }

  function tokenStatusText(token: OAuthToken): string {
    if (token.expiresAt === null) return s.AuthTokenReadyNoExpiry;
    const time = new Intl.DateTimeFormat(s.Lang, { hour: "2-digit", minute: "2-digit" }).format(token.expiresAt);
    return s.AuthTokenReady.replace("{time}", time);
  }

  /** Cached token or a new one from the token URL, requested through the agent. */
  async function oauthToken(config: OAuthClientConfig, options: { force?: boolean; signal?: AbortSignal } = {}): Promise<OAuthToken> {
    const key = oauthCacheKey(config);
    const cached = oauthTokens.get(key);
    if (!options.force && oauthTokenValid(cached)) return cached;
    const tokenRequest = oauthTokenRequest(config);
    let url: URL;
    try {
      url = new URL(tokenRequest.url);
      if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("scheme");
    } catch {
      throw new HttpBuildError("oauth_token", s.ErrorUrl);
    }
    const response = await client.request({
      id: requestId(),
      method: "POST",
      url: url.href,
      headers: tokenRequest.headers,
      bodyBase64: bytesToBase64(new TextEncoder().encode(tokenRequest.body)),
      timeoutMs: 30000,
      followRedirects: false,
      ...(tokenRequest.basicAuth ? { basicAuth: tokenRequest.basicAuth } : {}),
    }, options.signal);
    const token = parseOAuthToken(response.status, new TextDecoder().decode(base64ToBytes(response.bodyBase64)));
    oauthTokens.set(key, token);
    return token;
  }

  /** «Get new token» on the request's own OAuth settings. */
  async function refreshRequestToken(): Promise<void> {
    const auth = requestAuth.get();
    if (auth.type !== "oauth2" || active) return;
    const scope = collectVariables(workspace, currentRequest.folderId);
    requestAuth.setTokenStatus(s.AuthTokenFetching);
    try {
      // The builder resolves variables and checks required fields, then asks for the token.
      await buildHttpRequest({
        method: "GET", url: "https://token.invalid/", headers: [], body: "", bodyFormat: "text", auth, scope,
        oauthToken: async (config) => {
          const token = await oauthToken(config, { force: true });
          requestAuth.setTokenStatus(tokenStatusText(token));
          return token;
        },
      });
    } catch (error) {
      requestAuth.setTokenStatus(buildErrorText(error), true);
    }
  }

  function buildErrorText(error: unknown): string {
    if (!(error instanceof HttpBuildError)) return errorText(error);
    switch (error.code) {
      case "url": return s.ErrorUrl;
      case "headers": return s.ErrorHeaders;
      case "auth_incomplete": return s.ErrorAuthIncomplete;
      case "aws_secret": return s.ErrorAwsSecret;
      case "file_missing": return s.ErrorFileMissing.replace("{name}", error.message);
      case "file_unset": return error.message === "file_unset" ? s.ErrorBinaryUnset : s.ErrorFileUnset.replace("{name}", error.message);
      case "body_limit": return s.ErrorBodyLimit;
      case "graphql_variables": return s.ErrorGraphqlVariables;
      default: return s.ErrorOAuthToken.replace("{detail}", error.message === "oauth_token" ? s.ErrorGeneric : error.message);
    }
  }
  requestUrl.addEventListener("input", () => {
    const beforeFragment = requestUrl.value.split("#", 1)[0]!;
    const queryAt = beforeFragment.indexOf("?");
    const parsed: HttpSavedRow[] = [];
    for (const [name, value] of new URLSearchParams(queryAt < 0 ? "" : beforeFragment.slice(queryAt + 1))) {
      parsed.push({ name, value, enabled: true });
    }
    const merged: HttpSavedRow[] = [];
    let parsedIndex = 0;
    for (const row of paramsTable.readAll()) {
      if (!row.enabled) merged.push(row);
      else if (parsedIndex < parsed.length) merged.push(parsed[parsedIndex++]!);
    }
    while (parsedIndex < parsed.length) merged.push(parsed[parsedIndex++]!);
    paramsTable.replace(merged);
    updateSelectedListEntry();
    scheduleWorkspaceSave();
  });
  const mountBodyEditor = async (): Promise<void> => {
    const revision = ++bodyRevision;
    const language = bodyFormat.value as EditorLanguage;
    formatJson.disabled = language !== "json";
    bodyError.hidden = true;
    if (bodyEditor && mountedBodyLanguage === language && !bodyHost.hidden) {
      bodyEditor.view.requestMeasure();
      return;
    }
    // Keep the plain input live during loading, including language switches.
    if (bodyEditor && !bodyHost.hidden) requestBody.value = bodyEditor.getValue();
    bodyHost.hidden = true;
    requestBody.hidden = false;
    bodyEditorError.hidden = true;
    try {
      const kit = await loadEditorKit();
      if (revision !== bodyRevision) return;
      const mount = document.createElement("div");
      mount.style.height = "100%";
      let hydrating = true;
      const editor = await kit.createEditor(mount, {
        language, label: strings.BodyLabel, hintId: "http-body-hint", phrases: strings.phrases,
        onSubmit: () => { if (!send.disabled) send.click(); },
        onChange: () => {
          requestBody.value = editor.getValue();
          bodyError.hidden = true;
          if (!hydrating) scheduleWorkspaceSave();
        },
      });
      if (revision !== bodyRevision) {
        editor.view.destroy();
        return;
      }
      editor.setValue(requestBody.value);
      hydrating = false;
      bodyEditor?.view.destroy();
      bodyEditor = editor;
      mountedBodyLanguage = language;
      bodyHost.replaceChildren(mount);
      bodyHost.hidden = false;
      requestBody.hidden = true;
      editor.view.requestMeasure();
    } catch {
      if (revision !== bodyRevision) return;
      bodyEditor?.view.destroy();
      bodyEditor = null;
      mountedBodyLanguage = null;
      bodyEditorError.textContent = strings.BodyEditorError;
      bodyEditorError.hidden = false;
    }
  };
  bodyFormat.addEventListener("change", () => {
    scheduleWorkspaceSave();
    void mountBodyEditor();
  });
  requestBody.addEventListener("input", () => {
    bodyError.hidden = true;
    scheduleWorkspaceSave();
  });
  formatJson.addEventListener("click", () => {
    const formatted = formatResponseJson(requestBody.value);
    bodyError.hidden = formatted !== null;
    if (formatted === null) {
      bodyError.textContent = strings.InvalidJson;
      return;
    }
    requestBody.value = formatted;
    if (bodyEditor && !bodyHost.hidden) {
      bodyEditor.setValue(formatted);
      bodyEditor.focus();
    }
    scheduleWorkspaceSave();
  });

  const showPreview = async (mode: "pretty" | "raw" | "html" | "media"): Promise<void> => {
    const revision = ++previewRevision;
    const renderHtml = mode === "html" && htmlSource !== null;
    const renderMedia = mode === "media" && mediaUrl !== null;
    const formatted = mode === "pretty" && prettyPreview !== null;
    const text = formatted ? prettyPreview! : rawPreview;
    const language: EditorLanguage = formatted ? "json" : sourceLanguage;
    prettyButton.setAttribute("aria-pressed", String(formatted));
    rawButton.setAttribute("aria-pressed", String(!formatted && !renderHtml && !renderMedia));
    htmlButton.setAttribute("aria-pressed", String(renderHtml));
    mediaButton.setAttribute("aria-pressed", String(renderMedia));
    htmlPreview.hidden = !renderHtml;
    mediaPreview.hidden = !renderMedia;
    searchBody.hidden = true;
    if (renderMedia) {
      editorError.hidden = true;
      editorHost.hidden = true;
      responsePreview.hidden = true;
      if (!mediaPreview.firstElementChild) {
        // An <img> never runs SVG scripts; the PDF blob is typed application/pdf, so it opens in the viewer, not as a page.
        const element = mediaKind === "pdf" ? document.createElement("iframe") : document.createElement("img");
        element.src = mediaUrl!;
        if (element instanceof HTMLIFrameElement) element.title = s.MediaPreviewLabel;
        else element.alt = s.MediaPreviewLabel;
        mediaPreview.replaceChildren(element);
      }
      return;
    }
    if (renderHtml) {
      editorError.hidden = true;
      editorHost.hidden = true;
      responsePreview.hidden = true;
      if (!htmlFrame.hasAttribute("srcdoc")) {
        try {
          // Reuse the inert allowlist sanitizer, then remove navigation URLs.
          // An opaque sandbox + restrictive CSP are independent backstops.
          const fragment = sanitizeHtml(htmlSource!);
          for (const element of fragment.querySelectorAll("[href], [src], [cite]")) {
            element.removeAttribute("href");
            element.removeAttribute("src");
            element.removeAttribute("cite");
          }
          const holder = document.createElement("template");
          holder.content.append(fragment);
          htmlFrame.srcdoc = `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'none'; form-action 'none'; style-src 'unsafe-inline'"><meta charset="utf-8"><style>body{font:14px/1.5 system-ui,sans-serif;padding:16px;overflow-wrap:anywhere}pre{white-space:pre-wrap}table{border-collapse:collapse}td,th{border:1px solid #ccc;padding:6px}img{max-width:100%}</style>${holder.innerHTML}`;
        } catch {
          htmlPreview.hidden = true;
          htmlButton.setAttribute("aria-pressed", "false");
          rawButton.setAttribute("aria-pressed", "true");
          responsePreview.textContent = rawPreview;
          responsePreview.hidden = false;
          editorError.textContent = strings.HtmlPreviewError;
          editorError.hidden = false;
        }
      }
      return;
    }
    editorError.hidden = true;
    responsePreview.textContent = text;
    responsePreview.hidden = false;
    editorHost.hidden = true;
    try {
      if (!responseEditor || editorLanguage !== language) {
        const kit = await loadEditorKit();
        if (revision !== previewRevision) return;
        const mount = document.createElement("div");
        mount.style.height = "100%";
        const editor = await kit.createEditor(mount, {
          language,
          label: strings.ResponseBody,
          phrases: strings.phrases,
          readOnly: true,
        });
        if (revision !== previewRevision) {
          editor.view.destroy();
          return;
        }
        responseEditor?.view.destroy();
        editorHost.replaceChildren(mount);
        responseEditor = editor;
        editorLanguage = language;
      }
      responseEditor.setValue(text);
      editorHost.hidden = false;
      responsePreview.hidden = true;
      searchBody.hidden = false;
      responseEditor.view.requestMeasure();
    } catch {
      if (revision !== previewRevision) return;
      responsePreview.textContent = rawPreview;
      prettyButton.setAttribute("aria-pressed", "false");
      rawButton.setAttribute("aria-pressed", "true");
      editorError.textContent = strings.EditorLoadError;
      editorError.hidden = false;
    }
  };
  prettyButton.addEventListener("click", () => { void showPreview("pretty"); });
  rawButton.addEventListener("click", () => { void showPreview("raw"); });
  htmlButton.addEventListener("click", () => { void showPreview("html"); });
  mediaButton.addEventListener("click", () => { void showPreview("media"); });
  searchBody.addEventListener("click", () => responseEditor?.openSearch());
  for (const tablist of root.querySelectorAll<HTMLElement>("[data-http-tabs]")) {
    const tabs = [...tablist.querySelectorAll<HTMLButtonElement>(':scope > [role="tab"]')];
    const activate = (next: HTMLButtonElement, moveFocus: boolean): void => {
      for (const tab of tabs) {
        const selected = tab === next;
        tab.setAttribute("aria-selected", String(selected));
        tab.tabIndex = selected ? 0 : -1;
        const panelId = tab.getAttribute("aria-controls");
        const panel = panelId ? document.getElementById(panelId) : null;
        if (panel && root.contains(panel)) panel.hidden = !selected;
      }
      if (moveFocus) next.focus();
      if (next.id === "http-request-body-tab" && bodyMode.value === "raw") void mountBodyEditor();
      if (next.id === "http-request-scripts-tab") scriptsEditor.mount();
    };
    tablist.addEventListener("click", (event) => {
      if (!(event.target instanceof Element)) return;
      const tab = event.target.closest<HTMLButtonElement>('[role="tab"]');
      if (tab && tabs.includes(tab)) activate(tab, false);
    });
    tablist.addEventListener("keydown", (event) => {
      if (!(event.target instanceof Element)) return;
      const current = event.target.closest<HTMLButtonElement>('[role="tab"]');
      const index = current ? tabs.indexOf(current) : -1;
      if (index < 0) return;
      let next = index;
      if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (index + 1) % tabs.length;
      else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (index - 1 + tabs.length) % tabs.length;
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = tabs.length - 1;
      else return;
      event.preventDefault();
      const target = tabs[next];
      if (target) activate(target, true);
    });
  }

  const hideMessage = (element: HTMLElement): void => {
    element.hidden = true;
    element.textContent = "";
  };
  const showMessage = (element: HTMLElement, message: string): void => {
    element.textContent = message;
    element.hidden = false;
  };

  function captureCurrentRequest(): void {
    const timeoutValue = Number(workspaceUi.timeout.value);
    currentRequest.name = workspaceUi.requestName.value;
    currentRequest.method = workspaceUi.method.value;
    currentRequest.url = workspaceUi.requestUrl.value;
    currentRequest.params = paramsTable.readAll();
    currentRequest.headers = headersTable.readAll();
    Object.assign(currentRequest, currentBodyFields());
    currentRequest.timeoutMs = Number.isFinite(timeoutValue) ? timeoutValue : 30000;
    currentRequest.followRedirects = workspaceUi.redirects.checked;
    if (verifyTls.checked) delete currentRequest.verifyTls;
    else currentRequest.verifyTls = false;
    if (useCookies.checked) delete currentRequest.useCookies;
    else currentRequest.useCookies = false;
    if (httpVersion.value === "http1" || httpVersion.value === "http2") currentRequest.httpVersion = httpVersion.value;
    else delete currentRequest.httpVersion;
    currentRequest.auth = requestAuth.get();
    const scripts = scriptsEditor.get();
    if (scripts) currentRequest.scripts = scripts;
    else delete currentRequest.scripts;
  }

  function saveWorkspaceNow(): boolean {
    window.clearTimeout(saveTimer);
    saveTimer = 0;
    if (!workspaceDirty) return true;
    captureCurrentRequest();
    if (storage === "agent") {
      // Not attached yet: edits stay in memory and are merged when the agent opens.
      if (!agentStore) return true;
      if (!isHttpWorkspace(workspace)) {
        showMessage(workspaceUi.saveError, workspaceUi.strings.WorkspaceAgentSaveError);
        return false;
      }
      agentStore.queue(workspace);
      queuedFingerprints = fingerprints(workspace);
      workspaceDirty = false;
      void flushAgentWorkspace();
      return true;
    }
    if (!saveHttpWorkspace(workspace)) {
      showMessage(workspaceUi.saveError, workspaceUi.strings.WorkspaceSaveError);
      return false;
    }
    workspaceDirty = false;
    savedFingerprints = fingerprints(workspace);
    renderOpenTabs();
    hideMessage(workspaceUi.saveError);
    hideMessage(workspaceUi.loadError);
    return true;
  }

  function scheduleWorkspaceSave(): void {
    queueHintRefresh();
    workspaceDirty = true;
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(saveWorkspaceNow, 250);
  }

  function updateSelectedListEntry(): void {
    let item: HTMLButtonElement | null = null;
    for (const candidate of workspaceUi.savedList.querySelectorAll<HTMLButtonElement>("[data-http-saved-id]")) {
      if (candidate.dataset.httpSavedId === currentRequest.id) {
        item = candidate;
        break;
      }
    }
    if (!item) return;
    item.title = workspaceUi.requestUrl.value;
    item.querySelector<HTMLElement>(".http-saved-method")!.textContent = workspaceUi.method.value;
    item.querySelector<HTMLElement>(".http-saved-name")!.textContent =
      workspaceUi.requestName.value.trim() || workspaceUi.strings.UntitledRequest;
  }

  function folderGroups(): Map<string | null, HttpSavedFolder[]> {
    const groups = new Map<string | null, HttpSavedFolder[]>();
    for (const folder of workspace.folders) {
      const siblings = groups.get(folder.parentId);
      if (siblings) siblings.push(folder);
      else groups.set(folder.parentId, [folder]);
    }
    return groups;
  }

  function expandFolderAncestors(folderId: string | null): boolean {
    let changed = false;
    let nextId = folderId;
    while (nextId !== null) {
      const folder = workspace.folders.find((candidate) => candidate.id === nextId);
      if (!folder) break;
      if (!folder.expanded) {
        folder.expanded = true;
        changed = true;
      }
      nextId = folder.parentId;
    }
    return changed;
  }

  function targetEquals(left: TreeTarget, right: TreeTarget): boolean {
    return left.kind === right.kind && (left.kind === "root" || (right.kind !== "root" && left.id === right.id));
  }

  function targetFromElement(element: Element | null): TreeTarget | null {
    const item = element?.closest<HTMLElement>("[data-http-item-kind][data-http-item-id]");
    if (item && workspaceUi.savedList.contains(item)) {
      const kind = item.dataset.httpItemKind;
      const id = item.dataset.httpItemId;
      if ((kind === "folder" || kind === "request") && id) return { kind, id };
    }
    const toggle = element?.closest<HTMLElement>("[data-http-folder-toggle]");
    const folderId = toggle?.dataset.httpFolderToggle;
    return toggle && workspaceUi.savedList.contains(toggle) && folderId
      ? { kind: "folder", id: folderId }
      : null;
  }

  function targetExists(target: TreeTarget): boolean {
    if (target.kind === "root") return true;
    return target.kind === "folder"
      ? workspace.folders.some((folder) => folder.id === target.id)
      : workspace.requests.some((request) => request.id === target.id);
  }

  function itemForTarget(target: TreeTarget): HTMLButtonElement | null {
    if (target.kind === "root") return null;
    for (const item of workspaceUi.savedList.querySelectorAll<HTMLButtonElement>("[data-http-item-kind]")) {
      if (item.dataset.httpItemKind === target.kind && item.dataset.httpItemId === target.id) return item;
    }
    return null;
  }

  function parentForTarget(target: TreeTarget): string | null {
    if (target.kind === "folder") return target.id;
    if (target.kind === "request") {
      return workspace.requests.find((request) => request.id === target.id)?.folderId ?? null;
    }
    return null;
  }

  function selectTreeItem(item: HTMLButtonElement): void {
    const target = targetFromElement(item);
    if (!target) return;
    treeSelection = target;
    for (const candidate of workspaceUi.savedList.querySelectorAll<HTMLButtonElement>('[role="treeitem"]')) {
      const selected = candidate === item;
      candidate.tabIndex = selected ? 0 : -1;
      candidate.setAttribute("aria-selected", String(selected));
    }
    item.focus();
  }

  function createRequestTreeItem(request: HttpSavedRequest, level: number): HTMLLIElement {
    const row = document.createElement("li");
    row.setAttribute("role", "none");
    const item = document.createElement("button");
    const target: TreeTarget = { kind: "request", id: request.id };
    const selected = targetEquals(treeSelection, target);
    item.type = "button";
    item.className = "http-saved-item";
    item.dataset.httpItemKind = "request";
    item.dataset.httpItemId = request.id;
    item.dataset.httpSavedId = request.id;
    item.setAttribute("role", "treeitem");
    item.setAttribute("aria-level", String(level));
    item.setAttribute("aria-selected", String(selected));
    item.tabIndex = selected ? 0 : -1;
    item.title = request.url;
    item.disabled = active !== null;
    item.draggable = active === null;
    if (dragItem && targetEquals(dragItem, target)) item.classList.add("is-dragging");
    const requestIcon = document.createElement("span");
    requestIcon.className = "http-request-icon";
    requestIcon.setAttribute("aria-hidden", "true");
    const methodLabel = document.createElement("span");
    methodLabel.className = "http-saved-method";
    methodLabel.textContent = request.method;
    const nameLabel = document.createElement("span");
    nameLabel.className = "http-saved-name";
    nameLabel.textContent = request.name.trim() || workspaceUi.strings.UntitledRequest;
    item.append(requestIcon, methodLabel, nameLabel);
    item.addEventListener("click", () => {
      if (active) return;
      const previousSelection = treeSelection;
      treeSelection = target;
      switchRequest(request.id);
      if (currentRequest.id !== request.id) {
        treeSelection = previousSelection;
        return;
      }
      workspace.selectedFolderId = null;
      renderSavedList(target);
      scheduleWorkspaceSave();
    });
    row.append(item);
    return row;
  }

  function setFolderExpanded(folder: HttpSavedFolder, expanded: boolean, focusTarget?: TreeTarget): void {
    if (active || folder.expanded === expanded || !saveWorkspaceNow()) return;
    const previous = folder.expanded;
    folder.expanded = expanded;
    workspaceDirty = true;
    renderSavedList(focusTarget);
    if (!saveWorkspaceNow()) {
      folder.expanded = previous;
      workspaceDirty = false;
      renderSavedList(focusTarget);
    }
  }
  function appendTreeChildren(
    parentId: string | null,
    container: HTMLUListElement,
    level: number,
    folderMap: ReadonlyMap<string | null, HttpSavedFolder[]>,
    requestsByFolder: ReadonlyMap<string | null, HttpSavedRequest[]>,
  ): void {
    const childFolders = folderMap.get(parentId);
    if (childFolders) {
      for (const folder of childFolders) {
        const folderTarget: TreeTarget = { kind: "folder", id: folder.id };
        const selected = targetEquals(treeSelection, folderTarget);
        const folderItem = document.createElement("li");
        folderItem.setAttribute("role", "none");
        const row = document.createElement("div");
        row.className = "http-tree-row";
        const toggle = document.createElement("button");
        toggle.type = "button";
        toggle.className = "http-folder-toggle";
        toggle.dataset.httpFolderToggle = folder.id;
        toggle.setAttribute("aria-expanded", String(folder.expanded));
        toggle.setAttribute("aria-label", folder.name);
        toggle.tabIndex = -1;
        toggle.disabled = active !== null;
        toggle.addEventListener("click", () => {
          setFolderExpanded(folder, !folder.expanded, folderTarget);
        });
        const select = document.createElement("button");
        select.type = "button";
        select.className = "http-folder-select";
        select.dataset.httpItemKind = "folder";
        select.dataset.httpItemId = folder.id;
        select.dataset.httpFolderId = folder.id;
        select.setAttribute("role", "treeitem");
        select.setAttribute("aria-level", String(level));
        select.setAttribute("aria-expanded", String(folder.expanded));
        select.setAttribute("aria-selected", String(selected));
        select.setAttribute("aria-label", `${workspaceUi.strings.SelectFolder}: ${folder.name}`);
        select.tabIndex = selected ? 0 : -1;
        select.title = folder.name;
        select.disabled = active !== null;
        select.draggable = active === null;
        if (dragItem && targetEquals(dragItem, folderTarget)) select.classList.add("is-dragging");
        const folderIcon = document.createElement("span");
        folderIcon.className = "http-folder-icon";
        folderIcon.setAttribute("aria-hidden", "true");
        const name = document.createElement("span");
        name.className = "http-folder-name";
        name.textContent = folder.name;
        select.append(folderIcon, name);
        select.addEventListener("click", () => {
          if (active) return;
          treeSelection = folderTarget;
          workspace.selectedFolderId = folder.id;
          renderSavedList(folderTarget);
          scheduleWorkspaceSave();
        });
        row.append(toggle, select);
        folderItem.append(row);
        container.append(folderItem);
        if (folder.expanded) {
          const children = document.createElement("ul");
          children.className = "http-tree-group http-tree-children";
          children.setAttribute("role", "group");
          appendTreeChildren(folder.id, children, level + 1, folderMap, requestsByFolder);
          folderItem.append(children);
        }
      }
    }
    const childRequests = requestsByFolder.get(parentId);
    if (childRequests) {
      for (const request of childRequests) container.append(createRequestTreeItem(request, level));
    }
  }

  function expandFolderDuringDrag(folder: HttpSavedFolder): void {
    const target: TreeTarget = { kind: "folder", id: folder.id };
    const select = itemForTarget(target);
    const row = select?.parentElement;
    const folderItem = row?.parentElement;
    const toggle = row?.querySelector<HTMLButtonElement>("[data-http-folder-toggle]");
    if (active || folder.expanded || !select || !toggle || !(folderItem instanceof HTMLLIElement)
      || !saveWorkspaceNow()) return;
    const folderMap = folderGroups();
    const requestsByFolder = new Map<string | null, HttpSavedRequest[]>();
    for (const request of workspace.requests) {
      const siblings = requestsByFolder.get(request.folderId);
      if (siblings) siblings.push(request);
      else requestsByFolder.set(request.folderId, [request]);
    }
    const children = document.createElement("ul");
    children.className = "http-tree-group http-tree-children";
    children.setAttribute("role", "group");
    const level = Number(select.getAttribute("aria-level")) || 1;
    folder.expanded = true;
    toggle.setAttribute("aria-expanded", "true");
    select.setAttribute("aria-expanded", "true");
    appendTreeChildren(folder.id, children, level + 1, folderMap, requestsByFolder);
    folderItem.append(children);
    workspaceDirty = true;
    if (!saveWorkspaceNow()) {
      folder.expanded = false;
      toggle.setAttribute("aria-expanded", "false");
      select.setAttribute("aria-expanded", "false");
      children.remove();
      workspaceDirty = false;
    }
  }

  function renderSavedList(focusTarget?: TreeTarget): void {
    const focusedBefore = targetFromElement(document.activeElement);
    const restoreTarget = focusTarget ?? focusedBefore;
    const folderMap = folderGroups();
    const requestsByFolder = new Map<string | null, HttpSavedRequest[]>();
    for (const request of workspace.requests) {
      const siblings = requestsByFolder.get(request.folderId);
      if (siblings) siblings.push(request);
      else requestsByFolder.set(request.folderId, [request]);
    }
    if (!targetExists(treeSelection)) treeSelection = { kind: "request", id: currentRequest.id };
    const tree = document.createElement("ul");
    tree.className = "http-tree-group";
    tree.setAttribute("role", "tree");
    tree.setAttribute("aria-label", workspaceUi.strings.SavedRequests);
    appendTreeChildren(null, tree, 1, folderMap, requestsByFolder);
    workspaceUi.savedList.replaceChildren(tree);
    const tabStop = itemForTarget(treeSelection)
      ?? workspaceUi.savedList.querySelector<HTMLButtonElement>('[role="treeitem"]');
    if (tabStop && !workspaceUi.savedList.querySelector('[role="treeitem"][tabindex="0"]')) tabStop.tabIndex = 0;
    if (restoreTarget) (itemForTarget(restoreTarget) ?? tabStop ?? workspaceUi.savedList).focus();
    renderOpenTabs();
  }

  function moveTreeItem(
    target: Exclude<TreeTarget, { kind: "root" }>,
    parentId: string | null,
    focusAfter = true,
  ): void {
    if (active || !saveWorkspaceNow() || !canMoveHttpWorkspaceItem(workspace, target.kind, target.id, parentId)) return;
    const source = target.kind === "folder"
      ? workspace.folders.find((folder) => folder.id === target.id)
      : workspace.requests.find((request) => request.id === target.id);
    if (!source) return;
    const previousParent = target.kind === "folder"
      ? (source as HttpSavedFolder).parentId
      : (source as HttpSavedRequest).folderId;
    const expandedBefore = new Map(workspace.folders.map((folder) => [folder.id, folder.expanded] as const));
    const previousSelection = treeSelection;
    const previousSelectedFolderId = workspace.selectedFolderId;
    if (!moveHttpWorkspaceItem(workspace, target.kind, target.id, parentId)) return;
    expandFolderAncestors(parentId);
    treeSelection = target;
    workspace.selectedFolderId = target.kind === "folder" ? target.id : null;
    workspaceDirty = true;
    renderSavedList(focusAfter ? target : undefined);
    if (!saveWorkspaceNow()) {
      if (target.kind === "folder") (source as HttpSavedFolder).parentId = previousParent;
      else (source as HttpSavedRequest).folderId = previousParent;
      for (const folder of workspace.folders) {
        const expanded = expandedBefore.get(folder.id);
        if (expanded !== undefined) folder.expanded = expanded;
      }
      treeSelection = previousSelection;
      workspace.selectedFolderId = previousSelectedFolderId;
      workspaceDirty = false;
      renderSavedList(focusAfter ? previousSelection : undefined);
    }
  }

  function clearDropMarker(): void {
    markedDropTarget?.classList.remove("is-drop-valid", "is-drop-invalid");
    markedDropTarget = null;
  }

  function clearDragHover(): void {
    window.clearTimeout(dragHoverTimer);
    dragHoverTimer = 0;
    dragHoverFolderId = null;
  }

  function finishDragging(): void {
    clearDragHover();
    clearDropMarker();
    dragItem = null;
    for (const item of workspaceUi.savedList.querySelectorAll(".is-dragging")) item.classList.remove("is-dragging");
  }

  workspaceUi.savedList.addEventListener("dragstart", (event) => {
    if (active || !(event.target instanceof Element)) {
      event.preventDefault();
      return;
    }
    const target = targetFromElement(event.target);
    if (!target || target.kind === "root") {
      event.preventDefault();
      return;
    }
    dragItem = target;
    event.dataTransfer?.setData("application/x-mdt-http-workspace-item", "internal");
    if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
    itemForTarget(target)?.classList.add("is-dragging");
  });
  workspaceUi.savedList.addEventListener("dragend", finishDragging);
  document.addEventListener("dragend", finishDragging);
  workspaceUi.savedList.addEventListener("dragover", (event) => {
    if (!dragItem || !(event.target instanceof Element)) return;
    event.preventDefault();
    const overTarget = targetFromElement(event.target);
    const acceptsDrop = overTarget?.kind !== "request";
    const parentId = overTarget?.kind === "folder" ? overTarget.id : null;
    const marker = overTarget ? itemForTarget(overTarget) : workspaceUi.savedList;
    const valid = acceptsDrop && canMoveHttpWorkspaceItem(workspace, dragItem.kind, dragItem.id, parentId);
    if (markedDropTarget !== marker) {
      clearDropMarker();
      markedDropTarget = marker;
    }
    marker?.classList.toggle("is-drop-valid", valid);
    marker?.classList.toggle("is-drop-invalid", !valid);
    if (event.dataTransfer) event.dataTransfer.dropEffect = valid ? "move" : "none";
    const hoverFolder = valid && overTarget?.kind === "folder"
      ? workspace.folders.find((folder) => folder.id === overTarget.id)
      : null;
    if (!hoverFolder || hoverFolder.expanded) {
      clearDragHover();
    } else if (dragHoverFolderId !== hoverFolder.id) {
      clearDragHover();
      dragHoverFolderId = hoverFolder.id;
      dragHoverTimer = window.setTimeout(() => {
        dragHoverTimer = 0;
        dragHoverFolderId = null;
        if (dragItem && !hoverFolder.expanded
          && canMoveHttpWorkspaceItem(workspace, dragItem.kind, dragItem.id, hoverFolder.id)) {
          expandFolderDuringDrag(hoverFolder);
        }
      }, 650);
    }
  });
  workspaceUi.savedList.addEventListener("dragleave", (event) => {
    if (event.relatedTarget instanceof Node && workspaceUi.savedList.contains(event.relatedTarget)) return;
    clearDragHover();
    clearDropMarker();
  });
  workspaceUi.savedList.addEventListener("drop", (event) => {
    if (!dragItem || !(event.target instanceof Element)) return;
    event.preventDefault();
    const source = dragItem;
    const overTarget = targetFromElement(event.target);
    const acceptsDrop = overTarget?.kind !== "request";
    const parentId = overTarget?.kind === "folder" ? overTarget.id : null;
    const valid = acceptsDrop && canMoveHttpWorkspaceItem(workspace, source.kind, source.id, parentId);
    finishDragging();
    if (valid) moveTreeItem(source, parentId);
  });

  function closeTreeMenu(restoreFocus = true): void {
    if (workspaceUi.treeMenu.hidden) return;
    const target = menuTarget;
    const returnFocus = menuReturnFocus;
    workspaceUi.treeMenu.hidden = true;
    workspaceUi.treeMenuButton.setAttribute("aria-expanded", "false");
    menuTarget = null;
    menuReturnFocus = null;
    if (!restoreFocus) return;
    queueMicrotask(() => {
      if (returnFocus?.isConnected) returnFocus.focus();
      else if (target) (itemForTarget(target) ?? workspaceUi.savedList).focus();
    });
  }

  function openTreeMenu(target: TreeTarget, clientX: number, clientY: number, returnFocus: HTMLElement): void {
    if (active || !targetExists(target)) return;
    closeTreeMenu(false);
    menuTarget = target;
    menuReturnFocus = returnFocus;
    const definitions: { action: TreeAction; label: string; danger?: boolean; separate?: boolean }[] =
      target.kind === "root"
        ? [
            { action: "new-request", label: workspaceUi.strings.NewRequest },
            { action: "new-folder", label: workspaceUi.strings.NewFolder },
            { action: "import-curl", label: workspaceUi.strings.ImportCurl },
            { action: "import-postman", label: workspaceUi.strings.ImportPostman },
            { action: "import-har", label: workspaceUi.strings.ImportHar },
            { action: "export-postman", label: workspaceUi.strings.ExportPostman },
            { action: "export-har", label: workspaceUi.strings.ExportHar },
            { action: "run", label: workspaceUi.strings.RunCollection, separate: true },
          ]
        : target.kind === "folder"
          ? [
              { action: "new-request", label: workspaceUi.strings.NewRequest },
              { action: "new-folder", label: workspaceUi.strings.NewFolder },
              { action: "import-curl", label: workspaceUi.strings.ImportCurl },
              { action: "import-postman", label: workspaceUi.strings.ImportPostman },
              { action: "import-har", label: workspaceUi.strings.ImportHar },
              { action: "export-postman", label: workspaceUi.strings.ExportPostman },
              { action: "export-har", label: workspaceUi.strings.ExportHar },
              { action: "run", label: workspaceUi.strings.RunCollection, separate: true },
              { action: "settings", label: workspaceUi.strings.FolderSettings, separate: true },
              { action: "rename", label: workspaceUi.strings.RenameFolder },
              { action: "move", label: workspaceUi.strings.MoveItem },
              { action: "delete", label: workspaceUi.strings.DeleteFolder, danger: true, separate: true },
            ]
          : [
              { action: "new-request", label: workspaceUi.strings.NewRequest },
              { action: "new-folder", label: workspaceUi.strings.NewFolder },
              { action: "import-curl", label: workspaceUi.strings.ImportCurl },
              { action: "import-postman", label: workspaceUi.strings.ImportPostman },
              { action: "import-har", label: workspaceUi.strings.ImportHar },
              { action: "export-postman", label: workspaceUi.strings.ExportPostman },
              { action: "export-har", label: workspaceUi.strings.ExportHar },
              { action: "rename", label: workspaceUi.strings.RenameRequest, separate: true },
              { action: "move", label: workspaceUi.strings.MoveItem },
              { action: "delete", label: workspaceUi.strings.DeleteRequest, danger: true, separate: true },
            ];
    // Workspace-wide, so every menu ends with it.
    definitions.push({ action: "cookies", label: workspaceUi.strings.CookiesMenu, separate: true },
      { action: "client-settings", label: workspaceUi.strings.ClientSettings });
    const fragment = document.createDocumentFragment();
    let firstMenuItem = true;
    for (const definition of definitions) {
      if (definition.separate) {
        const separator = document.createElement("div");
        separator.className = "http-menu-separator";
        separator.setAttribute("role", "separator");
        fragment.append(separator);
      }
      const button = document.createElement("button");
      button.type = "button";
      button.className = `http-menu-item${definition.danger ? " is-danger" : ""}`;
      button.setAttribute("role", "menuitem");
      button.textContent = definition.label;
      button.tabIndex = firstMenuItem ? 0 : -1;
      firstMenuItem = false;
      button.addEventListener("click", () => {
        const actionTarget = menuTarget;
        const actionReturnFocus = menuReturnFocus;
        closeTreeMenu(false);
        if (actionTarget) runTreeAction(definition.action, actionTarget, actionReturnFocus);
        queueMicrotask(() => {
          const focused = document.activeElement;
          if (focused instanceof HTMLElement && focused.isConnected && !workspaceUi.treeMenu.contains(focused)) return;
          if (actionReturnFocus?.isConnected) actionReturnFocus.focus();
          else if (actionTarget) (itemForTarget(actionTarget) ?? workspaceUi.savedList).focus();
        });
      });
      fragment.append(button);
    }
    workspaceUi.treeMenu.replaceChildren(fragment);
    workspaceUi.treeMenu.style.left = "0";
    workspaceUi.treeMenu.style.top = "0";
    workspaceUi.treeMenu.hidden = false;
    workspaceUi.treeMenuButton.setAttribute("aria-expanded", "true");
    const bounds = workspaceUi.treeMenu.getBoundingClientRect();
    const margin = 8;
    workspaceUi.treeMenu.style.left = `${Math.max(margin, Math.min(clientX, window.innerWidth - bounds.width - margin))}px`;
    workspaceUi.treeMenu.style.top = `${Math.max(margin, Math.min(clientY, window.innerHeight - bounds.height - margin))}px`;
    workspaceUi.treeMenu.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
  }

  workspaceUi.treeMenu.addEventListener("keydown", (event) => {
    const items = [...workspaceUi.treeMenu.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')];
    const current = event.target instanceof HTMLButtonElement ? items.indexOf(event.target) : -1;
    let next = current;
    if (event.key === "ArrowDown") next = (current + 1 + items.length) % items.length;
    else if (event.key === "ArrowUp") next = (current - 1 + items.length) % items.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = items.length - 1;
    else if (event.key === "Escape") {
      event.preventDefault();
      closeTreeMenu();
      return;
    } else if (event.key === "Tab") {
      closeTreeMenu(false);
      return;
    } else return;
    event.preventDefault();
    const nextItem = items[next];
    if (nextItem) {
      for (const item of items) item.tabIndex = item === nextItem ? 0 : -1;
      nextItem.focus();
    }
  });
  workspaceUi.savedList.addEventListener("click", (event) => {
    if (active || !(event.target instanceof Element) || event.target.closest("button")) return;
    treeSelection = { kind: "root" };
    for (const item of workspaceUi.savedList.querySelectorAll('[role="treeitem"][aria-selected="true"]')) {
      item.setAttribute("aria-selected", "false");
    }
    workspaceUi.savedList.focus();
  });
  workspaceUi.savedList.addEventListener("contextmenu", (event) => {
    if (!(event.target instanceof Element)) return;
    event.preventDefault();
    if (active) return;
    const target: TreeTarget = targetFromElement(event.target) ?? { kind: "root" };
    const returnFocus = target.kind === "root" ? workspaceUi.savedList : itemForTarget(target) ?? workspaceUi.savedList;
    openTreeMenu(target, event.clientX, event.clientY, returnFocus);
  });
  workspaceUi.savedList.addEventListener("keydown", (event) => {
    const item = event.target instanceof Element
      ? event.target.closest<HTMLButtonElement>('[role="treeitem"]')
      : null;
    const target = targetFromElement(item);
    if (event.key === "ContextMenu" || event.key === "Apps" || (event.shiftKey && event.key === "F10")) {
      event.preventDefault();
      const rect = (item ?? workspaceUi.savedList).getBoundingClientRect();
      openTreeMenu(target ?? { kind: "root" }, rect.left + 20, rect.top + Math.min(rect.height, 28), item ?? workspaceUi.savedList);
      return;
    }
    if (!item || !target) return;
    const visibleItems = [...workspaceUi.savedList.querySelectorAll<HTMLButtonElement>('[role="treeitem"]')];
    const index = visibleItems.indexOf(item);
    let next: HTMLButtonElement | undefined;
    if (event.key === "ArrowDown") next = visibleItems[index + 1] ?? visibleItems[0];
    else if (event.key === "ArrowUp") next = visibleItems[index - 1] ?? visibleItems.at(-1);
    else if (event.key === "Home") next = visibleItems[0];
    else if (event.key === "End") next = visibleItems.at(-1);
    else if (event.key === "ArrowRight" && target.kind === "folder") {
      const folder = workspace.folders.find((candidate) => candidate.id === target.id);
      if (folder && !folder.expanded) setFolderExpanded(folder, true, target);
      else {
        const level = Number(item.getAttribute("aria-level"));
        const candidate = visibleItems[index + 1];
        if (candidate && Number(candidate.getAttribute("aria-level")) > level) next = candidate;
      }
    } else if (event.key === "ArrowLeft") {
      if (target.kind === "folder") {
        const folder = workspace.folders.find((candidate) => candidate.id === target.id);
        if (folder?.expanded) setFolderExpanded(folder, false, target);
        else if (folder?.parentId) next = itemForTarget({ kind: "folder", id: folder.parentId }) ?? undefined;
      } else if (target.kind === "request") {
        const request = workspace.requests.find((candidate) => candidate.id === target.id);
        if (request?.folderId) next = itemForTarget({ kind: "folder", id: request.folderId }) ?? undefined;
      }
    } else return;
    event.preventDefault();
    if (next) selectTreeItem(next);
  });
  workspaceUi.treeMenuButton.addEventListener("click", () => {
    const target: TreeTarget = targetExists(treeSelection) ? treeSelection : { kind: "root" };
    const rect = workspaceUi.treeMenuButton.getBoundingClientRect();
    openTreeMenu(target, rect.right - 192, rect.bottom + 4, workspaceUi.treeMenuButton);
  });
  document.addEventListener("pointerdown", (event) => {
    if (workspaceUi.treeMenu.hidden || !(event.target instanceof Node)
      || workspaceUi.treeMenu.contains(event.target) || workspaceUi.treeMenuButton.contains(event.target)) return;
    closeTreeMenu();
  });
  window.addEventListener("resize", () => { closeTreeMenu(); });
  window.addEventListener("scroll", () => { closeTreeMenu(); }, true);

  function fillMoveDestinations(target: Exclude<TreeTarget, { kind: "root" }>): void {
    const options: HTMLOptionElement[] = [];
    const appendOption = (id: string | null, name: string): void => {
      if (!canMoveHttpWorkspaceItem(workspace, target.kind, target.id, id)) return;
      const option = document.createElement("option");
      option.value = id ?? "";
      option.textContent = name;
      options.push(option);
    };
    appendOption(null, workspaceUi.strings.RootFolder);
    const groups = folderGroups();
    const appendFolders = (parentId: string | null, depth: number): void => {
      for (const folder of groups.get(parentId) ?? []) {
        appendOption(folder.id, `${"\u00a0\u00a0".repeat(depth)}${folder.name}`);
        appendFolders(folder.id, depth + 1);
      }
    };
    appendFolders(null, 1);
    workspaceUi.moveDestination.replaceChildren(...options);
    workspaceUi.moveConfirm.disabled = options.length === 0;
  }

  function openMoveDialog(target: Exclude<TreeTarget, { kind: "root" }>, returnFocus: HTMLElement | null): void {
    if (active || !targetExists(target)) return;
    moveTarget = target;
    moveReturnFocus = returnFocus;
    fillMoveDestinations(target);
    workspaceUi.moveDialog.showModal();
    workspaceUi.moveDestination.focus();
  }

  workspaceUi.moveConfirm.addEventListener("click", () => {
    if (!moveTarget || workspaceUi.moveConfirm.disabled) return;
    const target = moveTarget;
    const parentId = workspaceUi.moveDestination.value || null;
    moveTreeItem(target, parentId);
    workspaceUi.moveDialog.close();
  });
  workspaceUi.moveDialog.addEventListener("close", () => {
    const target = moveTarget;
    const returnFocus = moveReturnFocus;
    moveTarget = null;
    moveReturnFocus = null;
    queueMicrotask(() => {
      if (returnFocus?.isConnected) returnFocus.focus();
      else if (target) (itemForTarget(target) ?? workspaceUi.savedList).focus();
    });
  });

  function dropMedia(): void {
    if (mediaUrl) URL.revokeObjectURL(mediaUrl);
    mediaUrl = null;
    mediaKind = null;
    mediaPreview.replaceChildren();
    mediaPreview.hidden = true;
    mediaButton.hidden = true;
  }

  /** The Examples select of the open request, and whether its last response can be saved. */
  function renderExamples(): void {
    const examples = currentRequest.examples ?? [];
    if (shownExample !== null && !examples.some((example) => example.id === shownExample)) shownExample = null;
    examplesBar.hidden = examples.length === 0;
    const option = (value: string, label: string): HTMLOptionElement => {
      const element = document.createElement("option");
      element.value = value;
      element.textContent = label;
      return element;
    };
    examplesSelect.replaceChildren(option("", s.LastResponse), ...examples.map((example) => option(example.id, example.name)));
    examplesSelect.value = shownExample ?? "";
    exampleDelete.hidden = shownExample === null;
    exampleSave.disabled = shownExample !== null || !tabResponses.has(currentRequest.id) || active !== null;
  }

  /** Shows the last response of the open request, or nothing when it has none yet. */
  function showLastResponse(): void {
    shownExample = null;
    const cached = tabResponses.get(currentRequest.id);
    if (cached) renderResponse(cached.response, cached.scripts);
    else clearResponse();
    renderExamples();
  }

  examplesSelect.addEventListener("change", () => {
    const example = currentRequest.examples?.find((entry) => entry.id === examplesSelect.value);
    if (!example) {
      showLastResponse();
      return;
    }
    shownExample = example.id;
    renderResponse(responseFromExample(example), null, example.name);
    renderExamples();
  });
  exampleDelete.addEventListener("click", () => {
    if (shownExample === null) return;
    const id = shownExample;
    currentRequest.examples = (currentRequest.examples ?? []).filter((example) => example.id !== id);
    if (!currentRequest.examples.length) delete currentRequest.examples;
    scheduleWorkspaceSave();
    showLastResponse();
    examplesSelect.focus();
  });
  exampleSave.addEventListener("click", () => {
    const cached = tabResponses.get(currentRequest.id);
    if (!cached) return;
    hideMessage(requestError);
    const example = exampleFromResponse(cached.response, currentRequest.examples ?? [], requestId());
    if ("error" in example) {
      showMessage(requestError, example.error === "binary" ? s.ExampleBinary : example.error === "size" ? s.ExampleTooLarge : s.ExampleLimit);
      return;
    }
    currentRequest.examples = [...(currentRequest.examples ?? []), example];
    scheduleWorkspaceSave();
    showMessage(requestStatus, s.ExampleSaved.replace("{name}", example.name));
    renderExamples();
  });

  function clearResponse(): void {
    previewRevision++;
    responseUi.status.textContent = "";
    responseUi.status.classList.remove("is-error");
    responseUi.time.textContent = "";
    responseUi.size.textContent = "";
    responseEditor?.view.destroy();
    responseEditor = null;
    editorLanguage = null;
    responseUi.editorHost.replaceChildren();
    responseUi.editorHost.hidden = true;
    responseBlob = null;
    responseName = "response.bin";
    rawPreview = "";
    prettyPreview = null;
    htmlSource = null;
    responseUi.preview.textContent = "";
    responseUi.headers.textContent = "";
    responseUi.url.textContent = "";
    responseUi.type.textContent = "";
    responseUi.meta.hidden = true;
    responseUi.result.hidden = true;
    responseUi.download.disabled = true;
    htmlFrame.removeAttribute("srcdoc");
    htmlPreview.hidden = true;
    htmlButton.hidden = true;
    dropMedia();
    searchBody.hidden = true;
    responseUi.prettyButton.disabled = true;
    responseUi.prettyButton.setAttribute("aria-pressed", "true");
    responseUi.rawButton.setAttribute("aria-pressed", "false");
    htmlButton.setAttribute("aria-pressed", "false");
    hideMessage(responseUi.editorError);
    hideMessage(responseUi.requestStatus);
    hideMessage(responseUi.requestError);
    testsPanel.render(null);
    syncEmptyState(responseUi.output, true);
  }

  function applyRequest(request: HttpSavedRequest): void {
    if (expandFolderAncestors(request.folderId)) workspaceDirty = true;
    const known = new Set(workspace.requests.map((entry) => entry.id));
    workspace.openIds = withOpenTab((workspace.openIds ?? []).filter((id) => known.has(id)), request.id, activeTabId);
    activeTabId = request.id;
    bodyRevision++;
    bodyEditor?.view.destroy();
    bodyEditor = null;
    mountedBodyLanguage = null;
    bodyHost.replaceChildren();
    bodyHost.hidden = true;
    workspaceUi.requestBody.hidden = false;
    workspaceUi.requestName.value = request.name;
    workspaceUi.method.value = request.method;
    workspaceUi.requestUrl.value = request.url;
    paramsTable.replace(request.params);
    headersTable.replace(request.headers);
    workspaceUi.requestBody.value = request.body;
    bodyFormat.value = request.bodyFormat;
    bodyMode.value = request.bodyMode ?? "raw";
    urlencodedRows.replace(request.urlencoded ?? []);
    formdataRows.replace(request.formdata ?? []);
    binaryFile.set(request.binary);
    graphqlQuery.value = request.graphql?.query ?? "";
    graphqlVariables.value = request.graphql?.variables ?? "";
    workspaceUi.timeout.value = String(request.timeoutMs);
    workspaceUi.redirects.checked = request.followRedirects;
    verifyTls.checked = request.verifyTls !== false;
    useCookies.checked = request.useCookies !== false;
    httpVersion.value = request.httpVersion ?? "auto";
    requestAuth.set(request.auth);
    requestAuth.setTokenStatus(null);
    queueHintRefresh();
    formatJson.disabled = request.bodyFormat !== "json";
    hideMessage(bodyError);
    hideMessage(bodyEditorError);
    clearResponse();
    scriptsEditor.set(request.scripts);
    shownExample = null;
    const cached = tabResponses.get(request.id);
    if (cached) renderResponse(cached.response, cached.scripts);
    renderExamples();
    renderSavedList();
    showBodyMode();
  }

  /** History lives with the workspace: in the agent vault once attached, else in this browser. */
  let agentHistory: AgentHistoryBackend | null = null;
  const localHistory = new LocalHistoryBackend();
  const historyBackend = (): HistoryBackend | null => {
    if (storage !== "agent") return localHistory;
    if (!agentStore) return null;
    agentHistory ??= new AgentHistoryBackend(client);
    return agentHistory;
  };
  const history = bindHistoryPanel(root, {
    strings: s,
    backend: historyBackend,
    errorLabel: (code) => s[`Error_${code}`] ?? code,
    open: (entry) => {
      if (active) return;
      const name = entry.request.name || entry.request.url.split(/[?#]/u, 1)[0]!.replace(/^[a-z][a-z0-9+.-]*:\/\//iu, "").slice(0, 120);
      createRequestAt(null, { ...structuredClone(entry.request), name });
    },
  });

  /**
   * Cookie jar: page memory is what this window sends, updated at once so the
   * next request of a run sees it. «Keep cookies» (a per-browser switch, off by
   * default) also applies every change to storage next to the workspace.
   */
  let cookieJar: HttpCookie[] = [];
  const readCookiesPersisted = (): boolean => {
    try {
      return localStorage.getItem(HTTP_COOKIES_PERSIST_KEY) === "1";
    } catch {
      return false;
    }
  };
  let cookiesPersisted = readCookiesPersisted();
  let agentCookies: AgentCookieStore | null = null;
  const localCookies = new LocalCookieStore();
  const cookieStore = (): CookieStore | null => {
    if (storage !== "agent") return localCookies;
    if (!agentStore || !client.connected) return null;
    agentCookies ??= new AgentCookieStore(client);
    return agentCookies;
  };
  const cookiesAvailable = (): boolean => client.connected && !!client.info?.features?.includes(HTTP_COOKIES_FEATURE);
  async function changeCookies(update: (jar: HttpCookie[]) => HttpCookie[]): Promise<void> {
    cookieJar = update(cookieJar);
    cookiesDialog.refresh();
    const store = cookiesPersisted ? cookieStore() : null;
    if (store) await store.update(update);
  }
  /** Merges kept cookies into memory (memory wins) and writes back what only memory had. */
  async function loadKeptCookies(): Promise<void> {
    const store = cookiesPersisted ? cookieStore() : null;
    if (!store) return;
    try {
      if (storage === "agent" && store !== localCookies) {
        // Moving to the agent takes the browser copy along; it goes once the agent has it.
        const raw = localStorage.getItem(HTTP_COOKIES_STORAGE_KEY);
        const local = raw === null ? null : parseCookies(JSON.parse(raw));
        if (local) {
          await store.update((jar) => applyCookieChanges(jar, local, nowSeconds()));
          localStorage.removeItem(HTTP_COOKIES_STORAGE_KEY);
        }
      }
      const memory = cookieJar;
      const kept = memory.length ? await store.update((jar) => applyCookieChanges(jar, memory, nowSeconds())) : await store.load();
      cookieJar = applyCookieChanges(kept, cookieJar, nowSeconds());
      cookiesDialog.refresh();
    } catch {
      // Memory keeps working; the window shows storage errors on the next change.
    }
  }
  const cookiesDialog = bindCookiesDialog(root.querySelector<HTMLDialogElement>("[data-http-cookies-dialog]")!, {
    strings: s,
    errorText: (error) => errorText(error),
    requestUrl: () => workspaceUi.requestUrl.value,
    jar: {
      cookies: () => cookieJar,
      change: changeCookies,
      persistTarget: () => storage !== "agent" ? "browser" : cookieStore() ? "agent" : null,
      persisted: () => cookiesPersisted,
      agentState: () => !client.connected ? "disconnected" : cookiesAvailable() ? "ok" : "outdated",
      async setPersisted(on) {
        const store = cookieStore();
        if (!store) return;
        if (on) {
          const memory = cookieJar;
          cookieJar = await store.update((jar) => applyCookieChanges(jar, memory, nowSeconds()));
          localStorage.setItem(HTTP_COOKIES_PERSIST_KEY, "1");
        } else {
          // Turning it off removes the stored copy; this page keeps the jar until it closes.
          await store.clear();
          localStorage.removeItem(HTTP_COOKIES_PERSIST_KEY);
        }
        cookiesPersisted = on;
      },
    },
  });
  void loadKeptCookies();

  /** Moving to the agent takes the browser history along; the browser copy goes once the agent has it. */
  async function moveHistoryToAgent(): Promise<void> {
    let local: ReturnType<typeof parseHistory> = null;
    try {
      const raw = localStorage.getItem(HTTP_HISTORY_STORAGE_KEY);
      local = raw === null ? null : parseHistory(JSON.parse(raw));
    } catch {
      return;
    }
    const backend = historyBackend();
    if (!local || !backend || storage !== "agent") return;
    try {
      await backend.update((entries) => mergeHistory(entries, local));
      localStorage.removeItem(HTTP_HISTORY_STORAGE_KEY);
    } catch {
      // Kept in the browser; the next attach tries again.
    }
    history.reload();
  }

  const openTablist = root.querySelector<HTMLElement>("[data-http-open-tablist]")!;
  const tabNew = root.querySelector<HTMLButtonElement>("[data-http-tab-new]")!;
  let tabsSignature = "";

  /**
   * Tab strip of open requests: method, name, an unsaved mark while storage has
   * not confirmed the request's content, and a close button (not on the last tab).
   */
  function renderOpenTabs(): void {
    const ids = openTabIds(workspace, currentRequest.id);
    workspace.openIds = ids;
    captureCurrentRequest();
    const tabs = ids.map((id) => {
      const request = workspace.requests.find((entry) => entry.id === id)!;
      const unsaved = savedFingerprints.get(id) !== requestFingerprint(request);
      return { id, method: request.method, name: request.name.trim() || s.UntitledRequest, url: request.url, unsaved };
    });
    const signature = JSON.stringify([tabs, currentRequest.id, active !== null]);
    if (signature === tabsSignature) return;
    tabsSignature = signature;
    const focusedId = document.activeElement instanceof HTMLElement && openTablist.contains(document.activeElement)
      ? document.activeElement.closest<HTMLElement>("[data-http-tab-id]")?.dataset.httpTabId : undefined;
    openTablist.replaceChildren(...tabs.map((tab) => {
      const selected = tab.id === currentRequest.id;
      const wrapper = document.createElement("div");
      wrapper.className = `http-open-tab${selected ? " is-active" : ""}`;
      wrapper.dataset.httpTabId = tab.id;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "http-open-tab-button";
      button.setAttribute("role", "tab");
      button.setAttribute("aria-selected", String(selected));
      button.tabIndex = selected ? 0 : -1;
      button.title = tab.url ? `${tab.name}\n${tab.url}` : tab.name;
      button.disabled = active !== null && !selected;
      const methodLabel = document.createElement("span");
      methodLabel.className = "http-open-tab-method mono";
      methodLabel.textContent = tab.method;
      const nameLabel = document.createElement("span");
      nameLabel.className = "http-open-tab-name";
      nameLabel.textContent = tab.name;
      button.append(methodLabel, nameLabel);
      if (tab.unsaved) {
        const mark = document.createElement("span");
        mark.className = "http-open-tab-mark";
        mark.title = s.UnsavedChanges;
        mark.textContent = "●";
        const label = document.createElement("span");
        label.className = "visually-hidden";
        label.textContent = s.UnsavedChanges;
        button.append(mark, label);
      }
      const close = document.createElement("button");
      close.type = "button";
      close.className = "http-open-tab-close";
      close.tabIndex = -1;
      close.textContent = "×";
      const closeLabel = s.CloseTab.replace("{name}", tab.name);
      close.title = closeLabel;
      close.setAttribute("aria-label", closeLabel);
      close.hidden = tabs.length < 2;
      close.disabled = active !== null;
      wrapper.append(button, close);
      return wrapper;
    }));
    const activeTab = openTablist.querySelector<HTMLElement>(".http-open-tab.is-active");
    if (activeTab) {
      // Horizontal scroll only: scrollIntoView would also move the page.
      const left = activeTab.offsetLeft - openTablist.offsetLeft;
      if (left < openTablist.scrollLeft) openTablist.scrollLeft = left;
      else if (left + activeTab.offsetWidth > openTablist.scrollLeft + openTablist.clientWidth) {
        openTablist.scrollLeft = left + activeTab.offsetWidth - openTablist.clientWidth;
      }
    }
    if (focusedId) openTablist.querySelector<HTMLElement>(`[data-http-tab-id="${CSS.escape(focusedId)}"] [role="tab"]`)?.focus();
  }

  function activateTab(id: string): void {
    if (active || id === currentRequest.id) return;
    treeSelection = { kind: "request", id };
    switchRequest(id);
  }

  /** Closes a tab; closing the open request shows its right-hand (else left) neighbour. */
  function closeTab(id: string): void {
    if (active) return;
    const ids = openTabIds(workspace, currentRequest.id);
    if (ids.length < 2 || !ids.includes(id)) return;
    const next = tabAfterClose(ids, id);
    const wasFocused = openTablist.contains(document.activeElement);
    // Switch first: until then the closing request is still open and would be put back as a tab.
    if (id === currentRequest.id && next) {
      activateTab(next);
      if (currentRequest.id === id) return;
    }
    workspace.openIds = openTabIds(workspace, currentRequest.id).filter((entry) => entry !== id);
    tabResponses.delete(id);
    workspaceDirty = true;
    saveWorkspaceNow();
    renderOpenTabs();
    if (wasFocused) openTablist.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus();
  }

  openTablist.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    const id = event.target.closest<HTMLElement>("[data-http-tab-id]")?.dataset.httpTabId;
    if (!id) return;
    if (event.target.closest(".http-open-tab-close")) closeTab(id);
    else activateTab(id);
  });
  openTablist.addEventListener("auxclick", (event) => {
    if (event.button !== 1 || !(event.target instanceof Element)) return;
    const id = event.target.closest<HTMLElement>("[data-http-tab-id]")?.dataset.httpTabId;
    if (!id) return;
    event.preventDefault();
    closeTab(id);
  });
  openTablist.addEventListener("keydown", (event) => {
    if (!(event.target instanceof HTMLElement) || event.target.getAttribute("role") !== "tab") return;
    const tabs = [...openTablist.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
    const index = tabs.indexOf(event.target as HTMLButtonElement);
    const id = event.target.closest<HTMLElement>("[data-http-tab-id]")?.dataset.httpTabId;
    let next = index;
    if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
    else if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = tabs.length - 1;
    else if (event.key === "Delete" && id) {
      event.preventDefault();
      closeTab(id);
      return;
    } else return;
    event.preventDefault();
    tabs[next]?.focus();
  });
  tabNew.addEventListener("click", () => workspaceUi.newRequest.click());

  function switchRequest(id: string): void {
    if (active || id === currentRequest.id || !saveWorkspaceNow()) return;
    const next = workspace.requests.find((request) => request.id === id);
    if (!next) return;
    const previousId = workspace.selectedId;
    workspace.selectedId = next.id;
    workspaceDirty = true;
    if (!saveWorkspaceNow()) {
      workspace.selectedId = previousId;
      workspaceDirty = false;
      return;
    }
    currentRequest = next;
    applyRequest(next);
  }

  // The full page stacks the saved-request sidebar below 64rem. A desktop
  // window is often 640–1000px, so embed keeps the sidebar beside the request
  // until the frame itself is narrow (matches embed.css).
  const sidebarMedia = window.matchMedia(
    document.documentElement.classList.contains("is-embed") ? "(max-width: 40rem)" : "(max-width: 64rem)",
  );
  let resizePointer: number | null = null;
  let resizePreviewWidth = workspace.sidebarWidth;

  function clampSidebarWidth(value: number): number {
    return Math.max(192, Math.min(480, Math.round(value)));
  }

  function applySidebarWidth(value: number): void {
    resizePreviewWidth = clampSidebarWidth(value);
    workspaceUi.root.style.setProperty("--http-sidebar-width", `${resizePreviewWidth}px`);
    workspaceUi.sidebarResizer.setAttribute("aria-valuenow", String(resizePreviewWidth));
  }

  function commitSidebarWidth(value: number): void {
    const nextWidth = clampSidebarWidth(value);
    applySidebarWidth(nextWidth);
    if (workspace.sidebarWidth === nextWidth) return;
    workspace.sidebarWidth = nextWidth;
    workspaceDirty = true;
    saveWorkspaceNow();
  }

  function syncSidebarMode(): void {
    const stacked = sidebarMedia.matches;
    workspaceUi.sidebarResizer.tabIndex = stacked ? -1 : 0;
    workspaceUi.sidebarResizer.setAttribute("aria-disabled", String(stacked));
    if (stacked && resizePointer !== null) {
      const pointerId = resizePointer;
      resizePointer = null;
      if (workspaceUi.sidebarResizer.hasPointerCapture(pointerId)) {
        workspaceUi.sidebarResizer.releasePointerCapture(pointerId);
      }
      workspaceUi.sidebarResizer.classList.remove("is-dragging");
    }
  }

  function sidebarWidthAt(clientX: number): number {
    return clampSidebarWidth(clientX - workspaceUi.root.getBoundingClientRect().left);
  }

  function finishSidebarResize(pointerId: number): void {
    if (resizePointer !== pointerId) return;
    resizePointer = null;
    if (workspaceUi.sidebarResizer.hasPointerCapture(pointerId)) {
      workspaceUi.sidebarResizer.releasePointerCapture(pointerId);
    }
    workspaceUi.sidebarResizer.classList.remove("is-dragging");
    commitSidebarWidth(resizePreviewWidth);
  }

  applySidebarWidth(workspace.sidebarWidth);
  syncSidebarMode();
  sidebarMedia.addEventListener("change", syncSidebarMode);
  workspaceUi.sidebarResizer.addEventListener("pointerdown", (event) => {
    if (sidebarMedia.matches || event.button !== 0) return;
    resizePointer = event.pointerId;
    workspaceUi.sidebarResizer.setPointerCapture(event.pointerId);
    workspaceUi.sidebarResizer.classList.add("is-dragging");
    applySidebarWidth(sidebarWidthAt(event.clientX));
    event.preventDefault();
  });
  workspaceUi.sidebarResizer.addEventListener("pointermove", (event) => {
    if (resizePointer !== event.pointerId) return;
    applySidebarWidth(sidebarWidthAt(event.clientX));
  });
  workspaceUi.sidebarResizer.addEventListener("pointerup", (event) => {
    finishSidebarResize(event.pointerId);
  });
  workspaceUi.sidebarResizer.addEventListener("pointercancel", (event) => {
    finishSidebarResize(event.pointerId);
  });
  workspaceUi.sidebarResizer.addEventListener("lostpointercapture", (event) => {
    finishSidebarResize(event.pointerId);
  });
  workspaceUi.sidebarResizer.addEventListener("keydown", (event) => {
    if (sidebarMedia.matches) return;
    let nextWidth = workspace.sidebarWidth;
    if (event.key === "ArrowLeft" || event.key === "ArrowDown") nextWidth -= 16;
    else if (event.key === "ArrowRight" || event.key === "ArrowUp") nextWidth += 16;
    else if (event.key === "Home") nextWidth = 192;
    else if (event.key === "End") nextWidth = 480;
    else return;
    event.preventDefault();
    commitSidebarWidth(nextWidth);
  });

  requestName.addEventListener("input", () => {
    updateSelectedListEntry();
    scheduleWorkspaceSave();
  });
  method.addEventListener("change", () => {
    updateSelectedListEntry();
    scheduleWorkspaceSave();
  });
  timeout.addEventListener("input", scheduleWorkspaceSave);
  redirects.addEventListener("change", scheduleWorkspaceSave);
  verifyTls.addEventListener("change", scheduleWorkspaceSave);
  useCookies.addEventListener("change", scheduleWorkspaceSave);
  httpVersion.addEventListener("change", scheduleWorkspaceSave);
  function createRequestAt(parentId: string | null, init: Partial<HttpSavedRequest> = {}): boolean {
    if (active || (parentId !== null && !workspace.folders.some((folder) => folder.id === parentId))
      || !saveWorkspaceNow()) return false;
    const previousSelectedId = workspace.selectedId;
    const previousSelectedFolderId = workspace.selectedFolderId;
    const expandedBefore = new Map(workspace.folders.map((folder) => [folder.id, folder.expanded] as const));
    const request = { ...createBlankRequest(parentId), ...init };
    workspace.requests.push(request);
    workspace.selectedId = request.id;
    workspace.selectedFolderId = null;
    expandFolderAncestors(parentId);
    workspaceDirty = true;
    if (!saveWorkspaceNow()) {
      workspace.requests.pop();
      workspace.selectedId = previousSelectedId;
      workspace.selectedFolderId = previousSelectedFolderId;
      for (const folder of workspace.folders) {
        const expanded = expandedBefore.get(folder.id);
        if (expanded !== undefined) folder.expanded = expanded;
      }
      workspaceDirty = false;
      return false;
    }
    currentRequest = request;
    treeSelection = { kind: "request", id: request.id };
    applyRequest(request);
    workspaceUi.requestName.select();
    return true;
  }

  /** Where «Import cURL» puts the new request: the folder the tree menu was opened on. */
  let importParent: string | null = null;

  function curlErrorText(error: unknown): string {
    if (!(error instanceof CurlParseError)) return errorText(error);
    return error.code === "not_curl" ? s.CurlErrorNotCurl : error.code === "no_url" ? s.CurlErrorNoUrl : s.CurlErrorQuote;
  }

  /** After an import: what was skipped and which files must be picked again. */
  function showCurlResult(result: CurlImport): void {
    const notes = [s.CurlImported];
    if (result.ignored.length) notes.push(s.CurlIgnored.replace("{options}", result.ignored.join(", ")));
    if (result.files.length) notes.push(s.CurlFiles.replace("{files}", result.files.join(", ")));
    showMessage(workspaceUi.root.querySelector<HTMLElement>("[data-http-request-status]")!, notes.join(" "));
  }

  const importDialog = bindImportDialog(root.querySelector<HTMLDialogElement>("[data-http-import-dialog]")!, (command) => {
    let result: CurlImport;
    try {
      result = parseCurl(command);
    } catch (error) {
      return curlErrorText(error);
    }
    const name = result.fields.url.split(/[?#]/u, 1)[0]!.replace(/^[a-z][a-z0-9+.-]*:\/\//iu, "").slice(0, 120);
    if (!createRequestAt(importParent, { ...result.fields, name })) return s.ErrorGeneric;
    showCurlResult(result);
    return null;
  });

  /** Postman import: a hidden file picker opened from the tree menu; the collection goes under `postmanParent`. */
  let postmanParent: string | null = null;
  const postmanInput = document.createElement("input");
  postmanInput.type = "file";
  postmanInput.accept = ".json,application/json";
  postmanInput.hidden = true;
  workspaceUi.root.append(postmanInput);
  postmanInput.addEventListener("change", () => {
    const file = postmanInput.files?.[0];
    postmanInput.value = "";
    if (file) void importPostmanFile(file);
  });

  async function importPostmanFile(file: File): Promise<void> {
    const status = workspaceUi.root.querySelector<HTMLElement>("[data-http-request-status]")!;
    const error = workspaceUi.root.querySelector<HTMLElement>("[data-http-request-error]")!;
    hideMessage(status);
    hideMessage(error);
    let result: PostmanImport;
    try {
      // A collection is text; anything far larger would not fit the workspace anyway.
      if (postmanCollectionTooLarge(file.size)) throw new PostmanError("format");
      result = importPostman(JSON.parse(await file.text()), postmanParent, requestId, s.PostmanUntitled);
    } catch (failure) {
      showMessage(error, failure instanceof PostmanError && failure.code === "version" ? s.PostmanErrorVersion : s.PostmanErrorFormat);
      return;
    }
    if (active || (postmanParent !== null && !workspace.folders.some((folder) => folder.id === postmanParent))
      || !saveWorkspaceNow()) return;
    workspace.folders.push(...result.folders);
    workspace.requests.push(...result.requests);
    if (result.environments.length) workspace.environments = [...(workspace.environments ?? []), ...result.environments];
    expandFolderAncestors(postmanParent);
    workspaceDirty = true;
    if (!saveWorkspaceNow()) {
      const added = new Set([...result.folders, ...result.requests, ...result.environments].map((entry) => entry.id));
      workspace.folders = workspace.folders.filter((folder) => !added.has(folder.id));
      workspace.requests = workspace.requests.filter((request) => !added.has(request.id));
      workspace.environments = workspace.environments?.filter((environment) => !added.has(environment.id));
      workspaceDirty = false;
      return;
    }
    const root = result.folders[0];
    if (root) {
      treeSelection = { kind: "folder", id: root.id };
      workspace.selectedFolderId = root.id;
    }
    renderSavedList(root ? treeSelection : undefined);
    renderEnvironmentSwitcher();
    const notes = root
      ? [s.PostmanImported.replace("{name}", root.name).replace("{requests}", String(result.requests.length))
        .replace("{folders}", String(result.folders.length - 1))]
      : result.environments.map((environment) => s.PostmanEnvironmentImported.replace("{name}", environment.name));
    if (result.scripts) notes.push(s.PostmanScripts.replace("{count}", String(result.scripts)));
    if (result.unsupported.length) notes.push(s.PostmanUnsupported.replace("{items}", result.unsupported.join(", ")));
    if (result.files.length) notes.push(s.CurlFiles.replace("{files}", [...new Set(result.files)].join(", ")));
    showMessage(status, notes.join(" "));
  }

  /**
   * HAR import: the hidden file input is also how a hand-off delivers a .har.
   * Cookie and Authorization stay out of the saved request. The folder is
   * created under the tree item the menu was opened on.
   */
  let harParent: string | null = null;
  const harInput = root.querySelector<HTMLInputElement>("[data-http-har-file]");
  const takeHarInput = () => {
    if (!harInput) return;
    const file = harInput.files?.[0];
    harInput.value = "";
    if (file) void importHarFile(file);
  };
  if (harInput) harInput.addEventListener("change", takeHarInput);
  if (harInput?.files && harInput.files.length > 0) takeHarInput();

  function harFileName(name: string): string {
    const base = name.replace(/\.har$/iu, "").trim();
    return base || "HAR";
  }

  function isHarDrop(file: File): boolean {
    return file.name.toLowerCase().endsWith(".har") || file.type.toLowerCase() === "application/har+json";
  }

  root.addEventListener("dragover", (event) => {
    if (event.target instanceof Element && event.target.closest("input[type=file]")) return;
    if (![...(event.dataTransfer?.types ?? [])].includes("Files")) return;
    event.preventDefault();
  });
  root.addEventListener("drop", (event) => {
    if (event.target instanceof Element && event.target.closest("input[type=file]")) return;
    const file = [...(event.dataTransfer?.files ?? [])].find(isHarDrop);
    if (!file) return;
    event.preventDefault();
    harParent = parentForTarget(targetExists(treeSelection) ? treeSelection : { kind: "root" });
    void importHarFile(file);
  });

  async function importHarFile(file: File): Promise<void> {
    const status = workspaceUi.root.querySelector<HTMLElement>("[data-http-request-status]")!;
    const error = workspaceUi.root.querySelector<HTMLElement>("[data-http-request-error]")!;
    hideMessage(status);
    hideMessage(error);
    let result: HarImport;
    try {
      if (harTooLarge(file.size)) throw new HarError();
      result = importHar(JSON.parse(await file.text()), harParent, requestId, harFileName(file.name));
    } catch {
      showMessage(error, s.HarErrorFormat);
      return;
    }
    if (active || (harParent !== null && !workspace.folders.some((folder) => folder.id === harParent))
      || !saveWorkspaceNow()) return;
    workspace.folders.push(...result.folders);
    workspace.requests.push(...result.requests);
    expandFolderAncestors(harParent);
    workspaceDirty = true;
    if (!saveWorkspaceNow()) {
      const added = new Set([...result.folders, ...result.requests].map((entry) => entry.id));
      workspace.folders = workspace.folders.filter((folder) => !added.has(folder.id));
      workspace.requests = workspace.requests.filter((request) => !added.has(request.id));
      workspaceDirty = false;
      return;
    }
    const imported = result.folders[0];
    if (imported) {
      treeSelection = { kind: "folder", id: imported.id };
      workspace.selectedFolderId = imported.id;
    }
    renderSavedList(imported ? treeSelection : undefined);
    const notes = [s.HarImported.replace("{requests}", String(result.requests.length)).replace("{name}", imported?.name ?? file.name)];
    if (result.omittedHeaders) notes.push(s.HarOmittedHeaders.replace("{count}", String(result.omittedHeaders)));
    if (result.unsupported.length) notes.push(s.HarUnsupported.replace("{items}", result.unsupported.join(", ")));
    if (result.files.length) notes.push(s.CurlFiles.replace("{files}", [...new Set(result.files)].join(", ")));
    showMessage(status, notes.join(" "));
  }

  /**
   * Downloads a folder, the whole tree, or one saved request as
   * `<name>.postman_collection.json`. A request export uses that request's
   * name and skips a missing id. Ancestor folder auth and variables stay.
   */
  function exportCollection(folderId: string | null, savedRequestId?: string): void {
    if (!saveWorkspaceNow()) return;
    const request = savedRequestId ? workspace.requests.find((entry) => entry.id === savedRequestId) : undefined;
    if (savedRequestId && !request) return;
    const name = request?.name
      || (folderId === null ? "MyDevTools" : workspace.folders.find((folder) => folder.id === folderId)?.name ?? "MyDevTools");
    const collection = request
      ? exportPostmanRequest(workspace, request.id, name, requestId())
      : exportPostman(workspace, folderId, name, requestId());
    const blob = new Blob([`${JSON.stringify(collection, null, 2)}\n`], { type: "application/json" });
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = `${name.replace(/[\\/:*?"<>|\u0000-\u001f]/gu, "_").trim().slice(0, 120) || "collection"}.postman_collection.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
  }

  /**
   * Downloads a folder, the whole tree, or one saved request as `<name>.har`.
   * A request export uses that request's name. The cookie jar is not included.
   */
  function exportHarFile(folderId: string | null, requestId?: string): void {
    if (!saveWorkspaceNow()) return;
    const request = requestId ? workspace.requests.find((entry) => entry.id === requestId) : undefined;
    if (requestId && !request) return;
    const name = request?.name
      || (folderId === null ? "MyDevTools" : workspace.folders.find((folder) => folder.id === folderId)?.name ?? "MyDevTools");
    const har = request ? exportHarRequest(workspace, request.id) : exportHar(workspace, folderId);
    const blob = new Blob([`${JSON.stringify(har, null, 2)}\n`], { type: "application/har+json" });
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = `${name.replace(/[\\/:*?"<>|\u0000-\u001f]/gu, "_").trim().slice(0, 120) || "collection"}.har`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
  }

  // A cURL command pasted into the URL field replaces the open request's fields, like Postman.
  workspaceUi.requestUrl.addEventListener("paste", (event) => {
    const text = event.clipboardData?.getData("text/plain") ?? "";
    if (active || !looksLikeCurl(text)) return;
    event.preventDefault();
    let result: CurlImport;
    try {
      result = parseCurl(text);
    } catch (error) {
      showMessage(workspaceUi.root.querySelector<HTMLElement>("[data-http-request-error]")!, curlErrorText(error));
      return;
    }
    delete currentRequest.verifyTls;
    delete currentRequest.httpVersion;
    delete currentRequest.useCookies;
    Object.assign(currentRequest, { timeoutMs: 30000 }, result.fields);
    applyRequest(currentRequest);
    scheduleWorkspaceSave();
    showCurlResult(result);
  });

  function createFolderAt(parentId: string | null): void {
    if (active || (parentId !== null && !workspace.folders.some((folder) => folder.id === parentId))
      || !saveWorkspaceNow()) return;
    const proposed = window.prompt(workspaceUi.strings.FolderName);
    if (proposed === null) return;
    const name = proposed.trim();
    if (!name) {
      window.alert(workspaceUi.strings.FolderNameRequired);
      return;
    }
    const previousSelectedFolderId = workspace.selectedFolderId;
    const parent = parentId === null ? null : workspace.folders.find((folder) => folder.id === parentId) ?? null;
    const parentWasExpanded = parent?.expanded;
    if (parent) parent.expanded = true;
    const folder: HttpSavedFolder = {
      id: requestId(),
      name,
      parentId,
      expanded: true,
    };
    workspace.folders.push(folder);
    workspace.selectedFolderId = folder.id;
    workspaceDirty = true;
    if (!saveWorkspaceNow()) {
      workspace.folders.pop();
      if (parent && parentWasExpanded !== undefined) parent.expanded = parentWasExpanded;
      workspace.selectedFolderId = previousSelectedFolderId;
      workspaceDirty = false;
      return;
    }
    treeSelection = { kind: "folder", id: folder.id };
    renderSavedList(treeSelection);
  }

  function renameTreeItem(target: Exclude<TreeTarget, { kind: "root" }>): void {
    if (active || !saveWorkspaceNow()) return;
    if (target.kind === "folder") {
      const folder = workspace.folders.find((candidate) => candidate.id === target.id);
      if (!folder) return;
      const proposed = window.prompt(workspaceUi.strings.FolderName, folder.name);
      if (proposed === null) return;
      const name = proposed.trim();
      if (!name) {
        window.alert(workspaceUi.strings.FolderNameRequired);
        return;
      }
      const previous = folder.name;
      folder.name = name;
      workspaceDirty = true;
      if (!saveWorkspaceNow()) {
        folder.name = previous;
        workspaceDirty = false;
        return;
      }
      renderSavedList(target);
      return;
    }
    const request = workspace.requests.find((candidate) => candidate.id === target.id);
    if (!request) return;
    const proposed = window.prompt(workspaceUi.strings.RequestName, request.name);
    if (proposed === null) return;
    const previous = request.name;
    const name = proposed.trim();
    if (request === currentRequest) workspaceUi.requestName.value = name;
    else request.name = name;
    workspaceDirty = true;
    if (!saveWorkspaceNow()) {
      request.name = previous;
      if (request === currentRequest) workspaceUi.requestName.value = previous;
      workspaceDirty = false;
      return;
    }
    renderSavedList(target);
  }

  function deleteFolderById(id: string): void {
    if (active || !saveWorkspaceNow()) return;
    const index = workspace.folders.findIndex((folder) => folder.id === id);
    if (index < 0) return;
    const deleted = workspace.folders[index]!;
    if (!window.confirm(workspaceUi.strings.DeleteFolderConfirm.replace("{name}", deleted.name))) return;
    const previousFolderId = workspace.selectedFolderId;
    const previousSelection = treeSelection;
    const deletedWasSelection = targetEquals(previousSelection, { kind: "folder", id });
    const previousFolderParents = new Map(workspace.folders.map((folder) => [folder.id, folder.parentId] as const));
    const previousFolderExpanded = new Map(workspace.folders.map((folder) => [folder.id, folder.expanded] as const));
    const previousRequestFolders = new Map(workspace.requests.map((request) => [request.id, request.folderId] as const));
    for (const folder of workspace.folders) {
      if (folder.parentId === deleted.id) folder.parentId = deleted.parentId;
    }
    for (const request of workspace.requests) {
      if (request.folderId === deleted.id) request.folderId = deleted.parentId;
    }
    workspace.folders.splice(index, 1);
    expandFolderAncestors(currentRequest.folderId);
    workspace.selectedFolderId = previousFolderId === deleted.id ? deleted.parentId : previousFolderId;
    workspaceDirty = true;
    if (!saveWorkspaceNow()) {
      workspace.folders.splice(index, 0, deleted);
      for (const folder of workspace.folders) {
        folder.parentId = previousFolderParents.get(folder.id) ?? null;
        folder.expanded = previousFolderExpanded.get(folder.id) ?? folder.expanded;
      }
      for (const request of workspace.requests) request.folderId = previousRequestFolders.get(request.id) ?? null;
      workspace.selectedFolderId = previousFolderId;
      treeSelection = previousSelection;
      workspaceDirty = false;
      return;
    }
    treeSelection = deletedWasSelection
      ? deleted.parentId && workspace.folders.some((folder) => folder.id === deleted.parentId)
        ? { kind: "folder", id: deleted.parentId }
        : { kind: "request", id: currentRequest.id }
      : previousSelection;
    renderSavedList(treeSelection);
  }

  function deleteRequestById(id: string): void {
    if (active || !saveWorkspaceNow()) return;
    const index = workspace.requests.findIndex((request) => request.id === id);
    if (index < 0) return;
    const deleted = workspace.requests[index]!;
    const label = deleted.name.trim() || workspaceUi.strings.UntitledRequest;
    if (!window.confirm(workspaceUi.strings.DeleteRequestConfirm.replace("{name}", label))) return;
    const requestsBefore = [...workspace.requests];
    const neighbourTab = tabAfterClose(openTabIds(workspace, currentRequest.id), id);
    const previousSelectedId = workspace.selectedId;
    const previousSelectedFolderId = workspace.selectedFolderId;
    const previousCurrentRequest = currentRequest;
    const previousSelection = treeSelection;
    const deletedWasSelection = targetEquals(previousSelection, { kind: "request", id });
    workspace.requests.splice(index, 1);
    if (!workspace.requests.length) workspace.requests.push(createBlankRequest(deleted.folderId));
    const deletedCurrent = deleted === currentRequest;
    const nextRequest = deletedCurrent
      ? workspace.requests.find((request) => request.id === neighbourTab)
        ?? workspace.requests[Math.min(index, workspace.requests.length - 1)]!
      : currentRequest;
    workspace.selectedId = nextRequest.id;
    workspace.selectedFolderId = deletedWasSelection ? null : previousSelectedFolderId;
    workspaceDirty = true;
    if (!saveWorkspaceNow()) {
      workspace.requests = requestsBefore;
      workspace.selectedId = previousSelectedId;
      workspace.selectedFolderId = previousSelectedFolderId;
      currentRequest = previousCurrentRequest;
      treeSelection = previousSelection;
      workspaceDirty = false;
      return;
    }
    treeSelection = deletedWasSelection ? { kind: "request", id: nextRequest.id } : previousSelection;
    tabResponses.delete(id);
    if (deletedCurrent) {
      currentRequest = nextRequest;
      applyRequest(nextRequest);
    } else {
      renderSavedList(treeSelection);
    }
  }

  function runTreeAction(action: TreeAction, target: TreeTarget, returnFocus: HTMLElement | null): void {
    if (action === "client-settings") {
      clientSettings.open(returnFocus ?? workspaceUi.savedList);
      return;
    }
    if (action === "cookies") {
      cookiesDialog.open(returnFocus ?? workspaceUi.savedList);
      return;
    }
    if (active || !targetExists(target)) return;
    if (action === "new-request") {
      createRequestAt(parentForTarget(target));
      return;
    }
    if (action === "new-folder") {
      createFolderAt(parentForTarget(target));
      return;
    }
    if (action === "import-curl") {
      importParent = parentForTarget(target);
      importDialog.open(returnFocus ?? workspaceUi.savedList);
      return;
    }
    if (action === "import-postman") {
      postmanParent = parentForTarget(target);
      postmanInput.click();
      return;
    }
    if (action === "import-har") {
      harParent = parentForTarget(target);
      harInput?.click();
      return;
    }
    if (action === "run") {
      if (target.kind !== "request") runner.open(returnFocus ?? workspaceUi.savedList, target.kind === "folder" ? target.id : null);
      return;
    }
    if (action === "export-postman") {
      if (target.kind === "request") exportCollection(null, target.id);
      else exportCollection(target.kind === "folder" ? target.id : null);
      return;
    }
    if (action === "export-har") {
      exportHarFile(target.kind === "folder" ? target.id : null, target.kind === "request" ? target.id : undefined);
      return;
    }
    if (target.kind === "root") return;
    if (action === "settings") {
      if (target.kind === "folder") folderSettings.open(returnFocus ?? workspaceUi.savedList, target.id);
    } else if (action === "rename") renameTreeItem(target);
    else if (action === "move") openMoveDialog(target, returnFocus);
    else if (target.kind === "folder") deleteFolderById(target.id);
    else deleteRequestById(target.id);
  }

  workspaceUi.newRequest.addEventListener("click", () => {
    createRequestAt(parentForTarget(targetExists(treeSelection) ? treeSelection : { kind: "root" }));
  });
  workspaceUi.newFolder.addEventListener("click", () => {
    createFolderAt(parentForTarget(targetExists(treeSelection) ? treeSelection : { kind: "root" }));
  });
  /** Shows another copy of the workspace; `keepSelection` keeps this window's open request. */
  function replaceWorkspace(next: HttpWorkspace | null, keepSelection = false): void {
    const keepId = keepSelection ? currentRequest.id : null;
    // A clean replace shows what storage holds; a dirty one keeps the old confirmation.
    const fromStorage = !workspaceDirty && next !== null;
    workspace = next ?? {
      v: 1,
      selectedId: "",
      requests: [],
      folders: [],
      selectedFolderId: null,
      sidebarWidth: 240,
    };
    if (!workspace.requests.length) {
      const initial = createBlankRequest();
      workspace.selectedId = initial.id;
      workspace.requests.push(initial);
    }
    if (keepId && workspace.requests.some((request) => request.id === keepId)) workspace.selectedId = keepId;
    if (fromStorage) savedFingerprints = fingerprints(workspace);
    const kept = new Set(workspace.requests.map((request) => request.id));
    for (const id of tabResponses.keys()) if (!kept.has(id)) tabResponses.delete(id);
    closeTreeMenu(false);
    if (workspaceUi.moveDialog.open) workspaceUi.moveDialog.close();
    if (envDialog.open) envDialog.close();
    if (folderDialog.open) folderDialog.close();
    const openImport = workspaceUi.root.querySelector<HTMLDialogElement>("[data-http-import-dialog]");
    if (openImport?.open) openImport.close();
    finishDragging();
    renderEnvironmentSwitcher();
    currentRequest = workspace.requests.find((request) => request.id === workspace.selectedId)!;
    treeSelection = { kind: "request", id: currentRequest.id };
    applySidebarWidth(workspace.sidebarWidth);
    hideMessage(workspaceUi.loadError);
    applyRequest(currentRequest);
  }

  function syncStorageNotes(): void {
    workspacePrivacy.textContent = storage === "agent" && agentStore
      ? s.WorkspacePrivacyAgent : s.WorkspacePrivacy;
  }

  async function flushAgentWorkspace(keepalive = false): Promise<void> {
    const store = agentStore;
    if (!store) return;
    const outcome = await store.flush({ keepalive });
    if (store !== agentStore) return;
    if (outcome.kind === "saved") {
      if (!store.hasPending && queuedFingerprints) {
        savedFingerprints = queuedFingerprints;
        queuedFingerprints = null;
        renderOpenTabs();
      }
      hideMessage(workspaceUi.saveError);
      workspaceChannel?.postMessage({ revision: outcome.revision });
    } else if (outcome.kind === "conflict") {
      captureCurrentRequest();
      const merged = mergeHttpWorkspaceConflict(outcome.remote, workspace, currentRequest.id);
      // Marked dirty first: the merged copy is not stored yet.
      workspaceDirty = true;
      replaceWorkspace(merged);
      showMessage(workspaceStatus, s.WorkspaceMerged);
      workspaceDirty = true;
      saveWorkspaceNow();
    } else if (outcome.kind === "error") {
      showMessage(workspaceUi.saveError, `${s.WorkspaceAgentSaveError} ${errorText(outcome.error)}`);
    }
  }

  /** Re-reads the agent copy after another window saved, unless this one has unsaved edits. */
  async function reloadAgentWorkspace(knownRevision?: number): Promise<void> {
    const store = agentStore;
    if (!store || workspaceDirty || store.hasPending || active) return;
    if (knownRevision !== undefined && knownRevision <= store.revision) return;
    try {
      const before = store.revision;
      const loaded = await store.load();
      if (store !== agentStore || workspaceDirty || store.hasPending || active || loaded.revision === before) return;
      replaceWorkspace(loaded.workspace, true);
      if (workspaceDirty) saveWorkspaceNow();
    } catch (error) {
      showMessage(workspaceUi.loadError, `${s.WorkspaceAgentLoadError} ${errorText(error)}`);
    }
  }

  /**
   * Opens the agent's encrypted copy once a session has `vault.data`. A browser
   * copy (or edits made while waiting) is moved in, appended under its own folder
   * when the agent already has requests, and removed only after the agent confirms.
   */
  async function attachAgentStorage(): Promise<void> {
    if (agentStore) {
      if (agentStore.hasPending) await flushAgentWorkspace();
      else await reloadAgentWorkspace();
      return;
    }
    if (!client.capabilities.includes("vault.data")) {
      if (client.info?.capabilities.includes("vault.data")) showMessage(workspaceStatus, s.WorkspaceAgentRepair);
      return;
    }
    if (attaching) return;
    attaching = true;
    const store = new AgentWorkspaceStore(client);
    try {
      const remote = await store.load();
      captureCurrentRequest();
      const browserCopy = storage === "browser" ? loadHttpWorkspace().workspace : null;
      const local = browserCopy ?? (workspaceDirty ? workspace : null);
      let next = remote.workspace;
      if (local && (!next || !sameHttpWorkspaceContent(next, local))) {
        next = next ? appendHttpWorkspace(next, local, s.WorkspaceImportedFolder, requestId) : local;
        store.queue(next);
        const outcome = await store.flush();
        if (outcome.kind === "conflict") {
          // Another window moved first: retry on top of what it saved.
          next = appendHttpWorkspace(outcome.remote, local, s.WorkspaceImportedFolder, requestId);
          store.queue(next);
          const retry = await store.flush();
          if (retry.kind !== "saved") throw retry.kind === "error" ? retry.error : new LocalAgentError("revision_conflict");
        } else if (outcome.kind !== "saved") {
          throw outcome.kind === "error" ? outcome.error : new LocalAgentError("vault_unavailable");
        }
        showMessage(workspaceStatus, s.WorkspaceAgentMoved);
      } else if (!next) {
        next = workspace;
      }
      // Unreadable browser data is left alone, as in browser mode.
      if (browserCopy) removeHttpWorkspace();
      writeHttpWorkspaceLocation("agent");
      storage = "agent";
      agentStore = store;
      agentHistory = null;
      void moveHistoryToAgent();
      workspaceDirty = false;
      replaceWorkspace(next, true);
      hideMessage(workspaceUi.saveError);
      if (!local || next === remote.workspace) hideMessage(workspaceStatus);
      if (workspaceDirty) saveWorkspaceNow();
    } catch (error) {
      showMessage(workspaceUi.loadError, `${s.WorkspaceAgentLoadError} ${errorText(error)}`);
    } finally {
      attaching = false;
      syncStorageNotes();
      void loadKeptCookies();
    }
  }

  window.addEventListener("pagehide", () => {
    saveWorkspaceNow();
    if (storage === "agent") void flushAgentWorkspace(true);
  });
  window.addEventListener("storage", (event) => {
    if (event.key === HTTP_WORKSPACE_LOCATION_KEY) {
      // Another window moved the workspace to the agent: follow it.
      if (readHttpWorkspaceLocation() === "agent" && storage === "browser") {
        storage = "agent";
        if (client.connected) void attachAgentStorage();
        else showMessage(workspaceStatus, strings.WorkspaceAgentLocked);
      }
      return;
    }
    if (storage !== "browser" || event.key !== HTTP_WORKSPACE_STORAGE_KEY || workspaceDirty || active) return;
    const incoming = loadHttpWorkspace();
    if (incoming.error) {
      showMessage(workspaceLoadError, strings.WorkspaceLoadError);
      return;
    }
    replaceWorkspace(incoming.workspace);
    if (workspaceDirty) saveWorkspaceNow();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      saveWorkspaceNow();
      if (storage === "agent") void flushAgentWorkspace(true);
    } else if (storage === "agent") {
      void reloadAgentWorkspace();
    }
  });
  workspaceChannel?.addEventListener("message", (event: MessageEvent<unknown>) => {
    const data = event.data;
    if (storage !== "agent" || typeof data !== "object" || data === null || !("revision" in data)
      || typeof data.revision !== "number") return;
    void reloadAgentWorkspace(data.revision);
  });
  if (storage === "agent") showMessage(workspaceStatus, strings.WorkspaceAgentLocked);
  syncStorageNotes();
  if (loadedWorkspace.error) showMessage(workspaceLoadError, strings.WorkspaceLoadError);
  else hideMessage(workspaceLoadError);
  hideMessage(workspaceSaveError);
  applyRequest(currentRequest);
  if (workspaceDirty) saveWorkspaceNow();
  const errorText = (error: unknown): string => {
    if (error instanceof LocalAgentError) return strings[`Error_${error.code}`] || strings.ErrorGeneric;
    if (error instanceof Error && error.message) return error.message;
    return strings.ErrorGeneric;
  };
  const setConnected = (connected: boolean): void => {
    connect.disabled = connected;
    disconnect.disabled = !connected;
    send.disabled = !connected || active !== null;
    code.disabled = connected;
    agentMeta.hidden = !connected;
    secretsButton.hidden = !connected || !client.capabilities.includes("vault.secrets");
    if (secretsButton.hidden && secretsDialog.open) secretsDialog.close();
    if (connected) void loadClientCertificates();
    else clientCertificates = [];
    connectionState.textContent = connected ? strings.AgentConnectedShort : strings.AgentDisconnectedShort;
    popover.sync(client);
    storageWarning.hidden = !connected || client.persisted;
    storageWarning.textContent = strings.ConnectionNotSaved;
  };
  const setSending = (sending: boolean): void => {
    send.disabled = sending || !client.connected;
    cancel.disabled = !sending;
    cancel.hidden = !sending;
    if (sending) requestStatus.classList.remove("visually-hidden");
    method.disabled = sending;
    requestUrl.disabled = sending;
    workspaceUi.newRequest.disabled = sending;
    workspaceUi.newFolder.disabled = sending;
    tabNew.disabled = sending;
    examplesSelect.disabled = sending;
    exampleDelete.disabled = sending;
    exampleSave.disabled = sending || shownExample !== null || !tabResponses.has(currentRequest.id);
    queueHintRefresh();
    workspaceUi.treeMenuButton.disabled = sending;
    workspaceUi.moveDestination.disabled = sending;
    workspaceUi.moveConfirm.disabled = sending;
    if (sending) {
      closeTreeMenu(false);
      if (workspaceUi.moveDialog.open) workspaceUi.moveDialog.close();
      finishDragging();
    }
    for (const item of workspaceUi.savedList.querySelectorAll<HTMLButtonElement>(
      "[data-http-item-kind], [data-http-folder-toggle]",
    )) {
      item.disabled = sending;
      item.draggable = !sending && item.hasAttribute("data-http-item-kind");
    }
  };

  const connectAgent = async (automatic = false): Promise<void> => {
    hideMessage(connectionError);
    showMessage(connectionStatus, strings.Connecting);
    connectionState.textContent = strings.Connecting;
    connect.disabled = true;
    const pairingCode = automatic ? "" : code.value.trim();
    try {
      let info;
      if (pairingCode) {
        const inspected = await client.inspect();
        const advertised = Array.isArray(inspected.capabilities) ? inspected.capabilities : [];
        info = await client.pair(pairingCode, mergeCapabilities(advertised, "http.request", client.capabilities));
      } else {
        info = await client.restore();
      }
      if (!info) {
        setConnected(false);
        hideMessage(connectionStatus);
        if (!automatic) showMessage(connectionError, strings.Error_unauthorized);
        return;
      }
      agentVersion.textContent = info.version;
      if (capabilitiesLabel) capabilitiesLabel.textContent = client.capabilities.join(", ");
      setConnected(true);
      showMessage(connectionStatus, strings.Connected);
      void attachAgentStorage();
    } catch (error) {
      setConnected(false);
      hideMessage(connectionStatus);
      showMessage(connectionError, errorText(error));
    } finally {
      code.value = "";
      popover.sync(client);
      if (!client.connected) connect.disabled = false;
    }
  };
  connect.addEventListener("click", () => { void connectAgent(); });
  const secrets = bindSecretsDialog(secretsDialog, {
    client,
    strings,
    errorText,
    requestUrl: () => requestUrl.value,
  });
  secretsButton.addEventListener("click", () => {
    closeTreeMenu(false);
    secrets.open(secretsButton);
  });
  void connectAgent(true);
  // A pairing made in another window lands here only while this one cannot work anyway.
  onAgentSessionSaved(() => {
    if (!client.connected || !client.capabilities.includes("http.request")
      || (!client.capabilities.includes("vault.data") && client.info?.capabilities.includes("vault.data"))) {
      void connectAgent(true);
    }
  });

  disconnect.addEventListener("click", async () => {
    const pending = client.disconnect();
    if (active) {
      active.abort.abort();
      active = null;
    }
    setConnected(false);
    setSending(false);
    connect.disabled = true;
    hideMessage(connectionError);
    hideMessage(connectionStatus);
    hideMessage(requestStatus);
    try {
      await pending;
      showMessage(connectionStatus, strings.Disconnected);
    } catch (error) {
      showMessage(connectionError, errorText(error));
    } finally {
      popover.sync(client);
      connect.disabled = client.connected;
    }
  });

  const runner = bindRunnerDialog(root.querySelector<HTMLDialogElement>("[data-http-runner-dialog]")!, {
    strings: s,
    workspace: () => workspace,
    prepare: saveWorkspaceNow,
    connected: () => client.connected,
    deps: (signal) => requestDeps(signal),
    errorText: (error) => error instanceof ScriptTimeoutError ? s.ScriptTimeout : buildErrorText(error),
    changed: () => {
      scheduleWorkspaceSave();
      queueHintRefresh();
    },
  });

  /**
   * Script, build and agent access for request runs; Send and the Collection
   * Runner share it. `cancel` stops the agent request in flight.
   */
  function requestDeps(signal: AbortSignal, hooks: {
    id?: string;
    onScripts?(): void;
    onSend?(): void;
    /** Send only: event streams stay open and ws:// URLs connect; the Runner reads every reply whole. */
    stream?: StreamHooks;
  } = {}): RunDeps & { cancel(): void } {
    const bodyLimit = client.info?.limits.maxRequestBodyBytes ?? DEFAULT_REQUEST_BODY_BYTES;
    let inFlight: string | null = null;
    return {
      runScripts: (job) => {
        hooks.onScripts?.();
        return scriptSandbox.run(job, { signal });
      },
      build: async (input) => {
        const built = await buildHttpRequest({ ...input,
          readFile: (ref) => readBodyFile(ref, bodyLimit),
          oauthToken: (config) => oauthToken(config, { signal }),
        });
        if (requestBodyTooLarge(built.body.byteLength, bodyLimit)) throw new HttpBuildError("body_limit");
        return built;
      },
      send: async (built, request) => {
        const id = hooks.id ?? requestId();
        if (workspace.proxy?.enabled && proxyUrlError(workspace.proxy.url)) throw new LocalAgentError("proxy_invalid");
        const certificate = certificatesAvailable() ? certificateFor(built.url, clientCertificates) : undefined;
        const transport = { ...transportFields(request, workspace.proxy), ...(certificate ? { clientCertificate: certificate } : {}) };
        if (Object.keys(transport).length && !client.info?.features?.includes(HTTP_OPTIONS_FEATURE)) {
          throw new LocalAgentError("agent_outdated");
        }
        const timeoutMs = Math.max(100, Math.min(client.info?.limits.maxTimeoutMs ?? 120000, request.timeoutMs || 30000));
        if (isWebSocketUrl(built.url)) {
          if (!hooks.stream) throw new LocalAgentError("websocket_runner");
          if (!client.capabilities.includes(WEBSOCKET_CAPABILITY)) {
            throw new LocalAgentError(client.info?.capabilities.includes(WEBSOCKET_CAPABILITY) ? "stream_repair" : "websocket_unsupported");
          }
          if (built.basicAuth) throw new LocalAgentError("websocket_basic_secret");
          const { headers, protocols } = splitWebSocketProtocols(built.headers);
          // A WebSocket handshake is HTTP/1.1 only; the rest of the transport applies.
          const { httpVersion: _version, ...socketTransport } = transport;
          inFlight = id;
          hooks.onSend?.();
          return await connectSocket({
            id, url: built.url, headers, timeoutMs, ...(protocols.length ? { protocols } : {}), ...socketTransport,
          }, hooks.stream, signal).finally(() => {
            inFlight = null;
          });
        }
        // An older agent takes no jar: the request goes with its own headers only.
        const now = nowSeconds();
        const jar = request.useCookies !== false && cookiesAvailable()
          ? cookieJar.filter((cookie) => !cookieExpired(cookie, now)).map(compactCookie) : undefined;
        inFlight = id;
        hooks.onSend?.();
        try {
          return await client.request({
            id,
            method: built.method,
            url: built.url,
            headers: built.headers,
            bodyBase64: bytesToBase64(built.body),
            timeoutMs,
            followRedirects: request.followRedirects,
            ...(hooks.stream && client.capabilities.includes(SSE_CAPABILITY) ? { streamEvents: true } : {}),
            ...(built.basicAuth ? { basicAuth: built.basicAuth } : {}),
            ...transport,
            ...(jar ? { cookies: jar } : {}),
          }, signal).then((response) => {
            const changes = response.cookies;
            if (changes?.length) void changeCookies((current) => applyCookieChanges(current, changes, nowSeconds())).catch(() => undefined);
            return certificate ? { ...response, clientCertificate: certificate } : response;
          });
        } finally {
          inFlight = null;
        }
      },
      cancel: () => {
        if (inFlight) void client.cancel(inFlight).catch(() => undefined);
      },
    };
  }

  /**
   * Opens a WebSocket and resolves with its handshake as a response. The view
   * starts before the promise settles, so frames in the same chunk are logged;
   * `ended` reports when the open connection is over.
   */
  function connectSocket(
    request: Parameters<LocalAgentClient["connectWebSocket"]>[0], stream: StreamHooks, signal: AbortSignal,
  ): Promise<LocalHttpResponse> {
    const started = performance.now();
    return new Promise((resolve, reject) => {
      let settled = false;
      client.connectWebSocket(request, (line) => {
        if (settled) {
          stream.line(line);
        } else if (line.type === "open" || line.type === "rejected") {
          settled = true;
          const response = handshakeResponse(line, request.url, Math.round(performance.now() - started));
          if (line.type === "open") stream.opened(response, line.protocol);
          resolve(response);
        } else if (line.type === "error") {
          settled = true;
          reject(new LocalAgentError(line.code));
        }
      }, signal).then(() => {
        if (!settled) reject(new LocalAgentError("invalid_response"));
        else stream.ended(null);
      }, (error: unknown) => {
        if (!settled) reject(error);
        else stream.ended(error);
      });
    });
  }

  send.addEventListener("click", async () => {
    if (!saveWorkspaceNow()) return;
    hideMessage(requestError);

    const id = requestId();
    const abort = new AbortController();
    // As written, before sending: history keeps {{vars}} and secrets unresolved.
    const sentRequest = structuredClone(currentRequest);
    let sent = false;
    active = { id, abort };
    setSending(true);
    showMessage(requestStatus, strings.Sending);
    responseBlob = null;
    download.disabled = true;
    result.hidden = true;
    responseMeta.hidden = true;
    previewRevision++;
    rawPreview = "";
    prettyPreview = null;
    htmlSource = null;
    htmlFrame.removeAttribute("srcdoc");
    htmlPreview.hidden = true;
    htmlButton.hidden = true;
    syncEmptyState(output, true);
    // Resolves when an open WebSocket is over; Send stays busy until then.
    let socketOpen = false;
    let socketEnded!: () => void;
    const socketDone = new Promise<void>((resolve) => {
      socketEnded = resolve;
    });
    const stream: StreamHooks = {
      opened: (response, protocol) => {
        socketOpen = true;
        if (active?.id === id) active.streaming = true;
        socketView.start(response, protocol);
      },
      line: (line) => socketView.line(line, codeText),
      ended: (error) => {
        if (error) socketView.failed(error instanceof DOMException && error.name === "AbortError" ? strings.Canceled : errorText(error));
        socketEnded();
      },
    };

    try {
      let run;
      try {
        run = await runHttpRequest(workspace, currentRequest, requestDeps(abort.signal, {
          id,
          onScripts: () => showMessage(requestStatus, strings.ScriptRunning),
          onSend: () => {
            sent = true;
            showMessage(requestStatus, strings.Sending);
          },
          stream,
        }));
      } catch (error) {
        if (!(error instanceof HttpBuildError)) throw error;
        if (active?.id !== id) return;
        hideMessage(requestStatus);
        showMessage(requestError, buildErrorText(error));
        if (error.code === "url") {
          requestUrl.focus();
        } else if (error.code === "file_missing" || error.code === "file_unset" || error.code === "graphql_variables" || error.code === "body_limit") {
          root.querySelector<HTMLButtonElement>("#http-request-body-tab")?.click();
        } else if (error.code === "headers") {
          root.querySelector<HTMLButtonElement>("#http-request-headers-tab")?.click();
          root.querySelector<HTMLInputElement>('[data-http-table="headers"] [data-row-key]')?.focus();
        } else if (currentRequest.auth?.type !== "inherit" || error.code === "oauth_token") {
          root.querySelector<HTMLButtonElement>("#http-request-auth-tab")?.click();
        }
        return;
      } finally {
        // Scripts may have written environment, global or folder variables.
        scheduleWorkspaceSave();
        queueHintRefresh();
      }
      if (active?.id !== id || abort.signal.aborted) return;
      const scripts: ScriptResults | null = run.tests.length || run.logs.length || run.scriptError
        ? { tests: run.tests, logs: run.logs, error: run.scriptError } : null;
      if (!run.response) {
        hideMessage(requestStatus);
        if (run.scriptError) {
          showMessage(requestError, s.ScriptErrorIn.replace("{event}", s.ScriptPre).replace("{script}", run.scriptError.script)
            .replace("{message}", run.scriptError.message));
          root.querySelector<HTMLButtonElement>("#http-request-scripts-tab")?.click();
        } else {
          showMessage(requestStatus, strings.RequestSkipped);
        }
        return;
      }
      const response = run.response;
      tabResponses.set(currentRequest.id, { response, scripts });
      shownExample = null;
      history.record(historyEntry(sentRequest, { status: response.status, elapsedMs: response.elapsedMs,
        sizeBytes: base64ToBytes(response.bodyBase64).byteLength }, requestId()));
      if (response.stream === "sse") {
        eventsView.start(response);
        active.streaming = true;
      }
      renderResponse(response, scripts);
      if (response.stream === "sse") {
        await client.sseStream(id, (line) => eventsView.line(line, codeText), abort.signal).catch((error: unknown) => {
          eventsView.failed(error instanceof DOMException && error.name === "AbortError" ? strings.Canceled : errorText(error));
        });
      } else if (socketOpen) {
        await socketDone;
      }
    } catch (error) {
      if (active?.id !== id) return;
      if ((error instanceof DOMException && error.name === "AbortError")
        || (error instanceof LocalAgentError && error.code === "cancelled")) {
        showMessage(requestStatus, strings.Canceled);
      } else if (error instanceof ScriptTimeoutError) {
        hideMessage(requestStatus);
        showMessage(requestError, strings.ScriptTimeout);
      } else {
        hideMessage(requestStatus);
        showMessage(requestError, errorText(error));
        if (sent && error instanceof LocalAgentError) history.record(historyEntry(sentRequest, { status: null, error: error.code }, requestId()));
        if (!client.connected) {
          setConnected(false);
        }
      }
    } finally {
      if (active?.id === id) {
        active = null;
        setSending(false);
      }
    }
  });

  cancel.addEventListener("click", async () => {
    if (!active) return;
    const current = active;
    cancel.disabled = true;
    if (current.streaming) eventsView.stopping();
    try {
      await client.cancel(current.id);
    } catch (error) {
      showMessage(requestError, errorText(error));
    } finally {
      // An open stream ends with its last line from the agent; the abort is the fallback.
      if (current.streaming) window.setTimeout(() => current.abort.abort(), 3000);
      else current.abort.abort();
    }
  });

  // The desktop asks only at drag start. Never export a truncated preview,
  // formatted JSON, rendered HTML or any of the request/session metadata.
  download.addEventListener("mdt:response-drag", (event) => {
    if (!responseBlob) return;
    const detail = (event as CustomEvent<ResponseDrag>).detail;
    const type = responseBlob.type.split(";", 1)[0]!.trim();
    if (rawPreview && !type.startsWith("image/") && isTextContentType(type) && !responsePreviewTruncated(responseBlob.size)) {
      detail.text = { value: rawPreview, mime: type };
    } else {
      detail.file = new File([responseBlob], responseName, { type: type.endsWith("+json") ? "application/json" : type });
    }
  });

  download.addEventListener("click", () => {
    if (!responseBlob) return;
    const objectUrl = URL.createObjectURL(responseBlob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = responseName;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
  });

  /** Timing tab: a waterfall of the agent's phases and the connection; hidden for examples and older agents. */
  function renderTiming(response: LocalHttpResponse | null): void {
    const phases = response ? timingPhases(response) : null;
    timingTab.hidden = !phases;
    if (!phases || !response) {
      if (timingTab.getAttribute("aria-selected") === "true") responseBodyTab.click();
      timingList.replaceChildren();
      connectionList.replaceChildren();
      return;
    }
    const total = Math.max(response.elapsedMs, phases.reduce((sum, entry) => sum + entry.ms, 0), 0.001);
    let offset = 0;
    const row = (label: string, ms: number, start: number | null): HTMLLIElement => {
      const item = document.createElement("li");
      const name = document.createElement("span");
      name.textContent = label;
      const track = document.createElement("span");
      track.className = "http-timing-track";
      track.setAttribute("aria-hidden", "true");
      if (start !== null) {
        const bar = document.createElement("span");
        bar.className = "http-timing-bar";
        bar.style.left = `${(start / total) * 100}%`;
        bar.style.width = `${(ms / total) * 100}%`;
        track.append(bar);
      }
      const value = document.createElement("span");
      value.className = "http-timing-ms mono";
      value.textContent = formatPhaseMs(ms);
      item.append(name, track, value);
      return item;
    };
    const items = phases.map((entry) => {
      const item = row(PHASE_LABELS[entry.phase], entry.ms, offset);
      offset += entry.ms;
      return item;
    });
    // elapsedMs is whole milliseconds; never show a total below its phases.
    const totalRow = row(s.TimingTotal, Math.max(response.elapsedMs, offset), null);
    totalRow.classList.add("is-total");
    timingList.replaceChildren(...items, totalRow);
    const facts: [string, string, boolean?][] = [];
    if (response.httpVersion) facts.push([s.ConnectionVersion, response.httpVersion]);
    if (response.remoteAddress) facts.push([s.ConnectionRemote, response.remoteAddress]);
    if (response.tls) {
      facts.push([s.ConnectionTls, `${response.tls.protocol.replace("TLSv1_", "TLS 1.")} · ${response.tls.cipher}`]);
      facts.push([s.ConnectionCertificate, response.tls.verified ? s.CertificateVerified : s.CertificateNotVerified, !response.tls.verified]);
    }
    if (response.clientCertificate) facts.push([s.ConnectionClientCertificate, response.clientCertificate]);
    if (response.redirects) facts.push([s.ConnectionRedirects, String(response.redirects)]);
    connectionList.replaceChildren(...facts.flatMap(([term, detail, warning]) => {
      const dt = document.createElement("dt");
      dt.textContent = term;
      const dd = document.createElement("dd");
      dd.className = warning ? "mono is-warning" : "mono";
      dd.textContent = detail;
      return [dt, dd];
    }));
  }

  /** Cookies tab: what the response's `Set-Cookie` headers changed in the jar; only when the jar was sent. */
  let responseHost = "";
  function renderResponseCookies(response: LocalHttpResponse | null): void {
    const changes = response?.cookies;
    cookiesTab.hidden = !changes;
    if (!changes) {
      if (cookiesTab.getAttribute("aria-selected") === "true") responseBodyTab.click();
      responseCookies.replaceChildren();
      return;
    }
    try {
      responseHost = new URL(response.url).hostname;
    } catch {
      responseHost = "";
    }
    const now = nowSeconds();
    cookiesCount.textContent = changes.length ? String(changes.length) : "";
    responseCookies.replaceChildren(...changes.map((cookie) => cookieItem(cookie, s, { withDomain: true, removed: cookieExpired(cookie, now) })));
    responseCookies.hidden = changes.length === 0;
    responseCookiesEmpty.hidden = changes.length !== 0;
  }
  manageCookies.addEventListener("click", () => cookiesDialog.open(manageCookies, responseHost));

  /** Shows a response; `exampleName` marks a saved example (no time or final URL). */
  function renderResponse(response: LocalHttpResponse, scripts: ScriptResults | null = null, exampleName?: string): void {
    testsPanel.render(scripts);
    dropMedia();
    const bytes = base64ToBytes(response.bodyBase64);
    const type = response.headers.find((header) => header.name.toLowerCase() === "content-type")?.value ?? "";
    responseBlob = new Blob([bytes.slice().buffer], { type: type || "application/octet-stream" });
    responseName = safeFilename(response.headers, s.DownloadName || "response.bin");
    responseUi.status.textContent = `${response.status} ${response.statusText}`.trim();
    responseUi.status.classList.toggle("is-error", response.status >= 400);
    responseUi.meta.hidden = false;
    responseUi.time.textContent = exampleName === undefined ? `${response.elapsedMs} ms` : s.ExampleLabel;
    responseUi.size.textContent = formatBytes(bytes.byteLength, 2);
    responseUi.url.textContent = response.url;
    responseUi.url.parentElement!.hidden = !response.url;
    responseUi.headers.textContent = response.headers.map((header) => `${header.name}: ${header.value}`).join("\n");
    renderTiming(exampleName === undefined ? response : null);
    renderResponseCookies(exampleName === undefined ? response : null);
    eventsView.show(response);
    socketView.show(response);
    for (const tab of [eventsTab, messagesTab]) if (tab.hidden && tab.getAttribute("aria-selected") === "true") responseBodyTab.click();
    prettyPreview = null;
    const mime = type.split(";", 1)[0]?.trim().toLowerCase() ?? "";
    sourceLanguage = mime === "application/json" || mime.endsWith("+json") ? "json"
      : mime === "text/html" || mime === "application/xhtml+xml" ? "html"
      : mime === "application/xml" || mime === "text/xml" || mime.endsWith("+xml") ? "xml"
      : mime === "application/javascript" || mime === "text/javascript" ? "typescript" : "text";
    responseUi.type.textContent = mime;
    if (isTextContentType(type)) {
      const previewBytes = bytes.subarray(0, RESPONSE_PREVIEW_MAX_BYTES);
      const text = textDecoderFor(type).decode(previewBytes);
      const truncated = responsePreviewTruncated(bytes.byteLength);
      if (!truncated && (mime === "text/html" || mime === "application/xhtml+xml")) {
        htmlSource = text;
      }
      rawPreview = truncated && s.PreviewTruncated
        ? `${text}\n\n${s.PreviewTruncated}`
        : text;
      if (!truncated && (mime === "application/json" || mime.endsWith("+json"))) {
        prettyPreview = formatResponseJson(text);
      }
    } else {
      rawPreview = s.BinaryPreview;
    }
    mediaKind = mime === "application/pdf" ? "pdf"
      : /^image\/(?:png|jpeg|gif|webp|avif|bmp|x-icon|vnd\.microsoft\.icon|svg\+xml)$/u.test(mime) ? "image" : null;
    if (mediaKind && bytes.byteLength) mediaUrl = URL.createObjectURL(new Blob([bytes.slice().buffer], { type: mime }));
    mediaButton.hidden = mediaUrl === null;
    responseUi.prettyButton.disabled = prettyPreview === null;
    htmlButton.hidden = htmlSource === null;
    responseUi.result.hidden = false;
    void showPreview(mediaUrl !== null ? "media" : prettyPreview === null ? "raw" : "pretty");
    syncEmptyState(responseUi.output, false);
    responseUi.download.disabled = false;
    showMessage(responseUi.requestStatus, exampleName !== undefined ? `${s.ExampleLabel} «${exampleName}» · ${response.status}` : s.ResponseSummary
      .replace("{status}", String(response.status))
      .replace("{time}", String(response.elapsedMs))
      .replace("{size}", formatBytes(bytes.byteLength, 2)));
    responseUi.requestStatus.classList.add("visually-hidden");
  }
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
else init();
