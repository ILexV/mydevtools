import assert from "node:assert/strict";
import test from "node:test";
import { LocalAgentError, TLS_ELAPSED_MIN_MS, parseTlsInspect, tlsElapsedNegative } from "../src/scripts/local-agent.ts";

function body(elapsedMs: number) {
  return {
    host: "example.com",
    address: "1.2.3.4",
    port: 443,
    status: "refused",
    elapsedMs,
    protocol: null,
    cipher: null,
    trusted: null,
    certificates: [],
  };
}

test("a TLS elapsed time of exactly 0 is accepted and a negative time is refused", () => {
  assert.equal(TLS_ELAPSED_MIN_MS, 0);
  assert.equal(tlsElapsedNegative(0), false);
  assert.equal(tlsElapsedNegative(-1), true);
  assert.equal(tlsElapsedNegative(-0.5), true);
  assert.equal(tlsElapsedNegative(0.5), false);
  assert.equal(tlsElapsedNegative(Number.POSITIVE_INFINITY), false);

  assert.equal(parseTlsInspect(body(0)).elapsedMs, 0);
  assert.equal(parseTlsInspect(body(0.5)).elapsedMs, 0.5);
  assert.throws(
    () => parseTlsInspect(body(-1)),
    (error: unknown) => error instanceof LocalAgentError && error.code === "invalid_response",
  );
  assert.throws(
    () => parseTlsInspect(body(-0.001)),
    (error: unknown) => error instanceof LocalAgentError && error.code === "invalid_response",
  );
});
