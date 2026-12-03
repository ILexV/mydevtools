/**
 * WASM linear memory grows to a high-water mark and does not shrink.
 * A leak is a later same-size call that grows it again. Hash, gzip, Base64,
 * PDF, images, QR, and the other Node-loadable modules must reuse that space.
 * SQLite and DuckDB keep their own heaps; closing the database or dropping
 * the registered file must not bump the heap on the next same-size open.
 */
import { createRequire } from "node:module";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);

const GENERATED = fileURLToPath(new URL("../src/generated/wasm/", import.meta.url));
const CHUNK = 64 * 1024;
const REPEATS = 4;

interface WasmExports {
  memory: { buffer: ArrayBuffer };
}

interface Loaded {
  mod: Record<string, unknown>;
  wasm: WasmExports;
}

async function loadDomain(domain: string, moduleFile: string): Promise<Loaded | null> {
  const dir = path.join(GENERATED, domain);
  const wasmName = existsSync(dir) ? readdirSync(dir).find((name) => name.endsWith("_bg.wasm")) : undefined;
  if (!wasmName || !existsSync(path.join(dir, moduleFile))) return null;
  const mod = await import(pathToFileURL(path.join(dir, moduleFile)).href) as { default: (options: { module_or_path: Uint8Array }) => Promise<WasmExports> };
  const bytes = readFileSync(path.join(dir, wasmName));
  const wasm = await mod.default({ module_or_path: bytes });
  return { mod, wasm };
}

/** Sizes after the first call. The first call may grow the module; the rest must match. */
function assertSettled(samples: number[], label: string): void {
  assert.equal(samples.length, REPEATS);
  const settled = samples[1];
  assert.ok(settled > 0, label);
  for (const size of samples.slice(1)) {
    assert.equal(size, settled, `${label} heap grew from ${settled} to ${size}`);
  }
}

test("repeated hash, gzip, and base64 reuse the wasm heap", async (t) => {
  const hash = await loadDomain("hash", "hash.js");
  const compression = await loadDomain("compression", "compression.js");
  const encoding = await loadDomain("encoding", "encoding.js");
  if (!hash || !compression || !encoding) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const chunk = new Uint8Array(CHUNK);
  chunk.fill(7);

  const Hasher = hash.mod.Hasher as new (algorithm: string) => { update(chunk: Uint8Array): void; finalize(): string; free(): void };
  const hashSamples: number[] = [];
  for (let n = 0; n < REPEATS; n++) {
    const hasher = new Hasher("sha256");
    hasher.update(chunk);
    const hex = hasher.finalize();
    assert.equal(hex.length, 64);
    hashSamples.push(hash.wasm.memory.buffer.byteLength);
  }
  assertSettled(hashSamples, "sha256");

  const Encoder = compression.mod.Encoder as new (codec: string, level: number, size: number, name: string | null) => { push(chunk: Uint8Array): Uint8Array; finish(): Uint8Array; free(): void };
  const gzipSamples: number[] = [];
  for (let n = 0; n < REPEATS; n++) {
    const encoder = new Encoder("gzip", 6, chunk.length, null);
    const pushed = encoder.push(chunk);
    const tail = encoder.finish();
    encoder.free();
    assert.ok(pushed.length + tail.length > 0);
    gzipSamples.push(compression.wasm.memory.buffer.byteLength);
  }
  assertSettled(gzipSamples, "gzip");

  const base64Encode = encoding.mod.base64_encode as (bytes: Uint8Array, alphabet: string, padding: string, lineWrap: number) => string;
  const base64Samples: number[] = [];
  for (let n = 0; n < REPEATS; n++) {
    const text = base64Encode(chunk, "standard", "required", 0);
    assert.ok(text.startsWith("BwcH"));
    base64Samples.push(encoding.wasm.memory.buffer.byteLength);
  }
  assertSettled(base64Samples, "base64");
});

test("free after finalize throws, so only an unfinished hasher is released", async (t) => {
  const hash = await loadDomain("hash", "hash.js");
  if (!hash) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }
  const Hasher = hash.mod.Hasher as new (algorithm: string) => { finalize(): string; free(): void };
  const done = new Hasher("sha256");
  done.finalize();
  assert.throws(() => done.free(), /null pointer/);
  const live = new Hasher("sha256");
  live.free();
  assert.throws(() => live.free(), /null pointer/);
});

