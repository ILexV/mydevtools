import assert from "node:assert/strict";
import test from "node:test";
import { LocalAgentError, TCP_PORT_MAX, parseTcpConnect, tcpConnectPortTooLarge } from "../src/scripts/local-agent.ts";

function body(port: number) {
  return {
    host: "example.com",
    address: "1.2.3.4",
    port,
    status: "open",
    elapsedMs: 1,
  };
}

test("a TCP connect port of exactly 65535 is accepted and one more is refused", () => {
  assert.equal(TCP_PORT_MAX, 65535);
  assert.equal(tcpConnectPortTooLarge(TCP_PORT_MAX), false);
  assert.equal(tcpConnectPortTooLarge(TCP_PORT_MAX + 1), true);
  assert.equal(tcpConnectPortTooLarge(TCP_PORT_MAX - 0.5), false);
  assert.equal(tcpConnectPortTooLarge(TCP_PORT_MAX + 0.5), true);
  assert.equal(tcpConnectPortTooLarge(0), false);
  assert.equal(tcpConnectPortTooLarge(-1), false);

  assert.equal(parseTcpConnect(body(TCP_PORT_MAX)).port, TCP_PORT_MAX);
  assert.equal(parseTcpConnect(body(443)).port, 443);
  assert.throws(
    () => parseTcpConnect(body(TCP_PORT_MAX + 1)),
    (error: unknown) => error instanceof LocalAgentError && error.code === "invalid_response",
  );
});
