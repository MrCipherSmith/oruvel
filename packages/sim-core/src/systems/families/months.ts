// A month in the life of a house (D_families_and_ages; docs/planning/families-and-ages.md, 3.2 and 3.4). "housing.evaluate"
// calls it at the end of a house's monthly check, after the house has eaten.
//
// FAREWELLS first. Every old person may take leave: the chance grows with each year of old age, and is smaller in a healer's care. Whoever
// is in the last year of the table takes leave for certain. Nobody else ever does: not a child, not a grown
// person, and hunger, sickness or fire make nobody take leave (their families move away, as in
// every town). The last who could look after the children of a house stays. It is told once a year, never here.
//
// THEN AT MOST ONE BIRTH, in a house with water, food and nobody sick, where at least two of the age for it live and there is
// room: people up to `crowdPercent` over the places and children up to `childrenPercent` of them; `birthHold`
// says what stands in the way, and the view asks the same function.
// The chance is one draw. The town is counted for the mood and the free places only when that draw depends on them.
import { LIFE_YEARS } from "@rc/content";
import { idOfSlot } from "../../entities/stores";
import { chance, nextInt } from "../../kernel/rng";
import type { SimContext } from "../../kernel/state";
import { emptyCensus, moodOf, takeCensus } from "../city/census";
import { crowdOf, peopleAged } from "./ages";
import { familyRules } from "./family-state";
import { startsThread } from "./first-child";

const census = emptyCensus();

/** What keeps children from being born in a house, the weightiest first. */
export const BIRTH_HOLDS = ["dry", "hungry", "sick", "young", "full", "children"] as const;
export type BirthHold = (typeof BIRTH_HOLDS)[number];

const placesOf = (ctx: SimContext, slot: number): number => ctx.content.housing.tiers[ctx.state.buildings.tier[slot] as number]?.capacity ?? 0;

/** Grown people of the house who may have children. */
const youngOf = (ctx: SimContext, slot: number): number => {
  const rules = familyRules(ctx.content);
  return peopleAged(ctx.state.families, slot, rules.grownAt, rules.youngUntil);
};

/** Null while a child may be born in the house. */
export function birthHold(ctx: SimContext, slot: number, dry: boolean, hungry: boolean): BirthHold | null {
  const { buildings, families } = ctx.state;
  const rules = familyRules(ctx.content);
  if (dry) return "dry";
  if (hungry) return "hungry";
  if (buildings.sickDays[slot] !== 0) return "sick";
  if (youngOf(ctx, slot) < 2) return "young";
  const places = placesOf(ctx, slot);
  if ((buildings.residents[slot] as number) >= crowdOf(rules, places)) return "full";
  return (peopleAged(families, slot, 0, rules.grownAt) + 1) * 100 > places * rules.childrenPercent ? "children" : null;
}

/** True while a healer's visit holds at a house. */
export function healerCalls(ctx: SimContext, slot: number): boolean {
  const { town } = ctx.content;
  const timers = ctx.state.serviceUntil;
  return town !== null && (timers.data[slot * timers.width + town.healService] as number) > ctx.state.tick;
}

function farewells(ctx: SimContext, slot: number, cared: boolean): void {
  const { families, buildings } = ctx.state;
  const rules = familyRules(ctx.content);
  const data = families.ages.data;
  const children = peopleAged(families, slot, 0, rules.grownAt);
  for (let age = rules.oldAt; age < LIFE_YEARS; age++) {
    const cell = slot * LIFE_YEARS + age;
    const perThousand = (age - rules.oldAt + 1) * (cared ? rules.farewellCared : rules.farewell);
    for (let one = data[cell] as number; one > 0; one--) {
      if (age < LIFE_YEARS - 1 && !chance(families.chance, 0, perThousand, 1000)) continue;
      if (children > 0 && (buildings.residents[slot] as number) === children + 1) return;
      data[cell] = (data[cell] as number) - 1;
      buildings.residents[slot] = (buildings.residents[slot] as number) - 1;
      if ((families.seekers.data[slot] as number) > (buildings.residents[slot] as number)) families.seekers.data[slot] = buildings.residents[slot] as number;
      families.farewells += 1;
    }
  }
}

/** True when a child is born in a house where one may be. */
function isBorn(ctx: SimContext, slot: number, cared: boolean): boolean {
  const { families, buildings } = ctx.state;
  const rules = familyRules(ctx.content);
  const young = youngOf(ctx, slot);
  const roll = nextInt(families.chance, 0, 1000);
  const roomHere = (buildings.residents[slot] as number) < placesOf(ctx, slot);
  const sure = rules.birthBase + (cared ? rules.birthHealer : 0) + (roomHere ? rules.birthRoom : 0);
  if (roll < young * sure) return true;
  if (roll >= young * (sure + rules.birthMood + (roomHere ? 0 : rules.birthRoom))) return false;
  takeCensus(ctx, census);
  const mood = moodOf(ctx, census).total >= rules.birthMoodFrom ? rules.birthMood : 0;
  const room = !roomHere && census.vacancy > 0 ? rules.birthRoom : 0;
  return roll < young * (sure + mood + room);
}

/** See the header. `dry` and `hungry` are what the house's check found before it ate. */
export function monthOfHouse(ctx: SimContext, slot: number, dry: boolean, hungry: boolean): void {
  const { families, buildings } = ctx.state;
  if (families.on === 0) return;
  const cared = healerCalls(ctx, slot);
  farewells(ctx, slot, cared);
  if (birthHold(ctx, slot, dry, hungry) !== null || !isBorn(ctx, slot, cared)) return;
  const cell = slot * LIFE_YEARS;
  families.ages.data[cell] = (families.ages.data[cell] as number) + 1;
  buildings.residents[slot] = (buildings.residents[slot] as number) + 1;
  families.born += 1;
  families.bornEver += 1;
  ctx.events.push({ kind: "childBorn", id: idOfSlot(buildings, slot), first: families.bornEver === 1, named: startsThread(ctx) });
}
