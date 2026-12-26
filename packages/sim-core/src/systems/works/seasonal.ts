// The hands of the fields between harvest and sowing (PRD FR-LABR-06, FR-MONU-10; decision D_works).
//
// A field lets its hands go when its harvest is carted, and the plot remembers how many it had (`hands`). Until it is sown again they
// are offered to the works lodges first, the older lodge before the younger, in whole crews and at most `crew.seasonal` for a lodge, and
// only while the open site has work that field hands can do: every trade but Finish. Whoever is left over goes
// to the sectors in the steward's order like anybody else.
//
// WHEN THE FIELDS CALL. In the growing season no new crew is led out. A crew in the middle of a shift ends it, `crew.shiftDays` at the
// most, and its hands are free. While "fields first" stands in a lodge (it does until the steward says otherwise), the fields are
// given hands before that lodge, whatever the order of the sectors. A lodge that was told to keep its crews keeps them.
import type { WorksDef } from "@rc/content";
import { RUIN_RUBBLE } from "../../entities/buildings";
import { resolveId } from "../../entities/stores";
import { dateAtTickInto } from "../../kernel/calendar";
import type { CalendarDate } from "../../kernel/calendar";
import type { SimContext } from "../../kernel/state";
import { PLOT_IDLE, hasRoadAccess, isSwitchedOff, kindOf, openSite } from "../city/rules";
import { WALKER_FETCH, WALKER_HAUL } from "../walkers/tasks";
import { stageOf } from "./site";
import { COL_EXTRA, COL_FIELDS_LAST, COL_HANDS, COL_LABOUR, COL_SHIFT, rowOf, setRow } from "./works-state";

const date: CalendarDate = { yearIndex: 0, monthIndex: 0, seasonIndex: 0, dayIndex: 0, dayOfYear: 0, tickOfDay: 0 };

/** True in the growing season of any field of the content. */
export function fieldsCall(ctx: SimContext): boolean {
  dateAtTickInto(ctx.content.calendar, ctx.state.tick, date);
  const kinds = ctx.content.buildings;
  for (let k = 0; k < kinds.length; k++) if (kinds[k]?.plot?.growSeason === date.seasonIndex) return true;
  return false;
}

/** Hands the idle fields let go and will ask for again at the next sowing. */
export function fieldHandsFree(ctx: SimContext): number {
  const { buildings: b, works } = ctx.state;
  dateAtTickInto(ctx.content.calendar, ctx.state.tick, date);
  let hands = 0;
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] !== 1 || b.state[i] !== PLOT_IDLE || b.ruin[i] === RUIN_RUBBLE) continue;
    const { plot } = kindOf(ctx.content, b, i);
    if (plot !== null && plot.growSeason !== date.seasonIndex) hands += rowOf(works, i, COL_HANDS);
  }
  return hands;
}

/** Crews a lodge has of its own. */
export function ownCrews(ctx: SimContext, slot: number): number {
  return (kindOf(ctx.content, ctx.state.buildings, slot).workers / (ctx.content.works as WorksDef).crewSize) | 0;
}

/** Seasonal crews that cannot be let go today: in the middle of a shift, or, until the fields call, on the way with a sledge. */
function heldCrews(ctx: SimContext, slot: number, calling: boolean): number {
  const { works, buildings: b, walkers } = ctx.state;
  const rules = ctx.content.works as WorksDef;
  const own = ownCrews(ctx, slot);
  let held = 0;
  for (let c = 0; c < rules.seasonalCrews; c++) {
    const shift = rowOf(works, slot, COL_SHIFT + own + c);
    if (shift > 0 && shift < rules.shiftDays) held = c + 1;
  }
  if (calling || held === rules.seasonalCrews) return held;
  for (let w = 0; w < walkers.highWater; w++) {
    if (walkers.alive[w] !== 1 || (walkers.state[w] !== WALKER_FETCH && walkers.state[w] !== WALKER_HAUL)) continue;
    const c = (walkers.stepsLeft[w] as number) - own;
    if (c >= held && resolveId(b, (walkers.ownerPlusOne[w] as number) - 1) === slot) held = c + 1;
  }
  return held;
}

/** Says for every lodge how many seasonal crews it leads today; `workforce` bounds them all. Part of the daily sharing of hands (systems/city/labour.ts). */
export function shareFieldHands(ctx: SimContext, workforce: number): void {
  const { state, content } = ctx;
  const { works, buildings: b } = state;
  const rules = content.works;
  if (works.on === 0 || rules === null) return;
  const calling = fieldsCall(ctx);
  const free = calling ? 0 : fieldHandsFree(ctx);
  let hands = free < workforce ? free : workforce;
  const site = openSite(ctx);
  const stage = site < 0 ? null : stageOf(ctx, site);
  const wanted = stage !== null && stage.trade !== "finish" && rowOf(works, site, COL_LABOUR) < stage.labour;
  // The older lodge first, then the lower slot: each turn takes the oldest one after the last.
  for (let last = -1; ;) {
    let slot = -1;
    for (let i = 0; i < b.highWater; i++) {
      if (b.alive[i] !== 1 || kindOf(content, b, i).role !== "lodge") continue;
      const after = last < 0 || (b.builtDay[i] as number) > (b.builtDay[last] as number) || (b.builtDay[i] === b.builtDay[last] && i > last);
      if (after && (slot < 0 || (b.builtDay[i] as number) < (b.builtDay[slot] as number))) slot = i;
    }
    if (slot < 0) return;
    last = slot;
    let crews = 0;
    if (wanted && hasRoadAccess(ctx, slot) && !isSwitchedOff(ctx, slot)) {
      if (!calling) crews = (hands / rules.crewSize) | 0;
      else if (rowOf(works, slot, COL_FIELDS_LAST) === 1) crews = rowOf(works, slot, COL_EXTRA);
      if (crews > rules.seasonalCrews) crews = rules.seasonalCrews;
    }
    const held = heldCrews(ctx, slot, calling);
    if (held > crews) crews = held;
    hands -= crews * rules.crewSize;
    if (hands < 0) hands = 0;
    setRow(works, slot, COL_EXTRA, crews);
  }
}

/** True when a lodge that was told to keep its field crews in the growing season does keep some. */
export function handsKeptFromFields(ctx: SimContext): boolean {
  const { works, buildings: b } = ctx.state;
  if (works.on === 0 || !fieldsCall(ctx)) return false;
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] === 1 && rowOf(works, i, COL_FIELDS_LAST) === 1 && rowOf(works, i, COL_EXTRA) > 0) return true;
  }
  return false;
}
