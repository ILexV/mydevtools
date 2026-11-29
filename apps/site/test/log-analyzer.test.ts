import { test } from "node:test";
import assert from "node:assert/strict";
import { fallbackExportTooLarge } from "../src/scripts/stream-save.ts";
import {
  LOG_ANALYZER_LIMITS,
  LogAnalysisAccumulator,
  LogAnalyzerError,
  LogLineDecoder,
  detectLogPreset,
  encodeOriginalLogLine,
  logRangeOutOfRange,
  logRecordLimitReached,
  logRecordMatches,
  parseLogRecord,
  prepareLogFilter,
  previewLogValue,
  validateLogFilter,
  type LogFilter,
  type ParsedLogRecord,
} from "../src/tools/log-analyzer.ts";

test("a log export whose bytes sum to exactly 512 MiB is kept and one extra byte is refused", () => {
  const cap = LOG_ANALYZER_LIMITS.maxExportFallbackBytes;
  assert.equal(cap, 512 * 1024 * 1024);
  assert.equal(fallbackExportTooLarge(0, cap, cap), false);
  assert.equal(fallbackExportTooLarge(cap - 1, 1, cap), false);
  assert.equal(fallbackExportTooLarge(cap, 1, cap), true);
});

const encoder = new TextEncoder();

function decodedInChunks(source: string, chunkSizes: readonly number[]) {
  const bytes = encoder.encode(source);
  const lines = [];
  const parser = new LogLineDecoder();
  let offset = 0;
  for (const size of chunkSizes) {
    if (offset >= bytes.length) break;
    const end = Math.min(bytes.length, offset + size);
    lines.push(...parser.push(bytes.subarray(offset, end)));
    offset = end;
  }
  if (offset < bytes.length) lines.push(...parser.push(bytes.subarray(offset)));
  lines.push(...parser.finish(bytes.length));
  return lines;
}

const CLEF_LINES = [
  '{"@t":"2026-10-17T10:00:00Z","@l":"Information","@mt":"Request {RequestId} started","@m":"Request req-1 started","SourceContext":"Checkout.Api","RequestId":"req-1"}',
  '{"@t":"2026-10-17T10:01:00Z","@l":"Error","@mt":"Payment failed for {OrderId}","@m":"Payment failed for 17","@x":"System.TimeoutException: gateway timed out","SourceContext":"Checkout.Api","RequestId":"req-1","OrderId":17}',
  '{"@t":"2026-10-17T10:02:00Z","@l":"Warning","@m":"Slow request","SourceContext":"Checkout.Api","RequestId":"req-2"}',
  '{"@t":"2026-10-17T10:03:00Z","@l":"Error","@mt":"Payment failed for {OrderId}","@m":"Payment failed for 18","@x":"System.TimeoutException: gateway timed out","SourceContext":"Checkout.Api","RequestId":"req-3","OrderId":18}',
  '{"@t":"2026-10-17T10:04:00Z","@l":"Fatal","@m":"Worker stopped","@x":"System.InvalidOperationException: unavailable","SourceContext":"Jobs.Worker","RequestId":"req-4"}',
  "not valid json",
  '{"@t":"2026-10-17T10:05:00Z","@l":"Information","@m":"<script>window.__logInjected=true</script> Привет 世界","SourceContext":"Checkout.Api","RequestId":"req-5"}',
];

test("line decoder is deterministic across UTF-8 and line-ending chunk boundaries", () => {
  const source = `\ufeff${CLEF_LINES[0]}\r\n${CLEF_LINES[1]}\nПривет 世界\r`;
  const expected = decodedInChunks(source, [encoder.encode(source).length]);
  for (let split = 1; split < encoder.encode(source).length; split++) {
    const actual = decodedInChunks(source, [split]);
    assert.deepEqual(actual, expected, `split at byte ${split}`);
  }
  assert.deepEqual(expected.map((line) => line.terminator), ["\r\n", "\n", "\r"]);
  assert.equal(expected[0].leadingBom, true);
  assert.equal(expected[1].leadingBom, false);
  const rebuilt = new Uint8Array(expected.reduce((total, line) => total + encodeOriginalLogLine(line).length, 0));
  let offset = 0;
  for (const line of expected) {
    const bytes = encodeOriginalLogLine(line);
    rebuilt.set(bytes, offset);
    offset += bytes.length;
  }
  assert.deepEqual(rebuilt, encoder.encode(source));
});

