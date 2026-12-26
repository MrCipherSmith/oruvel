// The ground of the scenarios about field hands, silt, crews and monuments (decision D_works): the data of mission 3
// and a drawn valley: 40 columns of land, 8 of floodplain, 3 of river, 18 rows. One street along row 8 from the
// west edge to the bank, and the stair south of it on the plain.
//
// `worksTown` is a sandbox: every building on a road has all its hands, so a scenario about crews is not also about
// families. `peopledTown` is a real town whose houses were filled by hand, for the scenarios about who works where.
import { loadContentFor } from "../../packages/content/src/index";
import type { ContentDb, MissionDef, MissionSpec } from "../../packages/content/src/index";
import { createSim, loadSim } from "../../packages/sim-core/src/index";
import type { Command, SiteAnswer } from "../../packages/sim-core/src/index";
import { mapFromRows, placeBuilding, placeLots, placePlot, placeRoad, slotAt } from "./dsl";
import type { Point } from "./dsl";
import { TICKS_PER_DAY, floodAlways, townOf } from "./town";
import type { Town } from "./town";

export const shipped3: ContentDb = await loadContentFor("m03_keepers_hill");
/** The same data in which nothing falls down and nobody falls ill (see quiet2 in purse-town.ts). */
export const content3: ContentDb = shipped3.townRisk === null ? shipped3 : {
  ...shipped3, townRisk: { ...shipped3.townRisk, wear: { ...shipped3.townRisk.wear, collapseChancePercent: 0 }, health: { ...shipped3.townRisk.health, sickChancePercent: 0 } },
};
export const mission3 = content3.missions[0] as MissionSpec;
export const STREET = 8;
export const [LAND, PLAIN, HEIGHT] = [40, 8, 18];
export const AT = {
  stair: [44, 9], lodge: [36, 9], secondLodge: [32, 9], blockYard: [28, 9], goodsYard: [24, 9], silt: [38, 6], brickyard: [22, 6], secondYard: [34, 6],
} as const satisfies Record<string, Point>;

export const good3 = (id: string): number => {
  const index = content3.goods.findIndex((good) => good.id === id);
  if (index < 0) throw new Error(`no good ${id}`);
  return index;
};

/** Mission 3 with no goal in reach, no script, no founders and one flood every year; `more` says otherwise. */
export function terms(more: object = {}): MissionDef {
  return { ...mission3, startFunds: 30000, councilSteps: [], foundingFamilies: 0, goals: [{ kind: "population", atLeast: 9999 }], startMonth: 3, ...floodAlways("fair"), ...more } as unknown as MissionDef;
}
const noScript = (db: ContentDb): ContentDb => ({ ...db, missions: db.missions.map((mission) => ({ ...mission, lowYear: null })) });
export const plain3 = noScript(content3);

export const worksMap = () => mapFromRows("works-valley", new Array<string>(HEIGHT).fill(".".repeat(LAND) + "f".repeat(PLAIN) + "~~~"));

/** A sandbox with the street and these orders after it. */
export function worksTown(orders: readonly Command[], more: object = {}, db: ContentDb = plain3, seed = 5): Town {
  const town = townOf(createSim(db, worksMap(), terms({ startFunds: undefined, ...more }), seed), db);
  const refused = town.order(placeRoad("road_dirt", [0, STREET], [LAND + PLAIN - 1, STREET]), ...orders);
  if (refused.length > 0) throw new Error(`worksTown: refused ${refused.join(", ")}`);
  return town;
}

export const stair = placeBuilding("marker_stair", AT.stair[0], AT.stair[1]);
export const lodge = placeBuilding("works_lodge", AT.lodge[0], AT.lodge[1]);
export const slotOf = (town: Town, at: Point): number => slotAt(town.view, at[0], at[1]);
export const site = (town: Town): SiteAnswer => {
  const answer = town.view.works.site(slotOf(town, AT.stair));
  if (answer === null) throw new Error("no stair");
  return answer;
};
export const run = (town: Town, days: number): void => town.run(town.view.tick + days * TICKS_PER_DAY);

