// Seeded random stream for part variety (palms, reeds, block stacks). Integer arithmetic only,
// so the same seed gives the same shape on every machine. No Math.random anywhere in the kit.

export interface Rng {
  /** Next value in [0, 1). */
  next(): number;
  /** Next value in [lo, hi). */
  range(lo: number, hi: number): number;
}

export function makeRng(seed: number): Rng {
  let a = seed >>> 0;
  const next = (): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, range: (lo, hi) => lo + (hi - lo) * next() };
}
