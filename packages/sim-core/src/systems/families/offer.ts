// A standing town takes the rule on (D_families_and_ages; docs/planning/families-and-ages.md, 7): the command
// "raiseFamilies". Nothing is forced on a town: a mission whose block `families` says "offer" plays by the old rules until the
// steward says yes, and the yes is a recorded command, so that a replay of the town stays true.
//
// WHEN. Once the town is won and governed on; and, won or not, once `afterYears` years are over. It is
// asked for as long as it takes: no answer is the same as "not now".
//
// WHO LIVES THERE. The people of a standing town have no ages. They are given out house by house, by turns: so many
// children and old in a hundred as the data say, each group spread evenly over its years. The shares are chosen so that the hands of
// the first day are those of the day before; a test holds them to that.
import { LIFE_YEARS } from "@rc/content";
import { dateAtTick } from "../../kernel/calendar";
import type { SimContext } from "../../kernel/state";
import { fail } from "../build/build";
import type { Failure } from "../build/build";
import { MISSION_GOVERNING, MISSION_LOST, MISSION_MOVED_ON, MISSION_PLAYING, governOn } from "../mission/mission";
import { beginFamilies, familiesOfMission, familyRules } from "./family-state";

/** Null while "raiseFamilies" would be accepted. Shared with the view. */
export function checkRaise(ctx: SimContext): Failure | null {
  const { state, content } = ctx;
  if (state.families.on === 1) return fail("reject.families.already", -1, -1);
  const terms = familiesOfMission(content, state.missionId);
  if (terms === null || state.missionStatus === MISSION_LOST) return fail("reject.families.none", -1, -1);
  const { missionStatus } = state;
  if (missionStatus === MISSION_GOVERNING || missionStatus === MISSION_MOVED_ON) return null;
  return missionStatus === MISSION_PLAYING && dateAtTick(content.calendar, state.tick).yearIndex >= terms.afterYears ? null : fail("reject.families.notYet", -1, -1);
}

/** Strides without a common divisor with what they are taken over (100 people; the years of a group), so that neighbours are of different ages and no year is left out. */
const PEOPLE_STRIDE = 37;
const YEARS_STRIDE = 7;

/** The year of life of the `count`th person of a standing town. */
function ageDealt(ctx: SimContext, count: number): number {
  const { grownAt, oldAt, standing } = familyRules(ctx.content);
  const place = (count * PEOPLE_STRIDE) % 100;
  if (place < standing.children) return place % grownAt;
  const grown = place - standing.children;
  if (grown < 100 - standing.children - standing.old) return grownAt + ((grown * YEARS_STRIDE + count) % (oldAt - grownAt));
  return oldAt + ((count * YEARS_STRIDE) % standing.oldYears);
}

/** "raiseFamilies": see the header. */
export function raiseFamilies(ctx: SimContext): Failure | null {
  const refused = checkRaise(ctx);
  if (refused !== null) return refused;
  const { state, content } = ctx;
  const { buildings, families } = state;
  const year = dateAtTick(content.calendar, state.tick).yearIndex + 1;
  beginFamilies(families, state.seed, year, buildings.capacity);
  let count = 0;
  for (let slot = 0; slot < buildings.highWater; slot++) {
    const residents = buildings.alive[slot] === 1 ? (buildings.residents[slot] as number) : 0;
    for (let i = 0; i < residents; i++, count++) {
      const cell = slot * LIFE_YEARS + ageDealt(ctx, count);
      families.ages.data[cell] = (families.ages.data[cell] as number) + 1;
    }
  }
  if (state.missionStatus === MISSION_MOVED_ON) governOn(state);
  ctx.events.push({ kind: "familiesBegan", year, residents: count });
  return null;
}