type Doc = ReturnType<Town["sim"]["serialize"]>;
/** The same town with some of its saved numbers changed. */
export function changed(town: Town, change: (doc: Doc) => void, db: ContentDb = plain3): Town {
  const doc = town.sim.serialize();
  change(doc);
  return townOf(loadSim(db, doc), db);
}
/** Puts so many units of a good into a building. */
export function give(town: Town, at: Point, good: string, units: number, db: ContentDb = plain3): Town {
  const [slot, column] = [slotOf(town, at), good3(good)];
  return changed(town, ({ stores: { stock: cells } }) => {
    const rows = Array.from(cells.slots, (s, i) => [s, cells.columns[i] as number, cells.values[i] as number]).filter(([s, c]) => s !== slot || c !== column);
    if (units > 0) rows.push([slot, column, units]);
    rows.sort((a, b) => (a[0] as number) - (b[0] as number) || (a[1] as number) - (b[1] as number));
    cells.slots = Int32Array.from(rows, (row) => row[0] as number);
    cells.columns = Uint8Array.from(rows, (row) => row[1] as number);
    cells.values = Uint16Array.from(rows, (row) => row[2] as number);
  }, db);
}
/** Sets a number of a building in the section of the works, by its name. */
export function setWorks(town: Town, at: Point, name: string, value: number, db: ContentDb = plain3): Town {
  const slot = slotOf(town, at);
  return changed(town, ({ systems: { works } }) => {
    const column = works.columns.indexOf(name);
    if (column < 0) throw new Error(`no column ${name}`);
    const { rows: cells } = works;
    const rows = Array.from(cells.slots, (s, i) => [s, cells.columns[i] as number, cells.values[i] as number]).filter(([s, c]) => s !== slot || c !== column);
    if (value > 0) rows.push([slot, column, value]);
    rows.sort((a, b) => (a[0] as number) - (b[0] as number) || (a[1] as number) - (b[1] as number));
    cells.slots = Int32Array.from(rows, (row) => row[0] as number);
    cells.columns = Uint8Array.from(rows, (row) => row[1] as number);
    cells.values = Uint16Array.from(rows, (row) => row[2] as number);
  }, db);
}

/** Houses of ten that ask for nothing, so that their people stay without a well, a stall and a watch. */
const easy = (db: ContentDb): ContentDb => ({
  ...db, townRisk: null, housing: { ...db.housing, abandonMonths: 1000, tiers: db.housing.tiers.map((tier) => ({ ...tier, capacity: 10, waterLevel: 0, foodKinds: 0, goods: [], services: [], minDesirability: null, worship: 0 })) },
});
export const easy3 = easy(plain3);

export const PLOTS = 10;
/** Where the stair of the town below may stand: by the river, beyond the fields. */
export const FAR_STAIR = [62, STREET + 1] as const;
/** A real town: a street of houses, ten fields of 4 x 4 on both sides of a road on the plain (40 hands), and `orders`. The houses hold `people` from the first day on. */
export function peopledTown(people: number, orders: readonly Command[] = [], more: object = {}, db: ContentDb = easy3): Town {
  const wide = mapFromRows("wide-valley", new Array<string>(26).fill(".".repeat(LAND) + "f".repeat(26) + "~~~"));
  const town = townOf(createSim(db, wide, terms(more), 5), db);
  const plots = Array.from({ length: PLOTS }, (_, i) => placePlot("flood_plot", LAND + 1 + 4 * (i % 5), i < 5 ? STREET - 4 : STREET + 1, LAND + 4 + 4 * (i % 5), i < 5 ? STREET - 1 : STREET + 4));
  const refused = town.order(
    placeRoad("road_dirt", [0, STREET], [LAND + 25, STREET]), placeRoad("road_dirt", [0, 20], [LAND - 1, 20]), placeRoad("road_dirt", [LAND - 1, STREET], [LAND - 1, 20]),
    placeLots("house_lot", 0, 18, 29, 19), placeLots("house_lot", 0, 21, 29, 22), ...plots, ...orders,
  );
  if (refused.length > 0) throw new Error(`peopledTown: refused ${refused.join(", ")}`);
  const lots = 30;
  return changed(town, ({ buildings: { columns } }) => {
    const [kinds, residents] = [columns["kind"] as ArrayLike<number>, columns["residents"] as Uint16Array];
    const house = content3.buildings.findIndex((kind) => kind.role === "house");
    let left = people;
    for (let i = 0; i < kinds.length; i++) {
      if (kinds[i] !== house || left === 0) continue;
      const here = Math.min(left, Math.ceil(people / lots));
      residents[i] = here;
      left -= here;
    }
  }, db);
}
