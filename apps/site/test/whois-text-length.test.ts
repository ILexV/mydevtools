import assert from "node:assert/strict";
import test from "node:test";
import { LocalAgentError, WHOIS_TEXT_MAX_CHARS, parseWhoisLookup, whoisTextTooLong } from "../src/scripts/local-agent.ts";

function body(text: string) {
  return {
    query: "example.com",
    server: "whois.example",
    address: "1.2.3.4",
    port: 43,
    status: "ok",
    elapsedMs: 1,
    truncated: false,
    text,
  };
}

test("a WHOIS answer of exactly 64 KiB is accepted and one extra character is refused", () => {
  assert.equal(WHOIS_TEXT_MAX_CHARS, 64 * 1024);
  assert.equal(whoisTextTooLong(WHOIS_TEXT_MAX_CHARS), false);
  assert.equal(whoisTextTooLong(WHOIS_TEXT_MAX_CHARS + 1), true);
  assert.equal(whoisTextTooLong(WHOIS_TEXT_MAX_CHARS - 0.5), false);
  assert.equal(whoisTextTooLong(WHOIS_TEXT_MAX_CHARS + 0.5), true);
  assert.equal(whoisTextTooLong(0), false);
  assert.equal(whoisTextTooLong(-1), false);

  const atCap = `${"a".repeat(WHOIS_TEXT_MAX_CHARS - 1)}☃`;
  assert.equal(atCap.length, WHOIS_TEXT_MAX_CHARS);
  const kept = parseWhoisLookup(body(atCap));
  assert.equal(kept.text.length, WHOIS_TEXT_MAX_CHARS);
  assert.equal(kept.text.endsWith("☃"), true);

  const ascii = "a".repeat(WHOIS_TEXT_MAX_CHARS);
  assert.equal(parseWhoisLookup(body(ascii)).text.length, WHOIS_TEXT_MAX_CHARS);
  assert.equal(parseWhoisLookup(body("")).text.length, 0);

  const emoji = `${"a".repeat(WHOIS_TEXT_MAX_CHARS - 1)}😀`;
  assert.equal(emoji.length, WHOIS_TEXT_MAX_CHARS + 1);
  assert.throws(
    () => parseWhoisLookup(body(emoji)),
    (error: unknown) => error instanceof LocalAgentError && error.code === "invalid_response",
  );
  assert.throws(
    () => parseWhoisLookup(body(`${ascii}a`)),
    (error: unknown) => error instanceof LocalAgentError && error.code === "invalid_response",
  );
});
