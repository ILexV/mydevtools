import { actions } from "../scripts/palette-search.ts";
import { parse } from "../tools/dates.ts";
import { categoryOrder, convertValue, isBelowAbsoluteZero, unitData } from "../tools/units.ts";

/** Only unambiguous calendar dates; Date.parse alone also accepts tool names ending in numbers. */
export function detectLauncherDate(raw: string) {
  const value = raw.trim();
  if (!/^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/i.test(value)) return null;
  const day = value.slice(0, 10);
  const calendar = parse(day, "iso");
  if (!calendar || !Number.isFinite(calendar.getTime()) || !calendar.toISOString().startsWith(day)) return null;
  const payload = value.replace(" ", "T");
  if (!Number.isFinite(parse(payload, "iso")?.getTime())) return null;
  return { kind: "ISO 8601", slugs: actions.Unix, payload };
}

/** Convert in the same direction as the pasted value, retaining fractional seconds. */
export function launcherTimestamp(value: string): string | null {
  const date = parse(value, "auto");
  if (!date || !Number.isFinite(date.getTime())) return null;
  return /^\d{4}-/.test(value) ? String(date.getTime() / 1000) : date.toISOString();
}

/** Bound both token count and recursive nesting before parsing untrusted input. */
export function launcherResult(query: string): string | null {
  if (query.length > 256) return null;
  if (query.startsWith("=")) {
    const answer = arithmetic(query.slice(1));
    return Number.isFinite(answer) ? displayNumber(answer) : null;
  }
  const match = /^([+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?)\s*(°?[a-zµμ]+[3³]?)(?:\s+(?:to|in|в|en|a|para|em|nach|zu|से)\s+|\s*(?:→|->|=|到|转|から|에서)\s*)(°?[a-zµμ]+[3³]?)$/i.exec(query);
  if (!match) return null;
  const value = Number(match[1].replace(",", "."));
  const from = unitId(match[2]);
  const to = unitId(match[3]);
  const category = categoryOrder.find((key) => {
    const units = unitData[key].units;
    return Object.hasOwn(units, from) && Object.hasOwn(units, to);
  });
  if (!category || (category === "temperature" && isBelowAbsoluteZero(value, from))) return null;
  const result = convertValue(value, from, to, category);
  return Number.isFinite(result) ? `${displayNumber(result)} ${match[3]}` : null;
}

function unitId(symbol: string): string {
  return symbol.toLowerCase().replace(/^°([cf])$/, "$1").replace(/^[µμ]m$/, "um").replace("³", "3");
}

function displayNumber(value: number): string {
  return String(Number.isInteger(value) ? value : Number(value.toPrecision(15)));
}

/** Precedence climbing. Keep every non-space token so invalid input cannot be silently skipped. */
function arithmetic(source: string): number {
  const tokens = source.match(/(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?|\*\*|\S/gi);
  if (!tokens) return NaN;
  let at = 0;
  const expression = (minimum: number): number => {
    const first = tokens[at++];
    if (!first) return NaN;
    let left: number;
    if (first === "(") {
      left = expression(1);
      if (tokens[at++] !== ")") return NaN;
    } else if (first === "+" || first === "-" || first === "−") {
      left = (first === "+" ? 1 : -1) * expression(3);
    } else {
      left = Number(first.replace(",", "."));
    }
    while (Number.isFinite(left)) {
      const op = tokens[at];
      const power = op === "^" || op === "**";
      const precedence = power ? 3 : op === "*" || op === "/" || op === "%" || op === "×" || op === "÷" ? 2
        : op === "+" || op === "-" || op === "−" ? 1 : 0;
      if (precedence < minimum) return left;
      at++;
      const right = expression(power ? precedence : precedence + 1);
      if (!Number.isFinite(right)) return NaN;
      switch (op) {
        case "+": left += right; break;
        case "-": case "−": left -= right; break;
        case "*": case "×": left *= right; break;
        case "/": case "÷": left /= right; break;
        case "%": left %= right; break;
        default: left **= right;
      }
    }
    return NaN;
  };
  const result = expression(1);
  return at === tokens.length ? result : NaN;
}
