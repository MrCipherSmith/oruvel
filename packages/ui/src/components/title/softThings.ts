// What floats in the valley's air: mist on the water, smoke over the roofs, a line of birds.
// Rows of eight numbers: x, y, z, size, strength, stretch, age, and 1 for a bird.

const SMOKE_PUFFS = 18;
const MIST = 16;
const BIRDS = 7;
export const SOFT_FLOATS = 8;

type Stacks = readonly (readonly [number, number, number])[];

export const softCount = (smoke: Stacks): number => smoke.length * SMOKE_PUFFS + MIST + BIRDS;

/** Writes everything as it stands at a time, in seconds. */
export function writeSoft(smoke: Stacks, time: number, into: Float32Array): void {
  let at = 0;
  const push = (...values: readonly number[]): void => {
    into.set(values, at * SOFT_FLOATS);
    at++;
  };
  for (let i = 0; i < MIST; i++) {
    const z = -46 + (i / MIST) * 44;
    push(((i * 7.3 + time * 0.12) % 34) - 15, 0.35 + (i % 3) * 0.14, z, 0.9 + (i % 4) * 0.22, 0.34, 6 + (i % 3) * 2, i, 0);
  }
  smoke.forEach(([x, y, z], stack) => {
    for (let i = 0; i < SMOKE_PUFFS; i++) {
      const age = (i / SMOKE_PUFFS + time * 0.045 + stack * 0.37) % 1;
      push(x + age * age * 1.6 + Math.sin(age * 5 + stack) * 0.14, y + age * 3.1, z, 0.15 + age * 0.62, 0.42 * Math.min(1, age * 8) * (1 - age), 1, i + stack, 0);
    }
  });
  for (let i = 0; i < BIRDS; i++) {
    const lead = Math.abs(i - 3);
    push(-14 + ((19.2 + time * 0.35 + i * 0.62) % 46), 8.5 + lead * -0.28 + Math.sin(time * 0.5 + i) * 0.08, -16 + lead * 0.6, 0.2, 1, 1.25, i, 1);
  }
}
