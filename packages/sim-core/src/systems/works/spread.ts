// Silt on the fields (PRD FR-FARM-08; decision D_silt_on_the_fields). A field takes `unitsPerTile` for each of its tiles that this
// year's flood does not reach, and such a tile gains fertility the moment it has them. The tiles are served row by row from the
// north-west corner, so the units spread this year say which of them are done, and nothing is kept tile by tile.
//
// WHO GETS IT. The town has one choice: silt goes to the workshops first, or to the fields first. A field follows the town until
// the steward says otherwise at the field itself: always, or never. With the fields first every field asks and is served before
// any workshop; with the workshops first only the fields told to ask do, and they get what no workshop asks for.
//
// The silt comes like the input of a workshop (systems/goods/cartage.ts), from the yard that gathered it or from a store, in the
// months of the data and never on a field under water. A load that comes too late goes on to the next taker.
import type { SetPlotSiltCommand, SetSiltFirstCommand } from "../../api/commands";
import type { SpreadDef } from "@rc/content";
import type { SimContext } from "../../kernel/state";
import { dateAtTickInto } from "../../kernel/calendar";
import type { CalendarDate } from "../../kernel/calendar";
import type { Failure } from "../build/build";
import { fail } from "../build/build";
import { footprintUnderWater, kindOf } from "../city/rules";
import { BOOK_USED, enter } from "../goods/book";
import { standing } from "./orders";
import { COL_DOSES, COL_SILT, rowOf, setRow } from "./works-state";

const date: CalendarDate = { yearIndex: 0, monthIndex: 0, seasonIndex: 0, dayIndex: 0, dayOfYear: 0, tickOfDay: 0 };

/** Values of the column `silt`. */
const AS_TOWN = 0;
const ALWAYS = 1;
const NEVER = 2;

/** What a field of this kind takes; null for any other building and in a town without these rules. */
export function spreadOf(ctx: SimContext, slot: number): SpreadDef | null {
  return ctx.state.works.on === 0 ? null : (kindOf(ctx.content, ctx.state.buildings, slot).plot?.spread ?? null);
}

/** True when some field of this town can take silt. */
export function hasSpread(ctx: SimContext): boolean {
  if (ctx.state.works.on === 0) return false;
  const kinds = ctx.content.buildings;
  for (let k = 0; k < kinds.length; k++) if (kinds[k]?.plot?.spread !== undefined) return true;
  return false;
}

/** True while the field in a slot is to have silt, by its own word or by the town's. */
export function wantsSilt(ctx: SimContext, slot: number): boolean {
  const own = rowOf(ctx.state.works, slot, COL_SILT);
  return own === ALWAYS || (own === AS_TOWN && ctx.state.works.fieldsFirst === 1);
}

/** True for a tile this year's flood does not reach. */
function staysDry(ctx: SimContext, tile: number): boolean {
  const rules = ctx.derived.flood;
  if (rules === null) return true;
  const { terrain, height } = ctx.state.grid.layers;
  const peak = rules.lowWaterLevel + (rules.params.strengths[ctx.state.floodStrength]?.peakLevelSteps ?? 0);
  return rules.floodable[terrain[tile] as number] !== 1 || (height[tile] as number) > peak;
}

/** Tiles of a building that this year's flood does not reach; `each` is told of them in their order. */
export function dryTiles(ctx: SimContext, slot: number, each: ((tile: number, index: number) => void) | null = null): number {
  const { buildings: b, grid } = ctx.state;
  const x = b.x[slot] as number;
  const y = b.y[slot] as number;
  let count = 0;
  for (let ty = y; ty < y + (b.h[slot] as number); ty++) {
    for (let tx = x; tx < x + (b.w[slot] as number); tx++) {
      const tile = ty * grid.width + tx;
      if (!staysDry(ctx, tile)) continue;
      if (each !== null) each(tile, count);
      count += 1;
    }
  }
  return count;
}

/** True in the months in which silt may be spread. */
export function spreadSeason(ctx: SimContext, spread: SpreadDef): boolean {
  return spread.months.includes(dateAtTickInto(ctx.content.calendar, ctx.state.tick, date).monthIndex);
}

/** Units of a good the field in a slot can take now. */
export function siltRoom(ctx: SimContext, slot: number, good: number): number {
  const spread = spreadOf(ctx, slot);
  if (spread === null || spread.good !== good || !wantsSilt(ctx, slot) || !spreadSeason(ctx, spread) || footprintUnderWater(ctx.state, slot)) return 0;
  const left = dryTiles(ctx, slot) * spread.unitsPerTile - rowOf(ctx.state.works, slot, COL_DOSES);
  return left > 0 ? left : 0;
}

/** Spreads units on the field in a slot, no more than `siltRoom` said. */
export function spreadSilt(ctx: SimContext, slot: number, units: number): void {
  const spread = spreadOf(ctx, slot);
  if (spread === null) return;
  const { works, grid } = ctx.state;
  const { fertility } = grid.layers;
  const cap = ctx.derived.flood?.params.fertilityCap ?? 255;
  const before = rowOf(works, slot, COL_DOSES);
  const first = (before / spread.unitsPerTile) | 0;
  const done = ((before + units) / spread.unitsPerTile) | 0;
  dryTiles(ctx, slot, (tile, index) => {
    if (index < first || index >= done) return;
    const value = (fertility[tile] as number) + spread.fertility;
    fertility[tile] = value > cap ? cap : value;
  });
  setRow(works, slot, COL_DOSES, before + units);
  enter(ctx, BOOK_USED, spread.good, units);
}

export function setSiltFirst(ctx: SimContext, cmd: SetSiltFirstCommand): Failure | null {
  if (!hasSpread(ctx)) return fail("reject.town.noRules", -1, -1);
  ctx.state.works.fieldsFirst = cmd.fields ? 1 : 0;
  return null;
}

/** A field told what the town says anyway follows the town again. */
export function setPlotSilt(ctx: SimContext, cmd: SetPlotSiltCommand): Failure | null {
  if (!hasSpread(ctx)) return fail("reject.town.noRules", cmd.x, cmd.y);
  const slot = standing(ctx, cmd.x, cmd.y);
  if (slot < 0 || spreadOf(ctx, slot) === null) return fail("reject.crop.noPlot", cmd.x, cmd.y);
  const { works } = ctx.state;
  setRow(works, slot, COL_SILT, cmd.spread === (works.fieldsFirst === 1) ? AS_TOWN : cmd.spread ? ALWAYS : NEVER);
  return null;
}
