// Houses (PRD 7.1 and 8.4; FR-HOUS-03 to 08).
//
// "housing.evaluate" checks every house once a month, staggered by building slot so that
// the work is spread over the month. One check does, in this order:
//
//  1. NEEDS OF THE PRESENT TIER. If one is unmet the fall counter goes up by one, the
//     house remembers which need fails (the warning of FR-HOUS-05), and at
//     `fallGraceMonths` checks in a row the house falls one tier; residents over the lower
//     tier's capacity leave as a walking family. If all are met the fall counter is cleared.
//  2. NEEDS OF THE NEXT TIER, only when step 1 found nothing unmet: if all are met the rise
//     counter goes up by one and at `riseDelayMonths` in a row the house rises one tier;
//     otherwise the rise counter is cleared. A house changes at most one tier per check.
//     Where the town gathers tax (town rules) the delay goes by the tax step, and above some
//     step no house rises at all: `riseDelay`. The counter is then cleared too, so lowering
//     the tax for one month gains nothing.
//  3. ABANDONING. A house with neither water nor food counts a month; at `abandonMonths`
//     in a row its residents leave and the lot stands vacant (it is never deleted).
//  4. EATING. The house then eats: `residents` resident-months of food, taken evenly from
//     the food kinds in its larder, and as much of every household good its tier uses.
//  5. BIRTHS AND FAREWELLS, only in a town that raises its own (systems/families/months.ts). There a
//     house that falls also keeps a few people more than its places, as its children did before.
//
// Needs are checked BEFORE the house eats, so food that came this month counts this month.
// The larder is held in resident-months (kernel/state.ts, `stock`): a unit of food is
// `foodResidentsPerUnitMonth` of them, so a month's eating is a whole number for any house.
//
// A need is one of HOUSE_NEEDS, in the order they are checked. `houseNeeds` gives the same
// answers line by line for the inspector ("missing for next tier", SIM-M15).
import { RUIN_RUBBLE } from "../../entities/buildings";
import type { ContentDb, HousingTierDef } from "@rc/content";
import { idOfSlot } from "../../entities/stores";
import { clearWideRow } from "../../entities/tables";
import { chance, rngStreamIndex } from "../../kernel/rng";
import type { SystemDef } from "../../kernel/scheduler";
import type { SimContext } from "../../kernel/state";
import { MODE_LAND } from "../../routing/route";
import { larderHasFood } from "../city/census";
import { spawnWalker } from "../city/entities";
import { accessTileOf, houseWater, kindOf } from "../city/rules";
import { mayStay, mouthsOf, moveOut } from "../families/ages";
import { monthOfHouse } from "../families/months";
import { ANNAL_FIELDS, ANNAL_LEFT_BOTH, ANNAL_LEFT_FALL, ANNAL_LEFT_HUNGER, ANNAL_LEFT_THIRST, tally } from "../mission/annals";
import type { LeaveCause } from "../mission/annals";
import { fallGrace } from "../keepers/boons";
import { keepersAt } from "../keepers/tended";
import { WALKER_LEAVE, sendOnRoute } from "../walkers/tasks";

const EVENTS_STREAM = rngStreamIndex("events");

/** What a house can lack (text keys), in the order the needs are checked. */
export const HOUSE_NEEDS = [
  "need.desirability",
  "need.water",
  "need.food",
  "need.good",
  "need.service",
  "need.worship",
  "need.tierLimit",
] as const;
export type HouseNeed = (typeof HOUSE_NEEDS)[number];
const NEED_DESIRABILITY = 1;
const NEED_WATER = 2;
const NEED_FOOD = 3;
const NEED_GOOD = 4;
const NEED_SERVICE = 5;
const NEED_WORSHIP = 6;
const NEED_TIER_LIMIT = 7;

/** One line of a tier's checklist. */
export interface NeedLine {
  readonly need: HouseNeed;
  readonly met: boolean;
  /** What the house has and what the tier asks: a level, a count, or 1 and 0 for "has it or not". */
  readonly have: number;
  readonly want: number;
  /** Index into ContentDb.goods for "need.good", else -1. */
  readonly good: number;
  /** Index into ContentDb.services for "need.service", else -1. */
  readonly service: number;
}

/** The best desirability under a building's footprint: what a house counts for its needs. */
export function desirabilityOf(ctx: SimContext, slot: number): number {
  const b = ctx.state.buildings;
  const grid = ctx.state.grid;
  const layer = grid.layers.desirability;
  const x = b.x[slot] as number;
  const y = b.y[slot] as number;
  let best = -0x8000;
  for (let ty = y; ty < y + (b.h[slot] as number); ty++) {
    for (let tx = x; tx < x + (b.w[slot] as number); tx++) {
      const value = layer[ty * grid.width + tx] as number;
      if (value > best) best = value;
    }
  }
  return best;
}

