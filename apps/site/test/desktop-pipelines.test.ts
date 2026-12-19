import assert from "node:assert/strict";
import { test } from "node:test";
import { acceptsFile, deliveryPlan } from "../src/desktop/file-delivery.ts";
import { acceptsTextDrop, draggedText, droppedFileText, responseMediaType, temporaryFile } from "../src/desktop/drop-data.ts";
import { fileExtension, manifestAccept, pemArmorKind, toolsForFileList, toolsForFiles } from "../src/desktop/file-routes.ts";
import { linkDelivery, parseFrameMessage, parseOpenWithMessage, resultHandoffKind } from "../src/desktop/frame-bridge.ts";
import { addLink, captureFlow, dropWindows, incoming, linkProblem, outgoing, parseFlow, type WindowLink } from "../src/desktop/links.ts";
import { defaultPrefs, parsePrefs, serializePrefs } from "../src/desktop/persistence.ts";
import { BUILTIN_WORKSPACES, scenarioWindows } from "../src/desktop/workspaces.ts";
import { TOOLS } from "../src/registry/tools.ts";
import { canReceive, LINK_MAX_PAYLOAD, linkPayloadTooLarge, resultTargets } from "../src/scripts/transfer-specs.ts";

const slugs: ReadonlySet<string> = new Set(TOOLS.map((tool) => tool.slug));

test("dragged JSON response preserves exact tokens and yields a JSON file usable by the editor", async () => {
  const raw = '  {"id":9007199254740993,"n":1.00}\n';
  const data = draggedText(raw, JSON.stringify({ sourceSlug: "http-client", mediaType: responseMediaType("application/problem+json") }));
  const file = temporaryFile(data!);
  assert.equal(file.name, "http-client.json");
  assert.equal(await file.text(), raw);
  assert.equal(acceptsFile(".json,application/json", file), true);
  assert.equal(toolsForFiles([file], slugs).includes("json-beautifier"), true);
});

test("foreign drag metadata cannot supply an executable filename, MIME or HTML in place of selected text", async () => {
  const selected = "<img src='https://example.invalid/pixel'>";
  for (const metadata of ["{", '{"sourceSlug":"../../other","mediaType":"text/html"}', '{"sourceSlug":"__proto__"}']) {
    const file = temporaryFile(draggedText(selected, metadata)!);
    assert.equal(file.name, "selection.txt");
    assert.equal(file.type, "text/plain");
    assert.equal(await file.text(), selected);
  }
  assert.equal(draggedText("", '{"sourceSlug":"json-beautifier"}'), null);
  const result = draggedText("{}", '{"sourceSlug":"json-beautifier","mediaType":"text/html"}');
  assert.equal(temporaryFile(result!).type, "application/json");
});

test("a text-only drop target rejects binary and invalid UTF-8 beyond the initial text probe", async () => {
  const file = new File(["é", "\n", "名"], "plain.txt", { type: "text/plain" });
  assert.equal(await droppedFileText(file), "é\n名");
  assert.equal(await droppedFileText(new File(["a".repeat(600), new Uint8Array([0xff])], "bad.txt")), null);
  assert.equal(await droppedFileText(new File(["a".repeat(600), "\0"], "binary.txt")), null);
  assert.equal(await droppedFileText(new File(["%PDF-1.4"], "sample.pdf", { type: "application/pdf" })), null);
});

test("an explicit drop can fill a flow root without authorizing a live connection or a network action", () => {
  assert.equal(acceptsTextDrop("hex-encoder"), true);
  assert.equal(canReceive("base64-encoder", "hex-encoder"), false);
  assert.equal(acceptsTextDrop("http-client"), false);
  assert.equal(acceptsTextDrop("constructor"), false);
});

test("a live window link of exactly 8000000 characters is still sent and one more is left unsent", () => {
  assert.equal(LINK_MAX_PAYLOAD, 8_000_000);
  assert.equal(linkPayloadTooLarge(LINK_MAX_PAYLOAD), false);
  assert.equal(linkPayloadTooLarge(LINK_MAX_PAYLOAD + 1), true);
  assert.equal(linkPayloadTooLarge(0), false);
});

