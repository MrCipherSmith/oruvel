// The ground of the scenarios about goods that are made (docs/planning/m2-build-plan.md, line 2):
// data set 2 and a drawn valley 44 x 16 with two clay tiles and two reed tiles at its west edge.
//
// One street along row 7 from column 2 on. Along it, from the west: the pit and the camp beside
// their ground, the kiln and the weaver, the goods yard. In a sandbox every building with a
// road has all its hands, so a scenario about one rule is not also about labour.
import type { ContentDb, MapDoc, MissionDef } from "../../packages/content/src/index";
import { createSim } from "../../packages/sim-core/src/index";
import type { Command, SimView } from "../../packages/sim-core/src/index";
import { placeBuilding, placeRoad, slotAt } from "./dsl";
import type { Point } from "./dsl";
import { content2, mission2 } from "./purse-town";
import { TICKS_PER_DAY, townOf, valley } from "./town";
import type { Town } from "./town";

export { content2 };

/** North-west corners. */
export const SPOT = {
  clay_pit: [2, 5], reed_camp: [2, 8], kiln: [5, 5], basket_weaver: [5, 8], goods_yard: [8, 8], trading_court: [8, 5],
} as const satisfies Record<string, Point>;
export type ChainKind = keyof typeof SPOT;
export const STREET = 7;

export function chainMap(): MapDoc {
  const map = valley(34, 7, 16);
  const resource = new Uint8Array(map.width * map.height);
  const lay = (x: number, y: number, what: number): void => { resource[y * map.width + x] = what; };
  lay(1, 5, 1); lay(1, 6, 1); lay(1, 8, 2); lay(1, 9, 2);
  return { ...map, id: "chain-valley", resourceIds: ["clay", "reeds"], layers: { ...map.layers, resource } };
}

export const goodOf = (id: string, db: ContentDb = content2): number => {
  const index = db.goods.findIndex((good) => good.id === id);
  if (index < 0) throw new Error(`no good ${id}`);
  return index;
};

/** Mission 2's valley without its purse and its hands, from the first day of a year on. */
export const sandbox2 = (): MissionDef => ({ ...mission2(), id: "town-sandbox", startFunds: undefined, startMonth: 0 }) as unknown as MissionDef;

/** A sandbox town with the street and the named buildings at their spots, and with `more` orders after them. */
export function chainTown(kinds: readonly ChainKind[], more: readonly Command[] = [], db: ContentDb = content2, street = 33): Town {
  const town = townOf(createSim(db, chainMap(), sandbox2(), 5), db);
  const refused = town.order(placeRoad("road_dirt", [2, STREET], [street, STREET]), ...kinds.map((kind) => placeBuilding(kind, SPOT[kind][0], SPOT[kind][1])), ...more);
  if (refused.length > 0) throw new Error(`chainTown: refused ${refused.join(", ")}`);
  return town;
}

export const at = (town: Town, spot: Point): number => slotAt(town.view, spot[0], spot[1]);
export const stockAt = (town: Town, spot: Point, good: string): number => town.view.buildings.stock(at(town, spot), goodOf(good));
export const days = (count: number): number => count * TICKS_PER_DAY;

/** The row of a good in the town's book; zeros when it has none. */
export function bookRow(view: SimView, good: string): ReturnType<SimView["goodsBook"]>[number] {
  return view.goodsBook().find((row) => row.good === goodOf(good))
    ?? { good: goodOf(good), made: 0, used: 0, stored: 0, elsewhere: 0, burnt: 0, cleared: 0, madeNow: 0, usedNow: 0, sold: 0, soldNow: 0, brought: 0, broughtNow: 0 };
}

const FIELDS = ["made", "used", "burnt", "cleared", "sold", "brought"] as const;
type Field = (typeof FIELDS)[number];

/**
 * Adds up the book month by month and holds it against what the town has, for every good:
 * held then + made + brought = held now + used + burnt + cleared + sold. Call `check` at any time; it must be
 * told of every month that closes, which `run` does.
 */
export function bookkeeper(town: Town, db: ContentDb = content2): { run(until: number): void; check(): void; sum: Record<Field, number[]> } {
  const month = db.calendar.daysPerMonth * db.calendar.ticksPerDay;
  const zero = (): number[] => new Array<number>(db.goods.length).fill(0);
  const sum = { made: zero(), used: zero(), burnt: zero(), cleared: zero(), sold: zero(), brought: zero() };
  const held = (): number[] => {
    const out = zero();
    for (const row of town.view.goodsBook()) out[row.good] = row.stored + row.elsewhere;
    return out;
  };
  const now = (field: Field, good: number): number => {
    const doc = town.sim.serialize();
    return doc.city.bookNow[doc.idTables.bookFields.indexOf(field) * db.goods.length + good] as number;
  };
  const start = held();
  const before = (FIELDS).map((field) => start.map((_, good) => now(field, good)));
  const check = (): void => {
    const here = held();
    here.forEach((units, good) => {
      const total = (FIELDS).map((field, k) => (sum[field][good] as number) + now(field, good) - (before[k]?.[good] as number));
      const [made, used, burnt, cleared, sold, brought] = total as [number, number, number, number, number, number];
      const should = (start[good] as number) + made + brought - used - burnt - cleared - sold;
      if (should !== units) throw new Error(`tick ${String(town.view.tick)}, ${db.goods[good]?.id ?? "?"}: the book says ${String(should)}, the town holds ${String(units)}`);
    });
  };
  return {
    sum, check,
    run(until) {
      while (town.view.tick < until) {
        const next = Math.min(until, (Math.floor(town.view.tick / month) + 1) * month);
        town.run(next);
        if (next % month !== 0) break;
        check();
        // The first tick of the month closes the book.
        town.run(next + 1);
        for (const row of town.view.goodsBook()) for (const field of FIELDS) (sum[field][row.good] as number) += row[field];
        check();
      }
    },
  };
}
