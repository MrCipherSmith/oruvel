// Generator stages 5 to 8: what lies on the ground. Whole-number arithmetic only (MAP-M3).
//
//   5 fertility  starting fertility by terrain class, height band and distance to the water
//   6 resources  spots scattered under constraints: terrain, distance to wet ground, spacing
//   7 sites      entry and exit points on the map edges and a land corridor between them
//   8 decor      palms, shrubs, reed clumps and boulders, for the renderer only
import { DISTANCE_UNIT, chamferDistance, cheapestPath } from "../grid-ops";
import { DECOR, TERRAIN, TERRAIN_IDS } from "../model";
import type { MapPoint } from "../model";
import { valueNoise2 } from "../noise";
import type { EdgePointParams } from "../params";
import type { Rng } from "../rng";
import type { Frame } from "./frame";
import { dryLevel, growPatch, insideRect } from "./state";
import type { GenState, Stage } from "./state";

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

// Stage 5 ------------------------------------------------------------------------------

export const stageFertility: Stage = (state, params, rng) => {
  const { frame, terrain, height } = state;
  const tiles = frame.width * frame.height;
  const salt = rng.u32();
  const fertility = new Uint8Array(tiles);
  const reach = params.fertility.landReach * DISTANCE_UNIT;
  for (let i = 0; i < tiles; i++) {
    const kind = terrain[i] as number;
    const drift = ((valueNoise2(salt, i % frame.width, Math.floor(i / frame.width), 10) - 128) * params.fertility.variation) >> 7;
    if (kind === TERRAIN.floodplain) {
      const band = (height[i] as number) - params.lowWaterLevel - 1;
      fertility[i] = clamp((params.fertility.byBand[band] ?? 0) + drift, 0, 255);
    } else if (kind === TERRAIN.marsh) {
      fertility[i] = clamp(params.fertility.marsh + drift, 0, 255);
    } else if (kind === TERRAIN.land) {
      const wet = state.wetDistance[i] as number;
      if (wet < reach) fertility[i] = Math.floor((params.fertility.land * (reach - wet)) / reach);
    }
  }
  return { ...state, fertility };
};

// Stage 6 ------------------------------------------------------------------------------

export const stageResources: Stage = (state, params, rng) => {
  const { frame, terrain } = state;
  const { width } = frame;
  const tiles = width * frame.height;
  const resource = new Uint8Array(tiles);
  const resourceIds: string[] = [];
  for (const spec of params.resources) if (!resourceIds.includes(spec.id)) resourceIds.push(spec.id);
  const centres = new Uint8Array(tiles);
  let placed = 0;
  for (const spec of params.resources) {
    const value = resourceIds.indexOf(spec.id) + 1;
    const allowedTerrain = new Uint8Array(TERRAIN_IDS.length);
    for (const id of spec.terrain) allowedTerrain[TERRAIN_IDS.indexOf(id)] = 1;
    const free = (i: number): boolean =>
      allowedTerrain[terrain[i] as number] === 1 && resource[i] === 0 && !insideRect(state.monument, i % width, Math.floor(i / width), 1);
    for (let spot = 0; spot < spec.spots; spot++) {
      const apart = chamferDistance(width, frame.height, centres);
      const seeds: number[] = [];
      for (let i = 0; i < tiles; i++) {
        if (!free(i)) continue;
        const wet = Math.floor((state.wetDistance[i] as number) / DISTANCE_UNIT);
        if (wet < spec.wetDistance[0] || wet > spec.wetDistance[1]) continue;
        if (placed > 0 && (apart[i] as number) < spec.spacing * DISTANCE_UNIT) continue;
        seeds.push(i);
      }
      if (seeds.length === 0) break;
      const seed = seeds[rng.int(seeds.length)] as number;
      const size = rng.range(spec.tiles[0], spec.tiles[1]);
      for (const j of growPatch(frame, rng, seed, size, free)) resource[j] = value;
      centres[seed] = 1;
      placed++;
    }
  }
  return { ...state, resource, resourceIds };
};

// Stage 7 ------------------------------------------------------------------------------

function edgeTiles(frame: Frame, spec: EdgePointParams): number[] {
  const horizontal = spec.edge === "north" || spec.edge === "south";
  const length = horizontal ? frame.width : frame.height;
  const from = clamp(Math.floor((length * spec.fromPercent) / 100), 0, length - 1);
  const to = clamp(Math.floor((length * spec.toPercent) / 100), from, length - 1);
  const out: number[] = [];
  for (let t = from; t <= to; t++) {
    if (spec.edge === "north") out.push(t);
    else if (spec.edge === "south") out.push((frame.height - 1) * frame.width + t);
    else if (spec.edge === "west") out.push(t * frame.width);
    else out.push(t * frame.width + frame.width - 1);
  }
  return out;
}

