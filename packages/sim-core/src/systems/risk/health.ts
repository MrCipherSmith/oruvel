// The health of a town, sickness and the healer (PRD 7.11; FR-RISK-06, 07; decision D_m2_risks).
//
// WHERE THE RULE HOLDS (`sicknessOn`). In content with the rules of data/risk-2.json, in a city that may
// build a healer's hut, once the town has stood (`townStood`: 60 residents at a month's end). A
// hamlet is spared: its first ring goes for water and bread. A sandbox city is spared as well.
//
// THE SCORE (`healthOf`) runs from 0 to 100 and is the sum of four parts, each a share of its points:
//   healer  residents of houses in a healer's care / residents;
//   water   the water level of the house, up to `goodWaterLevel`, over all residents;
//   food    kinds of food in the larder, up to `goodFoodKinds`, over all residents. Where the mission
//           lets the town grow or make fewer kinds than that, as many as there can be are enough;
//   room    free places in lived-in houses and vacant lots, up to `roomPercent` of all places.
// It is counted when it is asked for and never stored.
//
// NOTICE. "health.month" (first tick of a month) looks at the score. A month that ends below `sickBelow`
// adds one to `lowHealthMonths`, any other sets it to 0, and each change is told ("townHealth"), so
// that the first sick house never comes unannounced: from the count `noticeMonths` on
// a house may fall sick.
//
// FALLING SICK. "health.check" (monthly, staggered by building slot): while the count has reached
// `noticeMonths`, a lived-in house that no healer has passed lately falls sick with the chance
// `sickChancePercent`. A house in a healer's care never does, by this way or by the next.
//
// A SICK HOUSE. "health.day" (first tick of a day) counts its days down. Its people do not work
// (systems/city/census.ts) and vendors pass it by (systems/walkers). On each day, before its count
// goes down, it may pass the sickness on to each house that touches its footprint by an edge and has
// no healer's care, with the chance `spreadPerThousand` in a thousand. A house that fell sick
// today passes nothing on before tomorrow. Where the town has the boon for it (systems/keepers/boons.ts) a house that falls sick is
// spared a part of the days.
//
// THE CAP. A house falls sick, by itself or from a neighbour, only while no more than
// `maxSickPercent` of the lived-in houses would then be sick. Under ten homes that is none.
//
// BEDS (decision D_hill_rules). A working building with `beds` (the House of healing) takes in that many sick houses within the reach of its
// round: those with the fewest days left first, then the lower slot, so that a bed is soon free again. Two such buildings
// never count one house twice. A house with a bed counts two days down in one, and nobody leaves it when that is over.
//
// THE HEALER. The first visit to a sick house takes `visitSavesDays` off; what is left of the sickness
// runs out with nobody leaving. Whether a healer came needs no mark: the care lasts longer than any
// sickness (the content checks it), so a house still in care at the end has been visited. Where
// nobody came, `leavePercent` of the residents, one at least, leave when it is over.
import { RUIN_RUBBLE } from "../../entities/buildings";
import { NO_ENTITY, idOfSlot, resolveId } from "../../entities/stores";
import { mulDiv } from "../../kernel/fixed";
import { chance, rngStreamIndex } from "../../kernel/rng";
import type { SystemDef } from "../../kernel/scheduler";
import type { SimContext } from "../../kernel/state";
import { accessTileOf, houseWater, isWorking, kindOf } from "../city/rules";
import { foodKindsHeld, sendAway } from "../housing/housing";
import { boonNow } from "../keepers/boons";
import { roadStepsFrom, stepsToFootprint } from "../walkers/round";
import { ANNAL_FELL_SICK, ANNAL_LEFT_SICK, tally } from "../mission/annals";
import { MISSION_LOST, MISSION_MOVED_ON, buildingAllowed, serviceAllowed } from "../mission/mission";

const EVENTS_STREAM = rngStreamIndex("events");

/** True in a town whose houses may fall sick: see WHERE THE RULE HOLDS. */
export function sicknessOn(ctx: SimContext): boolean {
  const { content, state } = ctx;
  return content.townRisk !== null && content.town !== null && state.townStood === 1 && serviceAllowed(ctx, content.town.healService);
}

/** True while a house is in a healer's care. */
export function inCare(ctx: SimContext, slot: number): boolean {
  const town = ctx.content.town;
  const timers = ctx.state.serviceUntil;
  return town !== null && (timers.data[slot * timers.width + town.healService] as number) > ctx.state.tick;
}

