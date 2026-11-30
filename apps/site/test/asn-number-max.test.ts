import assert from "node:assert/strict";
import test from "node:test";
import { ASN_NUMBER_MAX, LocalAgentError, asnNumberTooLarge, parseAsnLookup } from "../src/scripts/local-agent.ts";

function body(asn: number) {
  return {
    query: "example.com",
    address: "1.2.3.4",
    prefix: "1.2.3.0/24",
    asn,
    name: "Example",
    status: "found",
    covers: false,
  };
}

test("an ASN number of exactly 0xffffffff is accepted and one more is refused", () => {
  assert.equal(ASN_NUMBER_MAX, 0xffffffff);
  assert.equal(asnNumberTooLarge(ASN_NUMBER_MAX), false);
  assert.equal(asnNumberTooLarge(ASN_NUMBER_MAX + 1), true);
  assert.equal(asnNumberTooLarge(ASN_NUMBER_MAX - 0.5), false);
  assert.equal(asnNumberTooLarge(ASN_NUMBER_MAX + 0.5), true);
  assert.equal(asnNumberTooLarge(0), false);
  assert.equal(asnNumberTooLarge(-1), false);

  assert.equal(parseAsnLookup(body(ASN_NUMBER_MAX)).asn, ASN_NUMBER_MAX);
  assert.throws(
    () => parseAsnLookup(body(ASN_NUMBER_MAX + 1)),
    (error: unknown) => error instanceof LocalAgentError && error.code === "invalid_response",
  );
});