test("a log line that crosses a 1 MiB worker chunk matches one read", () => {
  const chunk = LOG_ANALYZER_LIMITS.chunkBytes;
  assert.equal(chunk, 1024 * 1024);
  const snowman = "☃";
  const line = `${"x".repeat(chunk - 1)}${snowman} error tail`;
  const source = `${line}\nnext`;
  const bytes = encoder.encode(source);
  const lineBytes = encoder.encode(line).byteLength;
  assert.equal(bytes[chunk - 1], 0xe2);
  assert.equal(bytes[chunk], 0x98);
  assert.equal(bytes[chunk + 1], 0x83);
  assert.ok(lineBytes > chunk && lineBytes <= LOG_ANALYZER_LIMITS.maxLineBytes);

  const split = decodedInChunks(source, [chunk]);
  const whole = decodedInChunks(source, [bytes.length]);
  assert.equal(split.length, 2);
  assert.equal(whole.length, 2);
  const same = (actual: string, expected: string, label: string) => {
    if (actual === expected) return;
    let at = 0;
    const limit = Math.min(actual.length, expected.length);
    while (at < limit && actual[at] === expected[at]) at++;
    assert.fail(`${label} differs at ${at} (${actual.length} vs ${expected.length})`);
  };
  same(split[0].text, whole[0].text, "line");
  same(split[1].text, whole[1].text, "next");
  assert.equal(split[0].nextOffset, lineBytes + 1);
  assert.equal(split[0].nextOffset, whole[0].nextOffset);
  assert.equal(split[1].text, "next");
  assert.equal(split[0].text.endsWith(`${snowman} error tail`), true);

  const record = parseLogRecord(split[0].text, split[0].physicalLine, "text");
  assert.equal(record.malformed, false);
  assert.equal(record.severity, "error");
  assert.equal(record.message.endsWith(`${snowman} error tail`), true);
});

test("a log file of exactly 100 million records is kept and one more record is refused", () => {
  assert.equal(LOG_ANALYZER_LIMITS.maxRecords, 100_000_000);
  assert.equal(logRecordLimitReached(LOG_ANALYZER_LIMITS.maxRecords - 1), false);
  assert.equal(logRecordLimitReached(LOG_ANALYZER_LIMITS.maxRecords), true);
  assert.equal(logRecordLimitReached(0), false);
});

test("a log table page of exactly 250 rows is accepted and one more row is refused", () => {
  assert.equal(LOG_ANALYZER_LIMITS.maxRangeRecords, 250);
  assert.equal(logRangeOutOfRange(0, LOG_ANALYZER_LIMITS.maxRangeRecords), false);
  assert.equal(logRangeOutOfRange(0, 0), false);
  assert.equal(logRangeOutOfRange(0, LOG_ANALYZER_LIMITS.maxRangeRecords + 1), true);
  assert.equal(logRangeOutOfRange(-1, 1), true);
  assert.equal(logRangeOutOfRange(1.5, 1), true);
});

test("line byte limit accepts the boundary and rejects one byte beyond it", () => {
  const atLimit = new Uint8Array(LOG_ANALYZER_LIMITS.maxLineBytes + 1);
  atLimit.fill(0x61, 0, LOG_ANALYZER_LIMITS.maxLineBytes);
  atLimit[atLimit.length - 1] = 0x0a;
  assert.equal(new LogLineDecoder().push(atLimit)[0].text.length, LOG_ANALYZER_LIMITS.maxLineBytes);
  const beyond = new Uint8Array(LOG_ANALYZER_LIMITS.maxLineBytes + 1).fill(0x61);
  assert.throws(
    () => new LogLineDecoder().push(beyond),
    (error) => error instanceof LogAnalyzerError && error.code === "line-too-large",
  );
});

