// Trouble of the whole town, and how a town is lost (decision D_town_lost; PRD FR-MISS-04,
// FR-HOUS-08; docs/planning/town-lost.md says why each number is what it is).
//
// "trouble.month" runs on the first tick of every month, before the month's families are
// set. It closes the month that ended (systems/mission/annals.ts) and then counts. All
// numbers are tunables of data/trouble.json.
//
//   THE TOWN STOOD. Nothing is counted until a month ends with `stoodAt` residents. From then
//   on the rule holds for good, also after the victory. It holds in real missions only: a
//   sandbox city is never lost.
//
//   FAMINE AND THIRST. A month in which fewer than `townSharePercent` of the residents have
//   food at home (water at the house) adds one to `famineMonths` (`thirstMonths`); any other
//   month sets it to 0. From the count `months` on, each house without food (water) may lose
//   a family at its monthly check (systems/housing/housing.ts). While either count runs, no
//   family comes (systems/housing/migration.ts). In a town of fewer than `fewResidents`
//   people a share says nothing, so the question is plain: does a stall stand and is there
//   food in it or in a store; does a water source reach a house that stands at a road? That
//   is what makes a rescue possible, even from nobody at all.
//
//   FEW. A month that ends with fewer than `fewResidents` residents adds one to `fewMonths`;
//   a month with that many or more sets it to 0. Two such months are passed over, neither
//   counted nor forgiven: one in which the town grew, and one after which families set out for
//   it (there are food, water, a free place and a mood they accept). Without the second a
//   rescue in the last month would come too late, because families are sent at the very
//   month's turn at which the town would be given up. At `fewMonths` of the data the town is LOST: the mission's status says so, no
//   command is taken any more and no family comes. The tick of a victory stays recorded.
//
// Every count is told as an event in the month in which it changes, so that nothing here
// comes as a surprise; `townStage` puts them all into one word.
import type { SystemDef } from "../../kernel/scheduler";
import type { SimContext, SimState } from "../../kernel/state";
import { RUIN_RUBBLE } from "../../entities/buildings";
import { emptyCensus, moodOf, takeCensus } from "../city/census";
import type { Census } from "../city/census";
import { hasRoadAccess, kindOf, maxWaterRadius, waterLevelAt } from "../city/rules";
import { ANNAL_LEFT_FIRE, closeMonth, lastMonth, residentsLastMonth } from "./annals";
import { MISSION_LOST, MISSION_MOVED_ON } from "./mission";

/** A want of the whole town. */
export type TownWant = "famine" | "thirst";

/**
 * How the town stands, in one word, from well to lost:
 *   none       nothing the whole town suffers from;
 *   trouble    a famine or a thirst is counted, or a building burns;
 *   leaving    families leave: the famine or the thirst has lasted, or fire took a home this month or last;
 *   few        fewer than `fewResidents` at a month's end;
 *   lastMonth  the town is lost at the end of this month unless it grows;
 *   lost       nobody can help it any more.
 */
export const TOWN_STAGES = ["none", "trouble", "leaving", "few", "lastMonth", "lost"] as const;
export type TownStage = (typeof TOWN_STAGES)[number];

/** True when food can reach the people: see FAMINE AND THIRST. */
export function townHasFood(ctx: SimContext, census: Census): boolean {
  const { state, content } = ctx;
  const rule = content.trouble;
  if (census.residents >= rule.fewResidents) return census.fedResidents * 100 >= rule.famine.townSharePercent * census.residents;
  const b = state.buildings;
  const stock = state.stock;
  let stall = false;
  let food = false;
  for (let i = 0; i < b.highWater && !(stall && food); i++) {
    if (b.alive[i] !== 1 || b.ruin[i] === RUIN_RUBBLE) continue;
    const kind = kindOf(content, b, i);
    if (kind.vendor === null && kind.storage === null) continue;
    if (kind.vendor !== null) stall = true;
    for (let g = 0; g < content.goods.length; g++) {
      if (content.goods[g]?.category === "food" && (stock.data[i * stock.width + g] as number) > 0) food = true;
    }
  }
  return stall && food;
}

