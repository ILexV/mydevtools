import assert from "node:assert/strict";
import test from "node:test";
import { LocalAgentError, TCP_PORT_MIN, parseTcpConnect, tcpConnectPortTooSmall } from "../src/scripts/local-agent.ts";

function body(port: number) {
  return {
    host: "example.com",
    address: "1.2.3.4",
    port,
    status: "open",
    elapsedMs: 1,
  };
}

test("a TCP connect port of exactly 1 is accepted and zero is refused", () => {
  assert.equal(TCP_PORT_MIN, 1);
  assert.equal(tcpConnectPortTooSmall(TCP_PORT_MIN), false);
  assert.equal(tcpConnectPortTooSmall(0), true);
  assert.equal(tcpConnectPortTooSmall(-1), true);
  assert.equal(tcpConnectPortTooSmall(0.5), true);
  assert.equal(tcpConnectPortTooSmall(1.5), false);
  assert.equal(tcpConnectPortTooSmall(65535), false);

  assert.equal(parseTcpConnect(body(TCP_PORT_MIN)).port, TCP_PORT_MIN);
  assert.equal(parseTcpConnect(body(2)).port, 2);
  assert.throws(
    () => parseTcpConnect(body(0)),
    (error: unknown) => error instanceof LocalAgentError && error.code === "invalid_response",
  );
  assert.throws(
    () => parseTcpConnect(body(-1)),
    (error: unknown) => error instanceof LocalAgentError && error.code === "invalid_response",
  );
});
