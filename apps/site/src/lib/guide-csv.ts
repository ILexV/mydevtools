import {
  CsvByteParser, csvTableCellPreview, decodeCsvSample, detectCsvDelimiter, detectCsvEncoding,
  type CsvDelimiter,
} from "../tools/csv-explorer.ts";

/** A leading sample can end inside a quoted field, a line or a multibyte character. */
export function previewCsvSample(bytes: Uint8Array, atEnd: boolean, separator: CsvDelimiter | "auto") {
  const { encoding, bomBytes } = detectCsvEncoding(bytes);
  const delimiter = separator === "auto" ? detectCsvDelimiter(decodeCsvSample(bytes, encoding, bomBytes)) : separator;
  const rows: string[][] = [];
  const parser = new CsvByteParser(encoding, delimiter, bomBytes, ({ fields }) => {
    rows.push(fields.slice(0, 8).map(csvTableCellPreview));
    return rows.length < 6;
  }, new Uint8Array(bytes.length));
  const reading = parser.push(bytes.subarray(bomBytes), bomBytes);
  if (reading && atEnd) parser.finish(bytes.length);
  return { rows, encoding, delimiter };
}
