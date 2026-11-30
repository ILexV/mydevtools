import assert from "node:assert/strict";
import test from "node:test";
import { LocalAgentError, TLS_PORT_MAX, parseTlsInspect, tlsInspectPortTooLarge } from "../src/scripts/local-agent.ts";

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

test("a TLS inspect port of exactly 65535 is accepted and one more is refused", () => {
  assert.equal(TLS_PORT_MAX, 65535);
  assert.equal(tlsInspectPortTooLarge(TLS_PORT_MAX), false);
  assert.equal(tlsInspectPortTooLarge(TLS_PORT_MAX + 1), true);
  assert.equal(tlsInspectPortTooLarge(TLS_PORT_MAX - 0.5), false);
  assert.equal(tlsInspectPortTooLarge(TLS_PORT_MAX + 0.5), true);
  assert.equal(tlsInspectPortTooLarge(0), false);
  assert.equal(tlsInspectPortTooLarge(-1), false);

  assert.equal(parseTlsInspect(body(TLS_PORT_MAX)).port, TLS_PORT_MAX);
  assert.equal(parseTlsInspect(body(443)).port, 443);
  assert.throws(
    () => parseTlsInspect(body(TLS_PORT_MAX + 1)),
    (error: unknown) => error instanceof LocalAgentError && error.code === "invalid_response",
  );
});
