import { describe, expect, it } from "vitest";
import { SimInvariantError } from "./errors";
import {
  FP_ONE, INT32_MAX, INT32_MIN, add32, checkedAdd, checkedMul, checkedSub, clamp, divFloor,
  divTrunc, fpDiv, fpFloor, fpFrac, fpFromInt, fpFromRatio, fpLerp, fpMul, fpRound, isInt32,
  mod, mul32, mulDiv, sub32,
} from "./fixed";

describe("32-bit integer helpers", () => {
  it("wraps like a machine integer", () => {
    expect(add32(INT32_MAX, 1)).toBe(INT32_MIN);
    expect(sub32(INT32_MIN, 1)).toBe(INT32_MAX);
    expect(mul32(0x10000, 0x10000)).toBe(0);
    expect(mul32(123456789, 987654321)).toBe(-67153019);
    expect(Number((123456789n * 987654321n) & 0xffffffffn) | 0).toBe(-67153019);
  });

  it("checked helpers return exact results inside the range", () => {
    expect(checkedAdd(INT32_MAX - 1, 1)).toBe(INT32_MAX);
    expect(checkedSub(INT32_MIN + 1, 1)).toBe(INT32_MIN);
    expect(checkedMul(46340, 46340)).toBe(2147395600);
    expect(checkedMul(-65536, 32768)).toBe(INT32_MIN);
  });

  it("checked helpers throw SimInvariantError outside the range", () => {
    expect(() => checkedAdd(INT32_MAX, 1)).toThrow(SimInvariantError);
    expect(() => checkedSub(INT32_MIN, 1)).toThrow(SimInvariantError);
    expect(() => checkedMul(46341, 46341)).toThrow(SimInvariantError);
    expect(() => checkedMul(INT32_MIN, -1)).toThrow(SimInvariantError);
    expect(() => checkedAdd(0.5, 1)).toThrow(SimInvariantError);
  });

  it("recognises 32-bit integers", () => {
    expect(isInt32(INT32_MIN)).toBe(true);
    expect(isInt32(INT32_MAX + 1)).toBe(false);
    expect(isInt32(1.5)).toBe(false);
    expect(isInt32(Number.NaN)).toBe(false);
  });

  it("divides with a documented rounding direction", () => {
    expect(divTrunc(7, 2)).toBe(3);
    expect(divTrunc(-7, 2)).toBe(-3);
    expect(divFloor(7, 2)).toBe(3);
    expect(divFloor(-7, 2)).toBe(-4);
    expect(divFloor(7, -2)).toBe(-4);
    expect(divFloor(-8, 2)).toBe(-4);
    expect(mod(-1, 40)).toBe(39);
    expect(mod(81, 40)).toBe(1);
    expect(() => divTrunc(1, 0)).toThrow(SimInvariantError);
    expect(() => divFloor(1, 0)).toThrow(SimInvariantError);
    expect(() => mod(1, 0)).toThrow(SimInvariantError);
  });

  it("mulDiv is exact and floors", () => {
    expect(mulDiv(1000, 37, 100)).toBe(370);
    expect(mulDiv(7, 1, 2)).toBe(3);
    expect(mulDiv(-7, 1, 2)).toBe(-4);
    expect(mulDiv(INT32_MAX, 1000, 1000)).toBe(INT32_MAX);
    expect(mulDiv(2000000000, 3, 4)).toBe(1500000000);
    expect(() => mulDiv(INT32_MAX, INT32_MAX, 1)).toThrow(SimInvariantError);
    expect(() => mulDiv(1, 1, 0)).toThrow(SimInvariantError);
  });

  it("clamps", () => {
    expect(clamp(5, 0, 3)).toBe(3);
    expect(clamp(-5, 0, 3)).toBe(0);
    expect(clamp(2, 0, 3)).toBe(2);
  });
});

describe("fixed point", () => {
  it("converts to and from whole numbers", () => {
    expect(fpFromInt(3)).toBe(3 * FP_ONE);
    expect(fpFloor(fpFromInt(3) + 1)).toBe(3);
    expect(fpFloor(-1)).toBe(-1);
    expect(fpRound(FP_ONE + FP_ONE / 2)).toBe(2);
    expect(fpRound(FP_ONE + FP_ONE / 2 - 1)).toBe(1);
    expect(fpFrac(FP_ONE * 5 + 7)).toBe(7);
    expect(fpFromRatio(1, 4)).toBe(FP_ONE / 4);
    expect(() => fpFromInt(INT32_MAX)).toThrow(SimInvariantError);
  });

  it("multiplies exactly, also where a plain double product would lose bits", () => {
    expect(fpMul(fpFromInt(3), fpFromInt(4))).toBe(fpFromInt(12));
    expect(fpMul(fpFromInt(3), FP_ONE / 2)).toBe(FP_ONE + FP_ONE / 2);
    expect(fpMul(-3, FP_ONE / 2)).toBe(-2); // floor(-1.5)
    // Compare with exact big-integer arithmetic over awkward operands.
    const samples = [1, -1, 1023, 1025, 46341, -46341, 1999999999, -1999999999, INT32_MAX, INT32_MIN + 1];
    for (const a of samples) {
      for (const b of samples) {
        const product = BigInt(a) * BigInt(b);
        let exact = product / 1024n;
        if (product % 1024n !== 0n && product < 0n) exact -= 1n; // BigInt division truncates
        if (exact > BigInt(INT32_MAX) || exact < BigInt(INT32_MIN)) {
          expect(() => fpMul(a, b)).toThrow(SimInvariantError);
        } else {
          expect(fpMul(a, b)).toBe(Number(exact));
        }
      }
    }
  });

  it("divides exactly and floors", () => {
    expect(fpDiv(fpFromInt(1), fpFromInt(4))).toBe(FP_ONE / 4);
    expect(fpDiv(1, 3)).toBe(341);
    expect(fpDiv(-1, 3)).toBe(-342);
    expect(fpDiv(1, -3)).toBe(-342);
    expect(() => fpDiv(1, 0)).toThrow(SimInvariantError);
    expect(() => fpDiv(INT32_MAX, 1)).toThrow(SimInvariantError);
  });

  it("interpolates", () => {
    expect(fpLerp(10, 20, 0)).toBe(10);
    expect(fpLerp(10, 20, FP_ONE)).toBe(20);
    expect(fpLerp(10, 20, FP_ONE / 2)).toBe(15);
    expect(fpLerp(20, 10, FP_ONE / 4)).toBe(17); // 20 + floor(-2.5)
  });
});
