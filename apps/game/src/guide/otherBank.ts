// The word about the other bank (decision D_bridge_hint): bread is short, the good ground beside the town's roads is taken, and a
// footbridge would open more. Measured with the scripted settler, those fields win towns of Dalmuth that are lost without them
// (D_dalmuth_new_ways), and nothing but the Almanac told a player of them.
//
// Pure reading. Which tiles take a field and which crossing may be laid are the core's own answers (`view.placeable`,
// `view.canPlaceRoad`); "good" is ground every flood of this city covers, as everywhere in the guide (floodOutlook.ts).

import type { ContentDb, MissionSpec } from "@rc/content";
import type { SimView } from "@rc/sim-core";

import { crossingMarks, waterOf } from "../tools/bridges";
import type { FloodOutlook } from "./floodOutlook";
import { FIELD_SIDE } from "./townSteps";

/**
 * Residents from which the guide speaks of the other bank. The scripted settler lays its bridge at this size, and with it
 * wins 19 towns of 20 instead of 14. A smaller town still has room on its own bank and better uses for the rings.
 */
export const OTHER_BANK_FROM_PEOPLE = 450;

/** The core's mark for ground that takes the kind as the roads lie now (`view.placeable`). */
const BY_A_ROAD = 1;

export interface OtherBank {
  /** Fields of the usual size that good ground still has room for on the town's own bank, with the roads as they are. */
  readonly left: number;
}

/** How many fields of the usual size fit on the marked tiles, laid row by row without overlap. */
export function fieldsThatFit(free: (x: number, y: number) => boolean, width: number, height: number): number {
  const taken = new Uint8Array(width * height);
  let fields = 0;
  for (let y = 0; y + FIELD_SIDE <= height; y++) {
    for (let x = 0; x + FIELD_SIDE <= width; x++) {
      let fits = true;
      for (let k = 0; k < FIELD_SIDE * FIELD_SIDE && fits; k++) {
        const tx = x + (k % FIELD_SIDE);
        const ty = y + Math.floor(k / FIELD_SIDE);
        fits = taken[ty * width + tx] === 0 && free(tx, ty);
      }
      if (!fits) continue;
      for (let k = 0; k < FIELD_SIDE * FIELD_SIDE; k++) taken[(y + Math.floor(k / FIELD_SIDE)) * width + x + (k % FIELD_SIDE)] = 1;
      fields += 1;
    }
  }
  return fields;
}

/** 1 on every tile that is reached from the valley's entry without crossing water. */
function homeBank(view: SimView, isWater: (x: number, y: number) => boolean): Uint8Array {
  const { width, height } = view.grid;
  const home = new Uint8Array(width * height);
  const queue = [view.entryTile];
  home[view.entryTile] = 1;
  for (let tile = queue.pop(); tile !== undefined; tile = queue.pop()) {
    const x = tile % width;
    const y = Math.floor(tile / width);
    for (const [tx, ty] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]] as const) {
      if (tx < 0 || ty < 0 || tx >= width || ty >= height || home[ty * width + tx] === 1 || isWater(tx, ty)) continue;
      home[ty * width + tx] = 1;
      queue.push(ty * width + tx);
    }
  }
  return home;
}

/**
 * Whether the `more` fields a town wants should lie on the other bank. Null while they fit beside the roads of its own, and where
 * a bridge cannot help: none in this mission, one stands already, no narrow place is free, or the good ground over there is too small.
 */
export function otherBank(view: SimView, content: ContentDb, mission: MissionSpec | null, flood: Pick<FloodOutlook, "reachSure">, more: number): OtherBank | null {
  const index = content.roads.findIndex((road, at) => road.bridge != null && mission?.allowedRoads.includes(at) === true);
  const road = content.roads[index];
  const plot = content.buildings.find((kind, at) => kind.plot !== null && mission?.allowedBuildings.includes(at) === true);
  const sure = flood.reachSure();
  if (road?.bridge == null || plot === undefined || sure === null || view.entryTile < 0) return null;
  const { width, height, layers } = view.grid;
  // The road layer holds the kind's index and one more; 0 is no road.
  for (let tile = 0; tile < width * height; tile++) if (layers.road[tile] === index + 1) return null;
  const home = homeBank(view, waterOf(view, road.bridge));
  const cells = view.placeable(plot.id);
  const left = fieldsThatFit((x, y) => cells[y * width + x] === BY_A_ROAD && sure[y * width + x] === 1 && home[y * width + x] === 1, width, height);
  if (left >= more) return null;
  const beyond = fieldsThatFit((x, y) => cells[y * width + x] !== 0 && sure[y * width + x] === 1 && home[y * width + x] === 0, width, height);
  return beyond < more || !crossingMarks(view, road.bridge, road.id).includes(1) ? null : { left };
}
