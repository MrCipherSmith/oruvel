// The small town of the scenarios about a town that pays its own way (mission 2): data set 2,
// the terms of mission 2 and a drawn valley, so that a rule is seen in a town of twelve lots.
//
// One street along row 7 from the west edge to the plain, 34 columns of land, 6 of floodplain:
// the hall (4 x 4) and a reckoner at the west end, a stall, a granary and a watch post, then the
// twelve lots of town.ts with their two wells, and a flood plot beyond the east end.
import { loadContentFor } from "../../packages/content/src/index";
import type { ContentDb, MissionDef, MissionSpec } from "../../packages/content/src/index";
import { createSim, loadSim } from "../../packages/sim-core/src/index";
import type { LEDGER_LINES, SimView } from "../../packages/sim-core/src/index";
import { placeBuilding, placeLots, placePlot, placeRoad, slotAt } from "./dsl";
import { TICKS_PER_MONTH, floodAlways, townOf, valley } from "./town";
import type { Town } from "./town";

/** Mission 2 with its hall open from the first day: these towns begin with one. That it waits for the first baskets (D_hall_after_baskets) is held in hall-and-stair.test.ts. */
export const hallOpenFromDayOne = (mission: MissionSpec): MissionSpec => Object.fromEntries(Object.entries(mission).filter(([key]) => key !== "hallFrom")) as unknown as MissionSpec;
const loaded = await loadContentFor("m02_clay_and_reed");
export const content2: ContentDb = { ...loaded, missions: loaded.missions.map(hallOpenFromDayOne) };
/**
 * The same data with nothing coming down and nobody falling sick: a scenario about rings, houses or
 * the crown is not also about the mender and the healer. tests/scenarios/risks.test.ts plays the shipped data.
 */
export const quiet2: ContentDb = content2.townRisk === null ? content2 : {
  ...content2, townRisk: { ...content2.townRisk, wear: { ...content2.townRisk.wear, collapseChancePercent: 0 }, health: { ...content2.townRisk.health, sickChancePercent: 0 } },
};
/** Mission 2 as shipped. Towns here have goals of their own, so that none of them is won by the way, and no founders: early-years.test.ts is about those. */
export const shipped2 = content2.missions[0] as MissionSpec;

export const AT = {
  hall: [4, 8], reckoner: [8, 8], farReckoner: [10, 8], healer: [14, 6], granary: [16, 8], stall: [15, 6], post: [18, 6], lots: [20, 31], wells: [[26, 4], [26, 10]], plot: [35, 5],
} as const;

export function mission2(more: object = {}): MissionDef {
  return { ...shipped2, startFunds: 3000, councilSteps: [], foundingFamilies: 0, goals: [{ kind: "population", atLeast: 9999 }], ...floodAlways("fair"), ...more } as unknown as MissionDef;
}

export interface TownParts {
  readonly hall?: boolean;
  readonly reckoner?: boolean;
  readonly healer?: boolean;
}

/** The town above. Hall and reckoner stand from the start unless `parts` leaves them out. */
export function purseTown(more: object = {}, parts: TownParts = {}, seed = 11, db: ContentDb = quiet2): Town {
  const town = townOf(createSim(db, valley(34, 6, 14), mission2(more), seed), db);
  const refused = town.order(
    placeRoad("road_dirt", [0, 7], [33, 7]),
    placeLots("house_lot", AT.lots[0], 5, AT.lots[1], 6), placeLots("house_lot", AT.lots[0], 8, AT.lots[1], 9),
    ...AT.wells.map(([x, y]) => placeBuilding("well", x, y)),
    placeBuilding("granary", AT.granary[0], AT.granary[1]), placeBuilding("food_stall", AT.stall[0], AT.stall[1]), placeBuilding("watch_post", AT.post[0], AT.post[1]),
    placePlot("flood_plot", AT.plot[0], AT.plot[1], AT.plot[0] + 3, AT.plot[1] + 3),
    ...(parts.hall === false ? [] : [placeBuilding("steward_hall", AT.hall[0], AT.hall[1])]),
    ...(parts.reckoner === false ? [] : [placeBuilding("reckoner_office", AT.reckoner[0], AT.reckoner[1])]),
    ...(parts.healer === true ? [placeBuilding("healer_hut", AT.healer[0], AT.healer[1])] : []),
  );
  if (refused.length > 0) throw new Error(`purseTown: refused ${refused.join(", ")}`);
  return town;
}

/** Fills the granary to the brim (a full one refuses), so that a scenario about rings is not also about the harvest. */
export function fillGranary(town: Town): void {
  const refused = town.order({ kind: "devFillStorage", x: AT.granary[0], y: AT.granary[1], good: "barley" });
  if (refused.some((reason) => reason !== "reject.dev.notStorage") || (refused.length > 0 && town.view.buildings.stock(slotOf2(town, AT.granary), 0) === 0)) throw new Error(`fillGranary: ${refused.join(", ")}`);
}

export const slotOf2 = (town: Town, at: readonly [number, number]): number => slotAt(town.view, at[0], at[1]);

/** This year's and last year's sum on a ledger line. */
export function onLine(view: SimView, name: (typeof LEDGER_LINES)[number]): { thisYear: number; lastYear: number } {
  const found = view.ledger().lines.find((entry) => entry.line === name);
  if (found === undefined) throw new Error(`no ledger line ${name}`);
  return { thisYear: found.thisYear, lastYear: found.lastYear };
}

/** Plays whole months, each begun with a full granary. */
export function playMonths(town: Town, months: number, eachMonth: () => void = () => undefined): void {
  for (let m = 0; m < months; m++) {
    fillGranary(town);
    town.run((Math.floor(town.view.tick / TICKS_PER_MONTH) + 1) * TICKS_PER_MONTH + 1);
    eachMonth();
  }
}

/** The same city with another sum in the purse: a save with one number changed. */
export function withFunds(town: Town, funds: number): Town {
  const doc = town.sim.serialize();
  return townOf(loadSim(quiet2, { ...doc, city: { ...doc.city, funds } }), quiet2);
}