test("built-in scenarios name real tools and tile the stage without overlap", () => {
  for (const scenario of BUILTIN_WORKSPACES) {
    assert.ok(scenario.slugs.length >= 2 && scenario.slugs.length <= 4, scenario.id);
    for (const slug of scenario.slugs) assert.ok(slugs.has(slug), `${scenario.id}: ${slug}`);
    const windows = scenarioWindows(scenario.slugs);
    const area = windows.reduce((sum, window) => sum + window.bounds.width * window.bounds.height, 0);
    assert.equal(area, 1, scenario.id);
    for (const window of windows) {
      assert.ok(window.bounds.x + window.bounds.width <= 1 && window.bounds.y + window.bounds.height <= 1);
    }
  }
  assert.deepEqual(scenarioWindows(["a", "b", "c"]).map((window) => window.bounds), [
    { x: 0, y: 0, width: 0.5, height: 1 },
    { x: 0.5, y: 0, width: 0.5, height: 0.5 },
    { x: 0.5, y: 0.5, width: 0.5, height: 0.5 },
  ]);
});

test("files are routed to matching tools first, then to any-file tools", () => {
  assert.equal(fileExtension("Report.Final.PDF"), ".pdf");
  assert.equal(fileExtension(".bashrc"), "");
  const pdf = toolsForFiles([{ name: "a.pdf", type: "application/pdf" }], slugs);
  assert.equal(pdf[0], "pdf-organizer");
  assert.ok(pdf.includes("hash-calculator"));
  const mixed = toolsForFiles([{ name: "a.png", type: "image/png" }, { name: "b.pdf", type: "" }], slugs);
  assert.ok(!mixed.includes("image-batch") && !mixed.includes("pdf-organizer"));
  assert.equal(mixed[0], "hash-calculator");
  assert.equal(mixed.at(-1), "large-file-diff");
  assert.equal(mixed.includes("text-diff-viewer"), false);
  const unknownImage = toolsForFiles([{ name: "photo", type: "image/heic" }], slugs);
  assert.equal(unknownImage[0], "hash-calculator");
  assert.equal(unknownImage.includes("image-batch"), false);
  assert.equal(unknownImage.includes("image-compressor"), false);
  assert.equal(unknownImage.includes("qr-scanner"), false);
  assert.equal(toolsForFiles([{ name: "photo.heic", type: "" }], slugs)[0], "hash-calculator");
  assert.equal(toolsForFiles([{ name: "icon.svg", type: "image/svg+xml" }], slugs).includes("image-converter"), false);
  assert.deepEqual(toolsForFiles([], slugs), []);
  const twoImages = toolsForFiles(
    [{ name: "a.png", type: "image/png" }, { name: "b.png", type: "image/png" }],
    slugs,
  );
  assert.equal(TOOLS.find((tool) => tool.slug === "image-compressor")?.capabilities.file, "single");
  assert.deepEqual(twoImages, ["image-batch", "hash-calculator", "large-file-diff"]);
  assert.equal(toolsForFiles([{ name: "a.png", type: "image/png" }], slugs).includes("image-compressor"), true);
  assert.equal(toolsForFiles([{ name: "a.png", type: "image/png" }], slugs).includes("qr-scanner"), true);
  assert.equal(toolsForFiles([{ name: "a.png", type: "image/png" }], slugs).includes("image-metadata"), true);
  assert.equal(toolsForFiles([{ name: "a.gif", type: "image/gif" }], slugs).includes("image-metadata"), false);
  assert.equal(toolsForFiles([{ name: "a.webp", type: "" }], slugs).includes("qr-scanner"), true);
  assert.equal(toolsForFiles([{ name: "a.gif", type: "image/gif" }], slugs).includes("qr-scanner"), false);
  assert.equal(toolsForFiles([{ name: "a.gif", type: "" }], slugs).includes("image-compressor"), true);
  assert.equal(toolsForFiles([{ name: "a.bmp", type: "image/bmp" }], slugs).includes("qr-scanner"), false);
  assert.equal(toolsForFiles([{ name: "a.tif", type: "" }], slugs).includes("image-resizer"), true);
  assert.equal(toolsForFiles([{ name: "a.ico", type: "image/x-icon" }], slugs).includes("image-converter"), true);
  assert.equal(toolsForFiles([{ name: "a.ico", type: "image/x-icon" }], slugs).includes("qr-scanner"), false);
  assert.equal(toolsForFiles([{ name: "a.tga", type: "" }], slugs).includes("image-batch"), true);
  assert.equal(toolsForFiles([{ name: "a.avif", type: "image/avif" }], slugs).includes("image-compressor"), false);
  assert.equal(toolsForFiles([{ name: "a.avif", type: "image/avif" }], slugs).includes("qr-scanner"), false);
  assert.equal(toolsForFiles([{ name: "a.avif", type: "" }], slugs)[0], "hash-calculator");
  assert.equal(toolsForFiles([{ name: "photo", type: "image/avif" }], slugs).includes("image-batch"), false);
  assert.equal(toolsForFiles([{ name: "a.avif", type: "image/png" }], slugs).includes("qr-scanner"), false);
  assert.equal(toolsForFiles([{ name: "notes.txt", type: "text/plain" }], slugs).includes("markdown-to-pdf"), false);
  assert.deepEqual(manifestAccept()["image/png"], [".png", ".jpg", ".jpeg", ".webp"]);
  assert.deepEqual(manifestAccept()["image/gif"], [".gif", ".bmp", ".tif", ".tiff", ".ico", ".tga"]);
  assert.deepEqual(
    toolsForFiles(
      [{ name: "a.txt", type: "text/plain" }, { name: "b.txt", type: "text/plain" }],
      slugs,
    ),
    ["text-diff-viewer", "large-file-diff", "hash-calculator"],
  );
  assert.deepEqual(
    toolsForFiles(
      [
        { name: "a.txt", type: "text/plain" },
        { name: "b.txt", type: "text/plain" },
        { name: "c.txt", type: "text/plain" },
      ],
      slugs,
    ),
    ["hash-calculator"],
  );
  const twoArchives = toolsForFiles(
    [{ name: "a.zip", type: "application/zip" }, { name: "b.zip", type: "application/zip" }],
    slugs,
  );
  assert.equal(twoArchives.includes("archive-explorer"), false);
  assert.equal(twoArchives.includes("hash-calculator"), true);
  assert.equal(twoArchives.at(-1), "large-file-diff");
  assert.deepEqual(
    toolsForFiles([{ name: "a.bin", type: "" }, { name: "b.bin", type: "" }], slugs),
    ["hash-calculator", "large-file-diff"],
  );
  assert.equal(toolsForFiles([{ name: "notes.bin", type: "" }], slugs).includes("large-file-diff"), false);
  assert.equal(
    toolsForFiles(
      [{ name: "a.bin", type: "" }, { name: "b.bin", type: "" }, { name: "c.bin", type: "" }],
      slugs,
    ).includes("large-file-diff"),
    false,
  );
  const mixedPair = toolsForFiles([{ name: "a.png", type: "image/png" }, { name: "notes.bin", type: "" }], slugs);
  assert.deepEqual(mixedPair, ["hash-calculator", "large-file-diff"]);
  assert.equal(mixedPair.includes("text-diff-viewer"), false);
  const zip = toolsForFiles([{ name: "a.zip", type: "application/zip" }], slugs);
  assert.equal(zip[0], "archive-explorer");
  for (const name of ["a.7z", "a.xz"]) {
    const opened = toolsForFiles([{ name, type: "" }], slugs);
    assert.equal(opened.includes("archive-explorer"), false, name);
    assert.equal(opened[0], "hash-calculator", name);
  }
  assert.equal(toolsForFiles([{ name: "data.bin.gz", type: "application/gzip" }], slugs)[0], "archive-explorer");
  assert.equal(toolsForFiles([{ name: "data.bin.zst", type: "application/zstd" }], slugs)[0], "archive-explorer");
  assert.equal(toolsForFiles([{ name: "data.bin.br", type: "application/x-brotli" }], slugs)[0], "archive-explorer");
  // Short names the archive page already opens. .tbr follows the Brotli route.
  assert.equal(toolsForFiles([{ name: "data.gzip", type: "" }], slugs)[0], "archive-explorer");
  assert.equal(toolsForFiles([{ name: "data.zstd", type: "" }], slugs)[0], "archive-explorer");
  assert.equal(toolsForFiles([{ name: "pack.tzst", type: "" }], slugs)[0], "archive-explorer");
  assert.equal(toolsForFiles([{ name: "pack.tbr", type: "" }], slugs)[0], "archive-explorer");
  assert.equal(toolsForFiles([{ name: "notes.z", type: "" }], slugs).includes("archive-explorer"), false);
  assert.equal(toolsForFiles([{ name: "old.taz", type: "" }], slugs).includes("archive-explorer"), false);
  assert.equal(toolsForFiles([{ name: "doc.docx", type: "" }], slugs).includes("archive-explorer"), false);
  assert.deepEqual(manifestAccept()["application/zip"], [".zip", ".tar", ".gz", ".gzip", ".tgz", ".zst", ".zstd", ".tzst"]);
  assert.deepEqual(manifestAccept()["application/x-brotli"], [".br", ".tbr"]);
  assert.equal(toolsForFiles([{ name: "data.bin.bz2", type: "" }], slugs)[0], "archive-explorer");
  assert.equal(toolsForFiles([{ name: "pack.tbz2", type: "application/x-bzip2" }], slugs)[0], "archive-explorer");
  assert.equal(toolsForFiles([{ name: "pack.tbz", type: "" }], slugs)[0], "archive-explorer");
  assert.equal(toolsForFiles([{ name: "pack.tb2", type: "" }], slugs)[0], "archive-explorer");
  assert.equal(toolsForFiles([{ name: "data.bin.bz2", type: "application/x-bzip2" }], slugs).includes("compression-benchmark"), false);
  assert.deepEqual(manifestAccept()["application/x-bzip2"], [".bz2", ".tbz2", ".tbz", ".tb2"]);
  const csv = toolsForFiles([{ name: "export.csv", type: "text/csv" }], slugs);
  assert.equal(csv[0], "csv-explorer");
  assert.equal(toolsForFiles([{ name: "notes.yaml", type: "" }], slugs)[0], "yaml-beautifier-validator");
  assert.equal(toolsForFiles([{ name: "notes.yml", type: "application/yaml" }], slugs)[0], "yaml-beautifier-validator");
  assert.equal(toolsForFiles([{ name: "notes.yaml", type: "text/plain" }], slugs)[0], "yaml-beautifier-validator");
  // Extensionless YAML reported as text/x-yaml. Named .yaml/.yml already match by extension.
  assert.equal(toolsForFiles([{ name: "notes", type: "text/x-yaml" }], slugs)[0], "yaml-beautifier-validator");
  assert.equal(toolsForFiles([{ name: "notes.toml", type: "" }], slugs)[0], "toml-formatter");
  assert.equal(toolsForFiles([{ name: "notes.toml", type: "text/plain" }], slugs)[0], "toml-formatter");
  assert.equal(toolsForFiles([{ name: "notes", type: "application/toml" }], slugs)[0], "toml-formatter");
  assert.deepEqual(manifestAccept()["application/toml"], [".toml"]);
  assert.equal(toolsForFiles([{ name: "notes.json", type: "application/json" }], slugs).includes("jsonpath-query"), false);
  assert.deepEqual(manifestAccept()["application/yaml"], [".yaml", ".yml"]);
  assert.equal(toolsForFiles([{ name: "session.har", type: "application/json" }], slugs)[0], "http-client");
  assert.equal(toolsForFiles([{ name: "session.har", type: "application/json" }], slugs).includes("json-explorer"), true);
  assert.equal(toolsForFiles([{ name: "session.har", type: "" }], slugs).includes("json-explorer"), false);
  assert.equal(toolsForFiles([{ name: "notes.json", type: "application/json" }], slugs)[0], "json-explorer");
  assert.equal(toolsForFiles([{ name: "site.crt", type: "" }], slugs)[0], "x509");
  assert.equal(toolsForFiles([{ name: "site.cer", type: "application/pkix-cert" }], slugs)[0], "x509");
  // Extensionless certificates some systems label as CA or user certs. PEM stays on OpenSSH.
  assert.equal(toolsForFiles([{ name: "site", type: "application/x-x509-ca-cert" }], slugs)[0], "x509");
  assert.equal(toolsForFiles([{ name: "site", type: "application/x-x509-user-cert" }], slugs).includes("openssh-keys"), false);
  assert.equal(toolsForFiles([{ name: "key", type: "application/x-pem-file" }], slugs)[0], "openssh-keys");
  assert.equal(toolsForFiles([{ name: "key", type: "application/x-pem-file" }], slugs).includes("x509"), false);
  assert.deepEqual(manifestAccept()["application/pkix-cert"], [".crt", ".cer", ".der"]);
  assert.equal(toolsForFiles([{ name: "site.der", type: "" }], slugs)[0], "x509");
  assert.equal(toolsForFiles([{ name: "server.csr", type: "" }], slugs)[0], "x509");
  assert.equal(toolsForFiles([{ name: "server.csr", type: "application/pkcs10" }], slugs)[0], "x509");
  assert.equal(toolsForFiles([{ name: "server.csr", type: "application/pkcs10" }], slugs).includes("openssh-keys"), false);
  assert.deepEqual(manifestAccept()["application/pkcs10"], [".csr"]);
  assert.equal(toolsForFiles([{ name: "key.pem", type: "application/x-pem-file" }], slugs)[0], "openssh-keys");
  assert.equal(toolsForFiles([{ name: "key.pem", type: "", pemArmor: "key" }], slugs).includes("x509"), false);
  assert.equal(toolsForFiles([{ name: "cert.pem", type: "", pemArmor: "certificate" }], slugs)[0], "x509");
  assert.equal(toolsForFiles([{ name: "req.pem", type: "", pemArmor: "request" }], slugs)[0], "x509");
  assert.equal(toolsForFiles([{ name: "cert.pem", type: "", pemArmor: "certificate" }], slugs).includes("openssh-keys"), true);
  assert.equal(toolsForFiles([{ name: "SHA256SUMS", type: "" }], slugs)[0], "hash-calculator");
  assert.equal(toolsForFiles([{ name: "dist/app.sha256", type: "" }], slugs)[0], "hash-calculator");
  assert.equal(toolsForFiles([{ name: "readme-sha256.txt", type: "text/plain" }], slugs)[0], "log-analyzer");
  assert.equal(toolsForFiles([{ name: "checksums.txt", type: "" }], slugs)[0], "log-analyzer");
  const checksumAndCsv = toolsForFiles(
    [{ name: "SHA256SUMS", type: "" }, { name: "export.csv", type: "text/csv" }],
    slugs,
  );
  assert.equal(checksumAndCsv[0], "hash-calculator");
  assert.equal(checksumAndCsv.includes("csv-explorer"), false);
  assert.equal(csv.includes("data-format-converter"), true);
  assert.equal(csv.includes("local-data-playground"), true);
  for (const route of Object.values(manifestAccept())) for (const ext of route) assert.match(ext, /^\.[a-z0-9]+$/);
});

