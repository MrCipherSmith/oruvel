// The settler in a town of great works (decision D_works): what its plan asks for, and that it wins mission 3.
import { describe, expect, it } from "vitest";
import { cropsWanted, plotsBesides } from "./greatWorks";
import { measureCrown } from "./crown";
import { parsePlan } from "./plan";
import { loadWorld } from "./world";

const world = await loadWorld("m03_keepers_hill");

describe("the crops of a plan", () => {
  const plan = { ...world.plan, crops: [{ good: "sesame", atResidents: 400, residentsEach: 2000, most: 1, feeds: false }, { good: "lentils", atResidents: 500, residentsEach: 300, most: 2, feeds: true }] };

  it("wait for the people they are for, and grow with them up to the most", () => {
    const plots = (people: number): number[] => cropsWanted(plan, people).map((crop) => crop.plots);
    expect(plots(399)).toEqual([0, 0]);
    expect(plots(400)).toEqual([1, 0]);
    expect(plots(500)).toEqual([1, 2]);
    expect(plots(900)).toEqual([1, 2]);
  });

  it("come on top of the plots the town eats from only when nobody eats them", () => {
    expect(plotsBesides(plan, 900)).toBe(1);
    expect(plotsBesides({ ...world.plan, crops: [] }, 900)).toBe(0);
  });

  it("are refused when a number or a word is missing", () => {
    expect(() => parsePlan({ ...world.plan, crops: [{ good: "lentils", atResidents: 1, residentsEach: 1, most: 1 }] })).toThrow(/feeds/);
    expect(() => parsePlan({ ...world.plan, limits: [{ building: "goods_yard", good: "silt", limit: 0 }] })).toThrow(/limit/);
    expect(() => parsePlan({ ...world.plan, lean: { reserve: -1, fieldsFirst: true } })).toThrow(/reserve/);
    expect(() => parsePlan({ ...world.plan, lean: { reserve: 100 } })).toThrow(/fieldsFirst/);
  });
});

describe("mission 3 as the settler plays it (seed 3)", () => {
  const run = measureCrown(world, 3, 12);

  it("is won, with every stage of the stair done, no order refused and nothing broken", () => {
    expect(run.status).toBe("won");
    expect(run.stages).toHaveLength(3);
    expect(run.report.invariantProblems).toEqual([]);
    expect(run.report.refusedCommands).toEqual({});
  });

  it("meets the thin year in its sixth year at the latest, and nobody goes hungry in it", () => {
    expect(run.lowYear.map((moment) => moment.split("@")[0])).toEqual(["reading", "peak", "met"]);
    expect(Number(run.lowYear[1]?.split("@")[1])).toBeLessThanOrEqual(6);
    expect(run.hungerMonths).toBe(0);
  });
});
