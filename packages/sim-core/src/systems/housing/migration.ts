// Migration (PRD FR-HOUS-02): families walk in from the map's entry point and settle vacant
// lots while the city's mood is at least `migration.minMood`.
//
// "migration.send" runs on the first tick of every day. On the first day of a month it
// counts the city and sets how many families may come this month: none below the lowest
// mood; one at the lowest mood, the full `maxFamiliesPerMonth` at mood 100 and a straight
// line between; never more than the vacant places can take. A mission may have its own
// `maxFamiliesPerMonth` (`maxFamilies` in the state). Then, every day, one family
// sets out while any are due: it is promised a lot with road access and room (`arriving`
// keeps the place), appears on the entry tile and asks the path queue for the way to the
// road tile that gives the lot its access: over open ground to the first road that leads
// there, then by road (routing/familyroute.ts). It becomes residents when it arrives there.
// A road that goes under water or is taken up on the way does not stop it: it goes on over
// open ground. Only a family that finds no way at all gives its place back; the lot then
// reports why, and such a lot is passed over until the next month begins.
//
// WHICH LOT (`bestLot`). A family goes where it can stay. Among the lots with road access
// and room it takes, in this order:
//   1. a lot that a water source reaches and whose larder holds food;
//   2. a lot that a water source reaches;
//   3. a lot whose larder holds food;
//   4. any other lot.
// Within one group the lot with the lowest slot wins, so the choice depends on the state
// alone and is the same on every machine. Water comes before food because water is what a
// newly marked lot can have on its first day (a well serves by its reach at once), while
// food reaches a larder only after people live there. A lot of group 4 is still settled
// when nothing better is free: people who have no better place try it, and leave again
// after `abandonMonths` if neither water nor food comes. That is for settling in: once the
// town has stood (systems/mission/trouble.ts) no family is sent to a lot without water.
//
// A FULL STORE (town rules, PRD FR-HOUS-02; mission 2). When on the day of the Reading the
// stores hold food for `fullStoreMonths` for everybody who lives in the town, word goes round:
// all through the next year `fullStoreFamilies` more come each month, on top of what the mood
// brings. The mood must still let somebody come, and there must be a place for them.
//
// FAMILIES WHO COME TOGETHER (systems/mission/wave.ts, mission 2) stand in `migrantsDue` already
// when the month's own are counted. They are over the ceiling, and they go first: the month's
// own come up to the places those leave.
//
// THE FOUNDERS (a mission's `foundingFamilies`, mission 2; decision D_m2_early_years). So many
// families come with the steward. They stand in `migrantsDue` from the first tick and set out one
// a day as soon as a lot can take them. While nobody has come to the town they wait, however long
// the first lot takes, and until the first month is over; after that those who found no place have
// gone elsewhere and the month brings whom the mood brings. The founding tick itself counts no
// others, so it does not matter whether the first lots were marked before the clock ran.
//
// NOBODY COMES INTO TROUBLE. While the whole town goes hungry or thirsty, as
// systems/mission/trouble.ts counts it, and in a lost town, the month has no families,
// whatever the mood: an emptied town would otherwise read as a happy one.
import { RUIN_RUBBLE } from "../../entities/buildings";
import type { HousingTierDef } from "@rc/content";
import { idOfSlot } from "../../entities/stores";
import { dateAtTick, ticksPerMonth } from "../../kernel/calendar";
import type { SystemDef } from "../../kernel/scheduler";
import type { SimContext } from "../../kernel/state";
import { MODE_LAND } from "../../routing/route";
import { emptyCensus, larderHasFood, moodOf, takeCensus } from "../city/census";
import type { Census } from "../city/census";
import { spawnWalker } from "../city/entities";
import { REPORT_NONE, accessTileOf, houseWater, kindOf } from "../city/rules";
import { moveIn } from "../families/ages";
import { ANNAL_CAME, everCame, tally } from "../mission/annals";
import { MISSION_LOST, residentsOf, unitsInStores } from "../mission/mission";
import { newcomersStayAway } from "../mission/trouble";
import { WALKER_MIGRATE, sendOnRoute } from "../walkers/tasks";

