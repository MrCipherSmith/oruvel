// One playthrough: a city, a settler, and an observer that measures through the public API.
// A clock may be handed in by a command-line tool; nothing measured with it reaches the
// report, so a report depends on the options and the seed alone.
import type { ContentDb, GoalDef, MissionSpec } from "@rc/content";
import { figureCounter, type FigureCount } from "@rc/render-babylon/figure-count";
import { BUILDING_REPORTS, PLOT_IDLE, PLOT_SOWN, createSim, loadSim } from "@rc/sim-core";
import type { Sim, SimEvent, SimView } from "@rc/sim-core";
import type { SettlerPlan } from "./plan";
import { createSettler } from "./settler";
import type { Decision, Settler } from "./settler";
import { visitBook } from "./trade";
import type { VisitResult } from "./trade";
import type { World } from "./world";

/** What a goal asks for: units, people, rings, knots; 1 for a knot by name and for a monument. */
const targetOf = (goal: GoalDef): number => ("atLeast" in goal ? goal.atLeast : goal.kind === "knot" || goal.kind === "monument" ? 1 : goal.residents);

export interface GoalResult {
  readonly kind: string;
  readonly good: string | null;
  readonly atLeast: number;
  /** First day of play (from 0, the mission's start date) on which the goal was met, or null. */
  readonly day: number | null;
  /** Its best value on any day. */
  readonly best: number;
}

export interface YearRow {
  /** Calendar years, from 1. The mission starts inside the first, which is therefore short. */
  readonly year: number;
  /** Strength of the flood that opened the year (the one its harvest grew on). */
  readonly flood: string;
  readonly population: number;
  readonly funds: number;
  /**
   * The year's ledger as the view gives it: rings by line, spending negative. A town that pays its
   * own way settles a month on the first tick after it, so the last row lacks the tax and the
   * wages of its last month; an earlier row has them.
   */
  readonly ledger: Readonly<Record<string, number>>;
  /** Food in granaries at the end of the year, and its highest amount on any day of the year. */
  readonly stored: number;
  readonly storedPeak: number;
  /** Food left lying on plots at the end of the year. */
  readonly onPlots: number;
  readonly harvested: number;
  /** Food vendors put into larders. */
  readonly handedOut: number;
  /** What the residents would eat in the year if they never lacked food. */
  readonly need: number;
  /** harvested - need. */
  readonly surplus: number;
  readonly plots: number;
  readonly lots: number;
  /** Residents by housing tier, lowest first. */
  readonly tiers: readonly number[];
  readonly mood: number;
  readonly employed: number;
  readonly workforce: number;
  readonly jobs: number;
}

/** The longest time one building of a kind went on reporting one and the same trouble. */
export interface TroubleRow {
  readonly building: string;
  readonly report: string;
  /** Days summed over all buildings of the kind. */
  readonly days: number;
  readonly longestDays: number;
  readonly longestFromTick: number;
  readonly longestAt: readonly [number, number];
}

/** One plot's harvest and what the inspector said of the plot on the day before. */
export interface HarvestRow {
  readonly tick: number;
  readonly year: number;
  readonly flood: string;
  readonly at: readonly [number, number];
  readonly tiles: number;
  readonly units: number;
  readonly fertilityPermille: number;
  readonly staffingPermille: number;
}

/** What fire did in a run, counted from the simulation's events. */
export interface FireCounts {
  /** Buildings whose risk reached the warning mark. */
  readonly marked: number;
  readonly started: number;
  /** Of those started, the ones that came from a burning neighbour. */
  readonly spread: number;
  readonly putOut: number;
  readonly burnt: number;
  readonly rebuilt: number;
}

/**
 * How fire hurt the town, in residents. All null or 0 in a run without a burnt building.
 * "After the fire" is every day from the one on which the first building burnt down.
 */
export interface FireHarm {
  /** Day of play on which the first fire started, and on which the first building burnt down. */
  readonly firstFireDay: number | null;
  readonly firstBurntDay: number | null;
  /** House lots among the buildings burnt. */
  readonly housesBurnt: number;
  /** Residents on the day before the first building burnt down. */
  readonly residentsBefore: number | null;
  /** The fewest residents on any later day, and the day of it. */
  readonly lowestAfter: number | null;
  readonly lowestAfterDay: number | null;
  /** The largest fall from any day's residents to the fewest on a later day, once a building had burnt. */
  readonly worstFall: number;
}