/** True when water reaches the people: see FAMINE AND THIRST. */
export function townHasWater(ctx: SimContext, census: Census): boolean {
  const { state, content } = ctx;
  const rule = content.trouble;
  if (census.residents >= rule.fewResidents) return (census.residents - census.dryResidents) * 100 >= rule.thirst.townSharePercent * census.residents;
  const b = state.buildings;
  const radius = maxWaterRadius(content);
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] !== 1 || b.ruin[i] === RUIN_RUBBLE || kindOf(content, b, i).role !== "house" || !hasRoadAccess(ctx, i)) continue;
    if (waterLevelAt(state, content, b.x[i] as number, b.y[i] as number, b.w[i] as number, b.h[i] as number, radius) > 0) return true;
  }
  return false;
}

/** True when no family would come to the town as counted, whatever its mood. */
export function newcomersStayAway(ctx: SimContext, census: Census): boolean {
  const state = ctx.state;
  if (state.missionStatus === MISSION_LOST) return true;
  return state.townStood === 1 && !(townHasFood(ctx, census) && townHasWater(ctx, census));
}

/** True when at least one family sets out for the town as counted (systems/housing/migration.ts has the number). */
function familiesSetOut(ctx: SimContext, census: Census): boolean {
  return census.vacancy > 0 && moodOf(ctx.content, census).total >= ctx.content.housing.migrationMinMood && !newcomersStayAway(ctx, census);
}

function countWant(ctx: SimContext, want: TownWant, before: number, met: boolean): number {
  if (met && before === 0) return 0;
  const rule = ctx.content.trouble[want];
  const months = met ? 0 : before + 1;
  ctx.events.push({ kind: "townWant", want, months, monthsUntilLeaving: met || months >= rule.months ? 0 : rule.months - months });
  return months;
}

const census = emptyCensus();

function turnMonth(ctx: SimContext): void {
  const state = ctx.state;
  // The city's first tick has no month before it.
  if (state.tick === state.startTick) return;
  const rule = ctx.content.trouble;
  const before = residentsLastMonth(state);
  takeCensus(ctx, census);
  closeMonth(ctx, census);
  if (state.sandbox === 1 || state.missionStatus === MISSION_LOST || state.missionStatus === MISSION_MOVED_ON) return;
  const residents = census.residents;
  if (state.townStood === 0) {
    if (residents < rule.stoodAt) return;
    state.townStood = 1;
  }
  state.famineMonths = countWant(ctx, "famine", state.famineMonths, townHasFood(ctx, census));
  state.thirstMonths = countWant(ctx, "thirst", state.thirstMonths, townHasWater(ctx, census));
  if (residents >= rule.fewResidents) {
    if (state.fewMonths === 0) return;
    state.fewMonths = 0;
  } else if (state.fewMonths === 0 || (residents <= before && !familiesSetOut(ctx, census))) state.fewMonths += 1;
  else return;
  ctx.events.push({ kind: "townFew", months: state.fewMonths, monthsLeft: state.fewMonths === 0 ? 0 : rule.fewMonths - state.fewMonths, residents });
  if (state.fewMonths < rule.fewMonths) return;
  state.missionStatus = MISSION_LOST;
  ctx.events.push({ kind: "townLost", tick: state.tick, residents });
}

export const troubleMonthSystem: SystemDef<SimContext> = { id: "trouble.month", cadence: "monthly", staggered: false, run: turnMonth };

/** How the town stands now (see TOWN_STAGES). */
export function townStage(ctx: SimContext): TownStage {
  const state: SimState = ctx.state;
  const rule = ctx.content.trouble;
  if (state.missionStatus === MISSION_LOST) return "lost";
  if (state.fewMonths >= rule.fewMonths - 1) return "lastMonth";
  if (state.fewMonths > 0) return "few";
  if (state.famineMonths >= rule.famine.months || state.thirstMonths >= rule.thirst.months
    || (state.annalNow[ANNAL_LEFT_FIRE] as number) > 0 || lastMonth(state, ANNAL_LEFT_FIRE, 0) > 0) return "leaving";
  if (state.famineMonths > 0 || state.thirstMonths > 0) return "trouble";
  const b = state.buildings;
  for (let i = 0; i < b.highWater; i++) if (b.alive[i] === 1 && b.burnDays[i] !== 0) return "trouble";
  return "none";
}
