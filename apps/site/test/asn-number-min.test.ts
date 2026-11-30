import assert from "node:assert/strict";
import test from "node:test";
import { ASN_NUMBER_MAX, ASN_NUMBER_MIN, LocalAgentError, asnNumberTooSmall, parseAsnLookup } from "../src/scripts/local-agent.ts";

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

test("an ASN number of exactly 1 is accepted and zero is refused", () => {
  assert.equal(ASN_NUMBER_MIN, 1);
  assert.equal(asnNumberTooSmall(ASN_NUMBER_MIN), false);
  assert.equal(asnNumberTooSmall(ASN_NUMBER_MIN - 1), true);
  assert.equal(asnNumberTooSmall(0), true);
  assert.equal(asnNumberTooSmall(-1), true);
  assert.equal(asnNumberTooSmall(0.5), true);
  assert.equal(asnNumberTooSmall(1.5), false);
  assert.equal(asnNumberTooSmall(ASN_NUMBER_MAX), false);

  assert.equal(parseAsnLookup(body(ASN_NUMBER_MIN)).asn, ASN_NUMBER_MIN);
  assert.equal(parseAsnLookup(body(2)).asn, 2);
  assert.throws(
    () => parseAsnLookup(body(0)),
    (error: unknown) => error instanceof LocalAgentError && error.code === "invalid_response",
  );
  assert.throws(
    () => parseAsnLookup(body(-1)),
    (error: unknown) => error instanceof LocalAgentError && error.code === "invalid_response",
  );
});
