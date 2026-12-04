import assert from "node:assert/strict";
import { test } from "node:test";
import { exportHar, exportHarRequest, HarError, HAR_IMPORT_MAX_BYTES, harTooLarge, importHar } from "../src/tools/http-har.ts";
import type { HttpSavedFolder, HttpSavedRequest, HttpWorkspace } from "../src/tools/http-workspace.ts";

test("a HAR of exactly 16 MiB is still accepted and one extra byte is refused", () => {
  assert.equal(HAR_IMPORT_MAX_BYTES, 16 * 1024 * 1024);
  assert.equal(harTooLarge(0), false);
  assert.equal(harTooLarge(HAR_IMPORT_MAX_BYTES), false);
  assert.equal(harTooLarge(HAR_IMPORT_MAX_BYTES + 1), true);
});

const ids = () => {
  let next = 0;
  return () => `id${++next}`;
};

const har = {
  log: {
    version: "1.2",
    entries: [
      {
        request: {
          method: "POST",
          url: "https://shop.example/orders?expand=items",
          headers: [
            { name: "Content-Type", value: "application/json" },
            { name: "Cookie", value: "sid=secret" },
            { name: "Authorization", value: "Bearer token" },
            { name: "X-Trace", value: "1" },
          ],
          cookies: [{ name: "sid", value: "secret" }],
          queryString: [{ name: "expand", value: "items" }],
          postData: { mimeType: "application/json", text: "{\"sku\":1}" },
        },
      },
      {
        request: {
          method: "PUT",
          url: "https://shop.example/upload",
          headers: [{ name: "cookie", value: "a=b" }],
          queryString: [],
          postData: {
            mimeType: "multipart/form-data",
            params: [
              { name: "note", value: "hi" },
              { name: "pic", fileName: "pic.png", contentType: "image/png" },
            ],
          },
        },
      },
      {
        request: {
          method: "COPY",
          url: "https://shop.example/move",
          headers: [],
          queryString: [],
        },
      },
      { request: { method: "GET" } },
      { request: { url: "https://shop.example/no-method" } },
      {
        request: {
          method: "POST",
          url: "https://shop.example/form",
          headers: [],
          queryString: [],
          postData: { mimeType: "application/x-www-form-urlencoded", params: [{ name: "a", value: "1" }, { name: "b", value: "2" }] },
        },
      },
    ],
  },
};

test("imports HAR entries into one folder and leaves Cookie and Authorization out", () => {
  const result = importHar(structuredClone(har), "parent", ids(), "session");
  assert.equal(result.folders.length, 1);
  assert.equal(result.folders[0]!.name, "session");
  assert.equal(result.folders[0]!.parentId, "parent");
  assert.equal(result.requests.length, 4);
  assert.equal(result.omittedHeaders, 3);
  assert.deepEqual(result.unsupported, ["COPY"]);
  assert.deepEqual(result.files, ["pic.png"]);

  const post = result.requests[0]!;
  assert.equal(post.method, "POST");
  assert.equal(post.url, "https://shop.example/orders?expand=items");
  assert.equal(post.auth, undefined);
  assert.deepEqual(post.headers.map((row) => row.name), ["Content-Type", "X-Trace"]);
  assert.deepEqual(post.params.map((row) => [row.name, row.value]), [["expand", "items"]]);
  assert.equal(post.bodyMode, "raw");
  assert.equal(post.bodyFormat, "json");
  assert.equal(post.body, "{\"sku\":1}");

  const upload = result.requests[1]!;
  assert.equal(upload.bodyMode, "formdata");
  assert.equal(upload.formdata?.[1]?.kind, "file");
  assert.equal(upload.formdata?.[1]?.file, null);

  assert.equal(result.requests[2]!.method, "GET");
  assert.equal(result.requests[3]!.bodyMode, "urlencoded");
  assert.deepEqual(result.requests[3]!.urlencoded?.map((row) => row.name), ["a", "b"]);
});

test("a file that is not a HAR log is refused", () => {
  assert.throws(() => importHar({ info: {}, item: [] }, null, ids(), "x"), HarError);
  assert.throws(() => importHar(null, null, ids(), "x"), HarError);
  assert.throws(() => importHar({ log: {} }, null, ids(), "x"), HarError);
});

const saved = (partial: Partial<HttpSavedRequest> & { id: string }): HttpSavedRequest => ({
  folderId: null, name: partial.id, method: "GET", url: "https://example.test/", params: [], headers: [],
  body: "", bodyFormat: "text", timeoutMs: 30000, followRedirects: false, ...partial,
});

const tree = (requests: HttpSavedRequest[], folders: HttpSavedFolder[] = []): HttpWorkspace => ({
  v: 1, selectedId: requests[0]?.id ?? "", requests, folders, selectedFolderId: null, sidebarWidth: 240,
});

type HarRequest = {
  method: string;
  url: string;
  cookies: unknown[];
  headers: { name: string; value: string }[];
  queryString: { name: string; value: string }[];
  postData?: { mimeType?: string; text?: string; params?: { name?: string; value?: string; fileName?: string }[] };
};