test("two files land on the two sides of a diff, and a batch input keeps the whole set", () => {
  const png = (name: string) => ({ name, type: "image/png" });
  const zip = (name: string) => ({ name, type: "application/zip" });
  assert.deepEqual(
    deliveryPlan([{ multiple: true, accept: "" }], [png("a.png"), png("b.png")]),
    [{ inputIndex: 0, fileIndexes: [0, 1] }],
  );
  assert.deepEqual(
    deliveryPlan(
      [{ multiple: false, accept: "" }, { multiple: false, accept: "" }],
      [{ name: "a.txt", type: "text/plain" }, { name: "b.txt", type: "text/plain" }],
    ),
    [{ inputIndex: 0, fileIndexes: [0] }, { inputIndex: 1, fileIndexes: [1] }],
  );
  assert.deepEqual(
    deliveryPlan(
      [{ multiple: false, accept: ".zip,application/zip" }, { multiple: true, accept: "" }],
      [zip("a.zip"), zip("b.zip")],
    ),
    [{ inputIndex: 0, fileIndexes: [0] }],
  );
  assert.equal(deliveryPlan([], [png("a.png")]), null);
  assert.equal(
    deliveryPlan([{ multiple: false, accept: ".png" }], [png("a.png"), { name: "b.pdf", type: "application/pdf" }]),
    null,
  );
});

