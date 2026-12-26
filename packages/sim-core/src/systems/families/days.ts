// "families.day" (D_families_and_ages; docs/planning/families-and-ages.md, 3.1 and 3.3): the turn of the year, and the
// young who move into a home of their own. It does nothing in a town without the rule.
//
// THE TURN OF THE YEAR, on the first tick of a year, in this order:
//   1. who has looked for a home all through the year and still has no place goes down the river, to a town that
//      needs hands. Nobody goes who has not had a whole year;
//   2. the counts of the year that ended are closed;
//   3. everybody is a year older, and who came of age is counted for the year that begins;
//   4. every house counts who has no place in it: these look for a home from now on (`withoutPlace` in ages.ts).
// Then all of it is told, once ("familiesYear"), and after it what the year brought the one with the name (first-child.ts).
// A town that took the rule on in the middle of a year has a short first year.
//
// EVERY DAY two people at most, a pair, move from the house with the most seekers (the lowest slot among equals) to the lot that
// a family from outside would take (`bestLot`). It runs before "migration.send", so they go before
// the newcomers. They are there at once; the walk is a matter of the picture.
import { LIFE_YEARS } from "@rc/content";
import { idOfSlot } from "../../entities/stores";
import { ticksPerYear } from "../../kernel/calendar";
import type { SystemDef } from "../../kernel/scheduler";
import type { SimContext } from "../../kernel/state";
import { bestLot, roomFor } from "../housing/migration";
import { walkAway } from "../housing/housing";
import { withoutPlace, takeYoungest } from "./ages";
import { FAMILY_COUNTS, familyRules } from "./family-state";
import { movedOut, yearOfFirstChild } from "./first-child";

/** People who move together. */
const PAIR = 2;

/** Seekers of a house who still have no place there. 0 for whatever is no house. */
export function seekersOf(ctx: SimContext, slot: number): number {
  const { buildings, families } = ctx.state;
  const waiting = families.on === 1 && buildings.alive[slot] === 1 ? (families.seekers.data[slot] as number) : 0;
  if (waiting === 0) return 0;
  const over = homeless(ctx, slot);
  return waiting < over ? waiting : over;
}

/** Only a house has residents, so a row of anything else gives 0. */
function homeless(ctx: SimContext, slot: number): number {
  const { buildings, families } = ctx.state;
  if ((buildings.residents[slot] as number) === 0) return 0;
  return withoutPlace(families, familyRules(ctx.content), slot, ctx.content.housing.tiers[buildings.tier[slot] as number]?.capacity ?? 0);
}

function goDownTheRiver(ctx: SimContext, slot: number, people: number): void {
  const { buildings, families } = ctx.state;
  for (let i = 0; i < people; i++) takeYoungest(families, familyRules(ctx.content), slot);
  buildings.residents[slot] = (buildings.residents[slot] as number) - people;
  families.gone += people;
  ctx.events.push({ kind: "youngGone", id: idOfSlot(buildings, slot), people });
  walkAway(ctx, slot, people);
}

function yearOlder(ctx: SimContext, slot: number): void {
  const { families } = ctx.state;
  const data = families.ages.data;
  const row = slot * LIFE_YEARS;
  families.grown += data[row + familyRules(ctx.content).grownAt - 1] as number;
  const oldest = data[row + LIFE_YEARS - 1] as number;
  data.copyWithin(row + 1, row, row + LIFE_YEARS - 1);
  data[row + LIFE_YEARS - 1] = (data[row + LIFE_YEARS - 1] as number) + oldest;
  data[row] = 0;
}

function turnOfTheYear(ctx: SimContext): void {
  const { buildings, families } = ctx.state;
  const isHome = (slot: number): boolean => buildings.alive[slot] === 1 && (buildings.residents[slot] as number) > 0;
  for (let slot = 0; slot < buildings.highWater; slot++) {
    const waited = isHome(slot) ? seekersOf(ctx, slot) : 0;
    if (waited > 0) goDownTheRiver(ctx, slot, waited);
  }
  const { born, settled, gone, farewells } = families;
  for (let i = 0; i < FAMILY_COUNTS.length; i++) {
    const count = FAMILY_COUNTS[i] as (typeof FAMILY_COUNTS)[number];
    families[`${count}Last`] = families[count];
    families[count] = 0;
  }
  let seekers = 0;
  for (let slot = 0; slot < buildings.highWater; slot++) {
    if (!isHome(slot)) continue;
    yearOlder(ctx, slot);
    const looking = homeless(ctx, slot);
    families.seekers.data[slot] = looking;
    seekers += looking;
  }
  ctx.events.push({ kind: "familiesYear", born, settled, gone, farewells, grown: families.grown, seekers });
  yearOfFirstChild(ctx);
}

function pairMoves(ctx: SimContext): void {
  const { buildings, families } = ctx.state;
  let from = -1;
  let most = 0;
  for (let slot = 0; slot < buildings.highWater; slot++) {
    if ((families.seekers.data[slot] as number) <= most) continue;
    // The house has risen or somebody left it: there is a place for them now.
    const seekers = seekersOf(ctx, slot);
    families.seekers.data[slot] = seekers;
    if (seekers > most) {
      most = seekers;
      from = slot;
    }
  }
  if (from < 0) return;
  const to = bestLot(ctx);
  if (to < 0) return;
  const room = roomFor(ctx, to);
  const pair = most < PAIR ? most : PAIR;
  const people = pair < room ? pair : room;
  for (let i = 0; i < people; i++) {
    const age = takeYoungest(families, familyRules(ctx.content), from);
    const cell = to * LIFE_YEARS + age;
    families.ages.data[cell] = (families.ages.data[cell] as number) + 1;
    movedOut(ctx, age);
  }
  families.seekers.data[from] = most - people;
  buildings.residents[from] = (buildings.residents[from] as number) - people;
  buildings.residents[to] = (buildings.residents[to] as number) + people;
  families.settled += people;
  ctx.events.push({ kind: "youngSettled", from: idOfSlot(buildings, from), to: idOfSlot(buildings, to), people });
}

function dayOfFamilies(ctx: SimContext): void {
  const { state, content } = ctx;
  if (state.families.on === 0) return;
  if (state.tick % ticksPerYear(content.calendar) === 0) turnOfTheYear(ctx);
  pairMoves(ctx);
}

export const familiesDaySystem: SystemDef<SimContext> = { id: "families.day", cadence: "daily", staggered: false, run: dayOfFamilies };
