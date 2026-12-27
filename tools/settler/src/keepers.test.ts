// The scripted settler and the Keepers (D_keepers; keepers.ts): it builds shrines when its plan asks for them, puts
// hands into them, and one of each reaches a young town. The larger towns are measured by
// `pnpm --filter @rc/settler keepers`, whose figures stand in docs/planning/keepers.md, 2.10.
import { describe, expect, it } from "vitest";
import { SHRINES, SHRINE_PLAN, keepersWorld, measureKeepers, shrinePlan, wayPlan } from "./keepers";

const world = await keepersWorld();

describe("the settler and the Keepers", () => {
  it("a plan without shrines is the plan of the mission; one with them names both, and their hands behind food and watch", () => {
    expect(shrinePlan(world.plan, null)).toBe(world.plan);
    const asked = shrinePlan(world.plan, SHRINE_PLAN);
    expect(asked.chains?.map(({ building }) => building)).toEqual(expect.arrayContaining([...SHRINES]));
    expect(asked.chains).toHaveLength((world.plan.chains?.length ?? 0) + SHRINES.length);
    expect(asked.sectors?.first.indexOf("worship")).toBe(2);
    expect(shrinePlan(world.plan, SHRINE_PLAN, false).sectors).toBe(world.plan.sectors);
  });

  it("places one shrine of each Keeper, mans them, and the houses are tended", () => {
    const { report, months, years } = measureKeepers(world, 1, 4, shrinePlan(world.plan, { atResidents: 120, residentsEach: 1000, most: 1 }));
    expect(report.invariantProblems).toEqual([]);
    expect(report.refusedCommands).toEqual({});
    expect(months.at(-1)?.keepers).toMatchObject([{ shrines: 1, manned: 1 }, { shrines: 1, manned: 1 }]);
    const judged = years.filter((row) => row.shrines === 1 && row.bare === 0);
    expect(judged.length).toBeGreaterThanOrEqual(2);
    for (const row of judged) expect(row, `month ${String(row.month)}`).toMatchObject({ enough: true });
  }, 120_000);

  // Seven years of one seed; the whole table is `pnpm --filter @rc/settler keeper-ways` (docs/planning/keepers.md, 2.11).
  it("tied cords with shrines and offerings, silence with shrines left alone, and nothing at all without a shrine; feasts are held out of the purse", () => {
    const [without, steady, neglect, festive] = (["without", "steady", "neglect", "festive"] as const).map((way) => measureKeepers(world, 1, 7, wayPlan(world.plan, way)));
    for (const run of [without, steady, neglect, festive]) expect([run?.report.invariantProblems, run?.report.refusedCommands]).toEqual([[], {}]);
    expect(without?.held).toEqual([]);
    for (const keeper of [0, 1]) {
      const cords = steady?.held.filter((day) => day.keeper === keeper).map(({ after }) => after) ?? [];
      expect(cords.findIndex((after) => after >= 3), `Keeper ${String(keeper)}`).toBeLessThan(2);
      expect(steady?.held.some((day) => day.keeper === keeper && day.offered && day.taken > 0)).toBe(true);
      expect(neglect?.held.filter((day) => day.keeper === keeper).at(-1)).toMatchObject({ tended: false, offered: false, after: 0 });
    }
    expect(steady?.months.at(-1)?.heard).toBe(true);
    expect(neglect?.months.at(-1)?.heard).toBe(false);
    expect(steady?.feasts).toEqual([]);
    expect(festive?.feasts.length).toBeGreaterThanOrEqual(2);
    expect(festive?.feasts.every(({ reached }) => reached)).toBe(true);
    expect(festive?.report.lowestFunds).toBe(steady?.report.lowestFunds);
    // Never deeper in debt because of a shrine.
    expect(steady?.report.lowestFunds).toBeGreaterThanOrEqual((without?.report.lowestFunds ?? 0) - 100);
  }, 120_000);
});