test("accept attributes match extensions, wildcards and exact types", () => {
  assert.equal(acceptsFile("", { name: "x.bin", type: "" }), true);
  assert.equal(acceptsFile(".pdf,application/pdf", { name: "x.PDF", type: "" }), true);
  assert.equal(acceptsFile("image/*,.tga", { name: "x.webp", type: "image/webp" }), true);
  assert.equal(acceptsFile("image/*,.tga", { name: "x.txt", type: "text/plain" }), false);
  assert.equal(acceptsFile(".json, application/json", { name: "x", type: "application/json" }), true);
  const tabularAccept = ".csv,.tsv,.json,.jsonl,.ndjson,.parquet,text/csv,text/tab-separated-values,application/json,application/x-ndjson,application/vnd.apache.parquet";
  for (const type of ["text/csv", "text/tab-separated-values", "application/json", "application/x-ndjson", "application/vnd.apache.parquet"]) {
    assert.equal(acceptsFile(tabularAccept, { name: "rows", type }), true, type);
  }
  assert.equal(acceptsFile(tabularAccept, { name: "rows.ndjson", type: "" }), true);
  assert.equal(deliveryPlan([{ multiple: false, accept: tabularAccept }], [{ name: "rows", type: "text/csv" }])?.[0]?.inputIndex, 0);
  // Open with delivers an extensionless HAR, log or PEM when the route MIME matches the file button.
  const harAccept = ".har,application/har+json";
  const logAccept = ".log,.txt,.clef,.jsonl,.ndjson,text/plain,text/x-log,application/x-ndjson,application/json";
  const pemAccept = ".pub,.pem,.key,.txt,text/plain,application/x-pem-file";
  assert.equal(acceptsFile(harAccept, { name: "session", type: "application/har+json" }), true);
  assert.equal(acceptsFile(logAccept, { name: "events", type: "text/x-log" }), true);
  assert.equal(acceptsFile(pemAccept, { name: "key", type: "application/x-pem-file" }), true);
  assert.equal(acceptsFile(harAccept, { name: "notes.json", type: "application/json" }), false);
  assert.deepEqual(
    deliveryPlan(
      [{ multiple: false, accept: harAccept }, { multiple: false, accept: ".csv,.json,text/csv,application/json" }],
      [{ name: "session.har", type: "application/json" }],
    ),
    [{ inputIndex: 0, fileIndexes: [0] }],
  );
  assert.deepEqual(
    deliveryPlan(
      [{ multiple: false, accept: harAccept }, { multiple: false, accept: ".csv,.json,text/csv,application/json" }],
      [{ name: "session", type: "application/har+json" }],
    ),
    [{ inputIndex: 0, fileIndexes: [0] }],
  );
  assert.equal(deliveryPlan([{ multiple: false, accept: logAccept }], [{ name: "events", type: "text/x-log" }])?.[0]?.inputIndex, 0);
  assert.equal(deliveryPlan([{ multiple: false, accept: pemAccept }], [{ name: "key", type: "application/x-pem-file" }])?.[0]?.inputIndex, 0);
});

