// Seeded random numbers with named sub-streams (SIM-M5). The generator is the small
// "sfc32" design (three words of state plus a counter; adds, shifts and rotations only).
// Each stream owns four 32-bit words inside one Uint32Array that lives in the simulation
// state and in saves. A stream's starting state depends on the master seed and on the
// stream's NAME, never on its position, so a random call in one system does not shift any
// other system's sequence, and adding a stream later does not disturb the existing ones.
import { SimInvariantError } from "./errors";
import { hashOfString } from "./hash";

/** Stream names in state order. Append only; a save stores the names next to the words. */
export const RNG_STREAMS = ["walkers", "flood", "events", "migration", "mission"] as const;
export type RngStream = (typeof RNG_STREAMS)[number];

export const RNG_WORDS_PER_STREAM = 4;

/** State of all streams: RNG_WORDS_PER_STREAM words per stream, in RNG_STREAMS order. */
export type RngState = Uint32Array;

const WARM_UP_ROUNDS = 12;

/** Index of a stream. Systems look it up once and pass the number to the draw functions. */
export function rngStreamIndex(name: RngStream): number {
  for (let i = 0; i < RNG_STREAMS.length; i++) if (RNG_STREAMS[i] === name) return i;
  throw new SimInvariantError(`unknown random stream "${name}"`);
}

/** A well-mixed 32-bit value from a 32-bit input (multiply-xorshift finaliser). */
function mix32(x: number): number {
  x = Math.imul(x ^ (x >>> 16), 0x21f0aaad);
  x = Math.imul(x ^ (x >>> 15), 0x735a2d97);
  return (x ^ (x >>> 15)) >>> 0;
}

/** Sets one stream to its starting state for a master seed. */
export function seedStream(rng: RngState, stream: number, seed: number, name: string): void {
  const base = stream * RNG_WORDS_PER_STREAM;
  const nameHash = hashOfString(name);
  rng[base] = mix32(seed ^ nameHash);
  rng[base + 1] = mix32((seed + 0x9e3779b9) ^ Math.imul(nameHash, 0x85ebca6b));
  rng[base + 2] = mix32(Math.imul(seed, 0xc2b2ae35) ^ (nameHash >>> 7) ^ 0x27d4eb2f);
  rng[base + 3] = 1;
  for (let i = 0; i < WARM_UP_ROUNDS; i++) nextU32(rng, stream);
}

/** Fresh state for all streams from a master seed. */
export function createRngState(seed: number): RngState {
  const rng = new Uint32Array(RNG_STREAMS.length * RNG_WORDS_PER_STREAM);
  for (let i = 0; i < RNG_STREAMS.length; i++) seedStream(rng, i, seed, RNG_STREAMS[i] as string);
  return rng;
}

/** Next unsigned 32-bit value of a stream. */
export function nextU32(rng: RngState, stream: number): number {
  const base = stream * RNG_WORDS_PER_STREAM;
  const a = rng[base] as number;
  const b = rng[base + 1] as number;
  let c = rng[base + 2] as number;
  const counter = rng[base + 3] as number;
  const out = (a + b + counter) >>> 0;
  rng[base + 3] = counter + 1;
  rng[base] = b ^ (b >>> 9);
  rng[base + 1] = c + (c << 3);
  c = (c << 21) | (c >>> 11);
  rng[base + 2] = c + out;
  return out;
}

/**
 * Uniform integer in [0, bound), 1 <= bound <= 2^31 - 1. Uses rejection, so there is no
 * modulo bias; the number of raw draws consumed is itself deterministic.
 */
export function nextInt(rng: RngState, stream: number, bound: number): number {
  if ((bound | 0) !== bound || bound < 1) {
    throw new SimInvariantError(`nextInt: bound ${String(bound)} is out of range`);
  }
  // 2^32 mod bound: raw values below it would make the low residues more likely.
  const threshold = (4294967296 - bound) % bound;
  for (;;) {
    const raw = nextU32(rng, stream);
    if (raw >= threshold) return raw % bound;
  }
}

/** True with probability numerator / denominator. Always consumes exactly one bounded draw. */
export function chance(rng: RngState, stream: number, numerator: number, denominator: number): boolean {
  return nextInt(rng, stream, denominator) < numerator;
}
