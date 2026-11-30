import assert from "node:assert/strict";
import test from "node:test";
import { AGENT_SESSION_TOKEN_LENGTH, agentPairTokenRejected } from "../src/scripts/local-agent.ts";

test("a pairing response token of exactly 43 allowed characters stays and one off that length is refused", () => {
  const length = AGENT_SESSION_TOKEN_LENGTH;
  const snowman = "a".repeat(length - 1) + "☃";
  assert.equal(snowman.length, length);
  assert.equal(agentPairTokenRejected("a".repeat(length)), false);
  assert.equal(agentPairTokenRejected("a".repeat(length - 2) + "_-"), false);
  assert.equal(agentPairTokenRejected("a".repeat(length - 1)), true);
  assert.equal(agentPairTokenRejected("a".repeat(length + 1)), true);
  assert.equal(agentPairTokenRejected(snowman), true);
  assert.equal(agentPairTokenRejected(""), true);
});
