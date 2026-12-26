// What the view says of families and ages (systems/families).
import { LIFE_YEARS } from "@rc/content";
import { idOfSlot } from "../entities/stores";
import { dateAtTick } from "../kernel/calendar";
import type { SimContext } from "../kernel/state";
import { emptyCensus, larderHasFood, takeCensus } from "../systems/city/census";
import { houseWater } from "../systems/city/rules";
import { handsOfAges, peopleAged, workIn } from "../systems/families/ages";
import { seekersOf } from "../systems/families/days";
import { familiesOfMission, familyRules } from "../systems/families/family-state";
import { FIRST_NONE, FIRST_OVER, NAMES_OFFERED, mayName, nameOffered } from "../systems/families/first-child";
import { birthHold, healerCalls } from "../systems/families/months";
import type { BirthHold } from "../systems/families/months";
import { checkRaise } from "../systems/families/offer";
import { MISSION_LOST } from "../systems/mission/mission";

/** People born, come of age when the year began, moved into a home of their own and gone down the river, and farewells, of one year. */
export interface FamilyYear {
  readonly born: number;
  readonly grown: number;
  readonly settled: number;
  readonly gone: number;
  readonly farewells: number;
}

export interface AgesAnswer {
  readonly children: number;
  readonly grown: number;
  readonly old: number;
}

/** The one person of the town with a name, while they live here. */
export interface FirstChildAnswer {
  /** Its text key; null while nobody has chosen one. */
  readonly nameKey: string | null;
  /** The three names to choose from while the command "nameFirstChild" would be accepted, else empty. */
  readonly offered: readonly string[];
}

export interface FamiliesAnswer extends AgesAnswer {
  /** "on": the town raises its own. "open": the command "raiseFamilies" would be accepted. "later": it will be offered. */
  readonly stage: "on" | "open" | "later";
  /** The year (from 1) since which the rule is on; 0 before. Then everything below is 0, null or empty. */
  readonly sinceYear: number;
  /** The hands of the town now, after the next turn of the year and after the one behind it, if nobody comes, goes or is born. */
  readonly hands: readonly [now: number, next: number, after: number] | null;
  /** Children who are grown when the year turns next, and at the turn after that. */
  readonly comingOfAge: readonly [next: number, after: number];
  /** Grown people who look for a home of their own, and the houses they live in, the most first. */
  readonly seekers: number;
  readonly seekersFrom: readonly { readonly id: number; readonly people: number }[];
  /** Free places for them and for families from outside. */
  readonly places: number;
  /** A child was born here, ever. */
  readonly firstBorn: boolean;
  /** Null before the birth, and once they are gone. */
  readonly first: FirstChildAnswer | null;
  /** Lengths of the town's cord at the hall: it grows with the years in which the town raised its own. */
  readonly cord: number;
  readonly thisYear: FamilyYear;
  readonly lastYear: FamilyYear;
}

/** The people of one house by age. */
export interface HouseFamilyAnswer extends AgesAnswer {
  /** Who of them looks for a home. */
  readonly seekers: number;
  /** What keeps children from being born here, or null. */
  readonly hold: BirthHold | null;
  /** A healer calls: more births, longer lives. */
  readonly healer: boolean;
}

const NO_YEAR: FamilyYear = { born: 0, grown: 0, settled: 0, gone: 0, farewells: 0 };

function agesOf(ctx: SimContext, slot: number): AgesAnswer {
  const { families } = ctx.state;
  const { grownAt, oldAt } = familyRules(ctx.content);
  return { children: peopleAged(families, slot, 0, grownAt), grown: peopleAged(families, slot, grownAt, oldAt), old: peopleAged(families, slot, oldAt, LIFE_YEARS) };
}

function firstOf(ctx: SimContext): FirstChildAnswer | null {
  const { firstStage, firstName } = ctx.state.families;
  if (firstStage === FIRST_NONE || firstStage === FIRST_OVER) return null;
  const { firstNames } = familyRules(ctx.content);
  const offered: string[] = [];
  if (mayName(ctx)) for (let i = 0; i < NAMES_OFFERED; i++) offered.push(firstNames[nameOffered(ctx, i)] as string);
  return { nameKey: firstName === 0 ? null : (firstNames[firstName - 1] as string), offered };
}

