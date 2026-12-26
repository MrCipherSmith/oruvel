// What lies in the ground, runs out and grows back (PRD FR-PROD-05; decision D_hill_rules; data/deposits.json).
//
// Every tile of a resource that the data names holds `perTile` units. A site takes the output of its cycle from the tiles in the
// reach of its site rule: the nearest to its footprint first, of equally near ones the lowest tile. Two
// sites may share a bed; what one took the other does not find. A resource the data does not name never runs out.
//
// "ground.month" (first tick of a month): a resource with `regrowMonths` gains one unit in every tile that is not full, in every so
// manieth month counted from tick 0, unless a building covers the tile. A tile that is full again leaves the list.
//
// RUNNING LOW is said once, in the cycle that brings what is left in a site's reach under what it takes in `lowYears` years with
// every hand; the end of it in the cycle that leaves too little for one more. Both are told of each site by itself.
import type { BuildingKindDef, DepositDef, RecipeDef } from "@rc/content";
import { NO_ENTITY, idOfSlot } from "../../entities/stores";
import type { SystemDef } from "../../kernel/scheduler";
import type { SimContext } from "../../kernel/state";
import { footprintDistance } from "../city/rules";
import type { HillsState } from "./hills-state";

/** What the questions about the ground need: a check before anything is placed has no context of a step. */
type Ground = Pick<SimContext, "state" | "content">;

/** The deposit a site works in, or null for a kind whose ground never runs out. */
export function depositOf(ctx: Ground, kind: BuildingKindDef): DepositDef | null {
  const kinds = ctx.content.deposits?.kinds;
  if (kinds === undefined || kind.site === null || kind.producer === null) return null;
  for (let i = 0; i < kinds.length; i++) if (kind.site.resources.indexOf((kinds[i] as DepositDef).resource) >= 0) return kinds[i] as DepositDef;
  return null;
}

/** Where the row of a tile stands in the list, or, below zero, minus one minus the place where it belongs. */
function rowOf(hills: HillsState, tile: number): number {
  let low = 0;
  let high = hills.ground.length >> 1;
  while (low < high) {
    const middle = (low + high) >> 1;
    const at = hills.ground[middle * 2] as number;
    if (at === tile) return middle;
    if (at < tile) low = middle + 1;
    else high = middle;
  }
  return -1 - low;
}

/** Units left in a tile of a deposit. The caller has made sure that the resource lies there. */
function leftIn(hills: HillsState, tile: number, deposit: DepositDef): number {
  const row = rowOf(hills, tile);
  return row < 0 ? deposit.perTile : (hills.ground[row * 2 + 1] as number);
}

function setLeft(hills: HillsState, tile: number, units: number): void {
  const row = rowOf(hills, tile);
  if (row >= 0) {
    hills.ground[row * 2 + 1] = units;
    return;
  }
  const at = (-1 - row) * 2;
  const grown = new Int32Array(hills.ground.length + 2);
  grown.set(hills.ground.subarray(0, at));
  grown[at] = tile;
  grown[at + 1] = units;
  grown.set(hills.ground.subarray(at), at + 2);
  hills.ground = grown;
}

/** Units left on one tile of the map: null where nothing lies that runs out. */
export function groundLeft(ctx: Ground, tile: number): { readonly left: number; readonly full: number } | null {
  const { state, content } = ctx;
  const id = state.resourceIds[(state.grid.layers.resource[tile] as number) - 1];
  const deposit = id === undefined ? undefined : content.deposits?.kinds.find((kind) => kind.resource === id);
  return deposit === undefined ? null : { left: leftIn(state.hills, tile, deposit), full: deposit.perTile };
}

/** Calls `visit` with every tile of the deposit in reach of a footprint, the nearest first, of equally near ones the lowest; stops when it returns false. */
function eachTile(ctx: Ground, kind: BuildingKindDef, deposit: DepositDef, x: number, y: number, w: number, h: number, visit: (tile: number) => boolean): void {
  const { grid, resourceIds } = ctx.state;
  const lies = resourceIds.indexOf(deposit.resource) + 1;
  const reach = kind.site?.distance ?? 0;
  if (lies === 0) return;
  for (let d = 0; d <= reach; d++) {
    const x1 = x + w - 1 + d >= grid.width ? grid.width - 1 : x + w - 1 + d;
    const y1 = y + h - 1 + d >= grid.height ? grid.height - 1 : y + h - 1 + d;
    for (let ty = y - d < 0 ? 0 : y - d; ty <= y1; ty++) {
      for (let tx = x - d < 0 ? 0 : x - d; tx <= x1; tx++) {
        const tile = ty * grid.width + tx;
        if (grid.layers.resource[tile] !== lies || footprintDistance(tx, ty, 1, 1, x, y, w, h) !== d) continue;
        if (!visit(tile)) return;
      }
    }
  }
}