const census = emptyCensus();

/** The most families the mood alone brings in a month: the mission's own number, else the housing table's. */
export function familiesCeiling(ctx: SimContext): number {
  return ctx.state.maxFamilies > 0 ? ctx.state.maxFamilies : ctx.content.housing.migrationMaxFamiliesPerMonth;
}

/** Families that may come in a month at a mood, before the limit of vacant places. */
export function familiesForMood(ctx: SimContext, mood: number): number {
  const housing = ctx.content.housing;
  const most = familiesCeiling(ctx);
  if (mood < housing.migrationMinMood) return 0;
  if (housing.migrationMinMood >= 100) return most;
  return 1 + ((((most - 1) * (mood - housing.migrationMinMood)) / (100 - housing.migrationMinMood)) | 0);
}

/** Families a month that a full store brings in the year (from 1) `year`. */
export function fullStoreFamilies(ctx: SimContext, year: number): number {
  return ctx.content.town !== null && ctx.state.fullStoreYear === year ? ctx.content.town.fullStoreFamilies : 0;
}

/** On the day of the Reading: food for long enough in the stores brings more families next year. */
function lookAtStores(ctx: SimContext): void {
  const { state, content } = ctx;
  const town = content.town;
  const flood = ctx.derived.flood;
  if (town === null || flood === null || state.missionStatus === MISSION_LOST) return;
  const date = dateAtTick(content.calendar, state.tick);
  if (date.dayOfYear !== flood.forecastDayOfYear) return;
  const people = residentsOf(state);
  if (people === 0 || unitsInStores(ctx, -1) * content.housing.foodResidentsPerUnitMonth < town.fullStoreMonths * people) return;
  state.fullStoreYear = date.yearIndex + 2;
  ctx.events.push({ kind: "storesFull", year: state.fullStoreYear, families: town.fullStoreFamilies });
}

/** Places in a building for people who come now: 0 unless it is a lot that `bestLot` could choose. */
export function roomFor(ctx: SimContext, i: number): number {
  const { state, content } = ctx;
  const b = state.buildings;
  if (b.alive[i] !== 1 || b.ruin[i] === RUIN_RUBBLE || kindOf(content, b, i).role !== "house") return 0;
  const room = (content.housing.tiers[b.tier[i] as number]?.capacity ?? 0) - (b.residents[i] as number) - (b.arriving[i] as number);
  if (room <= 0 || b.report[i] !== REPORT_NONE || accessTileOf(ctx, i) < 0) return 0;
  return state.townStood === 1 && houseWater(ctx, i) === 0 ? 0 : room;
}

/**
 * The lot the next family is promised (see WHICH LOT above), or -1 when no lot with road
 * access has room. One pass over the buildings in slot order; a later lot replaces the
 * choice only when it is in a better group, so ties go to the lower slot.
 */
export function bestLot(ctx: SimContext): number {
  const b = ctx.state.buildings;
  let best = -1;
  let bestRank = -1;
  for (let i = 0; i < b.highWater; i++) {
    if (roomFor(ctx, i) === 0) continue;
    const rank = (houseWater(ctx, i) > 0 ? 2 : 0) + (larderHasFood(ctx, i) ? 1 : 0);
    if (rank > bestRank) {
      best = i;
      bestRank = rank;
      // Nothing ranks above water and food together.
      if (rank === 3) break;
    }
  }
  return best;
}

/**
 * How many families would find a lot now, one after the other as they are sent: every family
 * takes `migrationFamilySize` places of one lot, and the last to come to it takes what is left.
 */
export function placesForFamilies(ctx: SimContext): number {
  const { state, content } = ctx;
  const b = state.buildings;
  const size = content.housing.migrationFamilySize;
  let places = 0;
  for (let i = 0; i < b.highWater; i++) {
    const room = roomFor(ctx, i);
    if (room > 0) places += ((room + size - 1) / size) | 0;
  }
  return places;
}

