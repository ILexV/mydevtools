import assert from "node:assert/strict";
import test from "node:test";
import { LocalAgentError, parseTlsInspect, tlsElapsedNonFinite } from "../src/scripts/local-agent.ts";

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

test("a TLS elapsed time of the largest finite value stays and infinity is refused", () => {
  assert.equal(tlsElapsedNonFinite(Number.MAX_VALUE), false);
  assert.equal(Number.MAX_VALUE * 2, Number.POSITIVE_INFINITY);
  assert.equal(tlsElapsedNonFinite(Number.MAX_VALUE * 2), true);
  assert.equal(tlsElapsedNonFinite(Number.POSITIVE_INFINITY), true);
  assert.equal(tlsElapsedNonFinite(Number.NEGATIVE_INFINITY), true);
  assert.equal(tlsElapsedNonFinite(Number.NaN), true);
  assert.equal(tlsElapsedNonFinite(0), false);
  assert.equal(tlsElapsedNonFinite(-1), false);

  assert.equal(parseTlsInspect(body(Number.MAX_VALUE)).elapsedMs, Number.MAX_VALUE);
  assert.throws(
    () => parseTlsInspect(body(Number.POSITIVE_INFINITY)),
    (error: unknown) => error instanceof LocalAgentError && error.code === "invalid_response",
  );
  assert.throws(
    () => parseTlsInspect(body(Number.NaN)),
    (error: unknown) => error instanceof LocalAgentError && error.code === "invalid_response",
  );
});
