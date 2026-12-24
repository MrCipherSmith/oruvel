// How far a walking figure's feet slide over the ground (pure). A measure for tests: it needs no
// picture and no engine.
//
// A figure that covers `distance` body heights in one loop is followed through that loop. In
// each step from one frame to the next, the point of a sole that bears the weight (the lowest
// one that is still down in the next frame) should stay where it is on the ground. What it
// moves instead is the slide. The sum over a loop, as a share of the distance covered, is 0
// for a walk without fault and about 1 for legs that only swing in the air.

import { movePoint } from "./rig.js";

export interface SolePoint {
  readonly bone: number;
  readonly at: readonly [number, number, number];
}

export interface SlideReport {
  /** The slide of the bearing foot in a loop, as a share of the distance covered. */
  readonly slideShare: number;
  /** How far the lowest point of the soles rises and falls through the loop, in body heights. */
  readonly groundRange: number;
  /** The lowest point of the soles in the whole loop: under 0 a foot goes into the ground. */
  readonly lowest: number;
}

/**
 * `rows` holds the skinning matrices of the loop's frames from `firstRow` on, `rowLength`
 * numbers each. A sole point counts as down within `near` body heights of the lowest one.
 * For a gait with a moment in the air, `flight` says how far above the loop's lowest point
 * the lowest sole may be before the figure counts as off the ground.
 */
export function measureSlide(rows: Float32Array, rowLength: number, firstRow: number, frames: number, soles: readonly SolePoint[], distance: number, near = 0.012, flight = Infinity): SlideReport {
  const at = new Float32Array(frames * soles.length * 2);
  const low = new Float32Array(frames).fill(Infinity);
  const point: [number, number, number] = [0, 0, 0];
  for (let frame = 0; frame < frames; frame++) {
    soles.forEach((sole, index) => {
      movePoint(rows, (firstRow + frame) * rowLength + sole.bone * 16, sole.at[0], sole.at[1], sole.at[2], point);
      at[(frame * soles.length + index) * 2] = point[1];
      at[(frame * soles.length + index) * 2 + 1] = point[2];
      low[frame] = Math.min(low[frame] ?? Infinity, point[1]);
    });
  }
  let slide = 0;
  let highest = -Infinity;
  let lowest = Infinity;
  for (let frame = 0; frame < frames; frame++) {
    highest = Math.max(highest, low[frame] ?? 0);
    lowest = Math.min(lowest, low[frame] ?? 0);
  }
  for (let frame = 0; frame < frames; frame++) {
    const next = (frame + 1) % frames;
    if ((low[frame] ?? 0) - lowest > flight || (low[next] ?? 0) - lowest > flight) continue;
    let bearing = -1;
    let bearingHeight = Infinity;
    for (let index = 0; index < soles.length; index++) {
      const here = at[(frame * soles.length + index) * 2] ?? 0;
      const there = at[(next * soles.length + index) * 2] ?? 0;
      if (here - (low[frame] ?? 0) > near || there - (low[next] ?? 0) > near) continue;
      if (here < bearingHeight) {
        bearingHeight = here;
        bearing = index;
      }
    }
    // Nothing stays down from this frame to the next: a moment in the air, or a foot that only brushes the ground.
    if (bearing < 0) continue;
    const z0 = at[(frame * soles.length + bearing) * 2 + 1] ?? 0;
    const z1 = at[(next * soles.length + bearing) * 2 + 1] ?? 0;
    // The body has moved on by one frame's share of the distance.
    slide += Math.abs(z1 - z0 + distance / frames);
  }
  return { slideShare: slide / distance, groundRange: highest - lowest, lowest };
}
