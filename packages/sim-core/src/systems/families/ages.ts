// The ages of the people of a house (D_families_and_ages; family-state.ts has the table): who is a child, grown or
// old, who is one too many, who comes and who goes. Every rule that changes the residents of a house
// tells it here, so that the sum of the ages stays the number of residents. In a town without the rule all of this does nothing.
import { LIFE_YEARS } from "@rc/content";
import type { FamiliesDef } from "@rc/content";
import type { SimContext } from "../../kernel/state";
import type { FamilyState } from "./family-state";
import { familyRules } from "./family-state";

/** People of a house in the years of life `from` to before `to`; the bounds may lie outside the table. */
export function peopleAged(families: FamilyState, slot: number, from: number, to: number): number {
  const data = families.ages.data;
  const row = slot * LIFE_YEARS;
  let sum = 0;
  for (let age = from < 0 ? 0 : from; age < to && age < LIFE_YEARS; age++) sum += data[row + age] as number;
  return sum;
}

/** Families from outside move in, `people` in all: the ages of the data's families by turns, the last one cut short. */
export function moveIn(ctx: SimContext, slot: number, people: number): void {
  const { families } = ctx.state;
  if (families.on === 0) return;
  const { newcomers } = familyRules(ctx.content);
  const row = slot * LIFE_YEARS;
  let left = people;
  while (left > 0) {
    const family = newcomers[families.newcomers] as readonly number[];
    for (let i = 0; i < family.length && left > 0; i++, left--) families.ages.data[row + (family[i] as number)] = (families.ages.data[row + (family[i] as number)] as number) + 1;
    families.newcomers = (families.newcomers + 1) % newcomers.length;
  }
}

/** `people` of the house move out: taken evenly out of all ages, as a family is. Call it while `residents` still counts them. */
export function moveOut(ctx: SimContext, slot: number, people: number): void {
  const { families, buildings } = ctx.state;
  if (families.on === 0) return;
  const here = buildings.residents[slot] as number;
  const data = families.ages.data;
  const row = slot * LIFE_YEARS;
  let share = 0;
  for (let age = 0; age < LIFE_YEARS; age++) {
    for (let one = data[row + age] as number; one > 0; one--) {
      share += people;
      if (share < here) continue;
      share -= here;
      data[row + age] = (data[row + age] as number) - 1;
    }
  }
  const stay = here - people;
  if ((families.seekers.data[slot] as number) > stay) families.seekers.data[slot] = stay;
}

/** The youngest grown person leaves the house's table. Returns the year of life, or -1 when nobody is grown. */
export function takeYoungest(families: FamilyState, rules: FamiliesDef, slot: number): number {
  const data = families.ages.data;
  for (let age = rules.grownAt; age < rules.oldAt; age++) {
    const cell = slot * LIFE_YEARS + age;
    if ((data[cell] as number) === 0) continue;
    data[cell] = (data[cell] as number) - 1;
    return age;
  }
  return -1;
}

/** Children who need no place of their own in a house with `places`. */
function childrenAtHome(families: FamilyState, rules: FamiliesDef, slot: number, places: number): number {
  const children = peopleAged(families, slot, 0, rules.grownAt);
  const most = (places / rules.childPlaces) | 0;
  return children < most ? children : most;
}

/** Residents of a house as its food counts them: a child eats `childEats` percent of what a grown person does. All of them in a town without the rule. */
export function mouthsOf(ctx: SimContext, slot: number): number {
  const { families, buildings } = ctx.state;
  const residents = buildings.residents[slot] as number;
  if (families.on === 0) return residents;
  const rules = familyRules(ctx.content);
  return residents - (((peopleAged(families, slot, 0, rules.grownAt) * (100 - rules.childEats)) / 100) | 0);
}

/** The most people a house with `places` holds when children are born there. */
export const crowdOf = (rules: FamiliesDef, places: number): number => places + (((places * rules.crowdPercent) / 100) | 0);

/** Grown people of the first years who have no place in a house with `places`. */
export function withoutPlace(families: FamilyState, rules: FamiliesDef, slot: number, places: number): number {
  const over = peopleAged(families, slot, 0, LIFE_YEARS) - places - childrenAtHome(families, rules, slot, places);
  const young = peopleAged(families, slot, rules.grownAt, rules.grownAt + rules.seekYears);
  return over <= 0 ? 0 : over < young ? over : young;
}

/**
 * People a house may keep beyond its places when it falls a tier: as crowded as it was allowed to be before. Without
 * this a full house would send away its children's room with every fall. 0 in a town without the rule.
 */
export function mayStay(ctx: SimContext, slot: number, places: number): number {
  const { families } = ctx.state;
  if (families.on === 0) return 0;
  const rules = familyRules(ctx.content);
  const spare = crowdOf(rules, places) - places - ((places / rules.childPlaces) | 0);
  return (spare > 0 ? spare : 0) + childrenAtHome(families, rules, slot, places);
}

/**
 * The work a house has in it, `years` years from now, in hundredths of a grown person: its grown people, and for each old one who has a child to mind
 * a part of one. Those who are here grow older and nobody comes or goes.
 */
export function workIn(families: FamilyState, rules: FamiliesDef, slot: number, years = 0): number {
  const children = peopleAged(families, slot, 0, rules.grownAt - years);
  const grown = peopleAged(families, slot, rules.grownAt - years, rules.oldAt - years);
  const old = peopleAged(families, slot, rules.oldAt - years, LIFE_YEARS);
  return grown * 100 + (old < children ? old : children) * rules.helper;
}

/**
 * The hands of the town: what they would be without the rule, times how the working share of its people stands to the
 * usual one, within the bounds of the data. `work` is the sum of `workIn` over `people`.
 */
export function handsOfAges(rules: FamiliesDef, hands: number, work: number, people: number): number {
  if (people === 0) return hands;
  const percent = ((work * 100) / (people * rules.usualWork)) | 0;
  const held = percent < rules.handsLow ? rules.handsLow : percent > rules.handsHigh ? rules.handsHigh : percent;
  return ((hands * held) / 100) | 0;
}
