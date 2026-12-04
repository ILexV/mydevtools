import assert from "node:assert/strict";
import { test } from "node:test";
import { HarError, HAR_IMPORT_MAX_BYTES, harTooLarge, importHar } from "../src/tools/http-har.ts";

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
