// Mission 2 as far as the rules of its first line go (docs/planning/m2-build-plan.md): the
// settler founds a town on Soku Bend, builds the hall and a reckoner, and the town pays.
import { describe, expect, it } from "vitest";
import { runSettler } from "./run";
import { DEFAULT_MISSION, loadWorld } from "./world";

const world = await loadWorld("m02_clay_and_reed");
const result = runSettler(world, 1, { years: 2 });

describe("the settler on mission 2", () => {
  it("plays data set 2 on its own map; mission 1 keeps set 1", async () => {
    expect(world.start.mission.id).toBe("m02_clay_and_reed");
    expect(world.start.content.town).not.toBeNull();
    expect((await loadWorld(DEFAULT_MISSION)).start.content.town).toBeNull();
  });

  it("builds one hall and a reckoner, and the town gathers tax and pays its hands", () => {
    const { report, sim } = result;
    expect(report.invariantProblems).toEqual([]);
    expect(report.refusedCommands).toEqual({});
    expect(report.built.at(-1)?.standing).toMatchObject({ steward_hall: 1, reckoner_office: 1 });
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
