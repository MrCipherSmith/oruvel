// The first two years of a town that a tester played by hand in mission 2 (docs/playtest/
// mission-2-round-1/evening-builder.md): what was placed, where and at which tick, read off the
// log of that session. Played again it says what the rules of today would have offered that town.
// What the ground or the purse refuses is left out, as it was then. It is test data.
import { roadDragPath } from "@rc/sim-core";
import type { Command, SimView } from "@rc/sim-core";
import type { Settler } from "./settler";

const road = (x0: number, y0: number, x1: number, y1: number): Command => ({ kind: "placeRoad", road: "road_dirt", path: roadDragPath(x0, y0, x1, y1, false) });
const lots = (x0: number, y0: number, x1: number, y1: number): Command => ({ kind: "placeLots", building: "house_lot", x0, y0, x1, y1 });
const plot = (x0: number, y0: number, x1: number, y1: number): Command => ({ kind: "placePlot", building: "flood_plot", x0, y0, x1, y1 });
const put = (building: string, x: number, y: number): Command => ({ kind: "placeBuilding", building, x, y });

const EVENING: readonly { readonly tick: number; readonly give: readonly Command[] }[] = [
  { tick: 3206, give: [
    road(61, 110, 54, 104), road(54, 104, 54, 80), lots(52, 93, 53, 102), lots(55, 93, 56, 102), put("well", 51, 97), road(54, 104, 30, 104),
    plot(26, 100, 29, 103), plot(26, 105, 29, 108), { kind: "placeBuilding", building: "granary", x: 48, y: 102, turn: 1 }, put("food_stall", 53, 106),
  ] },
  { tick: 3410, give: [put("watch_post", 55, 91), put("reed_camp", 41, 101), road(43, 104, 43, 101), put("basket_weaver", 45, 105), put("goods_yard", 49, 105)] },
  { tick: 7769, give: [lots(52, 84, 53, 91)] },
  { tick: 8706, give: [put("well", 51, 87), plot(25, 101, 28, 104), plot(29, 105, 32, 108), lots(56, 86, 57, 91)] },
  { tick: 9636, give: [lots(56, 86, 57, 91), lots(57, 85, 58, 90), plot(26, 101, 28, 103), plot(30, 105, 32, 108)] },
  { tick: 11472, give: [plot(29, 100, 32, 103), plot(30, 100, 32, 102)] },
  { tick: 12409, give: [plot(30, 102, 32, 103), plot(29, 105, 29, 108), lots(56, 104, 57, 107)] },
  { tick: 13174, give: [put("well", 53, 103)] },
  { tick: 13706, give: [put("steward_hall", 55, 78), put("reckoner_office", 55, 84)] },
];
/** The tick up to which the record goes: 15056, when the northern street was begun. */
export const EVENING_DAYS = Math.trunc((15056 - 2880) / 40);

/** A pair of hands that gives the recorded commands on the first day at or after their tick. */
export function recordedPlayer(plan: Settler["plan"]): Settler {
  let next = 0;
  return {
    plan, site: null, log: [], refusals: new Map(),
    decide({ view, give }: { view: SimView; give(command: Command): string | null }) {
      while (next < EVENING.length && (EVENING[next] as (typeof EVENING)[number]).tick <= view.tick) {
        for (const command of (EVENING[next] as (typeof EVENING)[number]).give) give(command);
        next++;
      }
    },
  };
}