/** Number of food kinds a house's larder holds. */
export function foodKindsHeld(ctx: SimContext, slot: number): number {
  const goods = ctx.content.goods;
  const stock = ctx.state.stock;
  const row = slot * stock.width;
  let kinds = 0;
  for (let g = 0; g < goods.length; g++) {
    if (goods[g]?.category === "food" && (stock.data[row + g] as number) > 0) kinds++;
  }
  return kinds;
}

/**
 * Walks the needs of a tier for one house in the fixed order. With `lines` every need is
 * appended as a line; without, the walk stops at the first unmet need. Returns the code of
 * the first unmet need (an index into HOUSE_NEEDS plus one), or 0.
 */
function walkNeeds(ctx: SimContext, slot: number, tierIndex: number, isNext: boolean, lines: NeedLine[] | null): number {
  const state = ctx.state;
  const tier = ctx.content.housing.tiers[tierIndex] as HousingTierDef;
  let first = 0;
  const note = (code: number, met: boolean, have: number, want: number, good: number, service: number): boolean => {
    if (!met && first === 0) first = code;
    if (lines !== null) lines.push({ need: HOUSE_NEEDS[code - 1] as HouseNeed, met, have, want, good, service });
    return lines === null && !met;
  };
  if (isNext && state.maxTierPlusOne > 0 && tierIndex > state.maxTierPlusOne - 1) {
    if (note(NEED_TIER_LIMIT, false, state.maxTierPlusOne - 1, tierIndex, -1, -1)) return first;
  }
  if (tier.minDesirability !== null) {
    const have = desirabilityOf(ctx, slot);
    if (note(NEED_DESIRABILITY, have >= tier.minDesirability, have, tier.minDesirability, -1, -1)) return first;
  }
  if (tier.waterLevel > 0) {
    const have = houseWater(ctx, slot);
    if (note(NEED_WATER, have >= tier.waterLevel, have, tier.waterLevel, -1, -1)) return first;
  }
  if (tier.foodKinds > 0) {
    const have = foodKindsHeld(ctx, slot);
    if (note(NEED_FOOD, have >= tier.foodKinds, have, tier.foodKinds, -1, -1)) return first;
  }
  const row = slot * state.stock.width;
  for (let i = 0; i < tier.goods.length; i++) {
    const good = tier.goods[i] as number;
    const have = (state.stock.data[row + good] as number) > 0 ? 1 : 0;
    if (note(NEED_GOOD, have === 1, have, 1, good, -1)) return first;
  }
  const timers = slot * state.serviceUntil.width;
  for (let i = 0; i < tier.services.length; i++) {
    const service = tier.services[i] as number;
    const have = (state.serviceUntil.data[timers + service] as number) > state.tick ? 1 : 0;
    if (note(NEED_SERVICE, have === 1, have, 1, -1, service)) return first;
  }
  // Worship is counted per Keeper, and no tier asks for more Keepers than have arrived. Where none has, the
  // need stays unmet: a town without Keepers has no house of such a tier.
  if (tier.worship > 0) {
    const arrived = state.keepers.length;
    const want = arrived > 0 && arrived < tier.worship ? arrived : tier.worship;
    const have = keepersAt(ctx, slot);
    note(NEED_WORSHIP, have >= want, have, want, -1, -1);
  }
  return first;
}

/** The first need of a tier a house does not meet, as an index into HOUSE_NEEDS plus one; 0 = all met. */
export function firstUnmetNeed(ctx: SimContext, slot: number, tierIndex: number, isNext: boolean): number {
  return walkNeeds(ctx, slot, tierIndex, isNext, null);
}

/** The whole checklist of a tier for one house. `isNext` adds the mission's tier limit. */
export function houseNeeds(ctx: SimContext, slot: number, tierIndex: number, isNext: boolean): NeedLine[] {
  const lines: NeedLine[] = [];
  walkNeeds(ctx, slot, tierIndex, isNext, lines);
  return lines;
}

/** True when a household good is on the list of a house's tier or of the next one: a vendor leaves it there (food goes to every house). */
export function isUsedBy(ctx: SimContext, slot: number, good: number): boolean {
  const tiers = ctx.content.housing.tiers;
  const tier = ctx.state.buildings.tier[slot] as number;
  return (tiers[tier]?.goods.indexOf(good) ?? -1) >= 0 || (tiers[tier + 1]?.goods.indexOf(good) ?? -1) >= 0;
}

/** Resident-months one unit of a good is worth in a larder. */
export function larderPerUnit(content: ContentDb, good: number): number {
  return content.goods[good]?.category === "food" ? content.housing.foodResidentsPerUnitMonth : content.housing.goodResidentsPerUnitMonth;
}