test("CLEF parsing keeps rendered messages, groups by template and counts malformed lines", () => {
  assert.equal(detectLogPreset(CLEF_LINES[0]), "serilog");
  const records = CLEF_LINES.map((line, index) => parseLogRecord(line, index + 1, "serilog"));
  assert.equal(records[1].message, "Payment failed for 17");
  assert.equal(records[1].messageTemplate, "Payment failed for {OrderId}");
  assert.equal(records[1].errorType, "System.TimeoutException");
  assert.equal(records[1].correlationId, "req-1");
  assert.equal(records[4].errorType, "System.InvalidOperationException");
  assert.equal(records[5].malformed, true);
  assert.equal(records[6].message, "<script>window.__logInjected=true</script> Привет 世界");
  const compact = parseLogRecord('{"@t":"2026-10-17T10:00:00Z","@mt":"Started","@tr":"trace-42"}', 1, "serilog");
  assert.equal(compact.severity, "info");
  assert.equal(compact.correlationId, "trace-42");
  assert.equal(parseLogRecord('{"message":"No level"}', 1, "jsonl").severity, "unknown");

  const analysis = new LogAnalysisAccumulator();
  records.forEach((record) => analysis.add(record));
  const result = analysis.finish();
  assert.equal(result.recordCount, 7);
  assert.equal(result.malformedCount, 1);
  assert.equal(result.severityCounts.error + result.severityCounts.fatal, 3);
  assert.deepEqual(result.errorTypes, [
    { value: "System.TimeoutException", count: 2 },
    { value: "System.InvalidOperationException", count: 1 },
  ]);
  assert.deepEqual(result.topMessages.find((item) => item.value === "Payment failed for {OrderId}"), {
    value: "Payment failed for {OrderId}",
    count: 2,
  });
});

test("Serilog properties provide source and correlation fields without overriding root values", () => {
  const nested = parseLogRecord(JSON.stringify({
    Timestamp: "2026-10-17T10:00:00Z",
    Level: "Error",
    MessageTemplate: "Nested {Id}",
    RenderedMessage: "Nested 7",
    Properties: { SourceContext: "Nested.Source", CorrelationId: "corr-7" },
  }), 1, "serilog");
  assert.equal(nested.source, "Nested.Source");
  assert.equal(nested.correlationId, "corr-7");
  assert.equal(nested.message, "Nested 7");
  assert.equal(nested.messageTemplate, "Nested {Id}");

  const root = parseLogRecord(JSON.stringify({
    "@t": "2026-10-17T10:00:00Z",
    "@m": "Root",
    SourceContext: "Root.Source",
    RequestId: "root-id",
    Properties: { SourceContext: "Nested.Source", RequestId: "nested-id" },
  }), 1, "serilog");
  assert.equal(root.source, "Root.Source");
  assert.equal(root.correlationId, "root-id");
});

test("time, severity, source, correlation and raw-text filters combine exactly", () => {
  const record = parseLogRecord(CLEF_LINES[1], 2, "serilog");
  const matching: LogFilter = {
    from: Date.parse("2026-10-17T10:00:00Z"),
    to: Date.parse("2026-10-17T10:01:00Z"),
    severities: ["error"],
    source: "checkout",
    correlationId: "REQ-1",
    search: "ORDERID",
  };
  const matches = (filter: LogFilter) => logRecordMatches(record, prepareLogFilter(filter));
  assert.equal(matches(matching), true);
  assert.equal(matches({ ...matching, to: Date.parse("2026-10-17T10:00:59.999Z") }), false);
  assert.equal(matches({ ...matching, severities: ["fatal"] }), false);
  assert.equal(matches({ ...matching, severities: [] }), false);
  assert.equal(matches({ ...matching, source: "jobs" }), false);
  assert.equal(matches({ ...matching, correlationId: "req-3" }), false);
  assert.equal(matches({ ...matching, search: "not present" }), false);
});

test("preset parsers cover Nginx access/error, .NET plaintext, JSONL and generic text", () => {
  const accessRaw = '127.0.0.1 - user [17/Oct/2026:10:00:00 +0000] "GET /checkout HTTP/1.1" 503 12 "-" "agent" request_id=req-9';
  const access = parseLogRecord(accessRaw, 1, "nginx-access");
  assert.equal(detectLogPreset(accessRaw), "nginx-access");
  assert.equal(access.severity, "error");
  assert.equal(access.errorType, "HTTP 5xx");
  assert.equal(access.correlationId, "req-9");

  const nginxErrorRaw = "2026/10/17 10:02:03 [error] 12#12: *77 upstream timed out, server: api.local, request: \"GET /\", request_id: req-10";
  const nginxError = parseLogRecord(nginxErrorRaw, 2, "nginx-error");
  assert.equal(detectLogPreset(nginxErrorRaw), "nginx-error");
  assert.equal(nginxError.severity, "error");
  assert.equal(nginxError.source, "api.local");
  assert.equal(nginxError.correlationId, "req-10");

  const dotnet = parseLogRecord("2026-10-17T10:03:00Z fail: Checkout.Api[17] Payment failed", 3, "serilog");
  assert.equal(detectLogPreset("2026-10-17T10:03:00Z fail: Checkout.Api[17] Payment failed"), "serilog");
  assert.equal(dotnet.severity, "error");
  assert.equal(dotnet.source, "Checkout.Api");
  assert.equal(dotnet.message, "Payment failed");

  assert.equal(parseLogRecord('{"time":"2026-10-17T10:04:00Z","severity":"warn","message":"generic"}', 4, "jsonl").severity, "warn");
  assert.equal(parseLogRecord("\"scalar\"", 5, "jsonl").malformed, false);
  assert.equal(parseLogRecord("arbitrary valid UTF-8 text", 5, "text").malformed, false);
  assert.equal(parseLogRecord("arbitrary text", 6, "jsonl").malformed, true);
});

