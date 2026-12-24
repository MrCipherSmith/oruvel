import { describe, expect, it } from "vitest";
import { band, csvCell, printSummary, timingCsv, toCsv, totals } from "./report";
import type { RunReport } from "./run";

describe("tables of the balance tool", () => {
  it("takes the lower middle value as the median and does not change its input", () => {
    const values = [9, 1, 5, 3];
    expect(band(values)).toEqual({ min: 1, median: 3, max: 9 });
    expect(values).toEqual([9, 1, 5, 3]);
    expect(band([])).toBeNull();
  });

  it("quotes only the cells that need it and leaves a missing value empty", () => {
    expect([csvCell("a"), csvCell(null), csvCell('b,"c"'), csvCell(0)]).toEqual(["a", "", '"b,""c"""', "0"]);
    expect(toCsv(["x", "y"], [[1, null]])).toBe("x,y\n1,\n");
  });

  it("sums count tables over runs, largest first, ties by name", () => {
    const runs = [{ refusedPlaces: { b: 1, a: 1 } }, { refusedPlaces: { c: 5, a: 0 } }] as unknown as RunReport[];
    expect(totals(runs, (r) => r.refusedPlaces)).toEqual([["c", 5], ["a", 1], ["b", 1]]);
  });

  it("prints a dash for a band without values", () => {
    expect(printSummary([{ name: "goal", band: null, note: "0/2 seeds" }])).toContain("goal       -       -       -  0/2 seeds");
  });

  it("writes timings in a table of their own", () => {
    expect(timingCsv([{ seed: 1, timing: { meanStepMs: 0.25, maxStepMs: 3, totalMs: 12.4 } }, { seed: 2, timing: null }]))
      .toBe("seed,mean_step_ms,max_step_ms,total_ms\n1,0.2500,3.00,12\n2,,,\n");
  });
});
