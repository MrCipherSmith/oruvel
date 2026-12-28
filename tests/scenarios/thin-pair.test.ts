// Two thin years on end (D_thin_pair; rule in sim-core systems/works/thin-pair.ts; `thinPair` in a mission's file). No shipped mission
// has them, so they are laid over mission 3 here in place of its one low year. The town is a sandbox without people unless a test is about them.
import { describe, expect, it } from "vitest";
import { compileContent } from "../../packages/content/src/index";
import type { ContentDb, MissionSpec, ThinPairDef } from "../../packages/content/src/index";
import { rawMission3Content } from "../../packages/content/src/mission3";
import { loadSim } from "../../packages/sim-core/src/index";
import { MONTHS, TICKS_PER_DAY, TICKS_PER_YEAR, floodAlways, goodIndex, monthStart, strengthIndex, townOf } from "./town";
import type { Town } from "./town";
import { easy3, mission3, peopledTown, plain3, worksTown } from "./works-town";

const [THIN, LOW] = [strengthIndex("meagre"), strengthIndex("low")];
const month = (id: string): number => MONTHS.indexOf(id);
const PAIR: ThinPairDef = {
  strength: THIN, notBeforeYear: 4, residentsAtLeast: 0, latestYear: 7, afterAtLeast: LOW, seenInMonth: month("ebb"), hungryPercent: 10, untilMonth: month("sickle"), councilAfterDays: 7,
  partner: { id: "upper_nabet", quotaPercent: 50 },
};
const withPair = (db: ContentDb, more: Partial<ThinPairDef> = {}): ContentDb => ({ ...db, missions: db.missions.map((one) => ({ ...one, thinPair: { ...PAIR, ...more } })) });
const trade = {
  routes: [{ partner: "upper_nabet", kind: "land", cost: 200, months: [month("sprout"), month("dust")], load: 450, stayDays: 4, sells: [{ good: goodIndex("barley"), price: 5, quota: 900 }], buys: [{ good: goodIndex("dates"), price: 7, quota: 120 }] }],
  closures: [], priceChanges: [],
};
const founded = (floods: object, more: Partial<ThinPairDef> = {}, seed = 5): Town => worksTown([], { trade, ...floods }, withPair(plain3, more), seed);
/** The floods of the first years, in their order. */
const floods = (town: Town, years: number): number[] => Array.from({ length: years }, (_, year) => {
  town.run(year * TICKS_PER_YEAR + monthStart("stalk"));
  return town.view.flood.strength;
});
const moments = (town: Town): string[] => town.eventsOf("thinPair").map(({ moment, tick }) => `${String(Math.floor(tick / TICKS_PER_YEAR) + 1)} ${moment}`);
const quota = (town: Town): (number | null)[] => {
  const row = town.view.mission.trade()?.routes[0]?.sells[0];
  return [row?.quota ?? -1, row?.nextQuota ?? null];
};

