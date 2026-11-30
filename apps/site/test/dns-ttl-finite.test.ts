import assert from "node:assert/strict";
import test from "node:test";
import { LocalAgentError, dnsTtlNonFinite, parseDnsLookup } from "../src/scripts/local-agent.ts";

function body(ttl: number) {
  return {
    name: "example.com",
    type: "A",
    status: "noerror",
    records: [{ name: "example.com", type: "A", ttl, data: "1.2.3.4", preference: null }],
  };
}

test("a DNS TTL of the largest finite value stays and infinity is refused", () => {
  assert.equal(dnsTtlNonFinite(Number.MAX_VALUE), false);
  assert.equal(Number.MAX_VALUE * 2, Number.POSITIVE_INFINITY);
  assert.equal(dnsTtlNonFinite(Number.MAX_VALUE * 2), true);
  assert.equal(dnsTtlNonFinite(Number.POSITIVE_INFINITY), true);
  assert.equal(dnsTtlNonFinite(Number.NaN), true);
  assert.equal(dnsTtlNonFinite(0), false);
  assert.equal(dnsTtlNonFinite(-1), false);

  assert.equal(parseDnsLookup(body(Number.MAX_VALUE)).records[0].ttl, Number.MAX_VALUE);
  assert.equal(parseDnsLookup(body(0)).records[0].ttl, 0);
  assert.equal(parseDnsLookup(body(-1)).records[0].ttl, -1);
  assert.throws(
    () => parseDnsLookup(body(Number.POSITIVE_INFINITY)),
    (error: unknown) => error instanceof LocalAgentError && error.code === "invalid_response",
  );
  assert.throws(
    () => parseDnsLookup(body(Number.NaN)),
    (error: unknown) => error instanceof LocalAgentError && error.code === "invalid_response",
  );
});
