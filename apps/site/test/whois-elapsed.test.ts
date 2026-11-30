import assert from "node:assert/strict";
import test from "node:test";
import { LocalAgentError, WHOIS_ELAPSED_MIN_MS, parseWhoisLookup, whoisElapsedNegative } from "../src/scripts/local-agent.ts";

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

test("a WHOIS elapsed time of exactly 0 is accepted and a negative time is refused", () => {
  assert.equal(WHOIS_ELAPSED_MIN_MS, 0);
  assert.equal(whoisElapsedNegative(0), false);
  assert.equal(whoisElapsedNegative(-1), true);
  assert.equal(whoisElapsedNegative(-0.5), true);
  assert.equal(whoisElapsedNegative(0.5), false);
  assert.equal(whoisElapsedNegative(Number.POSITIVE_INFINITY), false);

  assert.equal(parseWhoisLookup(body(0)).elapsedMs, 0);
  assert.equal(parseWhoisLookup(body(0.5)).elapsedMs, 0.5);
  assert.throws(
    () => parseWhoisLookup(body(-1)),
    (error: unknown) => error instanceof LocalAgentError && error.code === "invalid_response",
  );
  assert.throws(
    () => parseWhoisLookup(body(-0.001)),
    (error: unknown) => error instanceof LocalAgentError && error.code === "invalid_response",
  );
});
