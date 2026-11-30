import assert from "node:assert/strict";
import test from "node:test";
import { LocalAgentError, dnsPreferenceNonFinite, parseDnsLookup } from "../src/scripts/local-agent.ts";

function body(preference: number | null) {
  return {
    name: "example.com",
    type: "MX",
    status: "noerror",
    records: [{ name: "example.com", type: "MX", ttl: 60, data: "mail.example", preference }],
  };
}

test("a DNS preference of the largest finite value stays and infinity is refused", () => {
  assert.equal(dnsPreferenceNonFinite(Number.MAX_VALUE), false);
  assert.equal(Number.MAX_VALUE * 2, Number.POSITIVE_INFINITY);
  assert.equal(dnsPreferenceNonFinite(Number.MAX_VALUE * 2), true);
  assert.equal(dnsPreferenceNonFinite(Number.POSITIVE_INFINITY), true);
  assert.equal(dnsPreferenceNonFinite(Number.NaN), true);
  assert.equal(dnsPreferenceNonFinite(0), false);
  assert.equal(dnsPreferenceNonFinite(-1), false);

  assert.equal(parseDnsLookup(body(Number.MAX_VALUE)).records[0].preference, Number.MAX_VALUE);
  assert.equal(parseDnsLookup(body(0)).records[0].preference, 0);
  assert.equal(parseDnsLookup(body(-1)).records[0].preference, -1);
  assert.equal(parseDnsLookup(body(null)).records[0].preference, null);
  assert.throws(
    () => parseDnsLookup(body(Number.POSITIVE_INFINITY)),
    (error: unknown) => error instanceof LocalAgentError && error.code === "invalid_response",
  );
  assert.throws(
    () => parseDnsLookup(body(Number.NaN)),
    (error: unknown) => error instanceof LocalAgentError && error.code === "invalid_response",
  );
});
