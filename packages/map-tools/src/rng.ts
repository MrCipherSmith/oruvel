// The map tools' own seeded random numbers. The simulation's generator is not part of the
// public surface of @rc/sim-core, so the tools carry this small one. It follows the same
// rules (MAP-M3): 32-bit integer arithmetic only, and every generator stage has its own
// stream whose start depends on the seed and on the stage's NAME, so adding a draw in one
// stage never shifts the numbers of another.
//
// The stream is a counter that advances by an odd constant, passed through a
// multiply-xorshift finaliser.

/** A well-mixed 32-bit value from a 32-bit input. */
export function mix32(x: number): number {
  x = Math.imul(x ^ (x >>> 16), 0x21f0aaad);
  x = Math.imul(x ^ (x >>> 15), 0x735a2d97);
  return (x ^ (x >>> 15)) >>> 0;
}

/** 32-bit hash of a short ASCII name. */
export function hashName(name: string): number {
  let h = 0x811c9dc5 | 0;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ (name.charCodeAt(i) & 0xffff), 0x01000193);
  return h >>> 0;
}

export interface Rng {
  /** Next unsigned 32-bit value. */
  u32(): number;
  /** Uniform integer in [0, bound), bound from 1 to 2^31 - 1. No modulo bias. */
  int(bound: number): number;
  /** Uniform integer in [lo, hi], both included. */
  range(lo: number, hi: number): number;
  /** True with probability numerator / denominator. */
  chance(numerator: number, denominator: number): boolean;
}

export function makeRng(start: number): Rng {
  let counter = start >>> 0;
  const u32 = (): number => {
    counter = (counter + 0x9e3779b9) >>> 0;
    return mix32(counter);
  };
  const int = (bound: number): number => {
    if (!Number.isSafeInteger(bound) || bound < 1 || bound > 0x7fffffff) throw new RangeError(`rng bound ${String(bound)}`);
    // 2^32 mod bound: raw values below it would make the low residues more likely.
    const threshold = (4294967296 - bound) % bound;
    for (;;) {
      const raw = u32();
      if (raw >= threshold) return raw % bound;
    }
  };
  return {
    u32,
    int,
    range: (lo, hi) => lo + int(hi - lo + 1),
    chance: (numerator, denominator) => int(denominator) < numerator,
  };
}

/** The random stream of one generator stage for a map seed. */
export function stageRng(seed: number, stage: string): Rng {
  return makeRng(mix32((seed >>> 0) ^ Math.imul(hashName(stage), 0x85ebca6b)));
}