/** The first length is tied when the first year is over, each further one `cordYears` later. */
function cordOf(ctx: SimContext): number {
  const { cordYears, cordLengths } = familyRules(ctx.content);
  const years = dateAtTick(ctx.content.calendar, ctx.state.tick).yearIndex + 1 - ctx.state.families.sinceYear;
  const lengths = years < 1 ? 0 : 1 + (((years - 1) / cordYears) | 0);
  return lengths < cordLengths ? lengths : cordLengths;
}

/** Null in a town that never has the rule, and in a lost one that did not take it on. */
export function familiesAnswer(ctx: SimContext): FamiliesAnswer | null {
  const { state, content } = ctx;
  const { families, buildings: b } = state;
  if (families.on === 0) {
    if (familiesOfMission(content, state.missionId) === null || state.missionStatus === MISSION_LOST) return null;
    return {
      stage: checkRaise(ctx) === null ? "open" : "later", sinceYear: 0, children: 0, grown: 0, old: 0, hands: null, comingOfAge: [0, 0],
      seekers: 0, seekersFrom: [], places: 0, firstBorn: false, first: null, cord: 0, thisYear: NO_YEAR, lastYear: NO_YEAR,
    };
  }
  const rules = familyRules(content);
  let children = 0;
  let grown = 0;
  let old = 0;
  let seekers = 0;
  let well = 0;
  const work = [0, 0, 0];
  const coming: [number, number] = [0, 0];
  const seekersFrom: { id: number; people: number }[] = [];
  for (let slot = 0; slot < b.highWater; slot++) {
    if (b.alive[slot] !== 1 || (b.residents[slot] as number) === 0) continue;
    const ages = agesOf(ctx, slot);
    children += ages.children;
    grown += ages.grown;
    old += ages.old;
    for (let years = 0; years < coming.length; years++) coming[years] = (coming[years] as number) + peopleAged(families, slot, rules.grownAt - 1 - years, rules.grownAt - years);
    if (b.sickDays[slot] === 0) {
      well += b.residents[slot] as number;
      for (let years = 0; years < work.length; years++) work[years] = (work[years] as number) + workIn(families, rules, slot, years);
    }
    const looking = seekersOf(ctx, slot);
    if (looking === 0) continue;
    seekers += looking;
    seekersFrom.push({ id: idOfSlot(b, slot), people: looking });
  }
  const census = takeCensus(ctx, emptyCensus());
  const handsIn = (years: number): number => handsOfAges(rules, census.handsByTier, work[years] as number, well);
  return {
    stage: "on", sinceYear: families.sinceYear, children, grown, old,
    hands: [handsIn(0), handsIn(1), handsIn(2)], comingOfAge: coming,
    seekers, seekersFrom: seekersFrom.sort((p, q) => q.people - p.people), places: census.vacancy, firstBorn: families.bornEver > 0, first: firstOf(ctx), cord: cordOf(ctx),
    thisYear: { born: families.born, grown: families.grown, settled: families.settled, gone: families.gone, farewells: families.farewells },
    lastYear: { born: families.bornLast, grown: families.grownLast, settled: families.settledLast, gone: families.goneLast, farewells: families.farewellsLast },
  };
}

/** Null for a slot where nobody lives and in a town without the rule. */
export function houseFamilyAnswer(ctx: SimContext, slot: number): HouseFamilyAnswer | null {
  const { families, buildings: b } = ctx.state;
  if (families.on === 0 || slot < 0 || slot >= b.highWater || b.alive[slot] !== 1 || (b.residents[slot] as number) === 0) return null;
  return {
    ...agesOf(ctx, slot), seekers: seekersOf(ctx, slot),
    hold: birthHold(ctx, slot, houseWater(ctx, slot) === 0, !larderHasFood(ctx, slot)), healer: healerCalls(ctx, slot),
  };
}