describe("two thin years on end", () => {
  it("come once the time is there; before them two thin floods are never neighbours, and after them three", () => {
    const [M, L] = [THIN, LOW];
    expect(floods(founded(floodAlways("meagre")), 13)).toEqual([M, L, M, L, M, M, L, M, M, L, M, M, L]);
  });

  it("begin in the latest year when chance brings none, and the flood after them is no thinner than the data say", () => {
    const fair = strengthIndex("fair");
    expect(floods(founded(floodAlways("fair")), 10)).toEqual([fair, fair, fair, fair, fair, fair, THIN, THIN, fair, fair]);
    expect(floods(founded(floodAlways("meagre"), { afterAtLeast: fair, latestYear: 5 }), 7)).toEqual([THIN, LOW, THIN, LOW, THIN, THIN, fair]);
  });

  it("wait for the town to grow, but not beyond the latest year", () => {
    const town = founded(floodAlways("meagre"), { residentsAtLeast: 400 });
    town.run(7 * TICKS_PER_YEAR);
    expect(moments(town).slice(0, 2)).toEqual(["7 first", "7 told"]);
    // The thin flood of the year before the latest one puts the pair off by a year.
    const later = founded(floodAlways("meagre"), { residentsAtLeast: 400, latestYear: 6 });
    later.run(8 * TICKS_PER_YEAR);
    expect(moments(later)[0]).toBe("7 first");
  });

  it("are told in their order, the second by a Reading that is certain", () => {
    const town = founded(floodAlways("fair"));
    town.run(6 * TICKS_PER_YEAR + monthStart("dust") + TICKS_PER_DAY);
    expect(town.view.flood.forecast).toBe(THIN);
    town.run(9 * TICKS_PER_YEAR);
    expect(moments(town)).toEqual(["7 first", "7 told", "7 council", "8 season", "8 second", "8 met", "9 after"]);
    const [told, council] = [1, 2].map((i) => Math.floor((town.eventsOf("thinPair")[i]?.tick ?? 0) / TICKS_PER_DAY));
    expect((council ?? 0) - (told ?? 0)).toBe(PAIR.councilAfterDays);
  });

  it("the neighbour sells half in the second year, says so a season before, and buys as ever", () => {
    const town = founded({ ...floodAlways("fair"), startFunds: 30000 });
    const at = (year: number, id: string): (number | null)[] => {
      town.run(year * TICKS_PER_YEAR + monthStart(id) + TICKS_PER_DAY);
      return quota(town);
    };
    expect(at(6, "sickle")).toEqual([900, null]);
    expect(at(6, "dust")).toEqual([900, 450]);
    expect(at(7, "sprout")).toEqual([450, 900]);
    expect(town.view.mission.trade()?.routes[0]?.buys[0]).toMatchObject({ quota: 120, nextQuota: null });
    expect(at(8, "sprout")).toEqual([900, null]);
  });

  it("are missed when too many homes are without food at the end of a month", () => {
    const town = peopledTown(300, [], floodAlways("fair"), withPair(easy3, { notBeforeYear: 1, latestYear: 2 }));
    town.run(3 * TICKS_PER_YEAR);
    expect(moments(town)).toContain("3 missed");
  });

  it("leave the draws of all other years alone", () => {
    const weights = { floodWeights: mission3.floodWeights };
    for (const seed of [1, 2, 3, 4]) {
      const town = founded(weights, {}, seed);
      const [ours, plain] = [floods(town, 16), floods(worksTown([], weights, plain3, seed), 16)];
      const first = Number(moments(town)[0]?.split(" ")[0]);
      ours.forEach((strength, i) => {
        if (i + 1 < first || i > first + 1) expect([plain[i], plain[i] === THIN ? LOW : plain[i]], `seed ${String(seed)}, year ${String(i + 1)}`).toContain(strength);
      });
    }
  });

  it("go on from a save made between the word and the water, and no letter comes twice", () => {
    const town = founded(floodAlways("fair"));
    town.run(6 * TICKS_PER_YEAR + monthStart("dust") + 9 * TICKS_PER_DAY);
    const db = withPair(plain3);
    const again = townOf(loadSim(db, town.sim.serialize()), db);
    town.run(8 * TICKS_PER_YEAR);
    again.run(8 * TICKS_PER_YEAR);
    expect(moments(again)).toEqual(["8 season", "8 second", "8 met"]);
    expect(again.sim.hash()).toBe(town.sim.hash());
  });
});

describe("the data of the pair", () => {
  const compile = (thinPair: object, more: object = {}): MissionSpec | undefined => compileContent({
    ...rawMission3Content, missions: rawMission3Content.missions.map((one) => (
      { ...Object.fromEntries(Object.entries(one as Record<string, unknown>).filter(([key]) => key !== "lowYear")), thinPair, ...more }
    )),
  }).missions[0];
  const RAW = { strength: "meagre", notBeforeYear: 4, residentsAtLeast: 400, latestYear: 7, afterAtLeast: "low", seenInMonth: "ebb", hungryPercent: 10, untilMonth: "sickle", councilAfterDays: 7 };

  it("are read, and refused when they contradict themselves", () => {
    expect(compile(RAW)?.thinPair).toEqual({ ...PAIR, residentsAtLeast: 400, partner: null });
    expect(() => compile({ ...RAW, afterAtLeast: "meagre" })).toThrow(/afterAtLeast/);
    expect(() => compile({ ...RAW, latestYear: 3 })).toThrow(/latestYear/);
    expect(() => compile({ ...RAW, untilMonth: "brim" })).toThrow(/untilMonth/);
    expect(() => compile({ ...RAW, partner: { id: "nobody", quotaPercent: 50 } })).toThrow(/partner/);
    expect(() => compile(RAW, { lowYear: (rawMission3Content.missions[0] as Record<string, unknown>)["lowYear"] })).toThrow(/not both/);
  });
});