/** The first months of a town, before and around its first harvest. Days are days of play, from 0. */
export interface EarlyTown {
  /** Day on which the Council's grain for the first granary arrived, or null. */
  readonly councilGrainDay: number | null;
  readonly councilGrainUnits: number;
  /** First day on which any resident's house held food. */
  readonly firstFedDay: number | null;
  /** First day on which every resident's house held food (and somebody lived in the town). */
  readonly allFedDay: number | null;
  readonly firstHarvestDay: number | null;
  /** Residents at the end of the day before the first harvest (the families that came hungry or fed). */
  readonly residentsAtFirstHarvest: number | null;
  /** Residents, mood (mean of the days' ends) and share of fed residents (mean, percent) over the first `EARLY_DAYS` days. */
  readonly residentsAfter: readonly number[];
  readonly meanMood: number;
  readonly meanFedPercent: number;
  /** Food in store at the end of the day before the first harvest: what was left of the Council's grain. */
  readonly storedBeforeFirstHarvest: number | null;
}

/** A step the Council pays for, and the day of play on which it did, or null. */
export interface StepResult { readonly kind: string; readonly target: number; readonly rings: number; readonly day: number | null }

/** A question of the Council (decision D_council_question). Days are days of play. */
export interface QuestionResult {
  readonly year: number;
  readonly kind: string;
  readonly askedDay: number;
  /** What the town had, and what was asked for, on the day of asking. */
  readonly had: number;
  readonly target: number;
  readonly rings: number;
  readonly afterVictory: boolean;
  /** "declined", "met", "missed", or "open" at the end of the run. */
  readonly end: string;
  readonly endDay: number | null;
  /** What the town had when the question was judged. */
  readonly current: number | null;
}

/** What a town had built by the end of a day of play, and what it had spent on building by then. */
export interface BuiltBy {
  readonly day: number;
  /** Rings booked on the construction line so far, as a positive number. */
  readonly spent: number;
  /** Buildings and plots standing, by content id. */
  readonly standing: Readonly<Record<string, number>>;
  readonly population: number;
}

/**
 * The days of play at whose end `RunReport.built` is read: the first two days (what a player
 * can place at once), the first harvest's eve, and a year of play.
 */
export const BUILT_MARKS = [1, 95, 239] as const;

/** The days of play at which `EarlyTown.residentsAfter` is read: every 4 months of the first year of play. */
export const EARLY_MARKS = [96, 192, 240] as const;
export const EARLY_DAYS = 240;

/** A harvest that still lay on its plot when the plot went idle. */
export interface StrandedRow { readonly tick: number; readonly at: readonly [number, number]; readonly units: number }

/**
 * What the goals did besides being met for the first time, and when the mission would have
 * been won under two other readings of a goal (decision D_food_and_fields: options for the
 * owner, measured and not built). Days are days of play, read at each day's end.
 */
export interface GoalsRead {
  /** Times a goal that held stopped holding (the simulation's "goalChanged" with `met` false). */
  readonly lost: number;
  /** First day on which every goal held at once if a goods goal counted the stalls' stock with the stores'. */
  readonly wonDayIfStallsCount: number | null;
  /** The day on which the last goal was met for the first time: the victory if a goal, once met, stayed met. */
  readonly wonDayIfKept: number | null;
}

