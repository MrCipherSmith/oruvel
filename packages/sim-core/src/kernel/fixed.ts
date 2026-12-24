// 32-bit integer and fixed-point helpers (SIM-M4). All simulation quantities are integers
// that fit in signed 32 bits. Fractions use a binary fixed-point format with FP_SHIFT
// fractional bits (1/1024 units). Every helper here either wraps exactly like a 32-bit
// machine integer (the `*32` family) or checks its range and throws SimInvariantError, so
// that a port to another language reproduces the same results bit for bit.
//
// Only +, -, *, /, %, bit operations, Math.imul, Math.floor and Math.trunc are used; they
// are exact on the ranges documented at each helper.
import { SimInvariantError } from "./errors";

export const INT32_MIN = -2147483648;
export const INT32_MAX = 2147483647;

/** Number of fractional bits in the fixed-point format. */
export const FP_SHIFT = 10;
/** The fixed-point value of 1. */
export const FP_ONE = 1 << FP_SHIFT;
const FP_MASK = FP_ONE - 1;
const FP_HALF = FP_ONE >> 1;

const MAX_SAFE = 9007199254740991;

export function isInt32(x: number): boolean {
  return (x | 0) === x;
}

function requireInt32(x: number, what: string): number {
  if ((x | 0) !== x) throw new SimInvariantError(`${what}: ${String(x)} is not a 32-bit integer`);
  return x;
}

// --- wrapping 32-bit arithmetic (two's complement, like a machine integer) ---

export function add32(a: number, b: number): number {
  return (a + b) | 0;
}

export function sub32(a: number, b: number): number {
  return (a - b) | 0;
}

/** Low 32 bits of the product, exact for any 32-bit inputs. */
export function mul32(a: number, b: number): number {
  return Math.imul(a, b);
}

// --- checked 32-bit arithmetic: throws instead of wrapping ---

export function checkedAdd(a: number, b: number): number {
  return requireInt32(requireInt32(a, "checkedAdd") + requireInt32(b, "checkedAdd"), "checkedAdd");
}

export function checkedSub(a: number, b: number): number {
  return requireInt32(requireInt32(a, "checkedSub") - requireInt32(b, "checkedSub"), "checkedSub");
}

/** Exact product of two 32-bit integers; throws if it does not fit in 32 bits. */
export function checkedMul(a: number, b: number): number {
  requireInt32(a, "checkedMul");
  requireInt32(b, "checkedMul");
  // A product that fits in 32 bits is exact as a double; one that does not fit stays
  // outside the range after rounding, so the range test on the double is exact.
  const product = a * b;
  if (product > INT32_MAX || product < INT32_MIN) {
    throw new SimInvariantError(`checkedMul: ${String(a)} * ${String(b)} overflows 32 bits`);
  }
  return product;
}

// --- integer division ---

/** Division rounding toward zero. Exact for 32-bit inputs. */
export function divTrunc(a: number, b: number): number {
  if (b === 0) throw new SimInvariantError("divTrunc: division by zero");
  return requireInt32(Math.trunc(requireInt32(a, "divTrunc") / requireInt32(b, "divTrunc")), "divTrunc");
}

/** Division rounding toward minus infinity. Exact for 32-bit inputs. */
export function divFloor(a: number, b: number): number {
  if (b === 0) throw new SimInvariantError("divFloor: division by zero");
  requireInt32(a, "divFloor");
  requireInt32(b, "divFloor");
  let q = Math.trunc(a / b);
  if (a % b !== 0 && (a < 0) !== (b < 0)) q -= 1;
  return requireInt32(q, "divFloor");
}

/** Remainder that is never negative for a positive divisor: 0 <= result < b. */
export function mod(a: number, b: number): number {
  if (b <= 0) throw new SimInvariantError("mod: divisor must be positive");
  requireInt32(a, "mod");
  requireInt32(b, "mod");
  const r = a % b;
  return r < 0 ? r + b : r;
}

