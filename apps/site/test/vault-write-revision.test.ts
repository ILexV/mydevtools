import assert from "node:assert/strict";
import test from "node:test";
import { LocalAgentError, parseVaultWriteRevision, vaultRevisionOutsideSafeInteger } from "../src/scripts/local-agent.ts";

test("a vault write revision at the safe-integer ends stays and one step outside is refused", () => {
  const high = Number.MAX_SAFE_INTEGER;
  const low = Number.MIN_SAFE_INTEGER;
  assert.equal(vaultRevisionOutsideSafeInteger(high), false);
  assert.equal(vaultRevisionOutsideSafeInteger(high + 1), true);
  assert.equal(vaultRevisionOutsideSafeInteger(low), false);
  assert.equal(vaultRevisionOutsideSafeInteger(low - 1), true);
  assert.equal(vaultRevisionOutsideSafeInteger(0), false);
  assert.equal(vaultRevisionOutsideSafeInteger(1.5), true);
  assert.equal(vaultRevisionOutsideSafeInteger(-1.5), true);

  assert.equal(parseVaultWriteRevision({ revision: high }), high);
  assert.equal(parseVaultWriteRevision({ revision: low }), low);
  assert.equal(parseVaultWriteRevision({ revision: 0 }), 0);
  assert.throws(
    () => parseVaultWriteRevision({ revision: high + 1 }),
    (error: unknown) => error instanceof LocalAgentError && error.code === "invalid_response",
  );
  assert.throws(
    () => parseVaultWriteRevision({ revision: low - 1 }),
    (error: unknown) => error instanceof LocalAgentError && error.code === "invalid_response",
  );
  assert.throws(
    () => parseVaultWriteRevision({ revision: 1.5 }),
    (error: unknown) => error instanceof LocalAgentError && error.code === "invalid_response",
  );
});
