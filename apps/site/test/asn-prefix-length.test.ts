import assert from "node:assert/strict";
import test from "node:test";
import { ASN_PREFIX_MAX_CHARS, LocalAgentError, asnPrefixTooLong, parseAsnLookup } from "../src/scripts/local-agent.ts";

function body(prefix: string) {
  return {
    query: "example.com",
    address: "1.2.3.4",
    prefix,
    asn: 1,
    name: "Example",
    status: "found",
    covers: false,
  };
}

test("an ASN prefix of exactly 128 characters is accepted and one extra character is refused", () => {
  assert.equal(ASN_PREFIX_MAX_CHARS, 128);
  assert.equal(asnPrefixTooLong(ASN_PREFIX_MAX_CHARS), false);
  assert.equal(asnPrefixTooLong(ASN_PREFIX_MAX_CHARS + 1), true);
  assert.equal(asnPrefixTooLong(ASN_PREFIX_MAX_CHARS - 0.5), false);
  assert.equal(asnPrefixTooLong(ASN_PREFIX_MAX_CHARS + 0.5), true);
  assert.equal(asnPrefixTooLong(0), false);
  assert.equal(asnPrefixTooLong(-1), false);

  const atCap = `${"a".repeat(ASN_PREFIX_MAX_CHARS - 1)}☃`;
  assert.equal(atCap.length, ASN_PREFIX_MAX_CHARS);
  const kept = parseAsnLookup(body(atCap));
  assert.equal(kept.prefix?.length, ASN_PREFIX_MAX_CHARS);
  assert.equal(kept.prefix?.endsWith("☃"), true);

  const ascii = "a".repeat(ASN_PREFIX_MAX_CHARS);
  assert.equal(parseAsnLookup(body(ascii)).prefix?.length, ASN_PREFIX_MAX_CHARS);

  const emoji = `${"a".repeat(ASN_PREFIX_MAX_CHARS - 1)}😀`;
  assert.equal(emoji.length, ASN_PREFIX_MAX_CHARS + 1);
  assert.throws(
    () => parseAsnLookup(body(emoji)),
    (error: unknown) => error instanceof LocalAgentError && error.code === "invalid_response",
  );
  assert.throws(
    () => parseAsnLookup(body(`${ascii}a`)),
    (error: unknown) => error instanceof LocalAgentError && error.code === "invalid_response",
  );
});
