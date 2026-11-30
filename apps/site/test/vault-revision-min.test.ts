import assert from "node:assert/strict";
import test from "node:test";
import { LocalAgentError, VAULT_REVISION_MIN, parseVaultDocumentInfo, vaultRevisionTooSmall } from "../src/scripts/local-agent.ts";

function body(revision: number) {
  return { name: "notes", revision, updatedAt: "2020-01-01T00:00:00Z" };
}

test("a vault document revision of exactly 1 is accepted and zero is refused", () => {
  assert.equal(VAULT_REVISION_MIN, 1);
  assert.equal(vaultRevisionTooSmall(VAULT_REVISION_MIN), false);
  assert.equal(vaultRevisionTooSmall(0), true);
  assert.equal(vaultRevisionTooSmall(-1), true);
  assert.equal(vaultRevisionTooSmall(0.5), true);
  assert.equal(vaultRevisionTooSmall(1.5), false);
  assert.equal(vaultRevisionTooSmall(Number.MAX_SAFE_INTEGER), false);

  assert.equal(parseVaultDocumentInfo(body(VAULT_REVISION_MIN)).revision, VAULT_REVISION_MIN);
  assert.equal(parseVaultDocumentInfo(body(2)).revision, 2);
  assert.throws(
    () => parseVaultDocumentInfo(body(0)),
    (error: unknown) => error instanceof LocalAgentError && error.code === "invalid_response",
  );
  assert.throws(
    () => parseVaultDocumentInfo(body(-1)),
    (error: unknown) => error instanceof LocalAgentError && error.code === "invalid_response",
  );
});
