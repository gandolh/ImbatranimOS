import { DivisionByZeroError } from "./errors";

export type Base = 2 | 8 | 10 | 16;

export const MASK64 = (1n << 64n) - 1n;

export function clamp64(value: bigint): bigint {
  return value & MASK64;
}

const DIGITS_FOR_BASE: Record<Base, string> = {
  2: "01",
  8: "01234567",
  10: "0123456789",
  16: "0123456789ABCDEF",
};

export function validDigitsForBase(base: Base): string[] {
  return DIGITS_FOR_BASE[base].split("");
}

function basePrefix(base: Base): string {
  switch (base) {
    case 16:
      return "0x";
    case 8:
      return "0o";
    case 2:
      return "0b";
    case 10:
      return "";
  }
}

export function parseInBase(input: string, base: Base): bigint {
  const clean = input.trim();
  if (clean === "") return 0n;
  return clamp64(BigInt(basePrefix(base) + clean));
}

export function formatInBase(value: bigint, base: Base): string {
  return clamp64(value).toString(base).toUpperCase();
}

export function bitAnd(a: bigint, b: bigint): bigint {
  return clamp64(a & b);
}

export function bitOr(a: bigint, b: bigint): bigint {
  return clamp64(a | b);
}

export function bitXor(a: bigint, b: bigint): bigint {
  return clamp64(a ^ b);
}

export function bitNot(a: bigint): bigint {
  return clamp64(~a);
}

export function shiftLeft(a: bigint, amount: bigint): bigint {
  return clamp64(clamp64(a) << (amount & 63n));
}

export function shiftRight(a: bigint, amount: bigint): bigint {
  return clamp64(clamp64(a) >> (amount & 63n));
}

export function addP(a: bigint, b: bigint): bigint {
  return clamp64(a + b);
}

export function subP(a: bigint, b: bigint): bigint {
  return clamp64(a - b);
}

export function mulP(a: bigint, b: bigint): bigint {
  return clamp64(a * b);
}

export function divP(a: bigint, b: bigint): bigint {
  if (b === 0n) throw new DivisionByZeroError();
  return clamp64(a / b);
}
