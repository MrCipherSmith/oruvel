// The budget test (TR-10; NFR-PERF-06): a town that meets a mission's goals must stay well inside
// the size the game is designed for, in the two things the drawing pays for. Pure: from the report
// of a run and the caps of the content (`loadDesignCap`) to a verdict.
import type { DesignCapDef } from "@rc/content";
import type { RunReport } from "./run";

export type BudgetReport = Pick<RunReport, "peakBuildings" | "peakFigures">;

export interface BudgetLine {
  readonly what: "building instances" | "rendered figures";
  readonly peak: number;
  readonly cap: number;
  /** The most a run may reach: the design's share of the cap. */
  readonly limit: number;
  /** Tenths of a percent of the cap, rounded up, so that a line over its limit never reads as on it. */
  readonly permille: number;
  readonly over: boolean;
}

/** Both peaks of a run against their caps. Exactly the share is still inside. */
export function budgetOf(report: BudgetReport, cap: DesignCapDef): readonly BudgetLine[] {
  const line = (what: BudgetLine["what"], peak: number, most: number): BudgetLine => ({
    what, peak, cap: most, limit: Math.floor((most * cap.goalRunSharePercent) / 100), permille: Math.ceil((peak * 1000) / most),
    over: peak * 100 > most * cap.goalRunSharePercent,
  });
  return [line("building instances", report.peakBuildings, cap.buildingInstances), line("rendered figures", report.peakFigures.all, cap.figuresRendered)];
}

/** The larger of each peak over several runs: the run a mission is judged by. */
export function worstOf(reports: readonly BudgetReport[]): BudgetReport {
  const most = (pick: (report: BudgetReport) => number): number => reports.reduce((top, report) => Math.max(top, pick(report)), 0);
  const fullest = reports.reduce<BudgetReport["peakFigures"] | null>((top, { peakFigures }) => (top === null || peakFigures.all > top.all ? peakFigures : top), null);
  return { peakBuildings: most((report) => report.peakBuildings), peakFigures: fullest ?? { walkers: 0, posts: 0, yards: 0, townspeople: 0, all: 0 } };
}

export function budgetText(line: BudgetLine): string {
  return `peak ${line.what} ${String(line.peak)} of ${String(line.cap)}: ${(line.permille / 10).toFixed(1)} % (at most ${String(line.limit)})${line.over ? "  OVER" : ""}`;
}
