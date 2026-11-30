import assert from "node:assert/strict";
import { test } from "node:test";
import { formatWhoisText, isWhoisTimeout, parseWhoisLookupSettings, WHOIS_QUERY_MAX_CODE_POINTS, WHOIS_TIMEOUT_MAX, WHOIS_TIMEOUT_MIN, whoisQueryTooLong, whoisReferral } from "../src/tools/whois-lookup.ts";
import type { WhoisLookupResult } from "../src/scripts/local-agent.ts";

test("parseWhoisLookupSettings keeps only an in-range timeout", () => {
  assert.deepEqual(parseWhoisLookupSettings(null), { v: 1, timeoutMs: 5000 });
  assert.deepEqual(parseWhoisLookupSettings({
    v: 1,
    timeoutMs: 4000,
    query: "example.com",
    server: "whois.iana.org",
    text: "domain: EXAMPLE.COM",
  }), { v: 1, timeoutMs: 4000 });
  assert.deepEqual(parseWhoisLookupSettings({ timeoutMs: 199 }), { v: 1, timeoutMs: 5000 });
  assert.deepEqual(parseWhoisLookupSettings({ timeoutMs: 10_001 }), { v: 1, timeoutMs: 5000 });
  assert.deepEqual(parseWhoisLookupSettings({ timeoutMs: 5000.5 }), { v: 1, timeoutMs: 5000 });
});

test("a WHOIS timeout of exactly 200 ms or exactly 10000 ms is kept", () => {
  assert.equal(WHOIS_TIMEOUT_MIN, 200);
  assert.equal(WHOIS_TIMEOUT_MAX, 10_000);
  assert.equal(isWhoisTimeout(200), true);
  assert.equal(isWhoisTimeout(199), false);
  assert.equal(isWhoisTimeout(10_000), true);
  assert.equal(isWhoisTimeout(10_001), false);
  assert.equal(isWhoisTimeout(5000.5), false);
  assert.deepEqual(parseWhoisLookupSettings({ timeoutMs: 200 }), { v: 1, timeoutMs: 200 });
  assert.deepEqual(parseWhoisLookupSettings({ timeoutMs: 10_000 }), { v: 1, timeoutMs: 10_000 });
});

test("a WHOIS query of exactly 255 code points is kept and one more is refused", () => {
  assert.equal(WHOIS_QUERY_MAX_CODE_POINTS, 255);
  assert.equal(whoisQueryTooLong(255), false);
  assert.equal(whoisQueryTooLong(256), true);
  assert.equal(whoisQueryTooLong(0), false);
  const snowman = `${"a".repeat(254)}☃`;
  assert.equal([...snowman].length, 255);
  assert.equal(whoisQueryTooLong([...snowman].length), false);
  const emoji = `${"a".repeat(254)}😀`;
  assert.equal(emoji.length, 256);
  assert.equal([...emoji].length, 255);
  assert.equal(whoisQueryTooLong([...emoji].length), false);
  const over = `${"a".repeat(255)}😀`;
  assert.equal([...over].length, 256);
  assert.equal(whoisQueryTooLong([...over].length), true);
});

test("formatWhoisText is the query line and then the reply", () => {
  const result: WhoisLookupResult = {
    query: "example.com",
    server: "whois.iana.org",
    port: 43,
    address: "192.0.32.59",
    status: "ok",
    elapsedMs: 80,
    truncated: false,
    text: "domain: EXAMPLE.COM\nrefer: whois.verisign-grs.com",
  };
  assert.equal(
    formatWhoisText(result),
    "example.com whois.iana.org 43 ok 192.0.32.59 80 false\ndomain: EXAMPLE.COM\nrefer: whois.verisign-grs.com",
  );
  assert.equal(
    formatWhoisText({ ...result, status: "refused", text: "", elapsedMs: 2 }),
    "example.com whois.iana.org 43 refused 192.0.32.59 2 false",
  );
});

test("whoisReferral offers the next server named in a reply, never the same one", () => {
  const iana = "% IANA WHOIS server\n\nrefer:        whois.kg\n\ndomain:       KG\n";
  assert.equal(whoisReferral(iana, "whois.iana.org"), "whois.kg");
  assert.equal(whoisReferral(iana, "WHOIS.KG"), null);
  assert.equal(whoisReferral("   Registrar WHOIS Server: whois.markmonitor.com\n", "whois.verisign-grs.com"), "whois.markmonitor.com");
  assert.equal(whoisReferral("ReferralServer:  whois://whois.ripe.net:43/\n", "whois.arin.net"), "whois.ripe.net");
  assert.equal(whoisReferral("ReferralServer:  rwhois://rwhois.example.net:4321\n", "whois.arin.net"), null);
  assert.equal(whoisReferral("Domain OGOGO.KG (ACTIVE)\n", "whois.kg"), null);
  assert.equal(whoisReferral("refer: not a host\n", "whois.iana.org"), null);
  assert.equal(whoisReferral("refer: localhost\n", "whois.iana.org"), null);
});