/** The score and its parts, which always sum to it. */
export interface Health {
  total: number;
  healer: number;
  water: number;
  food: number;
  room: number;
}

export function emptyHealth(): Health {
  return { total: 0, healer: 0, water: 0, food: 0, room: 0 };
}

/** Kinds of food the buildings this city may place can grow or make. */
function foodKindsWithin(ctx: SimContext): number {
  const { content, state } = ctx;
  let kinds = 0;
  for (let g = 0; g < content.goods.length; g++) {
    if (content.goods[g]?.category !== "food") continue;
    let comes = false;
    for (let k = 0; k < content.buildings.length && !comes; k++) {
      const kind = content.buildings[k];
      if (kind === undefined || !buildingAllowed(state, k)) continue;
      const crops = kind.plot?.crops ?? [];
      for (let c = 0; c < crops.length; c++) if (crops[c]?.good === g) comes = true;
      const recipes = kind.producer?.recipes ?? [];
      for (let r = 0; r < recipes.length; r++) if (recipes[r]?.output.good === g) comes = true;
    }
    if (comes) kinds++;
  }
  return kinds;
}

/** The health of the town as it stands, written into `out`. Without residents, or without the rules, every part is 0. */
export function healthOf(ctx: SimContext, out: Health): Health {
  const { content, state } = ctx;
  out.total = 0;
  out.healer = 0;
  out.water = 0;
  out.food = 0;
  out.room = 0;
  if (content.townRisk === null) return out;
  const rules = content.townRisk.health;
  const within = foodKindsWithin(ctx);
  const enoughKinds = within < rules.goodFoodKinds ? (within < 1 ? 1 : within) : rules.goodFoodKinds;
  const b = state.buildings;
  const tiers = content.housing.tiers;
  let residents = 0;
  let places = 0;
  let cared = 0;
  let water = 0;
  let food = 0;
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] !== 1 || b.ruin[i] === RUIN_RUBBLE || kindOf(content, b, i).role !== "house") continue;
    const here = b.residents[i] as number;
    places += tiers[b.tier[i] as number]?.capacity ?? 0;
    if (here === 0) continue;
    residents += here;
    if (inCare(ctx, i)) cared += here;
    const level = houseWater(ctx, i);
    water += here * (level < rules.goodWaterLevel ? level : rules.goodWaterLevel);
    const kinds = foodKindsHeld(ctx, i);
    food += here * (kinds < enoughKinds ? kinds : enoughKinds);
  }
  if (residents === 0) return out;
  out.healer = ((rules.healerPoints * cared) / residents) | 0;
  out.water = ((rules.waterPoints * water) / (residents * rules.goodWaterLevel)) | 0;
  out.food = ((rules.foodPoints * food) / (residents * enoughKinds)) | 0;
  // Free places in hundredths of a percent of all, against those that bring the full points.
  const free = places > residents ? (((places - residents) * 10000) / places) | 0 : 0;
  const enough = rules.roomPercent * 100;
  out.room = ((rules.roomPoints * (free < enough ? free : enough)) / enough) | 0;
  out.total = out.healer + out.water + out.food + out.room;
  return out;
}

/** Homes that are lived in, and those of them that are sick. */
export function countHomes(ctx: SimContext, out: { homes: number; sick: number }): void {
  const b = ctx.state.buildings;
  out.homes = 0;
  out.sick = 0;
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] !== 1 || b.residents[i] === 0) continue;
    out.homes++;
    if (b.sickDays[i] !== 0) out.sick++;
  }
}

/** The most homes that may be sick at once in a town of so many. */
export function sickLimit(ctx: SimContext, homes: number): number {
  return ((homes * (ctx.content.townRisk?.health.maxSickPercent ?? 0)) / 100) | 0;
}

const counted = { homes: 0, sick: 0 };

/** True when one more home may fall sick. */
function roomForOneMore(ctx: SimContext): boolean {
  countHomes(ctx, counted);
  return counted.sick < sickLimit(ctx, counted.homes);
}

/** True for a home that could fall sick: people live in it, it is well, does not burn, and no healer has passed lately. */
function mayFallSick(ctx: SimContext, slot: number): boolean {
  const b = ctx.state.buildings;
  return b.alive[slot] === 1 && b.ruin[slot] !== RUIN_RUBBLE && kindOf(ctx.content, b, slot).role === "house" && (b.residents[slot] as number) > 0
    && b.sickDays[slot] === 0 && b.burnDays[slot] === 0 && !inCare(ctx, slot);
}

