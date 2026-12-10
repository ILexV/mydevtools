/**
 * A local tool refused the input before it produced a result.
 * `code` is a stable token the page maps to a localized sentence.
 * Line and column are 1-based when the parser knows them.
 */
export class LocalToolError extends Error {
  readonly code: string;
  readonly line?: number;
  readonly column?: number;

  constructor(code: string, line?: number, column?: number) {
    super(code);
    this.name = "LocalToolError";
    this.code = code;
    this.line = line;
    this.column = column;
  }
}
