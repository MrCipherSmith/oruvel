// The one person of a town who has a name (D_families_street; docs/planning/families-and-ages.md, 5.6): the first child
// born in it. The steward picks one of three names or leaves it to the family; who does not answer within
// `nameWaitYears` turns of the year leaves it to the family too.
//
// NOBODY IS KEPT TRACK OF. The table of ages has no persons, so the thread follows the year of birth: everybody born in one year is of
// one age, and as long as somebody of that age lives in the town the one with the name may be among them. When nobody
// is left, the thread ends: with the farewells of the year when they had grown old, else they moved away with their family.
// It is a thread of the telling: no rule asks for it, and it draws no chance.
//
// THE STAGES only go forward. They are told once each ("firstChild"): named, grown, a home of their own, old, and the end.
//
// A town whose first child was born before there were names gets its thread with the next child.
import { LIFE_YEARS } from "@rc/content";
import { dateAtTick } from "../../kernel/calendar";
import type { SimContext } from "../../kernel/state";
import { fail } from "../build/build";
import type { Failure } from "../build/build";
import { familyRules } from "./family-state";

export const FIRST_NONE = 0;
export const FIRST_CHILD = 1;
export const FIRST_GROWN = 2;
export const FIRST_HOME = 3;
export const FIRST_OLD = 4;
export const FIRST_OVER = 5;

/** Names the steward may choose from. */
export const NAMES_OFFERED = 3;
/** `choice` of "nameFirstChild" that leaves it to the family. */
export const FAMILY_CHOOSES = NAMES_OFFERED;

const yearNow = (ctx: SimContext): number => dateAtTick(ctx.content.calendar, ctx.state.tick).yearIndex + 1;

/** The place in the data's list of the `choice`th name offered: by the seed and the year of birth, all different. */
export function nameOffered(ctx: SimContext, choice: number): number {
  const { seed, families } = ctx.state;
  const count = familyRules(ctx.content).firstNames.length;
  const start = ((((seed % count) + count) % count) + families.firstYear) % count;
  return (start + choice * ((count / NAMES_OFFERED) | 0)) % count;
}

/** A child was born. True when it is the one who gets a name. */
export function startsThread(ctx: SimContext): boolean {
  const { families } = ctx.state;
  if (families.firstStage !== FIRST_NONE) return false;
  families.firstStage = FIRST_CHILD;
  families.firstYear = yearNow(ctx);
  return true;
}

function name(ctx: SimContext, choice: number): void {
  const { families } = ctx.state;
  const byFamily = choice === FAMILY_CHOOSES;
  // The family takes the one in the middle: the steward has seen it among the three.
  families.firstName = nameOffered(ctx, byFamily ? 1 : choice) + 1;
  ctx.events.push({ kind: "firstChild", step: byFamily ? "namedByFamily" : "named", name: families.firstName - 1 });
}

/** True while the steward may answer. Shared with the view. */
export const mayName = (ctx: SimContext): boolean => ctx.state.families.firstStage === FIRST_CHILD && ctx.state.families.firstName === 0;

/** "nameFirstChild": see the header. */
export function nameFirstChild(ctx: SimContext, choice: number): Failure | null {
  if (!mayName(ctx)) return fail("reject.families.noName", -1, -1);
  name(ctx, choice);
  return null;
}

/** Two young people have moved, one of them of this year of life. */
export function movedOut(ctx: SimContext, age: number): void {
  const { families } = ctx.state;
  if (families.firstStage !== FIRST_GROWN || age !== yearNow(ctx) - families.firstYear) return;
  families.firstStage = FIRST_HOME;
  ctx.events.push({ kind: "firstChild", step: "home", name: families.firstName - 1 });
}

function anybodyAged(ctx: SimContext, years: number): boolean {
  const { families, buildings } = ctx.state;
  const age = years < LIFE_YEARS ? years : LIFE_YEARS - 1;
  for (let slot = 0; slot < buildings.highWater; slot++) if ((families.ages.data[slot * LIFE_YEARS + age] as number) > 0) return true;
  return false;
}

/** The year has turned and everybody is a year older; the counts of the year that ended are closed. */
export function yearOfFirstChild(ctx: SimContext): void {
  const { families } = ctx.state;
  if (families.firstStage === FIRST_NONE || families.firstStage === FIRST_OVER) return;
  const { grownAt, oldAt, nameWaitYears } = familyRules(ctx.content);
  const age = yearNow(ctx) - families.firstYear;
  const tell = (step: "grown" | "old" | "cord" | "away"): void => void ctx.events.push({ kind: "firstChild", step, name: families.firstName - 1 });
  if (!anybodyAged(ctx, age)) {
    const inPeace = families.firstStage === FIRST_OLD && families.farewellsLast > 0;
    families.firstStage = FIRST_OVER;
    // Who never had a name is not missed by it.
    if (families.firstName > 0) tell(inPeace ? "cord" : "away");
    return;
  }
  if (families.firstName === 0 && age > nameWaitYears) name(ctx, FAMILY_CHOOSES);
  if (families.firstStage === FIRST_CHILD && age >= grownAt) {
    families.firstStage = FIRST_GROWN;
    tell("grown");
  } else if (families.firstStage !== FIRST_CHILD && families.firstStage !== FIRST_OLD && age >= oldAt) {
    families.firstStage = FIRST_OLD;
    tell("old");
  }
}
