import { test } from "node:test";
import assert from "node:assert/strict";
import {
  generateUuid,
  generateBatch,
  generateIds,
  generateUlid,
  generateNanoid,
  encodeUlid,
  ulidTimestamp,
  clampNanoLength,
  NANO_ALPHABET,
  NANO_LENGTH_DEFAULT,
  NANO_LENGTH_MIN,
  NANO_LENGTH_MAX,
  ULID_ALPHABET,
  randomUuidBytes,
  UUID_RE,
  v7Timestamp,
  MAX_BATCH,
} from "../src/tools/uuid.ts";

const strip = (u: string) => u.replace(/^urn:uuid:|[{}-]/gi, "").toLowerCase();

test("a uuid batch of exactly 100 is kept and one more is clamped", () => {
  assert.equal(MAX_BATCH, 100);
  assert.equal(generateBatch("v4", "plain", "lower", MAX_BATCH).length, MAX_BATCH);
  assert.equal(generateBatch("v4", "plain", "lower", MAX_BATCH + 1).length, MAX_BATCH);
  assert.equal(generateBatch("v4", "plain", "lower", 0).length, 1);
  assert.equal(generateBatch("v4", "plain", "lower", Number.NaN).length, 1);
});

test("v4: canonical format, version nibble 4, variant 10xx", () => {
  for (let i = 0; i < 500; i++) {
    const u = generateUuid("v4", "hyphenated", "lower");
    assert.match(u, UUID_RE);
    assert.equal(u[14], "4");
    assert.ok("89ab".includes(u[19]), u);
  }
});

test("v7: version nibble 7, variant, embedded timestamp ≈ now", () => {
  const before = Date.now();
  const u = generateUuid("v7", "hyphenated", "lower");
  const after = Date.now();
  assert.match(u, UUID_RE);
  assert.equal(u[14], "7");
  assert.ok("89ab".includes(u[19]));
  const ts = v7Timestamp(u)!;
  assert.ok(ts >= before && ts <= after + 1, `${ts} in [${before}, ${after}]`);
});

test("v7: 48-bit timestamp layout for a fixed clock (big-endian)", () => {
  // Far-future clock (year ~2500) so it is ahead of the module's last timestamp.
  const now = 0x0fedcba98765;
  const b = randomUuidBytes("v7", now);
  const ts = Number(BigInt("0x" + Array.from(b.slice(0, 6), (x) => x.toString(16).padStart(2, "0")).join("")));
  assert.equal(ts, now);
  assert.deepEqual(Array.from(b.slice(0, 6)), [0x0f, 0xed, 0xcb, 0xa9, 0x87, 0x65]);
  assert.equal(b[6] >> 4, 7);
  assert.equal(b[8] >> 6, 0b10);
});

test("v7: strictly increasing within one millisecond and across a batch", () => {
  const batch = generateBatch("v7", "hyphenated", "lower", MAX_BATCH);
  for (let i = 1; i < batch.length; i++) assert.ok(batch[i - 1] < batch[i], `${batch[i - 1]} < ${batch[i]}`);
  // Same fixed clock value many times → counter increments, then timestamp bumps.
  const t = Date.now() + 10_000_000;
  let prev = "";
  for (let i = 0; i < 5000; i++) {
    const hex = Array.from(randomUuidBytes("v7", t), (x) => x.toString(16).padStart(2, "0")).join("");
    assert.ok(hex > prev, `monotonic at ${i}`);
    prev = hex;
  }
  // Clock going backwards still yields increasing ids.
  const back = Array.from(randomUuidBytes("v7", t - 5000), (x) => x.toString(16).padStart(2, "0")).join("");
  assert.ok(back > prev);
});

test("formats and case", () => {
  assert.match(generateUuid("v4", "plain", "lower"), /^[0-9a-f]{32}$/);
  assert.match(generateUuid("v4", "braces", "lower"), /^\{[0-9a-f-]{36}\}$/);
  assert.match(generateUuid("v4", "urn", "lower"), /^urn:uuid:[0-9a-f-]{36}$/);
  assert.match(generateUuid("v4", "hyphenated", "upper"), /^[0-9A-F]{8}-[0-9A-F]{4}-4[0-9A-F]{3}-[89AB][0-9A-F]{3}-[0-9A-F]{12}$/);
  // UPPERCASE affects the hex only; the URN prefix stays canonical lower-case.
  assert.match(generateUuid("v7", "urn", "upper"), /^urn:uuid:[0-9A-F-]{36}$/);
  assert.match(generateUuid("v4", "braces", "upper"), /^\{[0-9A-F-]{36}\}$/);
  for (const f of ["plain", "braces", "urn"] as const) assert.equal(strip(generateUuid("v4", f, "lower")).length, 32);
});

