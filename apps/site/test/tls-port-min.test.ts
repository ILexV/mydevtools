import assert from "node:assert/strict";
import test from "node:test";
import { LocalAgentError, TLS_PORT_MIN, parseTlsInspect, tlsInspectPortTooSmall } from "../src/scripts/local-agent.ts";

function body(port: number) {
  return {
    host: "example.com",
    address: "1.2.3.4",
    port,
    status: "refused",
    elapsedMs: 1,
    protocol: null,
    cipher: null,
    trusted: null,
    certificates: [],
  };
}

test("a TLS inspect port of exactly 1 is accepted and zero is refused", () => {
  assert.equal(TLS_PORT_MIN, 1);
  assert.equal(tlsInspectPortTooSmall(TLS_PORT_MIN), false);
  assert.equal(tlsInspectPortTooSmall(0), true);
  assert.equal(tlsInspectPortTooSmall(-1), true);
  assert.equal(tlsInspectPortTooSmall(0.5), true);
  assert.equal(tlsInspectPortTooSmall(1.5), false);
  assert.equal(tlsInspectPortTooSmall(65535), false);

  assert.equal(parseTlsInspect(body(TLS_PORT_MIN)).port, TLS_PORT_MIN);
  assert.equal(parseTlsInspect(body(2)).port, 2);
  assert.throws(
    () => parseTlsInspect(body(0)),
    (error: unknown) => error instanceof LocalAgentError && error.code === "invalid_response",
  );
  assert.throws(
    () => parseTlsInspect(body(-1)),
    (error: unknown) => error instanceof LocalAgentError && error.code === "invalid_response",
  );
});