/**
 * One-page PDF with a tracked xref. Each xref line is 20 bytes
 * (`offset generation n \n`) so lopdf accepts the table.
 */
function onePagePdf(): Uint8Array {
  const parts: Buffer[] = [];
  let len = 0;
  const add = (text: string) => {
    const bytes = Buffer.from(text, "latin1");
    parts.push(bytes);
    len += bytes.length;
  };
  const offsets = [0];
  add("%PDF-1.4\n");
  const obj = (id: number, body: string) => {
    offsets[id] = len;
    add(`${id} 0 obj\n${body}\nendobj\n`);
  };
  const stream = "BT /F1 24 Tf 72 100 Td (Hi) Tj ET\n";
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  obj(3, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 144] /Contents 5 0 R /Resources << /Font << /F1 4 0 R >> >> >>");
  obj(4, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  obj(5, `<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}endstream`);
  const xrefAt = len;
  let xref = "xref\n0 6\n0000000000 65535 f \n";
  for (let id = 1; id <= 5; id++) xref += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
  xref += `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`;
  add(xref);
  return new Uint8Array(Buffer.concat(parts));
}

test("repeated pdf, image, qr, text, yaml, regex, ipcalc, and password reuse the wasm heap", async (t) => {
  const pdf = await loadDomain("pdf", "pdf.js");
  const image = await loadDomain("image_tools", "image_tools.js");
  const qr = await loadDomain("qrcode", "qrcode.js");
  const text = await loadDomain("text_tools", "text_tools.js");
  const yaml = await loadDomain("structured_data", "structured_data.js");
  const regex = await loadDomain("regex_tool", "regex_tool.js");
  const ip = await loadDomain("ipcalc", "ipcalc.js");
  const password = await loadDomain("password", "password.js");
  if (!pdf || !image || !qr || !text || !yaml || !regex || !ip || !password) {
    t.skip("generated wasm is absent until build:wasm");
    return;
  }

  const pdfBytes = onePagePdf();
  const pdfSamples: number[] = [];
  const pageInfo = pdf.mod.pdf_page_info as (data: Uint8Array) => string;
  const extractText = pdf.mod.extract_text as (data: Uint8Array) => string;
  const compressPdf = pdf.mod.compress_pdf as (data: Uint8Array) => Uint8Array;
  const mergePdfs = pdf.mod.merge_pdfs as (files: Uint8Array[]) => Uint8Array;
  const organize = pdf.mod.pdf_organize as (data: Uint8Array, plan: string) => Uint8Array[];
  for (let n = 0; n < REPEATS; n++) {
    const info = JSON.parse(pageInfo(pdfBytes)) as { pageCount: number };
    assert.equal(info.pageCount, 1);
    assert.match(extractText(pdfBytes), /Hi/);
    const compressed = compressPdf(pdfBytes);
    assert.equal(compressed[0], 0x25);
    const merged = mergePdfs([pdfBytes, pdfBytes]);
    assert.equal(merged[0], 0x25);
    const pages = organize(pdfBytes, '[[{"page":0,"rotate":0}]]');
    assert.equal(pages.length, 1);
    pdfSamples.push(pdf.wasm.memory.buffer.byteLength);
  }
  assertSettled(pdfSamples, "pdf");

  const png = Uint8Array.from(Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  ));
  const imageSamples: number[] = [];
  const compressImage = image.mod.compress_image as (data: Uint8Array, format: string, quality: number) => Uint8Array;
  const processImage = image.mod.process_image as (data: Uint8Array, maxWidth: number, maxHeight: number, format: string, quality: number) => {
    take_bytes(): Uint8Array;
    free(): void;
    source_width: number;
  };
  for (let n = 0; n < REPEATS; n++) {
    const jpeg = compressImage(png, "jpeg", 90);
    assert.equal(jpeg[0], 0xff);
    const processed = processImage(png, 0, 0, "png", 100);
    try {
      assert.equal(processed.source_width, 1);
      const encoded = processed.take_bytes();
      assert.equal(encoded[0], 0x89);
    } finally {
      processed.free();
    }
    imageSamples.push(image.wasm.memory.buffer.byteLength);
  }
  assertSettled(imageSamples, "image");

  const qrSamples: number[] = [];
  const generateQr = qr.mod.generate_qr_png as (data: string, size: number, fg: string, bg: string, ec: string, style: string, logo: null) => Uint8Array;
  const decodeQr = qr.mod.decode_qr as (bytes: Uint8Array) => string;
  for (let n = 0; n < REPEATS; n++) {
    const out = generateQr("hello", 128, "#000000", "#ffffff", "M", "square", null);
    assert.equal(decodeQr(out), "hello");
    qrSamples.push(qr.wasm.memory.buffer.byteLength);
  }
  assertSettled(qrSamples, "qr");

  const textSamples: number[] = [];
  const convertCase = text.mod.convert_text_case as (value: string, caseType: string) => string;
  const phrase = "Hello World ".repeat(200);
  for (let n = 0; n < REPEATS; n++) {
    assert.equal(convertCase(phrase, "lower").startsWith("hello world "), true);
    textSamples.push(text.wasm.memory.buffer.byteLength);
  }
  assertSettled(textSamples, "text");

  const yamlSamples: number[] = [];
  const yamlFormat = yaml.mod.yaml_format as (value: string) => string;
  const yamlValidate = yaml.mod.yaml_validate as (value: string) => void;
  const doc = "title: hello\nitems:\n  - one\n  - two\n";
  for (let n = 0; n < REPEATS; n++) {
    assert.match(yamlFormat(doc), /title: hello/);
    yamlValidate(doc);
    yamlSamples.push(yaml.wasm.memory.buffer.byteLength);
  }
  assertSettled(yamlSamples, "yaml");

  const regexSamples: number[] = [];
  const testRegex = regex.mod.test_regex as (pattern: string, value: string) => { matches: { text: string }[] };
  const body = "a".repeat(4000);
  for (let n = 0; n < REPEATS; n++) {
    assert.equal(testRegex("a+", body).matches[0]?.text.length, 4000);
    regexSamples.push(regex.wasm.memory.buffer.byteLength);
  }
  assertSettled(regexSamples, "regex");

  const ipSamples: number[] = [];
  const calcIpv4 = ip.mod.calc_ipv4 as (value: string) => { prefix: number };
  const calcIpv6 = ip.mod.calc_ipv6 as (value: string) => { prefix: number };
  for (let n = 0; n < REPEATS; n++) {
    assert.equal(calcIpv4("192.168.0.1/24").prefix, 24);
    assert.equal(calcIpv6("2001:db8::1/64").prefix, 64);
    ipSamples.push(ip.wasm.memory.buffer.byteLength);
  }
  assertSettled(ipSamples, "ip");

  const passwordSamples: number[] = [];
  const PasswordOptions = password.mod.PasswordOptions as new (
    length: number,
    uppercase: boolean,
    lowercase: boolean,
    numbers: boolean,
    special: boolean,
    specialChars: string,
  ) => { free(): void };
  const generatePassword = password.mod.generate_password as (options: { free(): void }) => string;
  for (let n = 0; n < REPEATS; n++) {
    const options = new PasswordOptions(16, true, true, true, false, "");
    try {
      assert.equal(generatePassword(options).length, 16);
    } finally {
      options.free();
    }
    passwordSamples.push(password.wasm.memory.buffer.byteLength);
  }
  assertSettled(passwordSamples, "password");
});

