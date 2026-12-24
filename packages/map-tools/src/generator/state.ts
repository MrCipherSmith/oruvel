// What the generator stages hand to one another. A stage never changes the state it is
// given: it copies the layers it writes and returns a new state.
import type { MapPoint, MapRect } from "../model";
import type { Rng } from "../rng";
import type { GeneratorParams } from "../params";
import type { Frame } from "./frame";

export interface GenState {
  readonly frame: Frame;
  /** Stage 1: the layered noise, stretched to 0..255. Later stages read it, none stores it. */
  readonly relief: Uint8Array;
  readonly height: Uint8Array;
  readonly terrain: Uint8Array;
  readonly fertility: Uint8Array;
  readonly resource: Uint8Array;
  readonly decor: Uint8Array | null;
  /** Stage 2: first and last river tile (in u) of every row along the river. */
  readonly riverMin: Int16Array;
  readonly riverMax: Int16Array;
  readonly controlPoints: readonly MapPoint[];
  /** Stage 2: distance to the river in thirds of a tile. */
  readonly riverDistance: Uint16Array;
  /** Stage 4: distance to wet ground (river, floodplain, marsh) in thirds of a tile. */
  readonly wetDistance: Uint16Array;
  readonly resourceIds: readonly string[];
  readonly monument: MapRect | null;
  readonly entry: MapPoint;
  readonly exit: MapPoint;
  /** Stage 7: tiles of the land corridor between entry and exit. */
  readonly corridor: Uint8Array;
}

/** One generator stage: a pure function of the state before it, the parameters and its own random stream. */
export type Stage = (state: GenState, params: GeneratorParams, rng: Rng) => GenState;

/** Height of the lowest ground that no flood reaches. */
export function dryLevel(params: GeneratorParams): number {
  return params.lowWaterLevel + (params.floodSteps[params.floodSteps.length - 1] as number) + 1;
}

/** Number of floodplain height bands. */
export function plainBands(params: GeneratorParams): number {
  return params.floodSteps[params.floodSteps.length - 2] as number;
}

/**
 * Grows a ragged, compact patch from a seed tile: repeatedly steps from a random tile of the
 * patch to a random neighbour and takes it when `allowed`. Returns the tiles in the order taken.
 */
export function growPatch(frame: Frame, rng: Rng, seed: number, target: number, allowed: (tile: number) => boolean): number[] {
  const { width, height } = frame;
  const taken = new Uint8Array(width * height);
  const patch = [seed];
  taken[seed] = 1;
  for (let attempts = target * 48; patch.length < target && attempts > 0; attempts--) {
    const from = patch[rng.int(patch.length)] as number;
    const direction = rng.int(4);
    const x = from % width;
    let next = -1;
    if (direction === 0 && from >= width) next = from - width;
    else if (direction === 1 && x > 0) next = from - 1;
    else if (direction === 2 && x < width - 1) next = from + 1;
    else if (direction === 3 && from < width * (height - 1)) next = from + width;
    if (next < 0 || taken[next] !== 0 || !allowed(next)) continue;
    taken[next] = 1;
    patch.push(next);
  }
  return patch;
}

export function insideRect(rect: MapRect | null, x: number, y: number, margin = 0): boolean {
  return rect !== null && x >= rect.x - margin && y >= rect.y - margin && x < rect.x + rect.w + margin && y < rect.y + rect.h + margin;
}
