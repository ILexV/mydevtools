/**
 * Unix permission bits: a 3- or 4-digit octal mode and the symbolic form
 * rwxr-xr-x, including setuid, setgid and the sticky bit (s/S and t/T).
 */
import { LocalToolError } from "./local-tool-error.ts";

export interface UnixTriad {
  read: boolean;
  write: boolean;
  execute: boolean;
}

export interface UnixMode {
  /** Twelve permission bits, 0 through 0o7777. */
  bits: number;
  /** Four octal digits, including a leading zero when the special bits are off. */
  octal: string;
  /** Nine characters. Special bits replace x with s or t, or - with S or T. */
  symbolic: string;
  setuid: boolean;
  setgid: boolean;
  sticky: boolean;
  owner: UnixTriad;
  group: UnixTriad;
  other: UnixTriad;
}

function triad(bits: number, shift: number): UnixTriad {
  return {
    read: (bits & (4 << shift)) !== 0,
    write: (bits & (2 << shift)) !== 0,
    execute: (bits & (1 << shift)) !== 0,
  };
}

function symbol(part: UnixTriad, special: boolean, letter: "s" | "t"): string {
  const exec = special ? (part.execute ? letter : letter.toUpperCase()) : (part.execute ? "x" : "-");
  return `${part.read ? "r" : "-"}${part.write ? "w" : "-"}${exec}`;
}

/** Build both spellings from the twelve permission bits. */
export function unixModeFromBits(bits: number): UnixMode {
  if (!Number.isInteger(bits) || bits < 0 || bits > 0o7777) throw new LocalToolError("invalid");
  const owner = triad(bits, 6);
  const group = triad(bits, 3);
  const other = triad(bits, 0);
  const setuid = (bits & 0o4000) !== 0;
  const setgid = (bits & 0o2000) !== 0;
  const sticky = (bits & 0o1000) !== 0;
  return {
    bits,
    octal: bits.toString(8).padStart(4, "0"),
    symbolic: symbol(owner, setuid, "s") + symbol(group, setgid, "s") + symbol(other, sticky, "t"),
    setuid,
    setgid,
    sticky,
    owner,
    group,
    other,
  };
}

function triadBits(text: string, specialLetter: "s" | "t"): { bits: number; special: boolean } {
  if (text.length !== 3) throw new LocalToolError("invalid");
  const [read, write, exec] = [...text];
  if (read !== "r" && read !== "-") throw new LocalToolError("invalid");
  if (write !== "w" && write !== "-") throw new LocalToolError("invalid");
  const lower = specialLetter;
  const upper = specialLetter.toUpperCase();
  if (exec !== "x" && exec !== "-" && exec !== lower && exec !== upper) throw new LocalToolError("invalid");
  let bits = 0;
  if (read === "r") bits |= 4;
  if (write === "w") bits |= 2;
  if (exec === "x" || exec === lower) bits |= 1;
  return { bits, special: exec === lower || exec === upper };
}

/** Read an octal mode (755, 0755, 4755) or a nine-character symbolic mode. */
export function parseUnixMode(input: string): UnixMode {
  const text = input.trim();
  if (!text) throw new LocalToolError("empty");
  const octal = text.replace(/^0o/i, "");
  if (/^[0-7]{3,4}$/.test(octal)) return unixModeFromBits(Number.parseInt(octal, 8));
  if (text.length !== 9) throw new LocalToolError("invalid");
  const owner = triadBits(text.slice(0, 3), "s");
  const group = triadBits(text.slice(3, 6), "s");
  const other = triadBits(text.slice(6, 9), "t");
  let bits = (owner.bits << 6) | (group.bits << 3) | other.bits;
  if (owner.special) bits |= 0o4000;
  if (group.special) bits |= 0o2000;
  if (other.special) bits |= 0o1000;
  return unixModeFromBits(bits);
}