test("a log table cell of exactly 256 characters is shown and one more is cut", () => {
  const maximum = LOG_ANALYZER_LIMITS.maxTableCellChars;
  assert.equal(maximum, 256);
  const atCap = `${"x".repeat(maximum - 1)}☃`;
  assert.equal(atCap.length, maximum);
  assert.equal(previewLogValue(atCap, maximum), atCap);

  const over = `${"x".repeat(maximum)}☃`;
  const cut = previewLogValue(over, maximum);
  assert.equal(cut.length, maximum + 1);
  assert.equal(cut.endsWith("…"), true);
  assert.equal(cut.includes("☃"), false);

  const split = `${"x".repeat(maximum - 1)}😀`;
  assert.equal(split.length, maximum + 1);
  const backed = previewLogValue(split, maximum);
  assert.equal(backed.length, maximum);
  assert.equal(backed.endsWith("…"), true);
  assert.equal(backed.includes("\uD83D"), false);
});

test("a log preview of exactly 2000 characters is shown and one more is cut", () => {
  assert.equal(LOG_ANALYZER_LIMITS.maxPreviewChars, 2_000);
  const atCap = `${"x".repeat(LOG_ANALYZER_LIMITS.maxPreviewChars - 1)}☃`;
  assert.equal(atCap.length, LOG_ANALYZER_LIMITS.maxPreviewChars);
  assert.equal(previewLogValue(atCap), atCap);
  const emoji = `${"x".repeat(LOG_ANALYZER_LIMITS.maxPreviewChars - 2)}😀`;
  assert.equal(emoji.length, LOG_ANALYZER_LIMITS.maxPreviewChars);
  assert.equal([...emoji].length, LOG_ANALYZER_LIMITS.maxPreviewChars - 1);
  assert.equal(previewLogValue(emoji), emoji);
  const over = `${"x".repeat(LOG_ANALYZER_LIMITS.maxPreviewChars)}☃`;
  const cut = previewLogValue(over);
  assert.equal(cut.endsWith("…"), true);
  assert.equal(cut.includes("☃"), false);
  const split = `${"x".repeat(LOG_ANALYZER_LIMITS.maxPreviewChars - 1)}😀`;
  assert.equal(split.length, LOG_ANALYZER_LIMITS.maxPreviewChars + 1);
  const backed = previewLogValue(split);
  assert.equal(backed.endsWith("…"), true);
  assert.equal(backed.includes("😀"), false);
  assert.equal(backed.includes("\uD83D"), false);
});

test("a log inspector value of exactly 64 KiB is shown and one more character is cut", () => {
  const maximum = LOG_ANALYZER_LIMITS.maxInspectorChars;
  assert.equal(maximum, 64 * 1024);
  const atCap = `${"x".repeat(maximum - 1)}☃`;
  assert.equal(atCap.length, maximum);
  const shown = previewLogValue(atCap, maximum);
  assert.equal(shown.length, maximum);
  assert.equal(shown.endsWith("☃"), true);

  const over = `${"x".repeat(maximum)}☃`;
  const cut = previewLogValue(over, maximum);
  assert.equal(cut.length, maximum + 1);
  assert.equal(cut.endsWith("…"), true);
  assert.equal(cut.includes("☃"), false);

  const split = `${"x".repeat(maximum - 1)}😀`;
  assert.equal(split.length, maximum + 1);
  const backed = previewLogValue(split, maximum);
  assert.equal(backed.length, maximum);
  assert.equal(backed.endsWith("…"), true);
  assert.equal(backed.includes("\uD83D"), false);
});