test("batch: count clamped to 1..100, non-finite → 1", () => {
  assert.equal(generateBatch("v4", "hyphenated", "lower", 0).length, 1);
  assert.equal(generateBatch("v4", "hyphenated", "lower", -5).length, 1);
  assert.equal(generateBatch("v4", "hyphenated", "lower", 7.9).length, 7);
  assert.equal(generateBatch("v4", "hyphenated", "lower", 1e9).length, 100);
  assert.equal(generateBatch("v4", "hyphenated", "lower", NaN).length, 1);
});

test("uniqueness: 20 000 v4 + 20 000 v7 ids have no duplicates", () => {
  const seen = new Set<string>();
  for (let i = 0; i < 200; i++) {
    for (const u of generateBatch("v4", "plain", "lower", 100)) seen.add(u);
    for (const u of generateBatch("v7", "plain", "lower", 100)) seen.add(u);
  }
  assert.equal(seen.size, 40_000);
});

test("v4 randomness sanity: every hex digit appears in random positions", () => {
  const counts = new Map<string, number>();
  for (let i = 0; i < 2000; i++) for (const ch of strip(generateUuid("v4", "plain", "lower")).slice(0, 12)) counts.set(ch, (counts.get(ch) ?? 0) + 1);
  assert.equal(counts.size, 16);
  for (const n of counts.values()) assert.ok(n > 1000 && n < 2000, String(n)); // expected 1500
});

test("ULID: 26 Crockford characters, timestamp, and monotonic within one millisecond", () => {
  assert.equal(encodeUlid(384n, (1n << 80n) - 1n), `00000000C0${"Z".repeat(16)}`);
  const now = Date.now() + 60_000_000;
  const first = generateUlid("upper", now);
  const second = generateUlid("upper", now);
  assert.match(first, /^[0-9A-HJKMNP-TV-Z]{26}$/);
  assert.equal(first.length, 26);
  assert.equal(ulidTimestamp(first), now);
  assert.ok(first < second, `${first} < ${second}`);
  const lower = generateUlid("lower", now + 10_000);
  assert.equal(lower, lower.toLowerCase());
  assert.equal(ulidTimestamp(lower), now + 10_000);
  assert.equal(ulidTimestamp("not-a-ulid"), null);
  assert.ok(!ULID_ALPHABET.includes("I") && !ULID_ALPHABET.includes("L") && !ULID_ALPHABET.includes("O") && !ULID_ALPHABET.includes("U"));
});

test("NanoID: default 21, alphabet of 64, length clamped to 1..64", () => {
  assert.equal(NANO_ALPHABET.length, 64);
  assert.equal(NANO_LENGTH_DEFAULT, 21);
  assert.equal(clampNanoLength(Number.NaN), 21);
  assert.equal(clampNanoLength(0), NANO_LENGTH_MIN);
  assert.equal(clampNanoLength(100), NANO_LENGTH_MAX);
  const id = generateNanoid();
  assert.equal(id.length, 21);
  assert.match(id, /^[A-Za-z0-9_-]{21}$/);
  assert.equal(generateNanoid(8).length, 8);
  assert.equal(generateNanoid(1).length, 1);
  assert.equal(generateNanoid(10_000).length, 64);
});

test("generateIds keeps UUID batches and switches kind", () => {
  const uuids = generateIds({ kind: "uuid", version: "v4", format: "hyphenated", casing: "lower", count: 3 });
  assert.equal(uuids.length, 3);
  for (const id of uuids) assert.match(id, UUID_RE);
  const ulids = generateIds({ kind: "ulid", casing: "upper", count: 2 });
  assert.match(ulids[0] ?? "", /^[0-9A-HJKMNP-TV-Z]{26}$/);
  const nanos = generateIds({ kind: "nanoid", count: 2, nanoLength: 12 });
  assert.equal(nanos[0]?.length, 12);
  assert.equal(generateIds({ kind: "uuid", count: 0 }).length, 1);
});

test("v7Timestamp rejects non-v7 / malformed", () => {
  assert.equal(v7Timestamp(generateUuid("v4", "hyphenated", "lower")), null);
  assert.equal(v7Timestamp("not-a-uuid"), null);
  assert.equal(v7Timestamp("0189f7e2-3c4a-7000-8000-000000000000"), 0x0189f7e23c4a);
  assert.equal(v7Timestamp("{0189F7E2-3C4A-7000-8000-000000000000}"), 0x0189f7e23c4a);
});
