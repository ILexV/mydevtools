import assert from "node:assert/strict";
import { test } from "node:test";
import {
  defaultPathTraceSettings,
  escapeHtml,
  formatPathTraceHtml,
  formatPathTraceText,
  formatSpreadMs,
  hopHostname,
  MAX_INTERFACE_CHARS,
  MAX_SOURCE_ADDRESS_CHARS,
  normalizeTarget,
  parseBoundedInteger,
  parsePathTraceSettings,
  rememberTarget,
  TARGET_MAX_CHARS,
  TRACE_INTERVAL_MS,
  TRACE_MAX_HOPS,
  TRACE_PAYLOAD_BYTES,
  TRACE_TIMEOUT_MS,
  type PathTraceReportLabels,
} from "../src/tools/path-trace.ts";

const labels: PathTraceReportLabels = {
  title: "Path trace",
  target: "Target",
  resolved: "Resolved",
  hostname: "Host",
  nr: "Nr",
  loss: "Loss %",
  sent: "Sent",
  recv: "Recv",
  best: "Best",
  avg: "Avg",
  worst: "Worst",
  last: "Last",
  stdev: "StDev",
  jitter: "Jitter",
  status: "Status",
  noResponse: "No response",
  statusText: (code) => ({ echo_reply: "Echo reply", dest_host_unreachable: "Host unreachable" })[code] ?? code,
};

test("normalizeTarget accepts a host or IPv6 literal and rejects a URL", () => {
  assert.equal(normalizeTarget("  example.com "), "example.com");
  assert.equal(normalizeTarget("2001:db8::1"), "2001:db8::1");
  assert.equal(normalizeTarget("http://example.com"), null);
  assert.equal(normalizeTarget("example.com/path"), null);
  assert.equal(normalizeTarget("a b"), null);
  assert.equal(normalizeTarget("user@host"), null);
  assert.equal(normalizeTarget(""), null);
});

test("a path-trace target of exactly 253 code points is accepted and one more is refused", () => {
  assert.equal(TARGET_MAX_CHARS, 253);
  const atCap = `${"x".repeat(TARGET_MAX_CHARS - 1)}☃`;
  assert.equal([...atCap].length, TARGET_MAX_CHARS);
  assert.equal(normalizeTarget(atCap), atCap);
  const emoji = `${"x".repeat(TARGET_MAX_CHARS - 1)}😀`;
  assert.equal(emoji.length, TARGET_MAX_CHARS + 1);
  assert.equal([...emoji].length, TARGET_MAX_CHARS);
  assert.equal(normalizeTarget(emoji), emoji);
  const over = `${"x".repeat(TARGET_MAX_CHARS)}☃`;
  assert.equal([...over].length, TARGET_MAX_CHARS + 1);
  assert.equal(normalizeTarget(over), null);
});

test("parseBoundedInteger keeps the agent limits inclusive", () => {
  assert.equal(parseBoundedInteger("200", TRACE_INTERVAL_MS.min, TRACE_INTERVAL_MS.max), 200);
  assert.equal(parseBoundedInteger("60000", TRACE_INTERVAL_MS.min, TRACE_INTERVAL_MS.max), 60000);
  assert.equal(parseBoundedInteger("199", TRACE_INTERVAL_MS.min, TRACE_INTERVAL_MS.max), null);
  assert.equal(parseBoundedInteger("1.5", TRACE_INTERVAL_MS.min, TRACE_INTERVAL_MS.max), null);
  assert.equal(parseBoundedInteger("0", 0, 1472), 0);
});

test("a path trace payload of exactly 1472 bytes is kept and one more byte falls back", () => {
  assert.equal(TRACE_PAYLOAD_BYTES.max, 1472);
  assert.equal(TRACE_PAYLOAD_BYTES.min, 0);
  assert.equal(parsePathTraceSettings({ v: 1, payloadBytes: TRACE_PAYLOAD_BYTES.max }).payloadBytes, TRACE_PAYLOAD_BYTES.max);
  assert.equal(parsePathTraceSettings({ v: 1, payloadBytes: TRACE_PAYLOAD_BYTES.max + 1 }).payloadBytes, TRACE_PAYLOAD_BYTES.default);
  assert.equal(parsePathTraceSettings({ v: 1, payloadBytes: TRACE_PAYLOAD_BYTES.min }).payloadBytes, TRACE_PAYLOAD_BYTES.min);
  assert.equal(parsePathTraceSettings({ v: 1, payloadBytes: -1 }).payloadBytes, TRACE_PAYLOAD_BYTES.default);
});

