// Public entry point of @rc/settler: the scripted settler (M1-45) and the balance tool (M1-47).
export { civicSpan, distanceTo, lotStrips, overlaps, parentStreet, rankSites, streetPath, streetPaths } from "./layout";
export type { Ground, Rect, Site, SiteRules } from "./layout";
export { parsePlan } from "./plan";
export type { SettlerPlan } from "./plan";
export { createSettler } from "./settler";
export type { Decision, Settler, SettlerPort } from "./settler";
export { countFood, hex32, runSettler } from "./run";
export type { GoalResult, RunOptions, RunReport, RunResult, RunTiming, StrandedRow, TroubleRow, YearRow } from "./run";
export { budgetOf, budgetText, worstOf } from "./budget";
export type { BudgetLine, BudgetReport } from "./budget";
export { DEFAULT_MISSION, REPO_ROOT, loadWorld, plannedMissions } from "./world";
export type { World } from "./world";
export { sceneWriter } from "./sceneFile";
export type { Kept } from "./sceneFile";
export { OWN_KINDS, SHRINES, wayPlan } from "./keepers";
export { setNumber, setStock } from "./keeperDoc";