test("a log filter of exactly 512 characters is kept and one more is refused", () => {
  assert.equal(LOG_ANALYZER_LIMITS.maxFilterChars, 512);
  const atCap = `${"x".repeat(LOG_ANALYZER_LIMITS.maxFilterChars - 1)}☃`;
  assert.equal(atCap.length, LOG_ANALYZER_LIMITS.maxFilterChars);
  const kept = validateLogFilter({ from: null, to: null, severities: [], source: atCap, correlationId: "", search: "" });
  assert.equal(kept.source, atCap);
  const both = validateLogFilter({ from: null, to: null, severities: [], source: "", correlationId: atCap, search: atCap });
  assert.equal(both.correlationId, atCap);
  assert.equal(both.search, atCap);
  assert.throws(
    () => validateLogFilter({ from: null, to: null, severities: [], source: "", correlationId: "", search: `${atCap}y` }),
    (error) => error instanceof LogAnalyzerError && error.code === "filter-too-large",
  );
});

test("a log aggregate value of exactly 512 characters is kept and one more is cut", () => {
  assert.equal(LOG_ANALYZER_LIMITS.maxAggregateValueChars, 512);
  const record = (template: string): ParsedLogRecord => ({
    line: 1,
    raw: template,
    timestamp: null,
    timestampText: "",
    severity: "info",
    source: "",
    correlationId: "",
    message: template,
    messageTemplate: template,
    errorType: "",
    malformed: false,
  });
  const atCap = `${"x".repeat(LOG_ANALYZER_LIMITS.maxAggregateValueChars - 1)}☃`;
  assert.equal(atCap.length, LOG_ANALYZER_LIMITS.maxAggregateValueChars);
  const kept = new LogAnalysisAccumulator();
  kept.add(record(atCap));
  const keptResult = kept.finish();
  assert.equal(keptResult.aggregateLimitReached, false);
  assert.equal(keptResult.topMessages[0]?.value, atCap);
  const emoji = `${"x".repeat(LOG_ANALYZER_LIMITS.maxAggregateValueChars - 2)}😀`;
  assert.equal(emoji.length, LOG_ANALYZER_LIMITS.maxAggregateValueChars);
  assert.equal([...emoji].length, LOG_ANALYZER_LIMITS.maxAggregateValueChars - 1);
  const emojiAnalysis = new LogAnalysisAccumulator();
  emojiAnalysis.add(record(emoji));
  assert.equal(emojiAnalysis.finish().topMessages[0]?.value, emoji);
  const over = `${"x".repeat(LOG_ANALYZER_LIMITS.maxAggregateValueChars)}☃`;
  const cut = new LogAnalysisAccumulator();
  cut.add(record(over));
  const cutResult = cut.finish();
  assert.equal(cutResult.aggregateLimitReached, true);
  assert.equal(cutResult.topMessages[0]?.value.endsWith("…"), true);
  assert.equal(cutResult.topMessages[0]?.value.includes("☃"), false);
});

test("a log aggregate of exactly 2000 keys is kept and one more key is left out", () => {
  assert.equal(LOG_ANALYZER_LIMITS.maxAggregateKeys, 2_000);
  const record = (template: string): ParsedLogRecord => ({
    line: 1,
    raw: template,
    timestamp: null,
    timestampText: "",
    severity: "info",
    source: "",
    correlationId: "",
    message: template,
    messageTemplate: template,
    errorType: "",
    malformed: false,
  });
  const analysis = new LogAnalysisAccumulator();
  for (let index = 0; index < LOG_ANALYZER_LIMITS.maxAggregateKeys; index++) analysis.add(record(`t${index}`));
  assert.equal(analysis.finish().aggregateLimitReached, false);
  analysis.add(record("extra"));
  const over = analysis.finish();
  assert.equal(over.aggregateLimitReached, true);
  assert.equal(over.topMessages.some((item) => item.value === "extra"), false);
  assert.equal(over.recordCount, LOG_ANALYZER_LIMITS.maxAggregateKeys + 1);
});

test("a log aggregate shows exactly 12 top values and leaves the next one off the list", () => {
  assert.equal(LOG_ANALYZER_LIMITS.maxTopItems, 12);
  const record = (template: string): ParsedLogRecord => ({
    line: 1,
    raw: template,
    timestamp: null,
    timestampText: "",
    severity: "info",
    source: "",
    correlationId: "",
    message: template,
    messageTemplate: template,
    errorType: "",
    malformed: false,
  });
  const analysis = new LogAnalysisAccumulator();
  for (let index = 0; index < LOG_ANALYZER_LIMITS.maxTopItems; index++) {
    analysis.add(record(`m${String(index).padStart(2, "0")}`));
  }
  const kept = analysis.finish();
  assert.equal(kept.topMessages.length, LOG_ANALYZER_LIMITS.maxTopItems);
  assert.equal(kept.aggregateLimitReached, false);
  analysis.add(record("zzz-extra"));
  const over = analysis.finish();
  assert.equal(over.topMessages.length, LOG_ANALYZER_LIMITS.maxTopItems);
  assert.equal(over.topMessages.some((item) => item.value === "zzz-extra"), false);
  assert.equal(over.aggregateLimitReached, false);
});

