import assert from "node:assert/strict";
import test from "node:test";
import {
  AGENT_SESSION_TIME_MAX_MS,
  AGENT_SESSION_TOKEN_LENGTH,
  agentSessionExpiryNonFinite,
  parseStoredAgentSession,
} from "../src/scripts/local-agent.ts";

const MAX_INSTANT = "+275760-09-13T00:00:00.000Z";
const ONE_MS_LATER = "+275760-09-13T00:00:00.001Z";
const MIN_INSTANT = "-271821-04-20T00:00:00.000Z";
const ONE_MS_EARLIER = "-271821-04-19T23:59:59.999Z";

function record(expiresAt: string) {
  return { v: 1, token: "a".repeat(AGENT_SESSION_TOKEN_LENGTH), expiresAt };
}

test("a saved agent session keeps both extreme finite instants and drops one millisecond outside", () => {
  assert.equal(AGENT_SESSION_TIME_MAX_MS, 8.64e15);
  assert.equal(Date.parse(MAX_INSTANT), AGENT_SESSION_TIME_MAX_MS);
  assert.equal(Date.parse(MIN_INSTANT), -AGENT_SESSION_TIME_MAX_MS);
  assert.equal(agentSessionExpiryNonFinite(MAX_INSTANT), false);
  assert.equal(agentSessionExpiryNonFinite(MIN_INSTANT), false);
  assert.equal(agentSessionExpiryNonFinite("2099-01-01T00:00:00Z"), false);
  assert.equal(agentSessionExpiryNonFinite(ONE_MS_LATER), true);
  assert.equal(agentSessionExpiryNonFinite(ONE_MS_EARLIER), true);
  assert.equal(agentSessionExpiryNonFinite("not-a-date"), true);
  assert.equal(agentSessionExpiryNonFinite(""), true);

  assert.equal(parseStoredAgentSession(record(MAX_INSTANT))?.expiresAt, MAX_INSTANT);
  assert.equal(parseStoredAgentSession(record(MIN_INSTANT))?.expiresAt, MIN_INSTANT);
  assert.equal(parseStoredAgentSession(record("2099-01-01T00:00:00Z"))?.expiresAt, "2099-01-01T00:00:00Z");
  assert.equal(parseStoredAgentSession(record(ONE_MS_LATER)), null);
  assert.equal(parseStoredAgentSession(record(ONE_MS_EARLIER)), null);
  assert.equal(parseStoredAgentSession(record("not-a-date")), null);
});