function fallSick(ctx: SimContext, slot: number, spreadFrom: number): void {
  const state = ctx.state;
  const b = state.buildings;
  const days = ctx.content.townRisk?.health.sickDays ?? 0;
  const spared = mulDiv(days, boonNow(ctx, "sickness"), 100);
  b.sickDays[slot] = spared < days ? days - spared : 1;
  tally(state, ANNAL_FELL_SICK, 1);
  ctx.events.push({
    kind: "houseSick", id: idOfSlot(b, slot), x: b.x[slot] as number, y: b.y[slot] as number,
    residents: b.residents[slot] as number, days: b.sickDays[slot] as number, spreadFrom,
  });
}

const health = emptyHealth();

function turnMonth(ctx: SimContext): void {
  const { state, content } = ctx;
  if (content.townRisk === null || state.tick === state.startTick || state.missionStatus === MISSION_LOST || state.missionStatus === MISSION_MOVED_ON) return;
  const rules = content.townRisk.health;
  const low = sicknessOn(ctx) && healthOf(ctx, health).total < rules.sickBelow;
  const before = state.lowHealthMonths;
  if (!low && before === 0) return;
  const months = low ? before + 1 : 0;
  state.lowHealthMonths = months;
  if (low && months > rules.noticeMonths) return;
  ctx.events.push({ kind: "townHealth", score: health.total, months, monthsUntilSick: low ? rules.noticeMonths - months : 0 });
}

function checkHouses(ctx: SimContext, phase: number, period: number): void {
  const rules = ctx.content.townRisk?.health;
  const state = ctx.state;
  if (rules === undefined || state.lowHealthMonths < rules.noticeMonths || !sicknessOn(ctx)) return;
  for (let i = phase; i < state.buildings.highWater; i += period) {
    if (mayFallSick(ctx, i) && roomForOneMore(ctx) && chance(state.rng, EVENTS_STREAM, rules.sickChancePercent, 100)) fallSick(ctx, i, NO_ENTITY);
  }
}

/** Ids of the houses sick when the day began, and of the neighbours one of them was already tried on. */
let sick = new Int32Array(16);
let tried = new Int32Array(64);

/** Tries to pass the sickness of `slot` on to the house on tile (x, y), once per neighbour. Returns the new count of tried neighbours. */
function tryPassOn(ctx: SimContext, slot: number, x: number, y: number, count: number, perThousand: number): number {
  const { grid, buildings: b, rng } = ctx.state;
  if (x < 0 || y < 0 || x >= grid.width || y >= grid.height) return count;
  const id = grid.layers.occupant[y * grid.width + x] as number;
  if (id === NO_ENTITY) return count;
  for (let k = 0; k < count; k++) if (tried[k] === id) return count;
  if (count === tried.length) {
    const grown = new Int32Array(count * 2);
    grown.set(tried);
    tried = grown;
  }
  tried[count] = id;
  const other = resolveId(b, id);
  if (other >= 0 && mayFallSick(ctx, other) && roomForOneMore(ctx) && chance(rng, EVENTS_STREAM, perThousand, 1000)) fallSick(ctx, other, idOfSlot(b, slot));
  return count + 1;
}

/** The sickness of a house is over: `visited` when a healer came in its time. */
function recover(ctx: SimContext, slot: number, visited: boolean): void {
  const b = ctx.state.buildings;
  const residents = b.residents[slot] as number;
  const share = visited ? 0 : ((residents * (ctx.content.townRisk?.health.leavePercent ?? 0)) / 100) | 0;
  const left = visited || residents === 0 ? 0 : share < 1 ? 1 : share;
  b.sickDays[slot] = 0;
  ctx.events.push({ kind: "houseWell", id: idOfSlot(b, slot), x: b.x[slot] as number, y: b.y[slot] as number, healed: visited, left });
  sendAway(ctx, slot, left, ANNAL_LEFT_SICK);
}

/** Ids of the sick houses that have a bed today, and scratch for the roads around a House of healing. */
let beds = new Int32Array(16);
let steps = new Int16Array(0);
let queue = new Int32Array(0);

