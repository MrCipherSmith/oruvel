// A number out of whole numbers, always the same (pure): how the picture varies without chance.

/** 0 <= value < 1 from whole numbers, always the same. */
export function streetHash(a: number, b: number, c: number, salt: number): number {
  let h = Math.imul(a + 1, 73856093) ^ Math.imul(b + 1, 19349663) ^ Math.imul(c + 1, 83492791) ^ Math.imul(salt + 1, 39916801);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