test("a .pem is classified from its first armor line and other files are not read", async () => {
  assert.equal(pemArmorKind("-----BEGIN CERTIFICATE REQUEST-----\n"), "request");
  assert.equal(pemArmorKind("-----BEGIN CERTIFICATE-----\n"), "certificate");
  assert.equal(pemArmorKind("-----BEGIN RSA PRIVATE KEY-----\n"), "key");
  assert.equal(pemArmorKind("-----BEGIN OPENSSH PRIVATE KEY-----\n"), "key");
  assert.equal(pemArmorKind("-----BEGIN PUBLIC KEY-----\n"), null);
  const pem = (label: string) => ({
    name: "a.pem",
    type: "",
    slice: () => new Blob([`noise\n-----BEGIN ${label}-----\nMIIB\n`]),
  });
  assert.equal((await toolsForFileList([pem("CERTIFICATE")], slugs))[0], "x509");
  assert.equal((await toolsForFileList([pem("ENCRYPTED PRIVATE KEY")], slugs)).includes("x509"), false);
  let peeked = false;
  await toolsForFileList([{
    name: "notes.txt",
    type: "text/plain",
    slice: () => {
      peeked = true;
      return new Blob(["-----BEGIN CERTIFICATE-----"]);
    },
  }], slugs);
  assert.equal(peeked, false);
});