function entriesOf(log: Record<string, unknown>): { startedDateTime: string; request: HarRequest }[] {
  const body = log.log as { entries: { startedDateTime: string; request: HarRequest }[] };
  return body.entries;
}

test("exports the selected folder as HAR without the cookie jar", () => {
  assert.equal(exportHar.length, 2);
  const folders: HttpSavedFolder[] = [
    { id: "a", name: "Orders", parentId: null, expanded: true, auth: { type: "bearer", token: "folder-token" } },
    { id: "b", name: "Nested", parentId: "a", expanded: true },
  ];
  const workspace = tree([
    saved({ id: "out", folderId: null, method: "GET", url: "https://out.example/from-the-jar" }),
    saved({
      id: "post", folderId: "a", method: "POST", url: "https://{{host}}/orders?keep=1",
      params: [{ name: "expand", value: "items", enabled: true }, { name: "debug", value: "1", enabled: false }],
      headers: [
        { name: "X-Trace", value: "1", enabled: true },
        { name: "Cookie", value: "sid=typed", enabled: true },
        { name: "X-Skip", value: "no", enabled: false },
        { name: "Authorization", value: "Bearer typed-by-user", enabled: true },
      ],
      bodyMode: "raw", bodyFormat: "json", body: "{\"sku\":\"{{sku}}\"}",
      auth: { type: "bearer", token: "stored-token" },
    }),
    saved({
      id: "keep", folderId: "a", method: "GET", url: "https://shop.example/keep",
      headers: [{ name: "Authorization", value: "Bearer keep-me", enabled: true }],
      auth: { type: "bearer", token: "" },
    }),
    saved({
      id: "key", folderId: "a", method: "GET", url: "https://shop.example/key",
      headers: [{ name: "X-Api-Key", value: "old", enabled: true }, { name: "X-Other", value: "1", enabled: true }],
      params: [{ name: "q", value: "1", enabled: true }],
      auth: { type: "apikey", key: "X-Api-Key", value: "{{key}}", in: "header" },
    }),
    saved({
      id: "qkey", folderId: "a", method: "GET", url: "https://shop.example/search",
      params: [{ name: "q", value: "1", enabled: true }],
      auth: { type: "apikey", key: "token", value: "{{token}}", in: "query" },
    }),
    saved({ id: "nested", folderId: "b", method: "GET", url: "https://nested.example/item", headers: [{ name: "X-Nested", value: "1", enabled: true }] }),
  ], folders);
  const log = exportHar(workspace, "a");
  assert.equal((log.log as { version: string; creator: { name: string } }).version, "1.2");
  assert.equal((log.log as { creator: { name: string } }).creator.name, "MyDevTools");
  const dumped = JSON.stringify(log);
  assert.equal(dumped.includes("from-the-jar"), false);
  assert.equal(dumped.includes("https://out.example/"), false);
  const entries = entriesOf(log);
  assert.deepEqual(entries.map((entry) => entry.request.url), [
    "https://nested.example/item",
    "https://{{host}}/orders?keep=1",
    "https://shop.example/keep",
    "https://shop.example/key",
    "https://shop.example/search",
  ]);
  for (const entry of entries) {
    assert.equal(entry.startedDateTime, "1970-01-01T00:00:00.000Z");
    assert.deepEqual(entry.request.cookies, []);
  }
  const nested = entries[0]!.request;
  assert.deepEqual(nested.headers, [
    { name: "X-Nested", value: "1" },
    { name: "Authorization", value: "Bearer folder-token" },
  ]);
  const post = entries[1]!.request;
  assert.equal(post.method, "POST");
  assert.equal(post.url, "https://{{host}}/orders?keep=1");
  assert.deepEqual(post.queryString, [{ name: "expand", value: "items" }]);
  assert.deepEqual(post.headers, [
    { name: "X-Trace", value: "1" },
    { name: "Cookie", value: "sid=typed" },
    { name: "Authorization", value: "Bearer stored-token" },
  ]);
  assert.equal(post.postData?.mimeType, "application/json");
  assert.equal(post.postData?.text, "{\"sku\":\"{{sku}}\"}");
  assert.equal(post.headers.some((header) => header.name === "Content-Type"), false);
  const kept = entries[2]!.request;
  assert.deepEqual(kept.headers, [{ name: "Authorization", value: "Bearer keep-me" }]);
  const key = entries[3]!.request;
  assert.deepEqual(key.headers, [
    { name: "X-Other", value: "1" },
    { name: "X-Api-Key", value: "{{key}}" },
  ]);
  const queryKey = entries[4]!.request;
  assert.deepEqual(queryKey.queryString, [
    { name: "q", value: "1" },
    { name: "token", value: "{{token}}" },
  ]);
  assert.equal(queryKey.url, "https://shop.example/search");
});