interface SqliteDb {
  pointer: number;
  exec(sql: string): void;
  checkRc(code: number): unknown;
  selectValue(sql: string): unknown;
  close(): void;
}

test("repeated sqlite open and close reuse the wasm heap", async () => {
  const host = globalThis as { sqlite3ApiConfig?: unknown };
  const previousConfig = host.sqlite3ApiConfig;
  const sqlite3InitModule = (await import("@sqlite.org/sqlite-wasm")).default as unknown as (options?: object) => Promise<{
    oo1: { DB: new (filename?: string, mode?: string) => SqliteDb };
    capi: {
      sqlite3_js_db_export: (db: number) => Uint8Array;
      sqlite3_deserialize: (db: SqliteDb, schema: string, pointer: number, size: number, capacity: number, flags: number) => number;
      SQLITE_DESERIALIZE_FREEONCLOSE: number;
      SQLITE_DESERIALIZE_READONLY: number;
    };
    wasm: { allocFromTypedArray: (bytes: Uint8Array) => number; heap8u: () => Uint8Array };
  }>;
  host.sqlite3ApiConfig = {
    warn: () => {},
    disable: { vfs: { opfs: true, "opfs-vfs": true, "opfs-sahpool": true, "opfs-wl": true, kvvfs: true } },
  };
  try {
    const sqlite3 = await sqlite3InitModule({ print: () => {}, printErr: () => {} });
    const seed = new sqlite3.oo1.DB(":memory:", "c");
    seed.exec("CREATE TABLE t(id INTEGER PRIMARY KEY, name TEXT); INSERT INTO t VALUES (1, 'alpha');");
    const file = sqlite3.capi.sqlite3_js_db_export(seed.pointer);
    seed.close();
    const flags = sqlite3.capi.SQLITE_DESERIALIZE_FREEONCLOSE | sqlite3.capi.SQLITE_DESERIALIZE_READONLY;
    const samples: number[] = [];
    for (let n = 0; n < REPEATS; n++) {
      const db = new sqlite3.oo1.DB();
      try {
        const pointer = sqlite3.wasm.allocFromTypedArray(file);
        db.checkRc(sqlite3.capi.sqlite3_deserialize(db, "main", pointer, file.length, file.length, flags));
        assert.equal(Number(db.selectValue("SELECT count(*) FROM t")), 1);
      } finally {
        db.close();
      }
      samples.push(sqlite3.wasm.heap8u().buffer.byteLength);
    }
    assertSettled(samples, "sqlite");
  } finally {
    if (previousConfig === undefined) delete host.sqlite3ApiConfig;
    else host.sqlite3ApiConfig = previousConfig;
  }
});