test("links refuse self, a second source and cycles; closing a window drops its links", () => {
  let links: WindowLink[] = [];
  links = addLink(links, { id: "1", sourceId: "json", targetId: "ts" });
  links = addLink(links, { id: "2", sourceId: "ts", targetId: "hash" });
  assert.equal(linkProblem(links, "a", "a"), "self");
  assert.equal(linkProblem(links, "b64", "ts"), "taken");
  assert.equal(linkProblem(links, "hash", "json"), "cycle");
  assert.equal(linkProblem(links, "json", "b64"), null);
  assert.equal(addLink(links, { id: "3", sourceId: "hash", targetId: "json" }).length, 2);
  assert.deepEqual(outgoing(links, "json").map((link) => link.targetId), ["ts"]);
  assert.equal(incoming(links, "hash")?.sourceId, "ts");
  assert.deepEqual(dropWindows(links, ["ts"]), []);
});

test("export from a leaf keeps its whole branch tree, not unrelated tools, window IDs or input values", () => {
  const tools: Record<string, string> = { a: "json-beautifier", b: "jsonpath-query", c: "base64-encoder", d: "hash-calculator" };
  const links = [
    { id: "private-1", sourceId: "b", targetId: "c", paused: true, payload: "private" },
    { id: "private-2", sourceId: "a", targetId: "b" },
    { id: "private-3", sourceId: "a", targetId: "d" },
    { id: "private-4", sourceId: "other", targetId: "elsewhere" },
  ];
  const flow = captureFlow(links, "c", (id) => tools[id]);
  assert.deepEqual(flow.steps, [
    { slug: "json-beautifier" }, { slug: "jsonpath-query", from: 0 },
    { slug: "hash-calculator", from: 0 }, { slug: "base64-encoder", from: 1, paused: true },
  ]);
  const untrusted = { ...flow, payload: "private", steps: flow.steps.map((step) => ({ ...step, file: "private" })) };
  assert.deepEqual(parseFlow(untrusted, slugs), flow);
});

