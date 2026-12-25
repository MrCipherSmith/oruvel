import { describe, expect, it } from "vitest";
import { watchHarvest } from "./harvestWatch";
import { DEFAULT_MISSION, loadWorld } from "./world";

/** Figures the picture of a town may show at once: the limit of `pnpm budget`. */
const FIGURES = 240;
/** Days at the end of the month on which a small plot can already lie cut. */
const SHEAF_DAYS = 4;

// The owner's word (D_reapers_on_every_plot): no crop goes down by itself. Whole ripe months of
// real towns, plot by plot and day by day, wherever the plot lies. The third number only says that
// there was a harvest to look at: how many fields a town has by then is a matter of its plan.
describe("the harvest of a played town", () => {
  it.each([[DEFAULT_MISSION, 3, 10], ["m02_clay_and_reed", 4, 12]])("has somebody on every plot with a crew on every day of the ripe month (%s)", async (mission, years, fewest) => {
    const { rows, peakFigures } = watchHarvest(await loadWorld(mission), 1, years);
    const worked = rows.filter((row) => row.crewDays > 0);
    expect(worked.length).toBeGreaterThanOrEqual(fewest);
    for (const row of worked) {
      const plot = `year ${String(row.year)}, plot ${row.at.join(",")}`;
      expect(row.seenDays, plot).toBe(row.crewDays);
      // In the last days of the month the crop lies and is stood up in sheaves; until then somebody cuts.
      expect(row.reapDays, plot).toBeGreaterThanOrEqual(row.crewDays - SHEAF_DAYS);
      expect(row.most, plot).toBeLessThanOrEqual(row.handsNeeded);
      if (row.crewDays > 12) expect(row.most, plot).toBeGreaterThanOrEqual(Math.ceil(row.handsNeeded / 2));
    }
    // Nobody works where the town has no hands, and the crews do not break the limit of drawn people.
    expect(rows.reduce((sum, row) => sum + row.seenOnEmptyDays, 0)).toBe(0);
    expect(peakFigures).toBeLessThanOrEqual(FIGURES);
  });
});