test("one saved request exports as a single HAR entry", () => {
  assert.equal(exportHarRequest.length, 2);
  const folders: HttpSavedFolder[] = [
    { id: "a", name: "Orders", parentId: null, expanded: true, auth: { type: "bearer", token: "folder-token" } },
  ];
  const workspace = tree([
    saved({
      id: "one", folderId: "a", name: "Get order", method: "GET", url: "https://shop.example/one",
      headers: [{ name: "Cookie", value: "sid=typed", enabled: true }],
    }),
    saved({ id: "two", folderId: "a", name: "Other", method: "POST", url: "https://shop.example/two" }),
  ], folders);
  const entries = entriesOf(exportHarRequest(workspace, "one"));
  assert.equal(entries.length, 1);
  assert.equal(entries[0]!.request.url, "https://shop.example/one");
  assert.equal(entries[0]!.request.headers.some((header) => header.name === "Cookie"), true);
  assert.equal(entries[0]!.request.headers.some((header) => header.value === "Bearer folder-token"), true);
  assert.equal(JSON.stringify(exportHarRequest(workspace, "one")).includes("https://shop.example/two"), false);
  assert.equal(entriesOf(exportHarRequest(workspace, "missing")).length, 0);
  assert.equal(exportHar.length, 2);
});

test("oauth and aws auth are not turned into signed headers", () => {
  const workspace = tree([
    saved({
      id: "oauth", method: "GET", url: "https://shop.example/oauth",
      headers: [{ name: "X-Trace", value: "1", enabled: true }],
      auth: { type: "oauth2", tokenUrl: "https://auth.example/token", clientId: "id", clientSecret: "sec", scope: "read", clientAuth: "header" },
    }),
    saved({
      id: "aws", method: "PUT", url: "https://bucket.example/key",
      auth: { type: "awsv4", accessKey: "AKIA", secretKey: "secret", sessionToken: "", region: "us-east-1", service: "s3" },
    }),
  ]);
  const entries = entriesOf(exportHar(workspace, null));
  assert.deepEqual(entries[0]!.request.headers, [{ name: "X-Trace", value: "1" }]);
  assert.deepEqual(entries[0]!.request.cookies, []);
  assert.equal(entries[1]!.request.headers.some((header) => header.name === "Authorization" || header.name.startsWith("X-Amz")), false);
  assert.equal(JSON.stringify(entries[1]).includes("X-Amz"), false);
});

test("a form file keeps its name and not its bytes", () => {
  const workspace = tree([
    saved({
      id: "form", method: "POST", url: "https://shop.example/upload",
      bodyMode: "formdata",
      formdata: [
        { name: "note", value: "hi", enabled: true, kind: "text" },
        { name: "pic", value: "", enabled: true, kind: "file", file: { id: "f1", name: "pic.png", size: 4, type: "image/png" } },
        { name: "skip", value: "no", enabled: false, kind: "text" },
      ],
    }),
  ]);
  const post = entriesOf(exportHar(workspace, null))[0]!.request.postData!;
  assert.equal(post.mimeType, "multipart/form-data");
  assert.deepEqual(post.params, [
    { name: "note", value: "hi" },
    { name: "pic", fileName: "pic.png" },
  ]);
  assert.equal(JSON.stringify(post).includes("fileName"), true);
  assert.equal("bytes" in (post.params?.[1] ?? {}), false);
});

test("a secret placeholder in basic auth is the typed password", () => {
  const workspace = tree([
    saved({
      id: "basic", method: "GET", url: "https://shop.example/basic",
      auth: { type: "basic", username: "ada", password: "{{secret:db}}" },
    }),
  ]);
  const header = entriesOf(exportHar(workspace, null))[0]!.request.headers[0]!;
  assert.equal(header.name, "Authorization");
  const encoded = header.value.replace(/^Basic /, "");
  assert.equal(Buffer.from(encoded, "base64").toString("utf8"), "ada:{{secret:db}}");
});

test("import of an exported HAR drops a user-typed Authorization and Cookie", () => {
  const workspace = tree([
    saved({
      id: "post", method: "POST", url: "https://shop.example/orders",
      headers: [
        { name: "X-Trace", value: "1", enabled: true },
        { name: "Cookie", value: "sid=typed", enabled: true },
        { name: "Authorization", value: "Bearer typed-by-user", enabled: true },
      ],
      bodyMode: "raw", bodyFormat: "json", body: "{\"sku\":1}",
      auth: { type: "none" },
    }),
  ]);
  const log = exportHar(workspace, null);
  const exported = entriesOf(log)[0]!.request;
  assert.equal(exported.headers.some((header) => header.name === "Authorization"), true);
  assert.equal(exported.headers.some((header) => header.name === "Cookie"), true);
  const again = importHar(log, null, ids(), "back");
  assert.equal(again.requests.length, 1);
  const recovered = again.requests[0]!;
  assert.equal(recovered.method, "POST");
  assert.equal(recovered.url, "https://shop.example/orders");
  assert.equal(recovered.body, "{\"sku\":1}");
  assert.equal(recovered.bodyFormat, "json");
  assert.deepEqual(recovered.headers.map((header) => header.name), ["X-Trace"]);
  assert.equal(recovered.headers.some((header) => header.name.toLowerCase() === "authorization"), false);
  assert.equal(recovered.headers.some((header) => header.name.toLowerCase() === "cookie"), false);
  assert.equal(again.omittedHeaders, 2);
});
