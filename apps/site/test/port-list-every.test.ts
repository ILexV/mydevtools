import assert from "node:assert/strict";
import test from "node:test";
import { PORT_LIST_EVERY_MAX, portScanListsEveryPort, presetPorts } from "../src/tools/port-scanner.ts";

test("a port scan of exactly 1024 ports still lists every result and one more shows open ports only", () => {
  assert.equal(PORT_LIST_EVERY_MAX, 1024);
  assert.equal(portScanListsEveryPort(PORT_LIST_EVERY_MAX), true);
  assert.equal(portScanListsEveryPort(PORT_LIST_EVERY_MAX + 1), false);
  assert.equal(portScanListsEveryPort(PORT_LIST_EVERY_MAX - 0.5), true);
  assert.equal(portScanListsEveryPort(PORT_LIST_EVERY_MAX + 0.5), false);
  assert.equal(portScanListsEveryPort(0), true);
  assert.equal(portScanListsEveryPort(-1), true);

  const exact = presetPorts("custom", "1-1024");
  assert.equal(exact?.ranges.length, 1);
  assert.equal(exact?.count, PORT_LIST_EVERY_MAX);
  assert.equal(portScanListsEveryPort(exact?.count ?? -1), true);

  const over = presetPorts("custom", "1-1025");
  assert.equal(over?.ranges.length, 1);
  assert.equal(over?.count, PORT_LIST_EVERY_MAX + 1);
  assert.equal(portScanListsEveryPort(over?.count ?? 0), false);

  const wellKnown = presetPorts("well-known", "");
  assert.equal(wellKnown?.count, PORT_LIST_EVERY_MAX);
  assert.equal(portScanListsEveryPort(wellKnown?.count ?? 0), true);

  const all = presetPorts("all", "");
  assert.equal(portScanListsEveryPort(all?.count ?? 0), false);
});
