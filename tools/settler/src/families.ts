// Families and ages in a played town (D_families_and_ages; docs/planning/families-and-ages.md, 6.2 and 8): the same
// town with the rule and without it. In mission 2 the settler takes the offer on the day it stands, after the
// victory or when twelve years are over; or the town has the rule from its founding, which no released mission has yet.
import { compileContent } from "@rc/content";
import { rawMission2Content } from "@rc/content/mission-2";
import type { FamilyYear, SimView } from "@rc/sim-core";
import type { SettlerPlan } from "./plan";
import { runSettler } from "./run";
import type { RunReport } from "./run";
import { loadWorld } from "./world";
import type { World } from "./world";

export const FAMILIES_IN = "m02_clay_and_reed";

/** "off": nobody takes the offer. "offer": the steward does. "founding": the town has the rule from its first day. */
export const FAMILY_MODES = ["off", "offer", "founding"] as const;
export type FamilyMode = (typeof FAMILY_MODES)[number];

/** `afterYears` lays another year of the offer over the mission, to try it on towns that do not live as long as the data ask. */
export async function familiesWorld(mode: FamilyMode, afterYears: number | null = null): Promise<World> {
  const world = await loadWorld(FAMILIES_IN);
  if (mode !== "founding" && afterYears === null) return world;
  const [mission] = rawMission2Content.missions as readonly Record<string, unknown>[];
  const content = compileContent({ ...rawMission2Content, missions: [{ ...mission, families: mode === "founding" ? { from: "founding" } : { from: "offer", afterYears } }] });
  return { ...world, start: { ...world.start, content, mission: content.missions[0] as World["start"]["mission"] } };
}

/** The town at the end of a calendar year. */
export interface FamilyRow {
  /** Calendar year, from 1. */
  readonly year: number;
  readonly status: string;
  readonly residents: number;
  readonly places: number;
  readonly hands: number;
  readonly jobs: number;
  readonly mood: number;
  readonly funds: number;
  readonly children: number;
  readonly old: number;
  readonly seekers: number;
  /** What the year counted; null while the rule is off. */
  readonly counts: FamilyYear | null;
  /** Month ends of the year in debt, and in hunger. */
  readonly debt: number;
  readonly hunger: number;
}

export interface FamiliesResult {
  readonly seed: number;
  readonly mode: FamilyMode;
  readonly report: RunReport;
  /** The year (from 1) in which the rule began, or null; and in which the town was lost, or null. */
  readonly since: number | null;
  readonly lost: number | null;
  readonly rows: readonly FamilyRow[];
  /** Days after which the debug check found something, or the ages did not add up. */
  readonly problems: readonly string[];
}

export function measureFamilies(world: World, seed: number, years: number, mode: FamilyMode, given: SettlerPlan = world.plan): FamiliesResult {
  const { calendar } = world.start.content;
  const plan: SettlerPlan = { ...given, raise: mode === "offer" };
  const rows: FamilyRow[] = [];
  const problems: string[] = [];
  let debt = 0;
  let hunger = 0;
  let lost: number | null = null;
  let last: SimView | null = null;
  const onDay = (view: SimView): void => {
    last = view;
    // The day that ends: the clock stands at the first tick of the next one.
    const days = Math.floor((view.tick - 1) / calendar.ticksPerDay);
    const dayOfYear = days % (calendar.daysPerMonth * calendar.months.length);
    if (dayOfYear % calendar.daysPerMonth !== calendar.daysPerMonth - 1) return;
    const year = Math.floor(days / (calendar.daysPerMonth * calendar.months.length)) + 1;
    if (view.funds < 0) debt++;
    if (view.trouble.famineMonths > 0) hunger++;
    if (view.mission.status === "lost") lost ??= year;
    if (Math.floor(dayOfYear / calendar.daysPerMonth) !== calendar.months.length - 1) return;
    const city = view.city();
    const families = view.families();
    const on = families?.stage === "on";
    if (on && families.children + families.grown + families.old !== city.population) problems.push(`year ${String(year)}: the ages do not add up`);
    rows.push({
      year, status: view.mission.status, residents: city.population, places: city.capacity, hands: city.workforce, jobs: city.jobs, mood: city.mood, funds: view.funds,
      children: families?.children ?? 0, old: families?.old ?? 0, seekers: families?.seekers ?? 0, counts: on ? families.thisYear : null, debt, hunger,
    });
    debt = 0;
    hunger = 0;
  };
  const { report } = runSettler(world, seed, { years, plan, onDay });
  const end = last as SimView | null;
  return { seed, mode, report, since: end?.families()?.sinceYear || null, lost, rows, problems: [...problems, ...report.invariantProblems] };
}

export const sumOf = (rows: readonly FamilyRow[], of: (row: FamilyRow) => number): number => rows.reduce((sum, row) => sum + of(row), 0);