/** BEDS: shares the beds out among the first `count` of `sick`. Returns how many have one. */
function fillBeds(ctx: SimContext, count: number): number {
  const { buildings: b, grid } = ctx.state;
  if (beds.length < count) beds = new Int32Array(count * 2);
  let taken = 0;
  for (let h = 0; h < b.highWater; h++) {
    if (b.alive[h] !== 1) continue;
    const { beds: places, patrol } = kindOf(ctx.content, b, h);
    if (places === 0 || patrol === null || b.ruin[h] === RUIN_RUBBLE || !isWorking(ctx, h)) continue;
    const tiles = grid.width * grid.height;
    if (steps.length !== tiles) {
      steps = new Int16Array(tiles);
      queue = new Int32Array(tiles);
    }
    roadStepsFrom(ctx, accessTileOf(ctx, h), steps, queue);
    for (let free = places; free > 0; free--) {
      let best = -1;
      for (let k = 0; k < count; k++) {
        const house = resolveId(b, sick[k] as number);
        if (house < 0 || (best >= 0 && (b.sickDays[house] as number) >= (b.sickDays[best] as number))) continue;
        let given = false;
        for (let i = 0; i < taken && !given; i++) given = beds[i] === sick[k];
        if (given) continue;
        const way = stepsToFootprint(steps, grid.width, grid.height, b.x[house] as number, b.y[house] as number, b.w[house] as number, b.h[house] as number, ctx.content.walkers.serviceRadius);
        if (way >= 0 && way <= patrol.stepBudget) best = house;
      }
      if (best < 0) break;
      beds[taken++] = idOfSlot(b, best);
    }
  }
  return taken;
}

function sickDay(ctx: SimContext): void {
  const rules = ctx.content.townRisk?.health;
  if (rules === undefined) return;
  const b = ctx.state.buildings;
  let count = 0;
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] !== 1 || b.sickDays[i] === 0) continue;
    if (count === sick.length) {
      const grown = new Int32Array(count * 2);
      grown.set(sick);
      sick = grown;
    }
    sick[count++] = idOfSlot(b, i);
  }
  const bedded = count === 0 ? 0 : fillBeds(ctx, count);
  for (let k = 0; k < count; k++) {
    const slot = resolveId(b, sick[k] as number);
    if (slot < 0 || b.sickDays[slot] === 0) continue;
    // Neighbours clockwise from the tile above the north-west corner, as a fire goes (systems/risk/fire.ts).
    const x = b.x[slot] as number;
    const y = b.y[slot] as number;
    const w = b.w[slot] as number;
    const h = b.h[slot] as number;
    let seen = 0;
    for (let i = 0; i < w; i++) seen = tryPassOn(ctx, slot, x + i, y - 1, seen, rules.spreadPerThousand);
    for (let i = 0; i < h; i++) seen = tryPassOn(ctx, slot, x + w, y + i, seen, rules.spreadPerThousand);
    for (let i = w - 1; i >= 0; i--) seen = tryPassOn(ctx, slot, x + i, y + h, seen, rules.spreadPerThousand);
    for (let i = h - 1; i >= 0; i--) seen = tryPassOn(ctx, slot, x - 1, y + i, seen, rules.spreadPerThousand);
    let bed = false;
    for (let i = 0; i < bedded && !bed; i++) bed = beds[i] === sick[k];
    const days = b.sickDays[slot] as number;
    const left = bed && days > 1 ? days - 2 : days - 1;
    b.sickDays[slot] = left;
    if (left === 0) recover(ctx, slot, bed || inCare(ctx, slot));
  }
}

/** A healer passes a house, before its care is renewed (systems/walkers): the first visit makes a sickness shorter. */
export function healerPasses(ctx: SimContext, slot: number): void {
  const b = ctx.state.buildings;
  const days = b.sickDays[slot] as number;
  if (days === 0 || inCare(ctx, slot)) return;
  const left = days - (ctx.content.townRisk?.health.visitSavesDays ?? 0);
  if (left > 0) b.sickDays[slot] = left;
  else recover(ctx, slot, true);
}

export const healthMonthSystem: SystemDef<SimContext> = { id: "health.month", cadence: "monthly", staggered: false, run: turnMonth };
export const healthDaySystem: SystemDef<SimContext> = { id: "health.day", cadence: "daily", staggered: false, run: sickDay };
export const healthCheckSystem: SystemDef<SimContext> = { id: "health.check", cadence: "monthly", staggered: true, run: checkHouses };
