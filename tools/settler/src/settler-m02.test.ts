// Mission 2 from the first path to the crown (docs/planning/m2-build-plan.md, lines 1 to 3): the
// settler founds a town on Soku Bend, makes baskets, builds the hall and its reckoners, answers
// Naveth's order, plants, paves, and wins.
import { loadDesignCap } from "@rc/content";
import { describe, expect, it } from "vitest";
import { budgetOf } from "./budget";
import { measureCrown } from "./crown";
import { crownVariant, parsePlan } from "./plan";
import { runSettler } from "./run";
import { hutsPlan, measureUpkeep, upkeepWorld } from "./upkeep";
import { DEFAULT_MISSION, loadWorld } from "./world";

const world = await loadWorld("m02_clay_and_reed");
const result = runSettler(world, 1, { years: 2 });

describe("the settler on mission 2", () => {
  it("plays data set 2 on its own map; mission 1 keeps set 1", async () => {
    expect(world.start.mission.id).toBe("m02_clay_and_reed");
    expect(world.start.content.town).not.toBeNull();
    expect((await loadWorld(DEFAULT_MISSION)).start.content.town).toBeNull();
  });

  it("builds the chain of baskets, one hall and its reckoners, and the town gathers tax and pays its hands", () => {
    const { report, sim } = result;
    expect(report.invariantProblems).toEqual([]);
    expect(report.refusedCommands).toEqual({});
    expect(report.built.at(-1)?.standing).toMatchObject({ reed_camp: 1, basket_weaver: 1, goods_yard: 1, trading_court: 1, healer_hut: 1 });
    expect(sim.view.treasury()).toMatchObject({ hall: "working", paysWages: true });
    const months = sim.view.annals();
    expect(months.some((month) => month.tax > 0)).toBe(true);
    expect(months.every((month) => month.wagesUnpaid === 0)).toBe(true);
    expect(report.lowestFunds).toBeGreaterThanOrEqual(world.start.mission.debtLimit ?? 0);
    // Every ring is on a line: the two years add up to what the purse changed by, in the view and in the report.
    const rings = report.yearly.reduce((all, year) => all + Object.values(year.ledger).reduce((sum, line) => sum + line, 0), 0);
    expect(sim.view.ledger().lastYearTotal + sim.view.ledger().thisYearTotal).toBe(rings);
    expect(rings).toBe(sim.view.funds - sim.view.start.startFunds);
  });

  it("gives the same town again after a save and load in the middle of a month", () => {
    expect(runSettler(world, 1, { years: 2, saveAtTick: 11_237 }).report).toEqual(result.report);
  });
});

describe("the plan of a town that makes things", () => {
  const { plan } = world;

  it("names only what the mission allows and the data knows", () => {
    const { content, mission } = world.start;
    const chains = plan.chains ?? [];
    expect(chains.length).toBeGreaterThan(0);
    for (const { building } of chains) expect(mission.allowedBuildings, building).toContain(content.buildings.findIndex((kind) => kind.id === building));
    for (const sector of [...(plan.sectors?.first ?? []), ...(plan.sectors?.whenShort ?? [])]) expect(content.labour.sectors.map((entry) => entry.id)).toContain(sector);
    expect(content.goods.map((good) => good.id)).toContain(plan.sectors?.whileHeld.good);
  });

  it("refuses a bad field by name", () => {
    const line = plan.chains?.[0];
    expect(() => parsePlan({ ...plan, chains: [{ ...line, residentsEach: 0 }] })).toThrow(/chains/);
    expect(() => parsePlan({ ...plan, chains: "all" })).toThrow(/chains/);
    expect(() => parsePlan({ ...plan, chains: [{ ...line, nearHomes: "yes" }] })).toThrow(/nearHomes/);
    expect(() => parsePlan({ ...plan, sectors: { ...plan.sectors, whenShort: undefined } })).toThrow(/sectors\.whenShort/);
    expect(() => parsePlan({ ...plan, plots: { ...plan.plots, shapes: [[4]] } })).toThrow(/plots\.shapes/);
    expect(() => parsePlan({ ...plan, plots: { ...plan.plots, leastWater: 1001 } })).toThrow(/plots\.leastWater/);
    expect(() => parsePlan({ ...plan, plots: { ...plan.plots, moreDepth: 0 } })).toThrow(/plots\.moreDepth/);
    expect(() => parsePlan({ ...plan, lots: { ...plan.lots, withRings: { funds: 400 } } })).toThrow(/lots\.withRings\.vacancyBelow/);
    expect(() => parsePlan({ ...plan, streetsOfTheBest: { ...plan.streetsOfTheBest, garden: 3 } })).toThrow(/streetsOfTheBest\.garden/);
    expect(() => parsePlan({ ...plan, streetsOfTheBest: { ...plan.streetsOfTheBest, homes: -1 } })).toThrow(/streetsOfTheBest\.homes/);
    expect(() => parsePlan({ ...plan, wareOrder: { answer: "some", keep: 0 } })).toThrow(/wareOrder\.answer/);
    expect(() => parsePlan({ ...plan, wareOrder: { answer: "all", keep: 0, sends: "baskets" } })).toThrow(/wareOrder\.sends/);
    expect(() => parsePlan({ ...plan, taxStep: 1.5 })).toThrow(/taxStep/);
  });
});

