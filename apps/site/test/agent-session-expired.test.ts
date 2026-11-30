import assert from "node:assert/strict";
import test from "node:test";
import { agentSessionExpired } from "../src/scripts/local-agent.ts";

test("an agent session at exactly now is expired and a clock one millisecond earlier still fits", () => {
  const now = 1_700_000_000_000;
  assert.equal(agentSessionExpired(now, now), true);
  assert.equal(agentSessionExpired(now, now - 1), false);
  assert.equal(agentSessionExpired(now - 1, now), true);
  assert.equal(agentSessionExpired(now + 1, now), false);
  assert.equal(agentSessionExpired(0, 0), true);
  assert.equal(agentSessionExpired(-1, 0), true);
  assert.equal(agentSessionExpired(Number.NaN, now), false);
  assert.equal(agentSessionExpired(Number.POSITIVE_INFINITY, now), false);
  assert.equal(agentSessionExpired(Number.NEGATIVE_INFINITY, now), true);
});
