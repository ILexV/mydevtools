import assert from "node:assert/strict";
import test from "node:test";
import { ASN_NAME_MAX_CHARS, LocalAgentError, asnNameTooLong, parseAsnLookup } from "../src/scripts/local-agent.ts";

function body(name: string) {
  return {
    query: "example.com",
    address: "1.2.3.4",
    prefix: "1.2.3.0/24",
    asn: 1,
    name,
    status: "found",
    covers: false,
  };
}

test("an ASN name of exactly 96 characters is accepted and one extra character is refused", () => {
  assert.equal(ASN_NAME_MAX_CHARS, 96);
  assert.equal(asnNameTooLong(ASN_NAME_MAX_CHARS), false);
  assert.equal(asnNameTooLong(ASN_NAME_MAX_CHARS + 1), true);
  assert.equal(asnNameTooLong(ASN_NAME_MAX_CHARS - 0.5), false);
  assert.equal(asnNameTooLong(ASN_NAME_MAX_CHARS + 0.5), true);
  assert.equal(asnNameTooLong(0), false);
  assert.equal(asnNameTooLong(-1), false);

  const atCap = `${"a".repeat(ASN_NAME_MAX_CHARS - 1)}☃`;
  assert.equal(atCap.length, ASN_NAME_MAX_CHARS);
  const kept = parseAsnLookup(body(atCap));
  assert.equal(kept.name.length, ASN_NAME_MAX_CHARS);
  assert.equal(kept.name.endsWith("☃"), true);

  assert.equal(parseAsnLookup(body("")).name, "");
  const ascii = "a".repeat(ASN_NAME_MAX_CHARS);
  assert.equal(parseAsnLookup(body(ascii)).name.length, ASN_NAME_MAX_CHARS);

  const emoji = `${"a".repeat(ASN_NAME_MAX_CHARS - 1)}😀`;
  assert.equal(emoji.length, ASN_NAME_MAX_CHARS + 1);
  assert.throws(
    () => parseAsnLookup(body(emoji)),
    (error: unknown) => error instanceof LocalAgentError && error.code === "invalid_response",
  );
  assert.throws(
    () => parseAsnLookup(body(`${ascii}a`)),
    (error: unknown) => error instanceof LocalAgentError && error.code === "invalid_response",
  );
});
