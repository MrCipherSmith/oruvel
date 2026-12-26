// The settler, asked every third day once the first year is over. For searches only: a wish that finds no place is
// looked for anew each day, which is most of the time of a run. The tables of the reasons are played day by day.
import { createSettler } from "@rc/settler";
import type { Settler, SettlerPlan, World } from "@rc/settler";

export function restful(start: World["start"], plan: SettlerPlan, seed: number, every = Number(process.env["EVERY"] ?? 3)): Settler {
  const settler = createSettler(start.content, start.mission, plan, seed);
  const perDay = start.content.calendar.ticksPerDay;
  return {
    plan: settler.plan, get site() { return settler.site; }, log: settler.log, refusals: settler.refusals,
    decide(port) {
      const day = Math.trunc(port.view.tick / perDay);
      if (day < 240 || day % every === 0) settler.decide(port);
    },
  };
}
