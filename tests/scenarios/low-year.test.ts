// The one flood of mission 3 that is not left to chance (decision D_works; rule in sim-core systems/works/low-year.ts;
// `lowYear` in the mission's file). The town is a sandbox without people unless a test is about them.
import { describe, expect, it } from "vitest";
import type { MissionSpec } from "../../packages/content/src/index";
import { changed, content3, peopledTown, stair, worksTown } from "./works-town";
import { TICKS_PER_DAY, TICKS_PER_YEAR, monthStart, strengthIndex } from "./town";
import type { Town } from "./town";

const script = (content3.missions[0] as MissionSpec).lowYear;
if (script === null) throw new Error("mission 3 has no low year");
const READING = monthStart("dust") + TICKS_PER_DAY;
const LOW = strengthIndex("low");
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const weights = { floodWeights: (content3.missions[0] as MissionSpec).floodWeights };
const founded = (seed: number): Town => worksTown([stair], weights, content3, seed);
/** The first stage was done on a day (from 0). */
const staged = (town: Town, day: number): Town =>
  changed(town, ({ systems: { works } }) => { for (const name of ["firstStageDay", "lastStageDay"]) works.numbers[works.names.indexOf(name)] = day + 1; }, content3);
/** What the Reading of a year said, and what the water was a year later. */
const readings = (town: Town, years: number): { said: number; came: number }[] => {
  const out: { said: number; came: number }[] = [];
  for (let year = Math.floor(town.view.tick / TICKS_PER_YEAR); year < years; year++) {
    town.run(year * TICKS_PER_YEAR + READING);
    const said = town.view.flood.forecast;
    town.run((year + 1) * TICKS_PER_YEAR + monthStart("mudfoot"));
    out.push({ said, came: town.view.flood.strength });
  }
  return out;
};

describe("the low year", () => {
  it("is what the mission's data says", () => {
    expect(script).toMatchObject({ strength: LOW, latestYear: 6, calmYears: 2, afterAtLeast: strengthIndex("fair"), hungryPercent: 10 });
  });

  it("comes at the first Reading after the first stage, with every seed, and the word of that Reading is true", () => {
    for (const seed of SEEDS.slice(0, 5)) {
      const town = staged(founded(seed), 200);
      const [first, second] = readings(town, 2);
      expect(first, String(seed)).toEqual({ said: LOW, came: LOW });
      expect(second?.came, String(seed)).toBeGreaterThanOrEqual(script.afterAtLeast);
      expect(town.eventsOf("lowYear").map(({ moment }) => moment).slice(0, 2), String(seed)).toEqual(["season", "reading"]);
    }
  });

  it("a stage done after the Reading of a year is answered by the Reading of the next", () => {
    const town = founded(3);
    town.run(TICKS_PER_YEAR + READING + 10 * TICKS_PER_DAY);
    const after = staged(town, Math.floor(town.view.tick / TICKS_PER_DAY));
    expect(after.view.flood.forecast).toBe(town.view.flood.forecast);
    const [, next] = [readings(after, 2), readings(after, 3)];
    expect(next[0]).toEqual({ said: LOW, came: LOW });
  });

  it("without any stage it is the Reading of the latest year; the two years before it are not low; it comes once in twenty years", () => {
    for (const seed of SEEDS.slice(0, 3)) {
      const town = founded(seed);
      const all = readings(town, 20);
      expect(all[script.latestYear - 1], String(seed)).toEqual({ said: LOW, came: LOW });
      for (let y = script.latestYear - 1 - script.calmYears; y < script.latestYear - 1; y++) expect(all[y]?.came).toBeGreaterThan(LOW);
      expect(all[script.latestYear]?.came).toBeGreaterThanOrEqual(script.afterAtLeast);
      expect(town.eventsOf("lowYear").filter(({ moment }) => moment === "reading")).toHaveLength(1);
    }
  }, 60_000);

  it("moves no other flood of the town: every year outside the script is the same with it and without it", () => {
    const seed = 4;
    const [with1, without] = [readings(founded(seed), 14), readings(worksTown([stair], weights, undefined, seed), 14)];
    const touched = (year: number): boolean => year >= script.latestYear - 1 - script.calmYears && year <= script.latestYear;
    expect(with1.filter((_, year) => !touched(year))).toEqual(without.filter((_, year) => !touched(year)));
  });

  it("a save between the Reading and the highest water gives the same year", () => {
    const town = staged(founded(2), 200);
    town.run(READING + 5 * TICKS_PER_DAY);
    const copy = town.fork();
    for (const one of [town, copy]) one.run(TICKS_PER_YEAR + monthStart("thresh"));
    expect(copy.sim.hash()).toBe(town.sim.hash());
    expect(copy.view.flood.strength).toBe(LOW);
  });

  it("says that the season has come only when a stage stands", () => {
    const [none, one] = [founded(1), staged(founded(1), 100)];
    for (const town of [none, one]) town.run(monthStart("sickle") + 2 * TICKS_PER_DAY);
    expect(none.eventsOf("lowYear")).toEqual([]);
    expect(one.eventsOf("lowYear").map(({ moment }) => moment)).toEqual(["season"]);
  });
});

describe("the end of the low year", () => {
  /** What is said of the year now running when at its worst month end so many homes in a thousand were empty. */
  const judged = (start: Town, worst: number): string[] => {
    const town = changed(start, ({ systems: { works } }) => {
      for (const [name, value] of [["lowPhase", 2], ["lowYear", 1], ["lowWorst", worst]] as const) works.numbers[works.names.indexOf(name)] = value;
    }, content3);
    town.run(monthStart("thresh") + TICKS_PER_DAY);
    return town.eventsOf("lowYear").map(({ moment }) => moment);
  };

  it("is met with 9 or 10 homes in a hundred empty at the worst, and missed with 11", () => {
    const nobody = worksTown([], {}, content3);
    expect([90, 100, 110].map((worst) => judged(nobody, worst))).toEqual([["met"], ["met"], ["missed"]]);
  });

  it("looks at the homes itself: a town without a crumb misses it", () => {
    expect(judged(peopledTown(150, [], { startMonth: 6 }, content3), 0)).toEqual(["missed"]);
  });
});
