import assert from "node:assert/strict";
import test from "node:test";
import { LocalAgentError, TLS_CERTIFICATE_LIMIT, parseTlsInspect, tlsCertificateListTooLong } from "../src/scripts/local-agent.ts";

function certificate(index: number) {
  return {
    subject: `subject-${index}`,
    issuer: "issuer",
    notBefore: "2020-01-01T00:00:00Z",
    notAfter: "2030-01-01T00:00:00Z",
    sha256: "ab".repeat(32),
  };
}

function body(count: number, status: "ok" | "refused" = "ok") {
  const handshake = status === "ok";
  return {
    host: "example.com",
    address: "1.2.3.4",
    port: 443,
    status,
    elapsedMs: 1,
    protocol: handshake ? "TLSv1.3" : null,
    cipher: handshake ? "AES" : null,
    trusted: handshake ? true : null,
    certificates: Array.from({ length: count }, (_, index) => certificate(index)),
  };
}

test("a TLS chain of exactly 16 certificates is accepted and one more is refused", () => {
  assert.equal(TLS_CERTIFICATE_LIMIT, 16);
  assert.equal(tlsCertificateListTooLong(TLS_CERTIFICATE_LIMIT), false);
  assert.equal(tlsCertificateListTooLong(TLS_CERTIFICATE_LIMIT + 1), true);
  assert.equal(tlsCertificateListTooLong(TLS_CERTIFICATE_LIMIT - 0.5), false);
  assert.equal(tlsCertificateListTooLong(TLS_CERTIFICATE_LIMIT + 0.5), true);
  assert.equal(tlsCertificateListTooLong(0), false);
  assert.equal(tlsCertificateListTooLong(-1), false);

  assert.equal(parseTlsInspect(body(TLS_CERTIFICATE_LIMIT)).certificates.length, TLS_CERTIFICATE_LIMIT);
  assert.equal(parseTlsInspect(body(0, "refused")).certificates.length, 0);
  assert.throws(
    () => parseTlsInspect(body(TLS_CERTIFICATE_LIMIT + 1)),
    (error: unknown) => error instanceof LocalAgentError && error.code === "invalid_response",
  );
});