test("a path trace of exactly 64 hops is kept and one more hop falls back", () => {
  assert.equal(TRACE_MAX_HOPS.max, 64);
  assert.equal(TRACE_MAX_HOPS.min, 1);
  assert.equal(parsePathTraceSettings({ v: 1, maxHops: TRACE_MAX_HOPS.max }).maxHops, TRACE_MAX_HOPS.max);
  assert.equal(parsePathTraceSettings({ v: 1, maxHops: TRACE_MAX_HOPS.max + 1 }).maxHops, TRACE_MAX_HOPS.default);
  assert.equal(parsePathTraceSettings({ v: 1, maxHops: TRACE_MAX_HOPS.min }).maxHops, TRACE_MAX_HOPS.min);
  assert.equal(parsePathTraceSettings({ v: 1, maxHops: TRACE_MAX_HOPS.min - 1 }).maxHops, TRACE_MAX_HOPS.default);
});

test("a path trace interval of exactly 60000 ms is kept and one more millisecond falls back", () => {
  assert.equal(TRACE_INTERVAL_MS.max, 60_000);
  assert.equal(TRACE_INTERVAL_MS.min, 200);
  assert.equal(parsePathTraceSettings({ v: 1, intervalMs: TRACE_INTERVAL_MS.max }).intervalMs, TRACE_INTERVAL_MS.max);
  assert.equal(parsePathTraceSettings({ v: 1, intervalMs: TRACE_INTERVAL_MS.max + 1 }).intervalMs, TRACE_INTERVAL_MS.default);
  assert.equal(parsePathTraceSettings({ v: 1, intervalMs: TRACE_INTERVAL_MS.min }).intervalMs, TRACE_INTERVAL_MS.min);
  assert.equal(parsePathTraceSettings({ v: 1, intervalMs: TRACE_INTERVAL_MS.min - 1 }).intervalMs, TRACE_INTERVAL_MS.default);
});

test("a path trace timeout of exactly 30000 ms is kept and one more millisecond falls back", () => {
  assert.equal(TRACE_TIMEOUT_MS.max, 30_000);
  assert.equal(TRACE_TIMEOUT_MS.min, 100);
  assert.equal(parsePathTraceSettings({ v: 1, timeoutMs: TRACE_TIMEOUT_MS.max }).timeoutMs, TRACE_TIMEOUT_MS.max);
  assert.equal(parsePathTraceSettings({ v: 1, timeoutMs: TRACE_TIMEOUT_MS.max + 1 }).timeoutMs, TRACE_TIMEOUT_MS.default);
  assert.equal(parsePathTraceSettings({ v: 1, timeoutMs: TRACE_TIMEOUT_MS.min }).timeoutMs, TRACE_TIMEOUT_MS.min);
  assert.equal(parsePathTraceSettings({ v: 1, timeoutMs: TRACE_TIMEOUT_MS.min - 1 }).timeoutMs, TRACE_TIMEOUT_MS.default);
});

test("parsePathTraceSettings ignores hop results and repairs bad fields", () => {
  const parsed = parsePathTraceSettings({
    v: 1,
    targets: ["example.com", "http://nope", "1.1.1.1"],
    intervalMs: 50,
    payloadBytes: 64,
    maxHops: 30,
    timeoutMs: 5000,
    resolveNames: false,
    hops: [{ address: "10.0.0.1" }],
  });
  assert.deepEqual(parsed.targets, ["example.com", "1.1.1.1"]);
  assert.equal(parsed.intervalMs, defaultPathTraceSettings().intervalMs);
  assert.equal(parsed.payloadBytes, 64);
  assert.equal(parsed.resolveNames, false);
  assert.equal(parsed.sourceAddress, "");
  assert.equal(parsed.sourceInterface, "");
  assert.equal("hops" in parsed, false);

  const kept = parsePathTraceSettings({
    v: 1,
    sourceAddress: "127.0.0.1",
    sourceInterface: "Ethernet 2",
  });
  assert.equal(kept.sourceAddress, "127.0.0.1");
  assert.equal(kept.sourceInterface, "Ethernet 2");
  const broken = parsePathTraceSettings({
    v: 1,
    sourceAddress: "127.0.0.1",
    sourceInterface: "lo\n",
  });
  assert.equal(broken.sourceAddress, "");
  assert.equal(broken.sourceInterface, "");
  const half = parsePathTraceSettings({ v: 1, sourceAddress: "::1" });
  assert.equal(half.sourceAddress, "");
  assert.equal(half.sourceInterface, "");
});