interface DuckQuery {
  numRows: number;
  getChild(name: string): { get(index: number): unknown } | null;
}

interface DuckDb {
  mod: { HEAPU8: { buffer: ArrayBuffer } };
  instantiate(): Promise<void>;
  open(config: { path: string; maximumThreads: number }): void;
  connect(): { query(sql: string): DuckQuery; close(): void };
  registerFileText(name: string, text: string): void;
  dropFile(name: string): void;
}

test("repeated duckdb csv loads reuse the wasm heap", async () => {
  const duckdb = require("@duckdb/duckdb-wasm/dist/duckdb-node-blocking") as {
    selectBundle: (bundles: unknown) => Promise<{ mainModule: string }>;
    createDuckDB: (bundles: unknown, logger: unknown, runtime: unknown) => Promise<DuckDb>;
    VoidLogger: new () => unknown;
    NODE_RUNTIME: unknown;
  };
  const root = path.dirname(require.resolve("@duckdb/duckdb-wasm/dist/duckdb-eh.wasm"));
  const bundles = {
    mvp: {
      mainModule: path.join(root, "duckdb-mvp.wasm"),
      mainWorker: path.join(root, "duckdb-node-mvp.worker.cjs"),
    },
    eh: {
      mainModule: path.join(root, "duckdb-eh.wasm"),
      mainWorker: path.join(root, "duckdb-node-eh.worker.cjs"),
    },
  };
  const chosen = await duckdb.selectBundle(bundles);
  assert.equal(path.basename(chosen.mainModule), "duckdb-eh.wasm");
  const db = await duckdb.createDuckDB(bundles, new duckdb.VoidLogger(), duckdb.NODE_RUNTIME);
  await db.instantiate();
  db.open({ path: ":memory:", maximumThreads: 1 });
  const conn = db.connect();
  try {
    conn.query("SET allowed_directories=['/mdt-local']");
    conn.query("SET memory_limit='128MB'");
    conn.query("SET autoinstall_known_extensions=false");
    conn.query("SET autoload_known_extensions=false");
    conn.query("SET enable_external_access=false");
    const csv = `id,name\n${Array.from({ length: 200 }, (_, index) => `${index},item`).join("\n")}\n`;
    const samples: number[] = [];
    for (let n = 0; n < REPEATS; n++) {
      db.registerFileText("/mdt-local/input.csv", csv);
      conn.query("CREATE OR REPLACE TABLE t AS SELECT * FROM read_csv('/mdt-local/input.csv', delim=',', header=true, auto_detect=true, ignore_errors=false)");
      const rows = conn.query("SELECT count(*) AS count FROM t").getChild("count")?.get(0);
      assert.equal(Number(rows), 200);
      db.dropFile("/mdt-local/input.csv");
      conn.query("DROP TABLE t");
      samples.push(db.mod.HEAPU8.buffer.byteLength);
    }
    assertSettled(samples, "duckdb");
  } finally {
    conn.close();
  }
});
