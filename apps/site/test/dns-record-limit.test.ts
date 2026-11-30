import { test } from "node:test";
import assert from "node:assert/strict";
import { DNS_RECORD_LIMIT, LocalAgentError, dnsRecordListTooLong, parseDnsLookup } from "../src/scripts/local-agent.ts";

test("a DNS answer of exactly 64 records is accepted and one more is refused", () => {
  assert.equal(DNS_RECORD_LIMIT, 64);
  assert.equal(dnsRecordListTooLong(64), false);
  assert.equal(dnsRecordListTooLong(65), true);
  assert.equal(dnsRecordListTooLong(0), false);
  assert.equal(dnsRecordListTooLong(64.5), true);
  assert.equal(dnsRecordListTooLong(-1), false);

  const records = (count: number) => Array.from({ length: count }, () => ({
    name: "example.com",
    type: "A",
    ttl: 60,
    data: "1.2.3.4",
    preference: null,
  }));
  const body = (count: number) => ({ name: "example.com", type: "A", status: "noerror", records: records(count) });

  assert.equal(parseDnsLookup(body(64)).records.length, 64);
  assert.equal(parseDnsLookup(body(0)).records.length, 0);
  assert.throws(() => parseDnsLookup(body(65)), (error: unknown) => error instanceof LocalAgentError && error.code === "invalid_response");
});
