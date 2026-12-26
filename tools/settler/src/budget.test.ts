// The rule of the budget test (TR-10, NFR-PERF-06) on reports made by hand; the towns themselves
// are held to it in settler.test.ts and settler-m02.test.ts, and over several seeds by `pnpm budget`.
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { MISSIONS, loadDesignCap } from "@rc/content";
import { describe, expect, it } from "vitest";
import { budgetOf, budgetText, worstOf } from "./budget";
import type { BudgetReport } from "./budget";
import { REPO_ROOT, plannedMissions } from "./world";

const report = (peakBuildings: number, townspeople: number, walkers = 0): BudgetReport => ({ peakBuildings, peakFigures: { walkers, posts: 0, yards: 0, townspeople, all: walkers + townspeople } });
const cap = { buildingInstances: 1000, figuresRendered: 300, goalRunSharePercent: 80 };
const over = (peaks: BudgetReport): string[] => budgetOf(peaks, cap).filter((line) => line.over).map((line) => line.what);

describe("the budget test (TR-10, NFR-PERF-06)", () => {
  it("passes a town at 80 % of both caps and fails one that is over either by one", () => {
    expect(over(report(800, 240))).toEqual([]);
    expect(over(report(801, 240))).toEqual(["building instances"]);
    expect(over(report(800, 200, 41))).toEqual(["rendered figures"]);
    expect(over(report(801, 241))).toEqual(["building instances", "rendered figures"]);
  });

  it("keeps the limit whole and never writes a line that is over as if it were on the limit", () => {
    const [line] = budgetOf(report(5, 0), { ...cap, buildingInstances: 6 });
    expect(line).toMatchObject({ limit: 4, over: true });
    expect(budgetText(budgetOf(report(801, 0), cap)[0] as NonNullable<typeof line>)).toBe("peak building instances 801 of 1000: 80.1 % (at most 800)  OVER");
  });

  it("judges a mission by the largest of each peak over its runs", () => {
    expect(worstOf([report(60, 100, 10), report(50, 90, 40), report(70, 20)])).toEqual(report(70, 90, 40));
  });

  it("covers every mission of the campaign, with the caps of the content", () => {
    expect(plannedMissions()).toEqual(MISSIONS.map(({ id }) => id));
    expect(plannedMissions()).toEqual(expect.arrayContaining(["m01_first_furrow", "m02_clay_and_reed"]));
    expect(budgetOf(report(0, 0), loadDesignCap()).map((line) => line.limit)).toEqual([800, 240]);
  });
});

describe("the count of people without the engine", () => {
  /** The modules a source brings in when it runs: a statement that only takes types leaves nothing behind. */
  const runtimeImports = (source: string): string[] =>
    [...source.matchAll(/^(?:import|export)\s+(?!type\b)(?:[^;"']*?\sfrom\s+)?["']([^"']+)["']/gm)].map((match) => match[1] ?? "");

  it("brings in no engine module, however far the imports go", () => {
    const seen = new Set<string>();
    const outside = new Set<string>();
    const visit = (file: string): void => {
      if (seen.has(file)) return;
      seen.add(file);
      for (const name of runtimeImports(readFileSync(file, "utf8"))) {
        if (name.startsWith(".")) visit(resolve(dirname(file), name.replace(/\.js$/, ".ts")));
        else outside.add(name);
      }
    };
    const game = resolve(REPO_ROOT, "packages/render-babylon/src/game");
    visit(resolve(game, "figureCount.ts"));
    expect(seen.size).toBeGreaterThan(3);
    expect([...outside].filter((name) => !name.startsWith("@rc/"))).toEqual([]);
    // The reader of the imports does see the engine where there is one.
    expect(runtimeImports(readFileSync(resolve(game, "instanceSet.ts"), "utf8")).some((name) => name.startsWith("@babylonjs/"))).toBe(true);
  });
});
