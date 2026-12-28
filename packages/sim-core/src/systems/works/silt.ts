// Silt (PRD FR-FLOD-09, FR-FARM-08; decision D_works). When the water falls, every tile of the plain that this year's flood covered
// and on which nothing stands holds silt until the wet months are over; a marsh tile holds it whatever the flood. A yard
// gathers what lies within its reach. A tile in reach of two yards belongs to the older one. What kinds of ground those are,
// the reach, the units and the months are data (`producer.gathers`, `producer.months`).
//
// Nothing is kept tile by tile: a yard counts its ground when it looks, and remembers only what it took this year.
import type { GathersDef } from "@rc/content";
import { NO_ENTITY } from "../../entities/stores";
import { RUIN_RUBBLE } from "../../entities/buildings";
import type { SimContext } from "../../kernel/state";
import { footprintDistance, kindOf } from "../city/rules";
import { COL_DOSES, COL_GATHERED, COL_SPENT, rowOf, setRow } from "./works-state";

/** True when an older yard than the one in `slot` reaches the tile. */
function olderYardReaches(ctx: SimContext, slot: number, x: number, y: number): boolean {
  const b = ctx.state.buildings;
  for (let i = 0; i < b.highWater; i++) {
    if (i === slot || b.alive[i] !== 1 || b.ruin[i] === RUIN_RUBBLE) continue;
    const gathers = kindOf(ctx.content, b, i).producer?.gathers ?? null;
    if (gathers === null) continue;
    const age = (b.builtDay[i] as number) - (b.builtDay[slot] as number);
    if (age > 0 || (age === 0 && i > slot)) continue;
    if (footprintDistance(b.x[i] as number, b.y[i] as number, b.w[i] as number, b.h[i] as number, x, y, 1, 1) <= gathers.reach) return true;
  }
  return false;
}

/** Tiles that hold silt for a yard in a year of the given flood strength (an index), as the ground is built over today. */
export function siltTiles(ctx: SimContext, slot: number, gathers: GathersDef, strength: number): number {
  const { grid, buildings: b } = ctx.state;
  const { terrain, height, road, occupant } = grid.layers;
  const rules = ctx.derived.flood;
  const peak = rules === null ? -1 : rules.lowWaterLevel + (rules.params.strengths[strength]?.peakLevelSteps ?? 0);
  const { reach } = gathers;
  const x0 = b.x[slot] as number;
  const y0 = b.y[slot] as number;
  const x1 = x0 + (b.w[slot] as number) - 1 + reach;
  const y1 = y0 + (b.h[slot] as number) - 1 + reach;
  let tiles = 0;
  for (let y = y0 - reach < 0 ? 0 : y0 - reach; y <= y1 && y < grid.height; y++) {
    for (let x = x0 - reach < 0 ? 0 : x0 - reach; x <= x1 && x < grid.width; x++) {
      const t = y * grid.width + x;
      if (road[t] !== 0 || occupant[t] !== NO_ENTITY) continue;
      const ground = terrain[t] as number;
      if (!gathers.always.includes(ground) && !(gathers.flooded.includes(ground) && (height[t] as number) <= peak)) continue;
      if (!olderYardReaches(ctx, slot, x, y)) tiles += 1;
    }
  }
  return tiles;
}

/** Units a yard finds in a year of the given strength. */
export function siltUnits(ctx: SimContext, slot: number, gathers: GathersDef, strength: number): number {
  return ((siltTiles(ctx, slot, gathers, strength) * gathers.unitsPerHundredTiles) / 100) | 0;
}

/** A yard takes up to `most` units from its ground; returns how many. With the last of them it rests for the year. */
export function gather(ctx: SimContext, slot: number, gathers: GathersDef, most: number): number {
  const { works } = ctx.state;
  const taken = rowOf(works, slot, COL_GATHERED);
  const left = siltUnits(ctx, slot, gathers, ctx.state.floodStrength) - taken;
  const units = left <= 0 ? 0 : left < most ? left : most;
  if (units > 0) setRow(works, slot, COL_GATHERED, taken + units);
  if (left <= most) setRow(works, slot, COL_SPENT, 1);
  return units;
}

/** The first day of a year: last year's silt is dry, and the new flood brings its own. */
export function forgetSilt(ctx: SimContext): void {
  const { works, buildings: b } = ctx.state;
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] !== 1) continue;
    setRow(works, i, COL_GATHERED, 0);
    setRow(works, i, COL_SPENT, 0);
    setRow(works, i, COL_DOSES, 0);
  }
}
