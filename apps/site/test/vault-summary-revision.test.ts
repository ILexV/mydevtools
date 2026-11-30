import assert from "node:assert/strict";
import test from "node:test";
import { LocalAgentError, parseVaultDocumentInfo } from "../src/scripts/local-agent.ts";

function body(revision: number) {
  return { name: "notes", revision, updatedAt: "2020-01-01T00:00:00Z" };
}

test("a vault document revision of exactly 2^53-1 stays and one more is refused", () => {
  const high = Number.MAX_SAFE_INTEGER;
  assert.equal(parseVaultDocumentInfo(body(high)).revision, high);
  assert.throws(
    () => parseVaultDocumentInfo(body(high + 1)),
    (error: unknown) => error instanceof LocalAgentError && error.code === "invalid_response",
  );
  assert.throws(
    () => parseVaultDocumentInfo(body(1.5)),
    (error: unknown) => error instanceof LocalAgentError && error.code === "invalid_response",
  );
});