test("import rejects cycles, disconnected tools, invalid types and incompatible links before opening windows", () => {
  const parse = (...steps: unknown[]) => parseFlow({ version: 1, steps }, slugs);
  const start = { slug: "json-beautifier" };
  assert.equal(parse(start, { slug: "base64-encoder", from: 1 }), null);
  assert.equal(parse(start, { slug: "base64-encoder" }), null);
  assert.equal(parse(start, { slug: "base64-encoder", from: "0" }), null);
  assert.equal(parse(start, { slug: "base64-encoder", from: 0, paused: "false" }), null);
  assert.equal(parse(start, { slug: "jwt-decoder", from: 0 }), null);
  assert.equal(parse(start, { slug: "http-client", from: 0 }), null);
  assert.equal(parse(start, { slug: "hash-calculator", from: 0 }, { slug: "base64-encoder", from: 1 }), null);
});

test("link messages are accepted only from the frame's own tool and stay live on delivery", () => {
  const isTool = (slug: string) => slugs.has(slug);
  assert.deepEqual(
    parseFrameMessage({ type: "mdt:link-update", slug: "json-beautifier", mediaType: "application/json", payload: "{}" }, "json-beautifier", isTool),
    { type: "mdt:link-update", mediaType: "application/json", payload: "{}" },
  );
  assert.equal(parseFrameMessage({ type: "mdt:link-update", slug: "base64-encoder", mediaType: "application/json", payload: "{}" }, "json-beautifier", isTool), null);
  assert.equal(parseFrameMessage({ type: "mdt:link-update", slug: "json-beautifier", mediaType: "text/evil", payload: "{}" }, "json-beautifier", isTool), null);
  assert.deepEqual(parseFrameMessage({ type: "mdt:link-source-ready", slug: "json-beautifier" }, "json-beautifier", isTool), { type: "mdt:link-source-ready" });
  const failed = { type: "mdt:link-state", slug: "json-beautifier", state: "error", detail: "Invalid JSON" };
  assert.equal(parseFrameMessage(failed, "hash-calculator", isTool), null);
  assert.equal(parseFrameMessage({ ...failed, state: "unknown" }, failed.slug, isTool), null);
  assert.deepEqual(parseFrameMessage(failed, failed.slug, isTool), { type: failed.type, state: "error", detail: failed.detail });
  assert.deepEqual(parseFrameMessage({ type: "mdt:popout-return", slug: "uuid-generator" }, "uuid-generator", isTool), { type: "mdt:popout-return" });
  const delivery = linkDelivery("link-1", "json-to-typescript", { type: "mdt:link-update", mediaType: "application/json", payload: "{\"a\":1}" });
  assert.equal(delivery.live, true);
  assert.equal(delivery.requestId, "link-1");
});