export interface RunReport {
  readonly seed: number;
  readonly years: number;
  readonly ticks: number;
  readonly goals: readonly GoalResult[];
  /** The tick of the simulation's "missionWon" event, or null when the mission was not won. */
  readonly wonTick: number | null;
  /** The same as a day of play, counted like the goals' days. */
  readonly wonDay: number | null;
  readonly goalsRead: GoalsRead;
  readonly fires: FireCounts;
  readonly fireHarm: FireHarm;
  readonly early: EarlyTown;
  readonly built: readonly BuiltBy[];
  /** The mission's steps in the order of its list (decision D_council_pays_for_deeds). */
  readonly steps: readonly StepResult[];
  /** The Council's questions, one for each that was put. */
  readonly questions: readonly QuestionResult[];
  /** The caravans that came, one row for each, with what was traded. */
  readonly visits: readonly VisitResult[];
  /** Rings in the purse at the end of the run. */
  readonly finalFunds: number;
  /** The lowest the purse stood at the end of any day. */
  readonly lowestFunds: number;
  readonly yearly: readonly YearRow[];
  /** Buildings, plots and gardens that stood at once, as the design's cap counts them (TR-10). */
  readonly peakBuildings: number;
  /** Everybody the map showed at the fullest moment looked at (every FIGURES_EVERY ticks), and who they were. */
  readonly peakFigures: FigureCount;
  /** The same two peaks up to the day of the victory, or null for a town that did not win. */
  readonly peakAtVictory: { readonly buildings: number; readonly figures: number } | null;
  /** Walkers of the rules; a family is one. */
  readonly peakWalkers: number;
  readonly peakPopulation: number;
  readonly houseRises: number;
  readonly houseFalls: number;
  readonly housesAbandoned: number;
  readonly floods: Readonly<Record<string, number>>;
  /** Places the view refused while the settler looked for one, by reason. */
  readonly refusedPlaces: Readonly<Record<string, number>>;
  /** Decisions that were wanted and stayed blocked, by rule and reason. */
  readonly blockedRules: Readonly<Record<string, number>>;
  /** Commands the simulation refused although the view had allowed them. Should be empty. */
  readonly refusedCommands: Readonly<Record<string, number>>;
  readonly commands: number;
  readonly troubles: readonly TroubleRow[];
  readonly harvests: readonly HarvestRow[];
  readonly stranded: readonly StrandedRow[];
  /** Problems the debug check reported (first ten). Should be empty. */
  readonly invariantProblems: readonly string[];
  readonly hash: string;
}

export interface RunTiming { readonly meanStepMs: number; readonly maxStepMs: number; readonly totalMs: number }

export interface RunOptions {
  readonly years: number;
  readonly plan?: SettlerPlan;
  /** Who plays in the settler's place: a recorded player (recorded.ts). */
  readonly by?: Settler;
  /** What the settler is told of the mission, when that is not the mission played (a forced flood it is not warned of). */
  readonly told?: MissionSpec;
  /**
   * Strengths (ids) the floods of these calendar years are given, by the developer's command: two
   * low floods in a row, for one. The settler is not warned; the Reading announces them as any other.
   */
  readonly floods?: readonly { readonly year: number; readonly strength: string }[];
  /** Serialises the city at this tick, restores it and plays on with the copy. */
  readonly saveAtTick?: number;
  /** Called at the end of every day with the view: for a check that looks at more than the report holds. */
  readonly onDay?: (view: SimView) => void;
  /** Asked at the end of every day after `onDay`: true ends the run there. The report is then about the days played. */
  readonly until?: (view: SimView) => boolean;
  /** Every event of the run, with the tick it came in. */
  readonly onEvent?: (event: SimEvent, tick: number) => void;
  /** Called after every step with all its events (often none) and the view: for a check that listens as the game does. */
  readonly onStep?: (events: readonly SimEvent[], view: SimView) => void;
  /** Milliseconds from any origin. Only the tools have one. */
  readonly clock?: () => number;
}

export interface RunResult {
  readonly report: RunReport;
  readonly timing: RunTiming | null;
  readonly log: readonly Decision[];
  readonly settler: Settler;
  readonly sim: Sim;
}

export function hex32(value: number): string {
  return (value >>> 0).toString(16).padStart(8, "0");
}

function sorted(map: ReadonlyMap<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [key, value] of [...map].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))) out[key] = value;
  return out;
}

/** Ticks between two counts of the figures: a second of play, in which a walker comes one tile along. */
export const FIGURES_EVERY = 10;

const bump = (map: Map<string, number>, key: string, by = 1): void => { map.set(key, (map.get(key) ?? 0) + by); };

/** Buildings and plots that stand, by content id. */
function standingOf(content: ContentDb, view: SimView): Record<string, number> {
  const counts = new Map<string, number>();
  const b = view.buildings;
  for (let i = 0; i < b.slots; i++) if (b.alive[i] === 1) bump(counts, content.buildings[b.kind[i] as number]?.id ?? "?");
  return Object.fromEntries([...counts].sort((p, q) => (p[0] < q[0] ? -1 : 1)));
}