test("a log chart of exactly 120 minutes stays one bucket each and one more minute widens them", () => {
  assert.equal(LOG_ANALYZER_LIMITS.maxChartBuckets, 120);
  const record = (index: number): ParsedLogRecord => ({
    line: index + 1,
    raw: "same",
    timestamp: index * 60_000,
    timestampText: "",
    severity: "info",
    source: "",
    correlationId: "",
    message: "same",
    messageTemplate: "same",
    errorType: "",
    malformed: false,
  });
  const keptAnalysis = new LogAnalysisAccumulator();
  for (let index = 0; index < LOG_ANALYZER_LIMITS.maxChartBuckets; index++) keptAnalysis.add(record(index));
  const kept = keptAnalysis.finish();
  assert.equal(kept.temporal.length, LOG_ANALYZER_LIMITS.maxChartBuckets);
  assert.equal(kept.temporal[0]?.to !== undefined && kept.temporal[0].to - kept.temporal[0].from, 60_000);
  assert.equal(kept.aggregateLimitReached, false);
  const overAnalysis = new LogAnalysisAccumulator();
  for (let index = 0; index < LOG_ANALYZER_LIMITS.maxChartBuckets + 1; index++) overAnalysis.add(record(index));
  const over = overAnalysis.finish();
  assert.equal(over.temporal.length < kept.temporal.length, true);
  assert.equal(over.temporal.length <= LOG_ANALYZER_LIMITS.maxChartBuckets, true);
  assert.equal(over.aggregateLimitReached, false);
  assert.equal(over.recordCount, LOG_ANALYZER_LIMITS.maxChartBuckets + 1);
});

test("a log chart keeps exactly 4096 minutes and leaves one more minute out", () => {
  assert.equal(LOG_ANALYZER_LIMITS.maxTemporalMinutes, 4_096);
  const record = (index: number): ParsedLogRecord => ({
    line: index + 1,
    raw: "same",
    timestamp: index * 60_000,
    timestampText: "",
    severity: "info",
    source: "",
    correlationId: "",
    message: "same",
    messageTemplate: "same",
    errorType: "",
    malformed: false,
  });
  const analysis = new LogAnalysisAccumulator();
  for (let index = 0; index < LOG_ANALYZER_LIMITS.maxTemporalMinutes; index++) analysis.add(record(index));
  assert.equal(analysis.finish().aggregateLimitReached, false);
  analysis.add(record(LOG_ANALYZER_LIMITS.maxTemporalMinutes));
  const over = analysis.finish();
  assert.equal(over.aggregateLimitReached, true);
  assert.equal(over.recordCount, LOG_ANALYZER_LIMITS.maxTemporalMinutes + 1);
});

test("filter and aggregate cardinality limits are explicit and bounded", () => {
  assert.throws(
    () => validateLogFilter({ from: null, to: null, severities: [], source: "x".repeat(513), correlationId: "", search: "" }),
    (error) => error instanceof LogAnalyzerError && error.code === "filter-too-large",
  );
  const analysis = new LogAnalysisAccumulator();
  for (let index = 0; index <= LOG_ANALYZER_LIMITS.maxAggregateKeys; index++) {
    const record: ParsedLogRecord = {
      line: index + 1,
      raw: `message-${index}`,
      timestamp: index * 60_000,
      timestampText: new Date(index * 60_000).toISOString(),
      severity: "info",
      source: "",
      correlationId: "",
      message: `message-${index}`,
      messageTemplate: `template-${index}`,
      errorType: `Error${index}`,
      malformed: false,
    };
    analysis.add(record);
  }
  const result = analysis.finish();
  assert.equal(result.recordCount, LOG_ANALYZER_LIMITS.maxAggregateKeys + 1);
  assert.equal(result.aggregateLimitReached, true);
  assert.ok(result.errorTypes.length <= LOG_ANALYZER_LIMITS.maxTopItems);
  assert.ok(result.topMessages.length <= LOG_ANALYZER_LIMITS.maxTopItems);
  assert.ok(result.temporal.length <= LOG_ANALYZER_LIMITS.maxChartBuckets);
});
