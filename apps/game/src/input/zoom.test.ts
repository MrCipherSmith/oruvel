// Wheel and pinch deltas into fixed zoom steps (PRD 9.3, "Scroll gesture").
import { describe, expect, it } from "vitest";

import { INPUT_TUNABLES } from "./tunables";
import { createZoomAccumulator } from "./zoom";

const STEP = INPUT_TUNABLES.zoomStepDelta;
const SETTLE = INPUT_TUNABLES.zoomSettleMs;

/** Feeds deltas one frame (16 ms) apart and returns the steps taken, with the time after the last delta. */
function feedAll(accumulator: ReturnType<typeof createZoomAccumulator>, deltas: readonly number[], startMs: number): { steps: number[]; endMs: number } {
  const steps: number[] = [];
  let now = startMs;
  for (const delta of deltas) {
    const step = accumulator.feed(delta, now);
    if (step !== 0) steps.push(step);
    now += 16;
  }
  return { steps, endMs: now };
}

/** A flick on a trackpad: a quick rise, then a long inertial tail that dies away over about a second. */
function flick(peak: number): number[] {
  const deltas = [peak * 0.3, peak * 0.7, peak];
  for (let delta = peak * 0.93; Math.abs(delta) >= 1; delta *= 0.93) deltas.push(delta);
  return deltas;
}

describe("zoom accumulator", () => {
  it("takes no step below the threshold and one when the sum passes it", () => {
    const zoom = createZoomAccumulator(INPUT_TUNABLES);
    expect(zoom.feed(-(STEP - 1), 0)).toBe(0);
    expect(zoom.feed(-1, 16)).toBe(1);
    const other = createZoomAccumulator(INPUT_TUNABLES);
    expect(other.feed(STEP, 0)).toBe(-1);
  });

  it("moves one step for one inertial flick, however long its tail", () => {
    const zoom = createZoomAccumulator(INPUT_TUNABLES);
    const deltas = flick(-60);
    expect(deltas.length * 16).toBeGreaterThan(800); // the tail outlasts any fixed short window
    expect(deltas.reduce((sum, delta) => sum + Math.abs(delta), 0)).toBeGreaterThan(STEP * 10);
    expect(feedAll(zoom, deltas, 0).steps).toEqual([1]);
  });

  it("takes the next flick after a silence as a new step", () => {
    const zoom = createZoomAccumulator(INPUT_TUNABLES);
    const first = feedAll(zoom, flick(-60), 0);
    const second = feedAll(zoom, flick(-60), first.endMs + SETTLE);
    const third = feedAll(zoom, flick(60), second.endMs + SETTLE);
    expect([first.steps, second.steps, third.steps]).toEqual([[1], [1], [-1]]);
  });

  it("gives one step per notch of a mouse wheel turned at a human pace", () => {
    const zoom = createZoomAccumulator(INPUT_TUNABLES);
    const steps = [0, 250, 500, 750].map((time) => zoom.feed(100, time));
    expect(steps).toEqual([-1, -1, -1, -1]);
  });

  it("takes a turn the other way at once, without waiting for the silence", () => {
    const zoom = createZoomAccumulator(INPUT_TUNABLES);
    expect(zoom.feed(-100, 0)).toBe(1);
    expect(zoom.feed(-100, 16)).toBe(0); // rest of the same gesture
    expect(zoom.feed(100, 32)).toBe(-1);
    expect(zoom.feed(100, 48)).toBe(0);
  });

  it("forgets a sum that never became a step once the stream has been silent", () => {
    const zoom = createZoomAccumulator(INPUT_TUNABLES);
    expect(zoom.feed(STEP - 5, 0)).toBe(0);
    expect(zoom.feed(STEP - 5, SETTLE + 1)).toBe(0);
    expect(zoom.feed(STEP - 5, SETTLE + 17)).toBe(-1);
  });

  it("starts from nothing after a change of direction below the threshold", () => {
    const zoom = createZoomAccumulator(INPUT_TUNABLES);
    expect(zoom.feed(STEP - 5, 0)).toBe(0);
    expect(zoom.feed(-10, 16)).toBe(0);
    expect(zoom.feed(-(STEP - 15), 32)).toBe(0);
    expect(zoom.feed(-10, 48)).toBe(1);
  });

  it("ignores empty and broken deltas, and reset clears everything", () => {
    const zoom = createZoomAccumulator(INPUT_TUNABLES);
    expect(zoom.feed(0, 0)).toBe(0);
    expect(zoom.feed(Number.NaN, 0)).toBe(0);
    expect(zoom.feed(-200, 16)).toBe(1);
    zoom.reset();
    expect(zoom.feed(-200, 32)).toBe(1);
  });
});
