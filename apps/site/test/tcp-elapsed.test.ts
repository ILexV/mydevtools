import assert from "node:assert/strict";
import test from "node:test";
import { LocalAgentError, TCP_ELAPSED_MIN_MS, parseTcpConnect, tcpElapsedNegative } from "../src/scripts/local-agent.ts";

function body(elapsedMs: number) {
  return {
    host: "example.com",
    address: "1.2.3.4",
    port: 443,
    status: "open",
    elapsedMs,
  };
}

test("a TCP elapsed time of exactly 0 is accepted and a negative time is refused", () => {
  assert.equal(TCP_ELAPSED_MIN_MS, 0);
  assert.equal(tcpElapsedNegative(0), false);
  assert.equal(tcpElapsedNegative(-1), true);
  assert.equal(tcpElapsedNegative(-0.5), true);
  assert.equal(tcpElapsedNegative(0.5), false);
  assert.equal(tcpElapsedNegative(Number.POSITIVE_INFINITY), false);

  assert.equal(parseTcpConnect(body(0)).elapsedMs, 0);
  assert.equal(parseTcpConnect(body(0.5)).elapsedMs, 0.5);
  assert.throws(
    () => parseTcpConnect(body(-1)),
    (error: unknown) => error instanceof LocalAgentError && error.code === "invalid_response",
  );
  assert.throws(
    () => parseTcpConnect(body(-0.001)),
    (error: unknown) => error instanceof LocalAgentError && error.code === "invalid_response",
  );
});
