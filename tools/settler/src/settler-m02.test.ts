// Mission 2 as far as the rules of its first two lines go (docs/planning/m2-build-plan.md): the
// settler founds a town on Soku Bend, makes baskets, builds the hall and its reckoners, and the
// town lives in houses of tier 3 and pays.
import { describe, expect, it } from "vitest";
import { parsePlan } from "./plan";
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
    expect(() => parsePlan({ ...plan, sectors: { ...plan.sectors, whenShort: undefined } })).toThrow(/sectors\.whenShort/);
    expect(() => parsePlan({ ...plan, plots: { ...plan.plots, shapes: [[4]] } })).toThrow(/plots\.shapes/);
    expect(() => parsePlan({ ...plan, plots: { ...plan.plots, leastWater: 1001 } })).toThrow(/plots\.leastWater/);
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

  it("a town of huts without baskets stands still, but lives and never reaches the floor", () => {
    const seen = measureUpkeep(short, 1, 3, hutsPlan(short.plan));
    expect(seen.mostOfTier).toBe(0);
    expect(seen.endResidents).toBeGreaterThan(80);
    expect(seen.longestAtFloor).toBe(0);
  });
});
