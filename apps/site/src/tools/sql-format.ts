/**
 * Pretty-print one SQL statement for the local data playground.
 * Newlines are inserted only before major clauses at parenthesis depth 0.
 * Strings, quoted identifiers and comments are copied unchanged, so a
 * quoted `select` stays lowercase. An unquoted identifier that is also a
 * keyword (for example ORDER) is uppercased; that tradeoff is accepted.
 * A trailing newline is kept only when the input already ended with one.
 */
import { LocalToolError } from "./local-tool-error.ts";

const KEYWORDS = new Set([
  "SELECT", "FROM", "WHERE", "GROUP", "BY", "ORDER", "HAVING", "LIMIT", "OFFSET",
  "COUNT", "SUM", "MIN", "MAX", "AVG", "COALESCE", "NULLIF",
  "JOIN", "LEFT", "RIGHT", "INNER", "FULL", "CROSS", "OUTER", "ON", "SET", "VALUES",
  "RETURNING", "WITH", "INSERT", "INTO", "UPDATE", "DELETE", "AND", "OR", "NOT",
  "NULL", "IS", "IN", "LIKE", "ILIKE", "BETWEEN", "CASE", "WHEN", "THEN", "ELSE",
  "END", "AS", "DISTINCT", "ALL", "UNION", "EXCEPT", "INTERSECT", "EXISTS", "ASC",
  "DESC", "TRUE", "FALSE", "CREATE", "TABLE", "PRIMARY", "KEY", "FOREIGN",
  "REFERENCES", "CONSTRAINT", "DEFAULT", "INDEX", "ALTER", "DROP", "ADD", "COLUMN",
  "CAST", "NULLS", "FIRST", "LAST", "OVER", "PARTITION", "ROWS", "RANGE",
  "UNBOUNDED", "PRECEDING", "FOLLOWING", "CURRENT", "ROW", "ONLY", "USING",
  "NATURAL", "LATERAL", "RECURSIVE", "REPLACE", "IGNORE", "CONFLICT", "DO",
  "NOTHING", "EXCLUDED", "BEGIN", "COMMIT", "ROLLBACK", "TRANSACTION", "VIEW",
  "TEMP", "TEMPORARY", "IF", "UNIQUE", "CHECK", "CASCADE", "RESTRICT",
]);

const CLAUSE = new Set([
  "SELECT", "FROM", "WHERE", "HAVING", "LIMIT", "OFFSET",
  "ON", "SET", "VALUES", "RETURNING", "WITH", "UPDATE", "DELETE", "UNION", "EXCEPT",
  "INTERSECT", "AND", "OR", "INSERT",
]);

interface Token {
  kind: "word" | "string" | "comment" | "number" | "punct";
  text: string;
}

/** Format `sql`. An unclosed quote or block comment throws `invalid`. */
export function formatSql(sql: string): string {
  if (!sql.trim()) return sql;
  const trailing = sql.endsWith("\n");
  const tokens = tokenize(sql);
  let out = "";
  let depth = 0;
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (depth === 0 && startsClause(tokens, i) && out.length > 0 && !out.endsWith("\n")) out += "\n";
    const text = token.kind === "word" && KEYWORDS.has(token.text.toUpperCase()) ? token.text.toUpperCase() : token.text;
    if (out.length > 0 && !out.endsWith("\n") && needsSpace(out, text)) out += " ";
    out += text;
    if (text === "(") depth++;
    else if (text === ")") depth = Math.max(0, depth - 1);
  }
  if (trailing && !out.endsWith("\n")) out += "\n";
  if (!trailing) out = out.replace(/\n$/, "");
  return out;
}

function startsClause(tokens: Token[], index: number): boolean {
  const word = (offset: number): string => {
    const token = tokens[index + offset];
    return token?.kind === "word" ? token.text.toUpperCase() : "";
  };
  const first = word(0);
  if ((first === "GROUP" || first === "ORDER") && word(1) === "BY") return true;
  if (first === "JOIN") {
    const previous = tokens[index - 1];
    const previousWord = previous?.kind === "word" ? previous.text.toUpperCase() : "";
    return previousWord !== "LEFT" && previousWord !== "RIGHT" && previousWord !== "INNER"
      && previousWord !== "FULL" && previousWord !== "CROSS" && previousWord !== "OUTER" && previousWord !== "NATURAL";
  }
  if (first === "LEFT" || first === "RIGHT" || first === "INNER" || first === "FULL" || first === "CROSS" || first === "NATURAL") {
    const second = word(1);
    if (second === "JOIN") return true;
    if (second === "OUTER" && word(2) === "JOIN") return true;
    return false;
  }
  return CLAUSE.has(first);
}

function needsSpace(out: string, text: string): boolean {
  const prev = out[out.length - 1];
  if (text === "," || text === ")" || text === "." || text === ";") return false;
  if (prev === "(" || prev === ".") return false;
  if (text === "(") {
    const word = /([A-Za-z_]+)$/.exec(out)?.[1] ?? "";
    return word === "IN" || word === "EXISTS";
  }
  return true;
}

function tokenize(sql: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < sql.length) {
    const char = sql[i];
    if (/\s/.test(char)) {
      i++;
      continue;
    }
    if (char === "-" && sql[i + 1] === "-") {
      const end = sql.indexOf("\n", i);
      const stop = end === -1 ? sql.length : end;
      tokens.push({ kind: "comment", text: sql.slice(i, stop) });
      i = stop;
      continue;
    }
    if (char === "/" && sql[i + 1] === "*") {
      const end = sql.indexOf("*/", i + 2);
      if (end === -1) throw new LocalToolError("invalid");
      tokens.push({ kind: "comment", text: sql.slice(i, end + 2) });
      i = end + 2;
      continue;
    }
    if (char === "'" || char === '"' || char === "`") {
      tokens.push({ kind: "string", text: readQuote(sql, i, char) });
      i += tokens[tokens.length - 1].text.length;
      continue;
    }
    if ((char >= "0" && char <= "9") || (char === "." && sql[i + 1] >= "0" && sql[i + 1] <= "9")) {
      const match = /^(?:\d+(?:\.\d+)?|\.\d+)/.exec(sql.slice(i));
      if (!match) throw new LocalToolError("invalid");
      tokens.push({ kind: "number", text: match[0] });
      i += match[0].length;
      continue;
    }
    const compound = sql.slice(i, i + 2);
    if (compound === "<>" || compound === "<=" || compound === ">=" || compound === "!=" || compound === "||" || compound === "::") {
      tokens.push({ kind: "punct", text: compound });
      i += 2;
      continue;
    }
    if ("(),.;=<>+-*/%|&^!~?".includes(char)) {
      tokens.push({ kind: "punct", text: char });
      i++;
      continue;
    }
    const word = /^[\p{L}_$][\p{L}\p{N}_$]*/u.exec(sql.slice(i));
    if (!word) throw new LocalToolError("invalid");
    tokens.push({ kind: "word", text: word[0] });
    i += word[0].length;
  }
  return tokens;
}

function readQuote(sql: string, start: number, quote: string): string {
  let i = start + 1;
  while (i < sql.length) {
    if (sql[i] === quote) {
      if (sql[i + 1] === quote) {
        i += 2;
        continue;
      }
      return sql.slice(start, i + 1);
    }
    i++;
  }
  throw new LocalToolError("invalid");
}
