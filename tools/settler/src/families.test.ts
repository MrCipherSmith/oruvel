// The scripted settler and families and ages (D_families_and_ages; families.ts): it takes the offer when its plan says
// so and leaves it alone when not, and a town that has the rule from its founding is still won. Long games are
// measured by `pnpm --filter @rc/settler families`; the figures stand in docs/planning/families-and-ages.md, 12.
import { describe, expect, it } from "vitest";
import { familiesWorld, measureFamilies } from "./families";

describe("the settler and the offer", () => {
  it("takes it on the day it stands, and is the same town as without it until then", async () => {
    const world = await familiesWorld("offer", 2);
    const [off, taken] = [measureFamilies(world, 1, 4, "off"), measureFamilies(world, 1, 4, "offer")];
    expect([off.since, taken.since]).toEqual([null, 3]);
    expect([off.problems, taken.problems, taken.report.refusedCommands]).toEqual([[], [], {}]);
    expect(taken.rows.slice(0, 2)).toEqual(off.rows.slice(0, 2));
    expect(taken.rows[3]?.counts?.born).toBeGreaterThan(0);
  }, 120_000);

  it("a town that raises its own from the founding grows as one that does not", async () => {
    const world = await familiesWorld("founding");
    const { rows, problems, since } = measureFamilies(world, 1, 4, "founding");
    expect([problems, since]).toEqual([[], 1]);
    expect(rows.at(-1)?.residents).toBeGreaterThan(200);
    expect(rows.at(-1)?.children).toBeGreaterThan(0);
  }, 120_000);
});
