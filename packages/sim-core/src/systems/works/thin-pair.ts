// Two thin years on end (`thinPair` in the mission's file; decision D_thin_pair). The mission's lesson is a store that lasts for two
// harvests, so the pair is no accident: it comes once, when the town is large enough to feel it, and its second half is told in time.
//
// BEFORE IT two thin floods never follow each other: the second is raised by a step. The first thin flood in or after `notBeforeYear`
// that finds `residentsAtLeast` people begins the pair; the flood of `latestYear` is thin and begins it whoever lives there. (When the
// flood before that one was thin, it comes a year later.)
// THE SECOND is announced by the Reading of the first year, and that word is true whatever the accuracy. In the second year a partner
// sells only a share of its quotas. THE THIRD is at least `afterAtLeast`, and from then on three thin floods never follow each other.
//
// As in low-year.ts every draw of the flood stream is made as if there were no script and only its answer is changed, nothing is won or
// lost by the judgement, and hunger is counted in homes at the end of a month.
import type { ThinPairDef } from "@rc/content";
import { dateAtTickInto } from "../../kernel/calendar";
import type { CalendarDate } from "../../kernel/calendar";
import type { SimContext } from "../../kernel/state";
import { emptyCensus, takeCensus } from "../city/census";
import { hungryHomes, scripted } from "./low-year";

/** Still to come / the first flood was seen / the second was announced / it was seen / judged / the better flood after it was seen. */
const WAITING = 0;
const FIRST = 1;
const TOLD = 2;
const SECOND = 3;
const JUDGED = 4;
const DONE = 5;

const date: CalendarDate = { yearIndex: 0, monthIndex: 0, seasonIndex: 0, dayIndex: 0, dayOfYear: 0, tickOfDay: 0 };
const census = emptyCensus();

function pairOf(ctx: SimContext): ThinPairDef | null {
  if (ctx.state.works.on === 0) return null;
  return ctx.content.missions.find((mission) => mission.id === ctx.state.missionId)?.thinPair ?? null;
}

/** True in a town whose mission scripts the pair. */
export const hasThinPair = (ctx: SimContext): boolean => pairOf(ctx) !== null;

/** The strength of the flood the Reading of today decides, `drawn` being what the draw gave. Sets `scripted.now` when its word is certain. */
export function readThinPair(ctx: SimContext, drawn: number): number {
  const pair = pairOf(ctx);
  if (pair === null) return drawn;
  const { state } = ctx;
  const { works } = state;
  const { strength } = pair;
  dateAtTickInto(ctx.content.calendar, state.tick, date);
  const year = date.yearIndex + 1;
  works.thinRun = state.floodStrength <= strength ? works.thinRun + 1 : 0;
  const again = drawn <= strength;
  if (works.pairPhase === WAITING) {
    if (works.thinRun > 0) return again ? strength + 1 : drawn;
    return year + 1 >= pair.latestYear ? strength : drawn;
  }
  if (works.pairPhase === FIRST) {
    works.pairPhase = TOLD;
    scripted.now = true;
    ctx.events.push({ kind: "thinPair", moment: "told" });
    return strength;
  }
  if (year === works.pairYear + 1 && drawn < pair.afterAtLeast) return pair.afterAtLeast;
  return again && works.thinRun >= 2 ? strength + 1 : drawn;
}

/** The days of the pair that are not Readings. */
export function thinPairDay(ctx: SimContext): void {
  const pair = pairOf(ctx);
  if (pair === null || ctx.state.works.pairPhase === DONE) return;
  const { state } = ctx;
  const { works } = state;
  dateAtTickInto(ctx.content.calendar, state.tick, date);
  const year = date.yearIndex + 1;
  const seen = date.monthIndex === pair.seenInMonth && date.dayIndex === 0;
  if (works.pairPhase === WAITING) {
    if (!seen || state.floodStrength > pair.strength || year < pair.notBeforeYear) return;
    if (year < pair.latestYear && takeCensus(ctx, census).residents < pair.residentsAtLeast) return;
    works.pairPhase = FIRST;
    works.pairYear = year;
    ctx.events.push({ kind: "thinPair", moment: "first" });
    return;
  }
  if (works.pairPhase === TOLD) {
    const reading = ctx.derived.flood?.forecastDayOfYear ?? -1;
    if (year === works.pairYear && date.dayOfYear === reading + pair.councilAfterDays) ctx.events.push({ kind: "thinPair", moment: "council" });
    if (year !== works.pairYear + 1) return;
    if (date.dayOfYear === 0) ctx.events.push({ kind: "thinPair", moment: "season" });
    if (!seen) return;
    works.pairPhase = SECOND;
    works.pairWorst = 0;
    ctx.events.push({ kind: "thinPair", moment: "second" });
    return;
  }
  if (works.pairPhase === SECOND && date.dayIndex === ctx.content.calendar.daysPerMonth - 1) {
    const hungry = hungryHomes(ctx);
    if (hungry > works.pairWorst) works.pairWorst = hungry;
    if (date.monthIndex !== pair.untilMonth) return;
    works.pairPhase = JUDGED;
    ctx.events.push({ kind: "thinPair", moment: works.pairWorst > pair.hungryPercent * 10 ? "missed" : "met" });
    return;
  }
  if (works.pairPhase === JUDGED && seen && year > works.pairYear + 1) {
    works.pairPhase = DONE;
    ctx.events.push({ kind: "thinPair", moment: "after" });
  }
}

/** Units of a quota a partner sells in this calendar year (`ahead` 0) or in the next one (1), as far as the town was told. */
export function sellsOf(ctx: SimContext, partner: string, quota: number, ahead: 0 | 1): number {
  const pair = pairOf(ctx);
  const { works, tick } = ctx.state;
  if (pair === null || pair.partner?.id !== partner || works.pairPhase < TOLD) return quota;
  dateAtTickInto(ctx.content.calendar, tick, date);
  return date.yearIndex + 1 + ahead === works.pairYear + 1 ? ((quota * pair.partner.quotaPercent) / 100) | 0 : quota;
}
