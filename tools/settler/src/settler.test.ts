import { describe, expect, it } from "vitest";
import { parsePlan } from "./plan";
import { balanceCsv } from "./report";
import { runSettler } from "./run";
import { loadWorld } from "./world";

const world = loadWorld();
const TICKS_PER_DAY = world.start.content.calendar.ticksPerDay;

describe("settler plan", () => {
  it("names only what mission 1 allows", () => {
    const { content, mission } = world.start;
    const { house, well, granary, stall, post, plot, road } = world.plan;
    for (const id of [house, well, granary, stall, post, plot]) {
      expect(mission.allowedBuildings, id).toContain(content.buildings.findIndex((b) => b.id === id));
    }
    expect(mission.allowedRoads).toContain(content.roads.findIndex((r) => r.id === road));
  });

  it("refuses a bad field by name", () => {
    expect(() => parsePlan({ ...world.plan, reserveFunds: "much" })).toThrow(/reserveFunds/);
    expect(() => parsePlan({ ...world.plan, lots: { ...world.plan.lots, perStep: 0 } })).toThrow(/lots\.perStep/);
    expect(() => parsePlan({ ...world.plan, streets: { ...world.plan.streets, offsets: [6] } })).toThrow(/offsets/);
    expect(() => parsePlan(null)).toThrow(/version/);
  });
});

describe("mission 1 on ground with steps", () => {
  it("is won by the scripted settler, on the day of the simulation's own event", () => {
    const { report, sim } = runSettler(world, 1, { years: 4 });
    expect(report.wonTick).toBe(sim.view.mission.wonTick);
    expect(report.wonDay).not.toBeNull();
    expect(report.goals.every((goal) => goal.day !== null && goal.day <= (report.wonDay ?? -1))).toBe(true);
    expect(report.refusedCommands).toEqual({});
  });
});

describe("one year of mission 1", () => {
  const result = runSettler(world, 1, { years: 1 });

  it("houses people without an invariant error or a refused command", () => {
    const { report, sim } = result;
    expect(report.invariantProblems).toEqual([]);
    expect(report.refusedCommands).toEqual({});
    expect(sim.view.city().population).toBeGreaterThan(0);
    const b = sim.view.buildings;
    expect(Array.from({ length: b.slots }, (_, i) => b.residents[i] ?? 0).some((people) => people > 0)).toBe(true);
    expect(report.yearly).toHaveLength(1);
    // The year's ledger adds up to what the purse changed by; the mission has no income.
    const year = report.yearly[0];
    expect(Object.values(year?.ledger ?? {}).reduce((sum, rings) => sum + rings, 0)).toBe((year?.funds ?? 0) - sim.view.start.startFunds);
  });

  it("decides once a day and logs what it gave", () => {
    expect(result.log.length).toBeGreaterThan(0);
    expect(result.log.every((d) => d.tick % TICKS_PER_DAY === 0)).toBe(true);
    const given = result.log.filter((d) => d.command !== null);
    expect(given).toHaveLength(result.report.commands);
    expect(given.map((d) => d.command)).toEqual(result.sim.view.commandLog.map((entry) => entry.command));
    expect(result.sim.view.funds).toBeGreaterThanOrEqual(world.plan.reserveFunds);
  });

  it("gives the same report again, and after a save and load in the middle of a day", () => {
    expect(runSettler(world, 1, { years: 1 }).report).toEqual(result.report);
    expect(runSettler(world, 1, { years: 1, saveAtTick: 4813 }).report).toEqual(result.report);
    expect(balanceCsv([result.report]).split("\n")).toHaveLength(3);
  });
});