/** Units left in reach of a footprint of a kind, or -1 for a kind whose ground never runs out. */
export function leftInReach(ctx: Ground, kind: BuildingKindDef, x: number, y: number, w: number, h: number): number {
  const deposit = depositOf(ctx, kind);
  if (deposit === null) return -1;
  let units = 0;
  eachTile(ctx, kind, deposit, x, y, w, h, (tile) => {
    units += leftIn(ctx.state.hills, tile, deposit);
    return true;
  });
  return units;
}

/** The same for a standing building. */
export function leftFor(ctx: SimContext, slot: number, kind: BuildingKindDef): number {
  const b = ctx.state.buildings;
  return leftInReach(ctx, kind, b.x[slot] as number, b.y[slot] as number, b.w[slot] as number, b.h[slot] as number);
}

/** Units a site takes in a year of work with every hand. */
export function yearlyTake(ctx: SimContext, recipe: RecipeDef): number {
  const { daysPerMonth, months } = ctx.content.calendar;
  return ((daysPerMonth * months.length * recipe.output.units) / recipe.cycleDays) | 0;
}

/** Units below which a site is said to run low. */
export function lowMark(ctx: SimContext, recipe: RecipeDef): number {
  return yearlyTake(ctx, recipe) * (ctx.content.deposits?.lowYears ?? 0);
}

/** Takes the output of a cycle out of the ground. The caller has made sure that so much is left (production.ts). */
export function takeFromGround(ctx: SimContext, slot: number, kind: BuildingKindDef, recipe: RecipeDef): void {
  const deposit = depositOf(ctx, kind);
  if (deposit === null) return;
  const { hills, buildings: b } = ctx.state;
  const before = leftFor(ctx, slot, kind);
  const { units } = recipe.output;
  let owed = units;
  eachTile(ctx, kind, deposit, b.x[slot] as number, b.y[slot] as number, b.w[slot] as number, b.h[slot] as number, (tile) => {
    const left = leftIn(hills, tile, deposit);
    const take = left < owed ? left : owed;
    if (take > 0) setLeft(hills, tile, left - take);
    owed -= take;
    return owed > 0;
  });
  const after = before - units;
  const low = lowMark(ctx, recipe);
  if (after < units) ctx.events.push({ kind: "siteEmpty", id: idOfSlot(b, slot), x: b.x[slot] as number, y: b.y[slot] as number, good: recipe.output.good });
  else if (before >= low && after < low) ctx.events.push({ kind: "siteLow", id: idOfSlot(b, slot), x: b.x[slot] as number, y: b.y[slot] as number, good: recipe.output.good, left: after });
}

function growBack(ctx: SimContext): void {
  const { state, content } = ctx;
  const { hills, grid } = state;
  if (content.deposits === null || hills.ground.length === 0) return;
  const month = (state.tick / (content.calendar.daysPerMonth * content.calendar.ticksPerDay)) | 0;
  let kept = 0;
  for (let i = 0; i < hills.ground.length; i += 2) {
    const tile = hills.ground[i] as number;
    let left = hills.ground[i + 1] as number;
    const id = state.resourceIds[(grid.layers.resource[tile] as number) - 1];
    const deposit = content.deposits.kinds.find((kind) => kind.resource === id);
    if (deposit === undefined) continue;
    if (deposit.regrowMonths > 0 && month % deposit.regrowMonths === 0 && grid.layers.occupant[tile] === NO_ENTITY) left += 1;
    if (left >= deposit.perTile) continue;
    hills.ground[kept] = tile;
    hills.ground[kept + 1] = left;
    kept += 2;
  }
  if (kept < hills.ground.length) hills.ground = hills.ground.slice(0, kept);
}

export const groundMonthSystem: SystemDef<SimContext> = { id: "ground.month", cadence: "monthly", staggered: false, run: growBack };