/** A tile of the allowed stretch of an edge: open land if there is any, else the firmest ground. */
function pickEdgeTile(state: GenState, spec: EdgePointParams, rng: Rng): number {
  const all = edgeTiles(state.frame, spec);
  const preference: readonly ((i: number) => boolean)[] = [
    (i) => state.terrain[i] === TERRAIN.land && state.resource[i] === 0,
    (i) => state.terrain[i] === TERRAIN.dune,
    (i) => state.terrain[i] !== TERRAIN.river,
    () => true,
  ];
  for (const wanted of preference) {
    const fitting = all.filter(wanted);
    if (fitting.length > 0) return fitting[rng.int(fitting.length)] as number;
  }
  return all[0] as number;
}

/** Price of walking onto each kind of ground when the corridor is laid; 0 = never. */
const CORRIDOR_COST: readonly number[] = [2, 60, 0, 40, 5, 80]; // land, floodplain, river, rock, dune, marsh

export const stageSites: Stage = (state, params, rng) => {
  const { frame } = state;
  const { width } = frame;
  const tiles = width * frame.height;
  const entryTile = pickEdgeTile(state, params.entry, rng);
  let exitTile = pickEdgeTile(state, params.exit, rng);
  if (exitTile === entryTile) exitTile = pickEdgeTile(state, params.exit, rng);
  const cost = new Uint16Array(tiles);
  for (let i = 0; i < tiles; i++) {
    let price = CORRIDOR_COST[state.terrain[i] as number] ?? 0;
    if (price > 0 && state.resource[i] !== 0) price += 100;
    if (insideRect(state.monument, i % width, Math.floor(i / width))) price = 0;
    cost[i] = price;
  }
  const path = cheapestPath(width, frame.height, cost, entryTile, exitTile);
  const terrain = state.terrain.slice();
  const height = state.height.slice();
  const resource = state.resource.slice();
  const corridor = new Uint8Array(tiles);
  if (path !== null) {
    const dry = dryLevel(params);
    let previous = Math.max(dry, height[path[0] as number] as number);
    for (const i of path) {
      corridor[i] = 1;
      const kind = terrain[i] as number;
      if (kind === TERRAIN.rock || kind === TERRAIN.marsh || kind === TERRAIN.floodplain) {
        // Open the way: firm dry ground that climbs at most one step from the tile before.
        terrain[i] = TERRAIN.land;
        resource[i] = 0;
        height[i] = clamp(height[i] as number, dry, previous + 1);
      }
      previous = Math.max(dry, height[i] as number);
    }
  }
  const toPoint = (i: number): MapPoint => ({ x: i % width, y: Math.floor(i / width) });
  return { ...state, terrain, height, resource, corridor, entry: toPoint(entryTile), exit: toPoint(exitTile) };
};

// Stage 8 ------------------------------------------------------------------------------

export const stageDecor: Stage = (state, params, rng) => {
  const spec = params.decor;
  if (spec === null) return { ...state, decor: null };
  const { frame, terrain } = state;
  const { width } = frame;
  const tiles = width * frame.height;
  const groveSalt = rng.u32();
  const decor = new Uint8Array(tiles);
  const nextToRock = (i: number): boolean => {
    const x = i % width;
    return (i >= width && terrain[i - width] === TERRAIN.rock) || (x > 0 && terrain[i - 1] === TERRAIN.rock)
      || (x < width - 1 && terrain[i + 1] === TERRAIN.rock) || (i < tiles - width && terrain[i + width] === TERRAIN.rock);
  };
  for (let i = 0; i < tiles; i++) {
    // One draw per tile whatever the ground, so the pattern does not shift when a rule changes.
    const roll = rng.int(1000);
    const x = i % width;
    const y = Math.floor(i / width);
    if (state.resource[i] !== 0 || state.corridor[i] !== 0 || insideRect(state.monument, x, y, 1)) continue;
    const kind = terrain[i] as number;
    const wet = Math.floor((state.wetDistance[i] as number) / DISTANCE_UNIT);
    if (kind === TERRAIN.marsh) {
      if (roll < spec.reedClumpPerMille) decor[i] = DECOR.reedClump;
    } else if (kind === TERRAIN.floodplain) {
      if ((state.riverDistance[i] as number) <= 2 * DISTANCE_UNIT && roll < spec.reedClumpPerMille >> 1) decor[i] = DECOR.reedClump;
    } else if (kind === TERRAIN.land) {
      // Palms stand in groves along the edge of the wet ground, where the groundwater is near.
      const grove = Math.max(0, valueNoise2(groveSalt, x, y, 7) - 104);
      if (wet <= 6 && roll < (spec.palmPerMille * grove) >> 6) decor[i] = DECOR.palm;
      else if (nextToRock(i) && roll < spec.boulderPerMille) decor[i] = DECOR.boulder;
      else if (wet > 6 && roll < spec.shrubPerMille) decor[i] = DECOR.shrub;
    } else if (kind === TERRAIN.rock) {
      if (roll < spec.boulderPerMille) decor[i] = DECOR.boulder;
    } else if (kind === TERRAIN.dune) {
      if (roll < spec.boulderPerMille >> 2) decor[i] = DECOR.boulder;
      else if (roll < (spec.boulderPerMille >> 2) + (spec.shrubPerMille >> 1)) decor[i] = DECOR.shrub;
    }
  }
  return { ...state, decor };
};