/**
 * floor(a * b / c) with an exact intermediate product. The product must stay below 2^53
 * (always true when one factor is a percentage or a small rate); otherwise this throws.
 */
export function mulDiv(a: number, b: number, c: number): number {
  requireInt32(a, "mulDiv");
  requireInt32(b, "mulDiv");
  requireInt32(c, "mulDiv");
  if (c === 0) throw new SimInvariantError("mulDiv: division by zero");
  const product = a * b;
  if (product > MAX_SAFE || product < -MAX_SAFE) {
    throw new SimInvariantError("mulDiv: intermediate product is not exact");
  }
  return requireInt32(floorDivExact(product, c), "mulDiv");
}

/** floor(x / y) for integers |x| < 2^53 and 32-bit y != 0, corrected so it is exact. */
function floorDivExact(x: number, y: number): number {
  let q = Math.floor(x / y);
  // The float quotient is within one of the true floor; fix it with the exact remainder.
  let r = x - q * y;
  if (y > 0) {
    if (r < 0) { q -= 1; r += y; }
    if (r >= y) q += 1;
  } else {
    if (r > 0) { q -= 1; r += y; }
    if (r <= y) q += 1;
  }
  return q;
}

export function clamp(x: number, lo: number, hi: number): number {
  return x < lo ? lo : x > hi ? hi : x;
}

export function min32(a: number, b: number): number {
  return a < b ? a : b;
}

export function max32(a: number, b: number): number {
  return a > b ? a : b;
}

// --- fixed point (FP_SHIFT fractional bits) ---

/** Whole number -> fixed point. Throws if the result does not fit in 32 bits. */
export function fpFromInt(n: number): number {
  return checkedMul(n, FP_ONE);
}

/** The fixed-point value of n / d, rounded toward minus infinity. */
export function fpFromRatio(n: number, d: number): number {
  return mulDiv(n, FP_ONE, d);
}

/** Fixed point -> whole number, rounding toward minus infinity. */
export function fpFloor(a: number): number {
  return requireInt32(a, "fpFloor") >> FP_SHIFT;
}

/** Fixed point -> whole number, rounding half up. */
export function fpRound(a: number): number {
  return checkedAdd(a, FP_HALF) >> FP_SHIFT;
}

/** The fractional part as a fixed-point value in [0, FP_ONE). */
export function fpFrac(a: number): number {
  return requireInt32(a, "fpFrac") & FP_MASK;
}

/**
 * Fixed-point product, floor(a * b / FP_ONE), exact for any 32-bit inputs: b is split into
 * its whole and fractional parts so that no intermediate exceeds 2^53. Throws if the
 * result does not fit in 32 bits.
 */
export function fpMul(a: number, b: number): number {
  requireInt32(a, "fpMul");
  requireInt32(b, "fpMul");
  const whole = b >> FP_SHIFT; // floor(b / FP_ONE), |whole| < 2^21
  const frac = b & FP_MASK; // 0 .. FP_ONE - 1
  // a * b / FP_ONE = a * whole + a * frac / FP_ONE; a * whole is a whole number, so the
  // floor applies to the second term only. Both products are below 2^53.
  return requireInt32(a * whole + Math.floor((a * frac) / FP_ONE), "fpMul");
}

/** Fixed-point quotient, floor(a * FP_ONE / b). Throws on division by zero or overflow. */
export function fpDiv(a: number, b: number): number {
  requireInt32(a, "fpDiv");
  requireInt32(b, "fpDiv");
  if (b === 0) throw new SimInvariantError("fpDiv: division by zero");
  return requireInt32(floorDivExact(a * FP_ONE, b), "fpDiv");
}

/**
 * Linear interpolation between two integers by a fixed-point factor t in [0, FP_ONE]:
 * a + floor((b - a) * t / FP_ONE).
 */
export function fpLerp(a: number, b: number, t: number): number {
  return checkedAdd(a, fpMul(checkedSub(b, a), t));
}