test("a saved source address of exactly 64 code points and an interface of exactly 256 are kept", () => {
  assert.equal(MAX_SOURCE_ADDRESS_CHARS, 64);
  assert.equal(MAX_INTERFACE_CHARS, 256);
  const address = `${"a".repeat(MAX_SOURCE_ADDRESS_CHARS - 1)}😀`;
  const iface = `${"i".repeat(MAX_INTERFACE_CHARS - 1)}☃`;
  assert.equal(address.length, MAX_SOURCE_ADDRESS_CHARS + 1);
  assert.equal([...address].length, MAX_SOURCE_ADDRESS_CHARS);
  assert.equal([...iface].length, MAX_INTERFACE_CHARS);
  const kept = parsePathTraceSettings({ v: 1, sourceAddress: address, sourceInterface: iface });
  assert.equal(kept.sourceAddress, address);
  assert.equal(kept.sourceInterface, iface);
  const longAddress = parsePathTraceSettings({ v: 1, sourceAddress: `${"a".repeat(MAX_SOURCE_ADDRESS_CHARS)}☃`, sourceInterface: iface });
  assert.equal(longAddress.sourceAddress, "");
  assert.equal(longAddress.sourceInterface, "");
  const longInterface = parsePathTraceSettings({ v: 1, sourceAddress: address, sourceInterface: `${"i".repeat(MAX_INTERFACE_CHARS)}☃` });
  assert.equal(longInterface.sourceAddress, "");
  assert.equal(longInterface.sourceInterface, "");
});

test("rememberTarget keeps the newest name first and caps the list at 20", () => {
  const existing = Array.from({ length: 20 }, (_, index) => `h${index}.example`);
  const next = rememberTarget(existing, "new.example");
  assert.equal(next[0], "new.example");
  assert.equal(next.length, 20);
  assert.equal(next.includes("h19.example"), false);
  assert.deepEqual(rememberTarget(["a.example", "b.example"], "b.example"), ["b.example", "a.example"]);
});

test("hop hostname prefers a name, then an address, then no response", () => {
  assert.equal(hopHostname({ name: "gw.home", address: "192.168.1.1", status: "ttl_expired" }, labels), "gw.home");
  assert.equal(hopHostname({ name: null, address: "192.168.1.1", status: "ttl_expired" }, labels), "192.168.1.1");
  assert.equal(hopHostname({ name: null, address: null, status: "timeout" }, labels), "No response");
  assert.equal(hopHostname({ name: null, address: null, status: "dest_host_unreachable" }, labels), "Host unreachable");
});

test("reports escape HTML and render a missing round-trip time as a dash", () => {
  const report = {
    targetInput: `a<b>&"'`,
    target: "203.0.113.5",
    hops: [{
      hop: 1,
      address: "100.64.0.1",
      name: null,
      sent: 2,
      received: 1,
      lossPercent: 50,
      lastMs: null,
      bestMs: 3,
      avgMs: 3,
      worstMs: 3,
      stdevMs: null,
      jitterMs: null,
      status: "echo_reply",
    }],
  };
  const text = formatPathTraceText(report, labels);
  const html = formatPathTraceHtml(report, labels);
  const lines = text.split("\n");
  const headerIndex = lines.findIndex((line) => line.startsWith("Host "));
  const row = lines[headerIndex + 2];
  assert.equal(row.split(" | ").map((cell) => cell.trim()).join(","), "100.64.0.1,1,50,2,1,3,3,3,\u2014,\u2014,\u2014,Echo reply");
  assert.match(lines[headerIndex + 1], /^-+(-\+-+)+$/);
  assert.equal(lines[headerIndex].indexOf(" | "), row.indexOf(" | "), "columns line up under the header");
  assert.equal(formatSpreadMs(54.74), "54.7");
  assert.equal(formatSpreadMs(63), "63.0");
  assert.equal(formatSpreadMs(null), "\u2014");
  assert.match(text, /a<b>&"'/);
  assert.match(html, /a&lt;b&gt;&amp;&quot;&#39;/);
  assert.doesNotMatch(html, /a<b>/);
  assert.match(html, /\u2014/);
  assert.equal(escapeHtml(`<>&"'`), "&lt;&gt;&amp;&quot;&#39;");
});
