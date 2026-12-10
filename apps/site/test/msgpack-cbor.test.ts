/**
 * MessagePack and CBOR round trips, including integers past the safe range
 * and the RFC 8949 appendix A encodings.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { bytesFromHex, bytesToHex } from "../src/tools/codec-bytes.ts";
import { decodeCbor, encodeCbor } from "../src/tools/cbor.ts";
import { parseJsonExact, stringifyJsonExact } from "../src/tools/json-exact.ts";
import { LocalToolError } from "../src/tools/local-tool-error.ts";
import { decodeMsgpack, encodeMsgpack } from "../src/tools/msgpack.ts";

const wide = 9007199254740993n;

test("exact JSON keeps an integer JSON.parse would round", () => {
  const parsed = parseJsonExact(`{"id": ${wide}}`);
  assert.deepEqual(parsed, { id: wide });
  const again = parseJsonExact(stringifyJsonExact({ id: wide })) as { id: bigint };
  assert.equal(again.id, wide);
  assert.throws(() => parseJsonExact("[1,]"), (error: unknown) => error instanceof LocalToolError && error.code === "invalid");
});

test("MessagePack encodes a short string and round-trips special values", () => {
  assert.equal(bytesToHex(encodeMsgpack("hi")), "a26869");
  const value = {
    n: wide,
    bin: { $bin: "aGk=" },
    ext: { $ext: 2, $bin: "aGk=" },
    nan: { $float: "NaN" },
    items: [1, true, null],
  };
  const decoded = decodeMsgpack(encodeMsgpack(value)) as typeof value;
  assert.equal(decoded.n, wide);
  assert.deepEqual(decoded.bin, value.bin);
  assert.deepEqual(decoded.ext, value.ext);
  assert.deepEqual(decoded.nan, { $float: "NaN" });
  assert.deepEqual(decoded.items, [1, true, null]);
  const keyed = decodeMsgpack(Uint8Array.from([0x81, 0x01, 0xa1, 0x61]));
  assert.deepEqual(keyed, { "1": "a" });
  assert.throws(() => encodeMsgpack(2n ** 80n), (error: unknown) => error instanceof LocalToolError && error.code === "range");
  assert.throws(() => decodeMsgpack(Uint8Array.from([0xa2, 0x68, 0x69, 0x00])), (error: unknown) => error instanceof LocalToolError);
});

test("CBOR matches RFC 8949 appendix A and keeps tags, bytes and big integers", () => {
  const cases: Array<[unknown, string]> = [
    [0, "00"],
    [1, "01"],
    [10, "0a"],
    [23, "17"],
    [24, "1818"],
    [100, "1864"],
    [1000, "1903e8"],
    [1000000, "1a000f4240"],
    [-1, "20"],
    ["", "60"],
    ["a", "6161"],
    [[], "80"],
    [[1, 2, 3], "83010203"],
    [{}, "a0"],
    [{ a: 1 }, "a1616101"],
  ];
  for (const [value, hex] of cases) {
    assert.equal(bytesToHex(encodeCbor(value as never)), hex, hex);
    assert.deepEqual(decodeCbor(bytesFromHex(hex)), value);
  }
  assert.equal(decodeCbor(encodeCbor(wide)), wide);
  assert.equal(decodeCbor(encodeCbor(2n ** 80n)), 2n ** 80n);
  assert.equal(decodeCbor(encodeCbor(-(2n ** 80n))), -(2n ** 80n));
  assert.deepEqual(decodeCbor(bytesFromHex("9f0102ff")), [1, 2]);
  assert.equal(decodeCbor(bytesFromHex("f93c00")), 1);
  assert.deepEqual(decodeCbor(encodeCbor({ $float: "Infinity" })), { $float: "Infinity" });
  assert.deepEqual(decodeCbor(encodeCbor({ $bin: "aGk=" })), { $bin: "aGk=" });
  const tagged = decodeCbor(encodeCbor({ $tag: 23, $value: "a" })) as { $tag: number; $value: string };
  assert.equal(tagged.$tag, 23);
  assert.equal(tagged.$value, "a");
  assert.deepEqual(decodeCbor(encodeCbor({ $simple: 255 })), { $simple: 255 });
});
