import assert from "node:assert/strict";
import { test } from "node:test";
import { formatTcpText, isTcpTimeout, parseTcpConnectSettings, TCP_TIMEOUT_MAX, TCP_TIMEOUT_MIN } from "../src/tools/tcp-connect.ts";
import type { TcpConnectResult } from "../src/scripts/local-agent.ts";

test("parseTcpConnectSettings keeps only an in-range timeout", () => {
  assert.deepEqual(parseTcpConnectSettings(null), { v: 1, timeoutMs: 3000 });
  assert.deepEqual(parseTcpConnectSettings({ v: 1, timeoutMs: 5000, host: "example.com", port: 443 }), {
    v: 1,
    timeoutMs: 5000,
  });
  assert.deepEqual(parseTcpConnectSettings({ timeoutMs: 199 }), { v: 1, timeoutMs: 3000 });
  assert.deepEqual(parseTcpConnectSettings({ timeoutMs: 10_001 }), { v: 1, timeoutMs: 3000 });
  assert.deepEqual(parseTcpConnectSettings({ timeoutMs: 3000.5 }), { v: 1, timeoutMs: 3000 });
});

test("a TCP connect timeout of exactly 200 ms or exactly 10000 ms is kept", () => {
  assert.equal(TCP_TIMEOUT_MIN, 200);
  assert.equal(TCP_TIMEOUT_MAX, 10_000);
  assert.equal(isTcpTimeout(200), true);
  assert.equal(isTcpTimeout(199), false);
  assert.equal(isTcpTimeout(10_000), true);
  assert.equal(isTcpTimeout(10_001), false);
  assert.equal(isTcpTimeout(3000.5), false);
  assert.deepEqual(parseTcpConnectSettings({ timeoutMs: 200, host: "example.com" }), { v: 1, timeoutMs: 200 });
  assert.deepEqual(parseTcpConnectSettings({ timeoutMs: 10_000, port: 443 }), { v: 1, timeoutMs: 10_000 });
});

test("formatTcpText is one line", () => {
  const result: TcpConnectResult = {
    host: "127.0.0.1",
    port: 443,
    address: "127.0.0.1",
    status: "open",
    elapsedMs: 4,
  };
  assert.equal(formatTcpText(result), "127.0.0.1 443 open 127.0.0.1 4");
});
