import assert from "node:assert/strict";
import test from "node:test";
import { LocalAgentError, parseTcpConnect, tcpElapsedNonFinite } from "../src/scripts/local-agent.ts";

function body(elapsedMs: number) {
  return {
    host: "example.com",
    address: "1.2.3.4",
    port: 443,
    status: "open",
    elapsedMs,
  };
}

test("a TCP elapsed time of the largest finite value stays and infinity is refused", () => {
  assert.equal(tcpElapsedNonFinite(Number.MAX_VALUE), false);
  assert.equal(Number.MAX_VALUE * 2, Number.POSITIVE_INFINITY);
  assert.equal(tcpElapsedNonFinite(Number.MAX_VALUE * 2), true);
  assert.equal(tcpElapsedNonFinite(Number.POSITIVE_INFINITY), true);
  assert.equal(tcpElapsedNonFinite(Number.NEGATIVE_INFINITY), true);
  assert.equal(tcpElapsedNonFinite(Number.NaN), true);
  assert.equal(tcpElapsedNonFinite(0), false);
  assert.equal(tcpElapsedNonFinite(-1), false);

  assert.equal(parseTcpConnect(body(Number.MAX_VALUE)).elapsedMs, Number.MAX_VALUE);
  assert.throws(
    () => parseTcpConnect(body(Number.POSITIVE_INFINITY)),
    (error: unknown) => error instanceof LocalAgentError && error.code === "invalid_response",
  );
  assert.throws(
    () => parseTcpConnect(body(Number.NaN)),
    (error: unknown) => error instanceof LocalAgentError && error.code === "invalid_response",
  );
});