/** Monthly checks in a row a house must pass before it rises, or -1 while the tax lets no house rise (FR-HOUS-05). */
export function riseDelay(ctx: SimContext): number {
  const town = ctx.content.town;
  return town === null ? ctx.content.housing.riseDelayMonths : (town.riseDelayByTaxStep[ctx.state.taxStep] as number);
}

/** Whether a service is the water of a kind that brings it to lots nobody lives in. */
function watersEmptyLots(content: SimContext["content"], service: number): boolean {
  for (const kind of content.buildings) if (kind.watersEmptyLots && kind.service === service) return true;
  return false;
}

/** A house nobody lives in holds no larder, no service timers, no fire risk, no wear and no sickness: the last family took what was theirs and put out the hearth. Only water that is brought to empty lots too stays until it runs out. */
function emptyHouse(ctx: SimContext, slot: number): void {
  clearWideRow(ctx.state.stock, slot);
  const timers = ctx.state.serviceUntil;
  for (let v = 0; v < timers.width; v++) {
    const cell = slot * timers.width + v;
    if ((timers.data[cell] as number) <= ctx.state.tick || !watersEmptyLots(ctx.content, v)) timers.data[cell] = 0;
  }
  ctx.state.buildings.fireRisk[slot] = 0;
  ctx.state.buildings.wear[slot] = 0;
  ctx.state.buildings.sickDays[slot] = 0;
}

/**
 * Sends `people` of a house away as one walking family and takes them off its count. `cause`
 * is the counter of the annals they are written under (ANNAL_LEFT_*).
 */
export function sendAway(ctx: SimContext, slot: number, people: number, cause: number): void {
  if (people <= 0) return;
  const state = ctx.state;
  tally(state, cause, people);
  const b = state.buildings;
  moveOut(ctx, slot, people);
  b.residents[slot] = (b.residents[slot] as number) - people;
  if (b.residents[slot] === 0) emptyHouse(ctx, slot);
  ctx.events.push({ kind: "residentsChanged", id: idOfSlot(b, slot), residents: b.residents[slot] as number, change: -people, cause: ANNAL_FIELDS[cause] as LeaveCause });
  walkAway(ctx, slot, people);
}

/** People who have left a house walk to the edge of the map as one family. Taking them off its count is the caller's. */
export function walkAway(ctx: SimContext, slot: number, people: number): void {
  const state = ctx.state;
  const exit = state.exitPlusOne - 1;
  if (exit < 0) return;
  // They set out from the road tile that gives the lot its access; without one they are simply gone.
  const from = accessTileOf(ctx, slot);
  if (from < 0) return;
  const walker = spawnWalker(ctx, ctx.content.housing.migrationLeaveWalker, -1, from, 0);
  if (walker < 0) return;
  state.walkers.state[walker] = WALKER_LEAVE;
  state.walkers.amount[walker] = people;
  sendOnRoute(ctx, walker, exit, MODE_LAND);
}

function eat(ctx: SimContext, slot: number, tier: HousingTierDef): void {
  const state = ctx.state;
  const goods = ctx.content.goods;
  const data = state.stock.data;
  const row = slot * state.stock.width;
  const residents = state.buildings.residents[slot] as number;
  // Food: the month's eating is shared evenly among the kinds the larder holds.
  let need = mouthsOf(ctx, slot);
  while (need > 0) {
    let kinds = 0;
    for (let g = 0; g < goods.length; g++) if (goods[g]?.category === "food" && (data[row + g] as number) > 0) kinds++;
    if (kinds === 0) break;
    const share = need < kinds ? 1 : (need / kinds) | 0;
    for (let g = 0; g < goods.length && need > 0; g++) {
      if (goods[g]?.category !== "food") continue;
      const held = data[row + g] as number;
      if (held === 0) continue;
      const taken = held < share ? held : share;
      data[row + g] = held - taken;
      need -= taken;
    }
  }
  // Household goods: each good the tier uses, at the same rate per resident-month.
  for (let i = 0; i < tier.goods.length; i++) {
    const cell = row + (tier.goods[i] as number);
    const held = data[cell] as number;
    data[cell] = held < residents ? 0 : held - residents;
  }
}

/**
 * In a famine (a thirst) that has lasted `months`, a house without food (water) may lose one
 * family at its check. One draw per house and month, whatever it lacks, with the higher
 * chance of the two. True when a family left.
 */