/** Food in stores, on plots and anywhere outside the larders, counted from the view. */
export function countFood(content: ContentDb, view: SimView, only = -1): { stored: number; onPlots: number; outside: number } {
  const foods = content.goods.flatMap((good, i) => (only >= 0 ? (i === only ? [i] : []) : good.category === "food" ? [i] : []));
  let stored = 0;
  let onPlots = 0;
  let outside = 0;
  const b = view.buildings;
  for (let i = 0; i < b.slots; i++) {
    if (b.alive[i] !== 1) continue;
    const role = content.buildings[b.kind[i] as number]?.role;
    if (role === "house") continue;
    let held = 0;
    for (const good of foods) held += b.stock(i, good);
    if (role === "storage") stored += held;
    if (role === "farm_plot") onPlots += held;
    outside += held;
  }
  const w = view.walkers;
  for (let i = 0; i < w.slots; i++) {
    // A vendor's amount is an allowance on its stall's stock, not goods in hand.
    if (w.alive[i] !== 1 || !foods.includes(w.goodOf(i)) || content.walkers.kinds[w.kind[i] as number]?.behaviour === "patrol") continue;
    outside += w.amount[i] as number;
  }
  return { stored, onPlots, outside };
}

export function runSettler(world: World, seed: number, options: RunOptions): RunResult {
  const { content, map, mission } = world.start;
  const plan = options.plan ?? world.plan;
  const calendar = content.calendar;
  const ticksPerDay = calendar.ticksPerDay;
  const daysPerYear = calendar.daysPerMonth * calendar.months.length;
  let ticks = options.years * daysPerYear * ticksPerDay;
  const strengths = content.flood.strengths.map((s) => s.id);

  let sim = createSim(content, map, mission, seed);
  const settler = options.by ?? createSettler(content, options.told ?? mission, plan, seed);

  const goalDay: (number | null)[] = mission.goals.map(() => null);
  const goalBest: number[] = mission.goals.map(() => 0);
  let wonTick: number | null = null;
  const fires = { marked: 0, started: 0, spread: 0, putOut: 0, burnt: 0, rebuilt: 0 };
  let firstFireDay: number | null = null;
  let firstBurntDay: number | null = null;
  let housesBurnt = 0;
  let residentsBefore: number | null = null;
  let lowestAfter: number | null = null;
  let lowestAfterDay: number | null = null;
  let highSinceBurnt = 0;
  let worstFall = 0;
  let grainDay: number | null = null;
  let grainUnits = 0;
  let firstFedDay: number | null = null;
  let goalsLost = 0;
  let wonDayIfStallsCount: number | null = null;
  /** Units of a good (or of all food, for -1) in the stalls. */
  const inStalls = (view: SimView, good: number): number => {
    const b = view.buildings;
    let held = 0;
    for (let i = 0; i < b.slots; i++) {
      if (b.alive[i] !== 1 || content.buildings[b.kind[i] as number]?.role !== "vendor") continue;
      if (good >= 0) held += b.stock(i, good);
      else content.goods.forEach((kind, g) => { if (kind.category === "food") held += b.stock(i, g); });
    }
    return held;
  };
  let allFedDay: number | null = null;
  let firstHarvestDay: number | null = null;
  let residentsAtFirstHarvest: number | null = null;
  let grainLeft: number | null = null;
  const residentsAfter: number[] = [];
  let moodSum = 0;
  let fedSum = 0;
  let earlyDays = 0;
  let populationYesterday = 0;
  const built: BuiltBy[] = [];
  const stepDay = new Map<number, number>();
  const questions: { -readonly [K in keyof QuestionResult]: QuestionResult[K] }[] = [];
  /** Construction of the calendar years already closed. */
  let spentBefore = 0;
  let storedYesterday = 0;
  let lowestFunds = sim.view.funds;
  /** Whole days before the mission's start date. */
  const firstDay = Math.trunc(sim.view.start.startTick / ticksPerDay);
  const yearly: YearRow[] = [];
  const floods = new Map<string, number>();
  const refusedCommands = new Map<string, number>();
  const problems: string[] = [];
  const harvests: HarvestRow[] = [];
  const forecasts = new Map<number, { fertility: number; staffing: number }>();
  const stranded: StrandedRow[] = [];
  const troubles = new Map<string, { building: string; report: string; days: number; longest: number; from: number; at: readonly [number, number] }>();
  const streaks = new Map<number, { report: string; days: number; from: number }>();
  let peakBuildings = 0;
  let peakWalkers = 0;
  let peakFigures: FigureCount = { walkers: 0, posts: 0, yards: 0, townspeople: 0, all: 0 };
  let peakAtVictory: { buildings: number; figures: number } | null = null;
  let countFigures = figureCounter(sim.view, content);
  let peakPopulation = 0;
  let commands = 0;
  let rises = 0;
  let falls = 0;
  let abandoned = 0;
  let harvested = 0;
  let need = 0;
  let storedPeak = 0;
  let foodBefore = 0;

  // The strength of the year the mission starts in; later years are read on their first day.
  let floodOfYear = sim.view.flood.active ? sim.view.flood.strength : -1;
  bump(floods, strengths[floodOfYear] ?? "none");

  const dayOfPlay = (tick: number): number => Math.trunc(tick / ticksPerDay) - firstDay;
  const visits = visitBook(() => sim.view, dayOfPlay);
  const watch = (events: readonly SimEvent[], tick: number): void => {
    const view = sim.view;
    options.onStep?.(events, view);
    for (const event of events) {
      visits.hear(event, tick);
      options.onEvent?.(event, tick);
      switch (event.kind) {
        case "plotHarvested": {
          if (content.goods[event.good]?.category === "food") harvested += event.amount;
          if (firstHarvestDay === null) {
            firstHarvestDay = dayOfPlay(tick);
            residentsAtFirstHarvest = populationYesterday;
            grainLeft = storedYesterday;
          }
          const slot = view.buildings.slotOf(event.id);
          const seen = forecasts.get(event.id);
          if (slot >= 0) {
            harvests.push({
              tick, year: Math.trunc(tick / (daysPerYear * ticksPerDay)) + 1, flood: strengths[floodOfYear] ?? "none",
              at: [view.buildings.x[slot] as number, view.buildings.y[slot] as number],
              tiles: (view.buildings.w[slot] as number) * (view.buildings.h[slot] as number), units: event.amount,
              fertilityPermille: seen?.fertility ?? -1, staffingPermille: seen?.staffing ?? -1,
            });
          }
          break;
        }
        case "houseTierChanged":
          if (event.tier > event.previous) rises++; else falls++;
          break;
        case "houseAbandoned":
          abandoned++;
          break;
        case "fireRiskMarked": fires.marked++; break;
        case "councilStepPaid": stepDay.set(event.step, dayOfPlay(tick)); break;
        case "councilQuestionAsked":
          questions.push({
            year: view.date().yearIndex + 1, kind: event.question, askedDay: dayOfPlay(tick), had: view.mission.question()?.current ?? 0, target: event.target,
            rings: event.amount, afterVictory: view.mission.wonTick >= 0, end: "open", endDay: null, current: null,
          });
          break;
        case "councilQuestionAnswered":
        case "councilQuestionMet":
        case "councilQuestionMissed": {
          // One may end and the next be put in one tick; the end is told first.
          const last = questions.at(-1);
          if (last === undefined || (event.kind === "councilQuestionAnswered" && event.taken)) break;
          last.end = event.kind === "councilQuestionAnswered" ? "declined" : event.kind === "councilQuestionMet" ? "met" : "missed";
          last.endDay = dayOfPlay(tick);
          if (event.kind !== "councilQuestionAnswered") { last.current = event.current; last.target = event.target; }
          break;
        }
        case "councilGrain":
          grainDay = dayOfPlay(tick);
          grainUnits += event.amount;
          break;
        case "fireStarted":
          firstFireDay ??= dayOfPlay(tick);
          fires.started++;
          if (event.spreadFrom >= 0) fires.spread++;
          break;
        case "fireOut": fires.putOut++; break;
        case "buildingBurnt":
          fires.burnt++;
          if (content.buildings[event.building]?.role === "house") housesBurnt++;
          if (firstBurntDay === null) {
            firstBurntDay = dayOfPlay(tick);
            residentsBefore = populationYesterday;
            highSinceBurnt = populationYesterday;
          }
          break;
        case "buildingRebuilt": fires.rebuilt++; break;
        case "missionWon": wonTick = event.tick; break;
        case "goalChanged": if (!event.met && tick > 0) goalsLost++; break;
        case "plotChanged": {
          const slot = event.state === PLOT_IDLE ? view.buildings.slotOf(event.id) : -1;
          const units = slot < 0 ? 0 : view.buildings.stockTotal(slot);
          if (units > 0) stranded.push({ tick, at: [view.buildings.x[slot] as number, view.buildings.y[slot] as number], units });
          break;
        }
        default:
      }
    }
  };

  const goalValue = (view: SimView, index: number, population: number): number => {
    const goal = mission.goals[index];
    if (goal === undefined) return 0;
    switch (goal.kind) {
      case "population": return population;
      case "stock": return countFood(content, view, goal.good).stored;
      case "funds": return view.funds;
      case "housing_tier": {
        let people = 0;
        const b = view.buildings;
        for (let i = 0; i < b.slots; i++) {
          if (b.alive[i] === 1 && content.buildings[b.kind[i] as number]?.role === "house" && (b.tier[i] as number) >= goal.tier) people += b.residents[i] as number;
        }
        return people;
      }
      case "strand": return view.mission.strands().find((strand) => strand.strand === goal.strand)?.tied ?? 0;
      case "knot": return view.mission.strands().some((strand) => strand.knots.some((one) => one.knot === goal.knot && one.tied)) ? 1 : 0;
      case "monument": return view.goals()[index]?.current ?? 0;
      case "promises_kept": return view.mission.word()?.kept ?? 0;
      default: return 0;
    }
  };

  const lookAtTroubles = (view: SimView): void => {
    const b = view.buildings;
    for (let i = 0; i < b.slots; i++) {
      if (b.alive[i] !== 1) continue;
      const report = b.report(i);
      const id = b.idAt(i);
      if (content.buildings[b.kind[i] as number]?.role === "farm_plot" && b.state[i] === PLOT_SOWN) {
        const forecast = view.plot(i);
        if (forecast !== null) forecasts.set(id, { fertility: forecast.fertilityPermille, staffing: forecast.staffingPermille });
      }
      const streak = streaks.get(id);
      if (report === null) {
        if (streak !== undefined) streaks.delete(id);
        continue;
      }
      const kind = content.buildings[b.kind[i] as number]?.id ?? "?";
      const now = streak !== undefined && streak.report === report ? streak : { report, days: 0, from: view.tick };
      now.days++;
      streaks.set(id, now);
      const key = `${kind} ${report}`;
      const row = troubles.get(key) ?? { building: kind, report, days: 0, longest: 0, from: 0, at: [0, 0] as const };
      row.days++;
      if (now.days > row.longest) {
        row.longest = now.days;
        row.from = now.from;
        row.at = [b.x[i] as number, b.y[i] as number];
      }
      troubles.set(key, row);
    }
  };

  const closeYear = (view: SimView, year: number): void => {
    const city = view.city();
    const food = countFood(content, view);
    const b = view.buildings;
    const tiers = content.housing.tiers.slice(0, mission.maxHousingTier + 1).map(() => 0);
    let plots = 0;
    let lots = 0;
    for (let i = 0; i < b.slots; i++) {
      if (b.alive[i] !== 1) continue;
      const role = content.buildings[b.kind[i] as number]?.role;
      if (role === "farm_plot") plots++;
      if (role !== "house") continue;
      lots++;
      const tier = b.tier[i] as number;
      tiers[tier] = (tiers[tier] ?? 0) + (b.residents[i] as number);
    }
    const eaten = Math.round(need / content.housing.foodResidentsPerUnitMonth);
    const rings = (of: "thisYear" | "lastYear"): Record<string, number> => Object.fromEntries(view.ledger().lines.map((entry) => [entry.line.replace("ledger.", ""), entry[of]]));
    const before = yearly.pop();
    if (before !== undefined) yearly.push({ ...before, ledger: rings("lastYear") });
    yearly.push({
      year, flood: strengths[floodOfYear] ?? "none", population: city.population, funds: city.funds,
      ledger: rings("thisYear"),
      stored: food.stored, storedPeak, onPlots: food.onPlots, harvested,
      handedOut: harvested - (food.outside - foodBefore), need: eaten, surplus: harvested - eaten,
      plots, lots, tiers, mood: city.mood, employed: city.employed, workforce: city.workforce, jobs: city.jobs,
    });
    foodBefore = food.outside;
    harvested = 0;
    need = 0;
    storedPeak = 0;
  };

  const clock = options.clock;
  let stepMs = 0;
  let maxMs = 0;

  while (sim.view.tick < ticks) {
    const tick = sim.view.tick;
    if (options.saveAtTick === tick) {
      sim = loadSim(content, sim.serialize());
      countFigures = figureCounter(sim.view, content);
    }
    // On the first day of the year before, long before the Reading that announces it.
    const forced = (options.floods ?? []).find(({ year }) => tick === (year - 2) * daysPerYear * ticksPerDay || (tick === sim.view.start.startTick && year === 2));
    if (forced !== undefined) {
      if (!sim.enqueue({ kind: "devSetNextFlood", strength: forced.strength }).queued) throw new Error("the forced flood was not taken");
      sim.applyCommands();
    }
    if (tick % ticksPerDay === 0) {
      settler.decide({
        view: sim.view,
        give(command) {
          const receipt = sim.enqueue(command);
          commands++;
          let reason: string | null = receipt.reason;
          if (receipt.queued) {
            const applied = sim.applyCommands();
            watch(applied.events, tick);
            reason = applied.rejected[0]?.reason ?? null;
          }
          if (reason !== null) bump(refusedCommands, reason);
          return reason;
        },
      });
    }
    const before = clock === undefined ? 0 : clock();
    const step = sim.step();
    if (clock !== undefined) {
      const took = clock() - before;
      stepMs += took;
      if (took > maxMs) maxMs = took;
    }
    watch(step.events, tick);
    const view = sim.view;
    if (view.walkers.count > peakWalkers) peakWalkers = view.walkers.count;
    if (view.tick % FIGURES_EVERY === 0) {
      const figures = countFigures();
      if (figures.all > peakFigures.all) peakFigures = figures;
    }
    if (view.tick % ticksPerDay !== 0) continue;

    // Once a day, at its end.
    const day = Math.trunc(tick / ticksPerDay);
    if (day % daysPerYear === 0 && day > firstDay) {
      // The year's strength is drawn on its first tick.
      floodOfYear = view.flood.active ? view.flood.strength : -1;
      bump(floods, strengths[floodOfYear] ?? "none");
    }
    if (view.buildings.count > peakBuildings) peakBuildings = view.buildings.count;
    if (wonTick !== null) peakAtVictory ??= { buildings: peakBuildings, figures: peakFigures.all };
    const city = view.city();
    const population = city.population;
    if (population > peakPopulation) peakPopulation = population;
    const played = day - firstDay;
    if (city.fedResidents > 0 && firstFedDay === null) firstFedDay = played;
    if (population > 0 && city.fedResidents >= population && allFedDay === null) allFedDay = played;
    if (played < EARLY_DAYS) {
      moodSum += city.mood;
      fedSum += population === 0 ? 0 : Math.trunc((city.fedResidents * 100) / population);
      earlyDays++;
    }
    if ((EARLY_MARKS as readonly number[]).includes(played + 1)) residentsAfter.push(population);
    const spentThisYear = -(view.ledger().lines.find(({ line }) => line === "ledger.construction")?.thisYear ?? 0);
    if ((BUILT_MARKS as readonly number[]).includes(played)) built.push({ day: played, spent: spentBefore + spentThisYear, standing: standingOf(content, view), population });
    if ((day + 1) % daysPerYear === 0) spentBefore += spentThisYear;
    if (firstBurntDay !== null) {
      if (lowestAfter === null || population < lowestAfter) { lowestAfter = population; lowestAfterDay = played; }
      if (population > highSinceBurnt) highSinceBurnt = population;
      if (highSinceBurnt - population > worstFall) worstFall = highSinceBurnt - population;
    }
    populationYesterday = population;
    const stored = countFood(content, view).stored;
    storedYesterday = stored;
    if (stored > storedPeak) storedPeak = stored;
    if (view.funds < lowestFunds) lowestFunds = view.funds;
    let allWithStalls = mission.goals.length > 0;
    mission.goals.forEach((goal, i) => {
      const value = goalValue(view, i, population);
      if (value > (goalBest[i] as number)) goalBest[i] = value;
      const atLeast = targetOf(goal);
      if (value >= atLeast && goalDay[i] === null) goalDay[i] = day - firstDay;
      if (value + (goal.kind === "stock" ? inStalls(view, goal.good) : 0) < atLeast) allWithStalls = false;
    });
    if (allWithStalls && wonDayIfStallsCount === null) wonDayIfStallsCount = played;
    lookAtTroubles(view);
    options.onDay?.(view);
    if ((day + 1) % calendar.daysPerMonth === 0) {
      need += population;
      for (const problem of sim.debugCheck()) if (problems.length < 10) problems.push(`tick ${String(view.tick)}: ${problem}`);
    }
    if ((day + 1) % daysPerYear === 0) closeYear(view, (day + 1) / daysPerYear);
    if (options.until?.(view) === true) ticks = view.tick;
  }

  const blockedRules = new Map<string, number>();
  for (const decision of settler.log) if (decision.command === null) bump(blockedRules, `${decision.rule}: ${String(decision.verdict)}`);
  const reportOrder: readonly string[] = BUILDING_REPORTS;
  const report: RunReport = {
    seed, years: options.years, ticks,
    goals: mission.goals.map((goal, i) => ({
      kind: goal.kind,
      good: goal.kind === "stock" ? (content.goods[goal.good]?.id ?? "all_food") : null,
      atLeast: targetOf(goal),
      day: goalDay[i] ?? null,
      best: goalBest[i] as number,
    })),
    wonTick, wonDay: wonTick === null ? null : Math.trunc(wonTick / ticksPerDay) - firstDay,
    goalsRead: {
      lost: goalsLost, wonDayIfStallsCount,
      wonDayIfKept: goalDay.some((met) => met === null) ? null : goalDay.reduce<number>((last, met) => Math.max(last, met ?? 0), 0),
    },
    fires,
    fireHarm: { firstFireDay, firstBurntDay, housesBurnt, residentsBefore, lowestAfter, lowestAfterDay, worstFall },
    early: {
      councilGrainDay: grainDay, councilGrainUnits: grainUnits, firstFedDay, allFedDay, firstHarvestDay, residentsAtFirstHarvest, residentsAfter,
      meanMood: earlyDays === 0 ? 0 : Math.round(moodSum / earlyDays), meanFedPercent: earlyDays === 0 ? 0 : Math.round(fedSum / earlyDays),
      storedBeforeFirstHarvest: grainLeft,
    },
    built,
    steps: sim.view.mission.councilSteps().map((step, i) => ({ kind: step.condition, target: step.target, rings: step.rings, day: stepDay.get(i) ?? null })),
    questions, visits: visits.rows,
    finalFunds: sim.view.funds, lowestFunds, yearly, peakBuildings, peakFigures, peakAtVictory, peakWalkers, peakPopulation,
    houseRises: rises, houseFalls: falls, housesAbandoned: abandoned,
    floods: sorted(floods), refusedPlaces: sorted(settler.refusals), blockedRules: sorted(blockedRules), refusedCommands: sorted(refusedCommands), commands,
    troubles: [...troubles.values()]
      .sort((p, q) => (p.building < q.building ? -1 : p.building > q.building ? 1 : reportOrder.indexOf(p.report) - reportOrder.indexOf(q.report)))
      .map((t) => ({ building: t.building, report: t.report, days: t.days, longestDays: t.longest, longestFromTick: t.from, longestAt: t.at })),
    harvests, stranded, invariantProblems: problems, hash: hex32(sim.hash()),
  };
  return {
    report, log: settler.log, settler, sim,
    timing: clock === undefined ? null : { meanStepMs: stepMs / (ticks - sim.view.start.startTick), maxStepMs: maxMs, totalMs: stepMs },
  };
}
