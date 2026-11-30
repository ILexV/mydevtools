import assert from "node:assert/strict";
import test from "node:test";
import { AGENT_SESSION_TIME_MAX_MS, agentPairExpiryNonFinite } from "../src/scripts/local-agent.ts";

const MAX_INSTANT = "+275760-09-13T00:00:00.000Z";
const ONE_MS_LATER = "+275760-09-13T00:00:00.001Z";
const MIN_INSTANT = "-271821-04-20T00:00:00.000Z";
const ONE_MS_EARLIER = "-271821-04-19T23:59:59.999Z";

test("a pairing response keeps both extreme finite instants and drops one millisecond outside", () => {
  assert.equal(Date.parse(MAX_INSTANT), AGENT_SESSION_TIME_MAX_MS);
  assert.equal(Date.parse(MIN_INSTANT), -AGENT_SESSION_TIME_MAX_MS);
  assert.equal(agentPairExpiryNonFinite(Date.parse(MAX_INSTANT)), false);
  assert.equal(agentPairExpiryNonFinite(Date.parse(MIN_INSTANT)), false);
  assert.equal(agentPairExpiryNonFinite(Date.parse("2099-01-01T00:00:00Z")), false);
  assert.equal(agentPairExpiryNonFinite(0), false);
  assert.equal(agentPairExpiryNonFinite(-1), false);
  assert.equal(agentPairExpiryNonFinite(Date.parse(ONE_MS_LATER)), true);
  assert.equal(agentPairExpiryNonFinite(Date.parse(ONE_MS_EARLIER)), true);
  assert.equal(agentPairExpiryNonFinite(Date.parse("not-a-date")), true);
  assert.equal(agentPairExpiryNonFinite(Number.POSITIVE_INFINITY), true);
  assert.equal(agentPairExpiryNonFinite(Number.NaN), true);
});
