import assert from "node:assert/strict";
import test from "node:test";
import { ASN_QUERY_MAX_CHARS, LocalAgentError, asnQueryTooLong, parseAsnLookup } from "../src/scripts/local-agent.ts";

function body(query: string) {
  return {
    query,
    address: "1.2.3.4",
    prefix: "1.2.3.0/24",
    asn: 1,
    name: "Example",
    status: "found",
    covers: false,
  };
}

test("an ASN query of exactly 128 characters is accepted and one extra character is refused", () => {
  assert.equal(ASN_QUERY_MAX_CHARS, 128);
  assert.equal(asnQueryTooLong(ASN_QUERY_MAX_CHARS), false);
  assert.equal(asnQueryTooLong(ASN_QUERY_MAX_CHARS + 1), true);
  assert.equal(asnQueryTooLong(ASN_QUERY_MAX_CHARS - 0.5), false);
  assert.equal(asnQueryTooLong(ASN_QUERY_MAX_CHARS + 0.5), true);
  assert.equal(asnQueryTooLong(0), false);
  assert.equal(asnQueryTooLong(-1), false);

  const atCap = `${"a".repeat(ASN_QUERY_MAX_CHARS - 1)}☃`;
  assert.equal(atCap.length, ASN_QUERY_MAX_CHARS);
  const kept = parseAsnLookup(body(atCap));
  assert.equal(kept.query.length, ASN_QUERY_MAX_CHARS);
  assert.equal(kept.query.endsWith("☃"), true);

  const ascii = "a".repeat(ASN_QUERY_MAX_CHARS);
  assert.equal(parseAsnLookup(body(ascii)).query.length, ASN_QUERY_MAX_CHARS);

  const emoji = `${"a".repeat(ASN_QUERY_MAX_CHARS - 1)}😀`;
  assert.equal(emoji.length, ASN_QUERY_MAX_CHARS + 1);
  assert.throws(
    () => parseAsnLookup(body(emoji)),
    (error: unknown) => error instanceof LocalAgentError && error.code === "invalid_response",
  );
  assert.throws(
    () => parseAsnLookup(body(`${ascii}a`)),
    (error: unknown) => error instanceof LocalAgentError && error.code === "invalid_response",
  );
});