describe("check 1 on one seed: a town of tier 3 pays for itself (all seeds: pnpm --filter @rc/settler upkeep)", () => {
  const short = upkeepWorld(world);

  it("rises to tier 3, and tax then covers wages over the months", () => {
    const seen = measureUpkeep(short, 1, 3);
    expect(seen.report.invariantProblems).toEqual([]);
    expect(seen.firstHouseDay).not.toBeNull();
    expect(seen.mostOfTier).toBeGreaterThanOrEqual(150);
    expect(seen.taxAfter).toBeGreaterThan(seen.wagesAfter);
    expect(seen.longestAtFloor).toBeLessThanOrEqual(6);
    for (const maker of seen.makers) expect(maker.noCarter * 10, maker.building).toBeLessThanOrEqual(maker.days);
  });

  it("a town of huts without baskets stands still, but lives and does not stay at the floor", () => {
    const seen = measureUpkeep(short, 1, 3, hutsPlan(short.plan));
    expect(seen.mostOfTier).toBe(0);
    expect(seen.endResidents).toBeGreaterThan(80);
    // Its hall waits for a hundred people, because no baskets are paid for (D_hall_after_baskets): 0 to 3 months over seeds 1 to 10.
    expect(seen.longestAtFloor).toBeLessThanOrEqual(3);
  });
});

describe("check 2 on one seed: mission 2 can be won (all seeds: pnpm --filter @rc/settler crown)", () => {
  // Seed 1 is the quickest of the twenty, which keeps the test short.
  const SEED = 1;

  it("wins with orders, gardens and paving, and the purse stays within its bounds", () => {
    const seen = measureCrown(world, SEED, 8);
    expect(seen.report.invariantProblems).toEqual([]);
    expect(seen.report.refusedCommands).toEqual({});
    expect(seen.status).toBe("won");
    expect(seen.report.goals.every((goal) => goal.day !== null)).toBe(true);
    expect(seen.report.lowestFunds).toBeGreaterThanOrEqual(world.start.mission.debtLimit ?? 0);
    expect(seen.longestAtFloor).toBeLessThanOrEqual(6);
    // TR-10, NFR-PERF-06: townspeople give way to the people of the rules (D_townspeople_give_way).
    expect(budgetOf(seen.report, loadDesignCap()).filter((line) => line.over).map((line) => line.what)).toEqual([]);
    expect(seen.orders.some((entry) => entry.sent > 0 && entry.rings > 0)).toBe(true);
    // Notice first, then the families, three months later.
    expect(seen.wave).toMatchObject({ told: 10 });
    const { calendar } = world.start.content;
    expect((seen.wave?.cameDay ?? 0) - (seen.wave?.toldDay ?? 0)).toBe(3 * calendar.daysPerMonth);
  }, 120_000);

  it("ten families with no place: the notice comes, nobody else does, and nothing breaks", () => {
    const seen = measureCrown(world, SEED, 6, { plan: crownVariant(world.plan, "no-room") });
    expect(seen.report.invariantProblems).toEqual([]);
    expect(seen.status).toBe("playing");
    expect(seen.wave).toMatchObject({ told: 10 });
    expect(seen.wave?.came).toBeLessThan(10);
  }, 120_000);
});
