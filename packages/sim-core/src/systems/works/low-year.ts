// The one flood of a mission that is not left to chance (PRD 8.7; `lowYear` in the mission's file; decision D_works).
//
// THE SCRIPT. The first Reading after the first stage of a monument was done, and the Reading of `latestYear` at the latest,
// announces a flood of `strength`, and that word is true whatever the accuracy. It happens once. The flood after it is at least
// `afterAtLeast`. While it is still to come, the Readings of the `calmYears` before `latestYear` announce no flood that weak: one that
// was drawn is raised by a step.
//
// NOTHING ELSE MOVES. Every draw of the flood stream is made as if there were no script, and only then its answer is changed. So
// all the other years of a town are the same with it and without it.
//
// THE YEAR IS MET when from the highest water to the end of `untilMonth` no month ended with more than `hungryPercent` of the homes
// without food. Nothing is won or lost by it: the year is its own price.
import type { LowYearDef } from "@rc/content";
import { RUIN_RUBBLE } from "../../entities/buildings";
import { dateAtTickInto } from "../../kernel/calendar";
import type { CalendarDate } from "../../kernel/calendar";
import type { SimContext } from "../../kernel/state";
import { larderHasFood } from "../city/census";
import { kindOf } from "../city/rules";

/** The first Reading of the script is still to come / it was made / the water has stood highest / judged. */
const WAITING = 0;
const ANNOUNCED = 1;
const RUNNING = 2;
const JUDGED = 3;

const date: CalendarDate = { yearIndex: 0, monthIndex: 0, seasonIndex: 0, dayIndex: 0, dayOfYear: 0, tickOfDay: 0 };

function scriptOf(ctx: SimContext): LowYearDef | null {
  if (ctx.state.works.on === 0) return null;
  return ctx.content.missions.find((mission) => mission.id === ctx.state.missionId)?.lowYear ?? null;
}

/** The strength of the flood the Reading of today decides, `drawn` being what the draw gave. Sets `scripted.now` when this is the one. */
export const scripted = { now: false };
export function readLowYear(ctx: SimContext, drawn: number): number {
  scripted.now = false;
  const script = scriptOf(ctx);
  if (script === null) return drawn;
  const { works } = ctx.state;
  dateAtTickInto(ctx.content.calendar, ctx.state.tick, date);
  const year = date.yearIndex + 1;
  if (works.lowPhase === WAITING) {
    if (works.firstStageDay > 0 || year >= script.latestYear) {
      works.lowPhase = ANNOUNCED;
      works.lowYear = year + 1;
      scripted.now = true;
      ctx.events.push({ kind: "lowYear", moment: "reading", strength: script.strength });
      return script.strength;
    }
    return year >= script.latestYear - script.calmYears && drawn <= script.strength ? script.strength + 1 : drawn;
  }
  return year === works.lowYear && drawn < script.afterAtLeast ? script.afterAtLeast : drawn;
}

/** Homes without food in a thousand, rounded up. */
export function hungryHomes(ctx: SimContext): number {
  const b = ctx.state.buildings;
  let homes = 0;
  let hungry = 0;
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] !== 1 || b.ruin[i] === RUIN_RUBBLE || b.residents[i] === 0 || kindOf(ctx.content, b, i).role !== "house") continue;
    homes += 1;
    if (!larderHasFood(ctx, i)) hungry += 1;
  }
  return homes === 0 ? 0 : ((hungry * 1000 + homes - 1) / homes) | 0;
}

/** The day of the year on which the water first stands highest. */
function peakDay(ctx: SimContext): number {
  const curve = ctx.derived.flood?.params.curve ?? [];
  for (let i = 0; i < curve.length; i++) if (curve[i]?.percentOfPeak === 100) return curve[i]?.dayOfYear ?? -1;
  return -1;
}

/** The days of the script that are not Readings. */
export function lowYearDay(ctx: SimContext): void {
  const script = scriptOf(ctx);
  if (script === null) return;
  const { works } = ctx.state;
  dateAtTickInto(ctx.content.calendar, ctx.state.tick, date);
  const { strength } = script;
  if (works.lowPhase === WAITING) {
    if (works.firstStageDay > 0 && date.monthIndex === script.untilMonth && date.dayIndex === 0) ctx.events.push({ kind: "lowYear", moment: "season", strength });
    return;
  }
  if (date.yearIndex + 1 !== works.lowYear) return;
  if (works.lowPhase === ANNOUNCED && date.dayOfYear === peakDay(ctx)) {
    works.lowPhase = RUNNING;
    works.lowWorst = 0;
    ctx.events.push({ kind: "lowYear", moment: "peak", strength });
    return;
  }
  if (works.lowPhase !== RUNNING || date.dayIndex !== ctx.content.calendar.daysPerMonth - 1) return;
  const hungry = hungryHomes(ctx);
  if (hungry > works.lowWorst) works.lowWorst = hungry;
  if (date.monthIndex !== script.untilMonth) return;
  works.lowPhase = JUDGED;
  ctx.events.push({ kind: "lowYear", moment: works.lowWorst > script.hungryPercent * 10 ? "missed" : "met", strength });
}
