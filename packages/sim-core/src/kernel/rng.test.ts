import { describe, expect, it } from "vitest";
import { SimInvariantError } from "./errors";
import {
  RNG_STREAMS, RNG_WORDS_PER_STREAM, chance, createRngState, nextInt, nextU32, rngStreamIndex,
} from "./rng";
import type { RngStream } from "./rng";

function draw(rng: Uint32Array, stream: RngStream, count: number): number[] {
  const index = rngStreamIndex(stream);
  const out: number[] = [];
  for (let i = 0; i < count; i++) out.push(nextU32(rng, index));
  return out;
}

describe("seeded random streams", () => {
  it("has the five named streams", () => {
    expect([...RNG_STREAMS]).toEqual(["walkers", "flood", "events", "migration", "mission"]);
    expect(createRngState(1).length).toBe(RNG_STREAMS.length * RNG_WORDS_PER_STREAM);
  });

  it("gives the same sequence for the same seed and a different one for another seed", () => {
    expect(draw(createRngState(42), "flood", 20)).toEqual(draw(createRngState(42), "flood", 20));
    expect(draw(createRngState(42), "flood", 20)).not.toEqual(draw(createRngState(43), "flood", 20));
  });

  it("gives each stream its own sequence", () => {
    const first = RNG_STREAMS.map((name) => draw(createRngState(7), name, 4).join(","));
    expect(new Set(first).size).toBe(RNG_STREAMS.length);
  });

  it("an extra random call in one stream leaves the other streams unchanged", () => {
    const plain = createRngState(2026);
    const disturbed = createRngState(2026);
    // One system makes an extra call on the "walkers" stream.
    nextU32(disturbed, rngStreamIndex("walkers"));
    for (const name of RNG_STREAMS) {
      if (name === "walkers") continue;
      expect(draw(disturbed, name, 50)).toEqual(draw(plain, name, 50));
    }
    // The disturbed stream itself is one draw ahead.
    const ahead = draw(createRngState(2026), "walkers", 51).slice(1);
    expect(draw(disturbed, "walkers", 50)).toEqual(ahead);
  });

  it("keeps all generator state in the array, so a copy continues identically", () => {
    const rng = createRngState(99);
    draw(rng, "events", 17);
    const copy = rng.slice();
    expect(draw(copy, "events", 30)).toEqual(draw(rng, "events", 30));
  });

  it("nextInt stays in range and reaches every value", () => {
    const rng = createRngState(5);
    const stream = rngStreamIndex("mission");
    const seen = new Array<number>(6).fill(0);
    for (let i = 0; i < 6000; i++) {
      const v = nextInt(rng, stream, 6);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(6);
      seen[v] = (seen[v] ?? 0) + 1;
    }
    for (const count of seen) expect(count).toBeGreaterThan(800); // expected 1000 each
    expect(nextInt(rng, stream, 1)).toBe(0);
    expect(() => nextInt(rng, stream, 0)).toThrow(SimInvariantError);
    expect(() => nextInt(rng, stream, 1.5)).toThrow(SimInvariantError);
  });

  it("spreads raw values over the 32-bit range", () => {
    const values = draw(createRngState(1), "walkers", 4000);
    let high = 0;
    for (const v of values) {
      expect(Number.isInteger(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(4294967296);
      if (v >= 2147483648) high++;
    }
    expect(high).toBeGreaterThan(1800);
    expect(high).toBeLessThan(2200);
    expect(new Set(values).size).toBeGreaterThan(3990);
  });

  it("chance uses one bounded draw and respects the odds at the extremes", () => {
    const rng = createRngState(3);
    const stream = rngStreamIndex("events");
    for (let i = 0; i < 50; i++) {
      expect(chance(rng, stream, 0, 4)).toBe(false);
      expect(chance(rng, stream, 4, 4)).toBe(true);
    }
  });

  it("rejects an unknown stream name", () => {
    expect(() => rngStreamIndex("weather" as RngStream)).toThrow(SimInvariantError);
  });
});