test("only tools with an input adapter can follow a result", () => {
  assert.ok(canReceive("json-beautifier", "json-to-typescript"));
  assert.ok(!canReceive("json-beautifier", "json-beautifier"));
  assert.ok(!canReceive("hash-calculator", "base64-encoder"));
  assert.ok(resultTargets("jwt-encoder").includes("jwt-decoder"));
  for (const slug of resultTargets("base64-encoder")) assert.ok(slugs.has(slug));
});

test("starter card dismissal persists and hidden widgets stay hidden once known", () => {
  const prefs = { ...defaultPrefs(["encoding"]), startersDismissed: true, widgets: ["favorites" as const] };
  const reloaded = parsePrefs(serializePrefs(prefs), slugs, new Set(["encoding"]));
  assert.equal(reloaded?.startersDismissed, true);
  assert.deepEqual(reloaded?.widgets, ["favorites"]);
});

test("a desktop window posts a saved file handle and a full page parks it", () => {
  assert.equal(resultHandoffKind(true, true), "post-handle");
  assert.equal(resultHandoffKind(true, false), "park-handle");
  assert.equal(resultHandoffKind(false, true), "copy-blob");
  assert.equal(resultHandoffKind(false, false), "copy-blob");
  const isTool = (slug: string) => slug === "hash-calculator";
  const file = new File(["abc"], "rows.csv", { type: "text/csv" });
  assert.deepEqual(
    parseOpenWithMessage({ type: "mdt:open-with-files", slug: "hash-calculator", files: [file] }, isTool),
    { type: "files", slug: "hash-calculator", files: [file] },
  );
  assert.equal(parseOpenWithMessage({ type: "mdt:open-with-handles", slug: "hash-calculator", handles: [{ name: "rows.csv" }] }, isTool), null);
  assert.equal(parseOpenWithMessage({ type: "mdt:open-with-files", slug: "missing", files: [file] }, isTool), null);
  assert.equal(parseOpenWithMessage({ type: "mdt:open-with-files", slug: "hash-calculator", files: [] }, isTool), null);
});