/**
 * Families that set out in a month that begins with the city as counted: by the mood, and
 * never more than the vacant places can take; none into the trouble of a whole town. The rule of the month's first day, and the
 * answer the view gives to "how many would come if a month began now".
 */
export function familiesForMonth(ctx: SimContext, counted: Census, mood: number): number {
  if (newcomersStayAway(ctx, counted)) return 0;
  const size = ctx.content.housing.migrationFamilySize;
  const byMood = familiesForMood(ctx, mood);
  if (byMood === 0) return 0;
  const families = byMood + fullStoreFamilies(ctx, dateAtTick(ctx.content.calendar, ctx.state.tick).yearIndex + 1);
  const fit = ((counted.vacancy + size - 1) / size) | 0;
  return families > fit ? fit : families;
}

/** True while the founders of a town still wait for a lot (see THE FOUNDERS). Only a town that pays its own way has any. */
export function foundersWait(ctx: SimContext): boolean {
  const { state, content } = ctx;
  if (content.town === null || state.migrantsDue === 0) return false;
  if (state.tick < state.startTick + ticksPerMonth(content.calendar)) return true;
  // Somebody lives here already, or a family is on its way to a lot.
  const b = state.buildings;
  for (let i = 0; i < b.highWater; i++) if (b.alive[i] === 1 && (b.arriving[i] as number) > 0) return false;
  return !everCame(state);
}

function sendFamilies(ctx: SimContext): void {
  const state = ctx.state;
  const content = ctx.content;
  const housing = content.housing;
  if (state.tick % ticksPerMonth(content.calendar) === 0) {
    takeCensus(ctx, census);
    const founding = foundersWait(ctx);
    const together = state.migrantsDue;
    const month = founding ? 0 : familiesForMonth(ctx, census, moodOf(ctx, census).total);
    const left = founding ? 0 : together === 0 ? month : placesForFamilies(ctx) - together;
    state.migrantsDue = together + (month < left ? month : left > 0 ? left : 0);
    // A new month: lots that could not be reached are tried again.
    const lots = state.buildings;
    for (let i = 0; i < lots.highWater; i++) {
      if (lots.alive[i] === 1 && lots.report[i] !== REPORT_NONE && kindOf(content, lots, i).role === "house") lots.report[i] = REPORT_NONE;
    }
  }
  lookAtStores(ctx);
  if (state.migrantsDue <= 0) return;
  const b = state.buildings;
  const i = bestLot(ctx);
  if (i >= 0) {
    const tier = housing.tiers[b.tier[i] as number] as HousingTierDef | undefined;
    const room = (tier?.capacity ?? 0) - (b.residents[i] as number) - (b.arriving[i] as number);
    const goal = accessTileOf(ctx, i);
    const people = room < housing.migrationFamilySize ? room : housing.migrationFamilySize;
    state.migrantsDue -= 1;
    const entry = state.entryPlusOne - 1;
    if (entry < 0) {
      // A map without an entry point: the family is simply there.
      b.residents[i] = (b.residents[i] as number) + people;
      moveIn(ctx, i, people);
      tally(state, ANNAL_CAME, people);
      ctx.events.push({ kind: "residentsChanged", id: idOfSlot(b, i), residents: b.residents[i] as number, change: people });
      return;
    }
    const walker = spawnWalker(ctx, housing.migrationArriveWalker, -1, entry, 0);
    if (walker < 0) return;
    b.arriving[i] = (b.arriving[i] as number) + people;
    state.walkers.state[walker] = WALKER_MIGRATE;
    state.walkers.amount[walker] = people;
    state.walkers.targetPlusOne[walker] = idOfSlot(b, i) + 1;
    sendOnRoute(ctx, walker, goal, MODE_LAND);
    return;
  }
  // No lot can take anyone.
  if (!foundersWait(ctx)) state.migrantsDue = 0;
}

export const migrationSendSystem: SystemDef<SimContext> = { id: "migration.send", cadence: "daily", staggered: false, run: sendFamilies };
