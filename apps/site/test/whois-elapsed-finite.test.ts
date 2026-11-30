import assert from "node:assert/strict";
import test from "node:test";
import { LocalAgentError, parseWhoisLookup, whoisElapsedNonFinite } from "../src/scripts/local-agent.ts";

function body(elapsedMs: number) {
  return {
    query: "example.com",
    server: "whois.example",
    address: "1.2.3.4",
    port: 43,
    status: "ok",
    elapsedMs,
    truncated: false,
    text: "",
  };
}

test("a WHOIS elapsed time of the largest finite value stays and infinity is refused", () => {
  assert.equal(whoisElapsedNonFinite(Number.MAX_VALUE), false);
  assert.equal(Number.MAX_VALUE * 2, Number.POSITIVE_INFINITY);
  assert.equal(whoisElapsedNonFinite(Number.MAX_VALUE * 2), true);
  assert.equal(whoisElapsedNonFinite(Number.POSITIVE_INFINITY), true);
  assert.equal(whoisElapsedNonFinite(Number.NEGATIVE_INFINITY), true);
  assert.equal(whoisElapsedNonFinite(Number.NaN), true);
  assert.equal(whoisElapsedNonFinite(0), false);
  assert.equal(whoisElapsedNonFinite(-1), false);

  assert.equal(parseWhoisLookup(body(Number.MAX_VALUE)).elapsedMs, Number.MAX_VALUE);
  assert.throws(
    () => parseWhoisLookup(body(Number.POSITIVE_INFINITY)),
    (error: unknown) => error instanceof LocalAgentError && error.code === "invalid_response",
  );
  assert.throws(
    () => parseWhoisLookup(body(Number.NaN)),
    (error: unknown) => error instanceof LocalAgentError && error.code === "invalid_response",
  );
});