function loseFamily(ctx: SimContext, slot: number, dry: boolean, hungry: boolean): boolean {
  const state = ctx.state;
  const { famine, thirst } = ctx.content.trouble;
  const byHunger = hungry && state.famineMonths >= famine.months;
  const byThirst = dry && state.thirstMonths >= thirst.months;
  if (!byHunger && !byThirst) return false;
  const hungerChance = byHunger ? famine.leaveChancePercent : 0;
  const thirstChance = byThirst ? thirst.leaveChancePercent : 0;
  if (!chance(state.rng, EVENTS_STREAM, hungerChance > thirstChance ? hungerChance : thirstChance, 100)) return false;
  const here = state.buildings.residents[slot] as number;
  const family = ctx.content.housing.migrationFamilySize;
  sendAway(ctx, slot, here < family ? here : family, byHunger ? (byThirst ? ANNAL_LEFT_BOTH : ANNAL_LEFT_HUNGER) : ANNAL_LEFT_THIRST);
  return true;
}

function evaluateHouse(ctx: SimContext, slot: number): void {
  const state = ctx.state;
  const b = state.buildings;
  const housing = ctx.content.housing;
  if ((b.residents[slot] as number) === 0) {
    // A vacant lot waits for a family at the lowest tier.
    b.tier[slot] = 0;
    b.riseCount[slot] = 0;
    b.fallCount[slot] = 0;
    b.failCode[slot] = 0;
    b.vacantMonths[slot] = 0;
    emptyHouse(ctx, slot);
    return;
  }
  // Timers that ran out go back to zero, so a house never carries a stale tick.
  const timers = state.serviceUntil;
  for (let v = 0; v < timers.width; v++) {
    const cell = slot * timers.width + v;
    if ((timers.data[cell] as number) !== 0 && (timers.data[cell] as number) <= state.tick) timers.data[cell] = 0;
  }
  const id = idOfSlot(b, slot);
  let tierIndex = b.tier[slot] as number;
  const failing = firstUnmetNeed(ctx, slot, tierIndex, false);
  if (failing !== 0) {
    b.riseCount[slot] = 0;
    b.failCode[slot] = failing;
    const count = (b.fallCount[slot] as number) + 1;
    if (count >= fallGrace(ctx) && tierIndex > 0) {
      tierIndex -= 1;
      b.tier[slot] = tierIndex;
      b.fallCount[slot] = 0;
      b.failCode[slot] = 0;
      ctx.events.push({ kind: "houseTierChanged", id, tier: tierIndex, previous: tierIndex + 1 });
      const capacity = (housing.tiers[tierIndex] as HousingTierDef).capacity;
      sendAway(ctx, slot, (b.residents[slot] as number) - capacity - mayStay(ctx, slot, capacity), ANNAL_LEFT_FALL);
    } else {
      b.fallCount[slot] = count > 250 ? 250 : count;
    }
  } else {
    b.fallCount[slot] = 0;
    b.failCode[slot] = 0;
    const next = tierIndex + 1;
    const delay = riseDelay(ctx);
    if (delay >= 0 && next < housing.tiers.length && firstUnmetNeed(ctx, slot, next, true) === 0) {
      const count = (b.riseCount[slot] as number) + 1;
      if (count >= delay) {
        tierIndex = next;
        b.tier[slot] = tierIndex;
        b.riseCount[slot] = 0;
        ctx.events.push({ kind: "houseTierChanged", id, tier: tierIndex, previous: tierIndex - 1 });
      } else {
        b.riseCount[slot] = count;
      }
    } else {
      b.riseCount[slot] = 0;
    }
  }
  const dry = houseWater(ctx, slot) === 0;
  const hungry = !larderHasFood(ctx, slot);
  if (dry && hungry) {
    const months = (b.vacantMonths[slot] as number) + 1;
    if (months >= housing.abandonMonths) {
      b.vacantMonths[slot] = 0;
      b.tier[slot] = 0;
      b.riseCount[slot] = 0;
      b.fallCount[slot] = 0;
      b.failCode[slot] = 0;
      ctx.events.push({ kind: "houseAbandoned", id });
      sendAway(ctx, slot, b.residents[slot] as number, ANNAL_LEFT_BOTH);
      return;
    }
    b.vacantMonths[slot] = months;
  } else {
    b.vacantMonths[slot] = 0;
  }
  if (loseFamily(ctx, slot, dry, hungry) && (b.residents[slot] as number) === 0) return;
  eat(ctx, slot, housing.tiers[b.tier[slot] as number] as HousingTierDef);
  monthOfHouse(ctx, slot, dry, hungry);
  if ((b.residents[slot] as number) === 0) emptyHouse(ctx, slot);
}

function evaluateHouses(ctx: SimContext, phase: number, period: number): void {
  const b = ctx.state.buildings;
  for (let i = phase; i < b.highWater; i += period) {
    if (b.alive[i] !== 1) continue;
    if (b.ruin[i] !== RUIN_RUBBLE && kindOf(ctx.content, b, i).role === "house") evaluateHouse(ctx, i);
  }
}

export const housingEvaluateSystem: SystemDef<SimContext> = { id: "housing.evaluate", cadence: "monthly", staggered: true, run: evaluateHouses };
