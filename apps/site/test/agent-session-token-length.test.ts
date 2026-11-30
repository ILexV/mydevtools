import assert from "node:assert/strict";
import test from "node:test";
import { AGENT_SESSION_TOKEN_LENGTH, agentSessionTokenWrongLength, parseStoredAgentSession } from "../src/scripts/local-agent.ts";

function record(token: string) {
  return { v: 1, token, expiresAt: "2099-01-01T00:00:00Z" };
}

test("a saved agent session token of exactly 43 characters stays and one off that length is dropped", () => {
  assert.equal(AGENT_SESSION_TOKEN_LENGTH, 43);
  assert.equal(agentSessionTokenWrongLength(AGENT_SESSION_TOKEN_LENGTH), false);
  assert.equal(agentSessionTokenWrongLength(AGENT_SESSION_TOKEN_LENGTH - 1), true);
  assert.equal(agentSessionTokenWrongLength(AGENT_SESSION_TOKEN_LENGTH + 1), true);
  assert.equal(agentSessionTokenWrongLength(AGENT_SESSION_TOKEN_LENGTH + 0.5), true);
  assert.equal(agentSessionTokenWrongLength(0), true);
  assert.equal(agentSessionTokenWrongLength(-1), true);

  const kept = parseStoredAgentSession(record("a".repeat(AGENT_SESSION_TOKEN_LENGTH)));
  assert.equal(kept?.token.length, AGENT_SESSION_TOKEN_LENGTH);
  assert.equal(parseStoredAgentSession(record("a".repeat(AGENT_SESSION_TOKEN_LENGTH - 1))), null);
  assert.equal(parseStoredAgentSession(record("a".repeat(AGENT_SESSION_TOKEN_LENGTH + 1))), null);
});
