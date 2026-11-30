import assert from "node:assert/strict";
import test from "node:test";
import { ASN_ADDRESS_MAX_CHARS, LocalAgentError, asnAddressTooLong, parseAsnLookup } from "../src/scripts/local-agent.ts";

function body(address: string) {
  return {
    query: "example.com",
    address,
    prefix: "1.2.3.0/24",
    asn: 1,
    name: "Example",
    status: "found",
    covers: false,
  };
}

test("an ASN address of exactly 128 characters is accepted and one extra character is refused", () => {
  assert.equal(ASN_ADDRESS_MAX_CHARS, 128);
  assert.equal(asnAddressTooLong(ASN_ADDRESS_MAX_CHARS), false);
  assert.equal(asnAddressTooLong(ASN_ADDRESS_MAX_CHARS + 1), true);
  assert.equal(asnAddressTooLong(ASN_ADDRESS_MAX_CHARS - 0.5), false);
  assert.equal(asnAddressTooLong(ASN_ADDRESS_MAX_CHARS + 0.5), true);
  assert.equal(asnAddressTooLong(0), false);
  assert.equal(asnAddressTooLong(-1), false);

  const atCap = `${"a".repeat(ASN_ADDRESS_MAX_CHARS - 1)}☃`;
  assert.equal(atCap.length, ASN_ADDRESS_MAX_CHARS);
  const kept = parseAsnLookup(body(atCap));
  assert.equal(kept.address.length, ASN_ADDRESS_MAX_CHARS);
  assert.equal(kept.address.endsWith("☃"), true);
  assert.equal(kept.query, "example.com");

  const ascii = "a".repeat(ASN_ADDRESS_MAX_CHARS);
  assert.equal(parseAsnLookup(body(ascii)).address.length, ASN_ADDRESS_MAX_CHARS);

  const emoji = `${"a".repeat(ASN_ADDRESS_MAX_CHARS - 1)}😀`;
  assert.equal(emoji.length, ASN_ADDRESS_MAX_CHARS + 1);
  assert.throws(
    () => parseAsnLookup(body(emoji)),
    (error: unknown) => error instanceof LocalAgentError && error.code === "invalid_response",
  );
  assert.throws(
    () => parseAsnLookup(body(`${ascii}a`)),
    (error: unknown) => error instanceof LocalAgentError && error.code === "invalid_response",
  );
});
