// Which voiced line belongs to what happens in the town (docs/story: the script of a mission
// gives every line its trigger and how often it may be said). This file reads the events of
// a step, the messages the town watch made of them, and the simulation view. It gives the
// simulation no order and changes nothing in it (FR-AUD-06): its answer is a list of line
// ids, and what it remembers is kept in the save's interface section, never hashed.
//
// A line is named `<mission>.<moment>`: the moments below are tried for the mission that is
// played, and a moment without a line in the table of voiced lines (data/voice.json) is
// simply not said. So a mission without a line for a moment needs no change here.
//
//   moment                 trigger
//   family.first           residents came to a house (the first time)
//   well.first             a water source was built
//   plot.first             a farm plot was marked out
//   sowing.first           a plot was sown
//   harvest.first          a plot was cut and something lies on it
//   granary.first          the good of the stock goal was put into a store
//   house.rises            a house rose a tier
//   flood.coming           the watch says "the water came" (topic flood.came)
//   flood.peak             the water stands above low water and has stopped rising
//   flood.going            the watch says "the water is gone" (topic flood.gone)
//   family.leaves          the watch says residents left for want of food, or a house was abandoned
//   fire.risk              a building's fire risk reached the warning mark
//   fire.start             a building caught fire
//   ruin.rebuilt           rubble was rebuilt
//   funds.low              the watch says "rings are few" (topic fundsLow)
//   goal.population.half   the population goal stands at half or more
//   goal.barley.half       the stock goal stands at half or more: held back until the month
//                          has ended, and not said when the whole goal is met by then
//   goal.population.met    the population goal began to hold
//   goal.barley.met        the stock goal began to hold
//   victory                the mission is won
//   stay                   the player chose to stay and govern
//   year.turn.quiet        the year turned, and in the year that ended no fire started, no
//                          house fell a tier and nobody left; not in the year of the victory
//
// "Once in a mission" and "once in a game year" come from the table (`per`). A goal line that
// falls into the tick of the victory is left out, and none is said after it: the Council's
// letter says it.

import type { ContentDb, VoiceLineDef } from "@rc/content";
import type { JsonObject } from "@rc/save";
import type { SimEvent, SimView } from "@rc/sim-core";

/** The part of a message of the town watch that is read here. */
export interface ToldMessage {
  readonly topic: string;
}

export interface VoiceCuesOptions {
  readonly view: SimView;
  readonly content: ContentDb;
  /** The table of voiced lines. */
  readonly lines: readonly VoiceLineDef[];
  /** The first part of this mission's line ids ("m01"). */
  readonly prefix: string;
  /** True for a city that came from a save. */
  readonly continued: boolean;
  /** What `saved()` returned when the city was last saved, or anything else. */
  readonly saved?: unknown;
}

export interface VoiceCues {
  /** The events of a step and the messages the watch made of them: the lines to say, in order. */
  events(events: readonly SimEvent[], messages: readonly ToldMessage[]): string[];
  /** Once a frame, with what the watch's look told: the lines that depend on the date and the water. */
  look(messages: readonly ToldMessage[]): string[];
  /** The line of the mission's opening letter if it was not read aloud yet, else null. It then counts as read. */
  letterOpened(): string | null;
  /** The id of a moment's line, or null when this mission has none. */
  lineOf(moment: string): string | null;
  saved(): JsonObject;
}

/** Watch topics that mean "residents left because food did not reach them". */
const LEFT_FOR_FOOD: readonly string[] = ["left.fell.need.food", "left.noWaterNoFood"];
/** The moments that are "the first time something happened": a town without a memory of them is not told them late. */
const FIRST_TIMES: readonly string[] = [
  "letter.open", "family.first", "well.first", "plot.first", "sowing.first", "harvest.first", "granary.first", "house.rises", "fire.risk",
  "ruin.rebuilt", "funds.low",
];

/** The lines about the goals on the way to the victory. */
const GOAL_MOMENTS: readonly string[] = ["goal.population.half", "goal.barley.half", "goal.population.met", "goal.barley.met"];
/** One height step in the unit of `FloodView.levelFp`. */
const LEVEL_ONE = 1024;

interface Memory {
  /** Line id to the year index in which it was last said. */
  said: Record<string, number>;
  /** The year index the look last saw. */
  year: number;
  /** True when a fire started, a house fell or residents left in that year. */
  trouble: boolean;
  /** The year index of the victory, or -1. */
  wonYear: number;
  /** The month (counted from the first of year 1) in which the stock goal reached its half and the line waits, or -1. */
  halfMonth: number;
}

function remembered(saved: unknown, year: number): Memory | null {
  if (typeof saved !== "object" || saved === null) return null;
  const from = saved as Record<string, unknown>;
  const said: Record<string, number> = {};
  if (typeof from["said"] !== "object" || from["said"] === null) return null;
  for (const [id, at] of Object.entries(from["said"])) if (typeof at === "number" && Number.isInteger(at)) said[id] = at;
  const int = (value: unknown, fallback: number): number => (typeof value === "number" && Number.isInteger(value) ? value : fallback);
  return { said, year: int(from["year"], year), trouble: from["trouble"] === true, wonYear: int(from["wonYear"], -1), halfMonth: int(from["halfMonth"], -1) };
}

export function createVoiceCues(options: VoiceCuesOptions): VoiceCues {
  const { view, content, prefix } = options;
  const table = new Map(options.lines.map((line) => [line.id, line]));
  const monthsPerYear = content.calendar.months.length;
  const ticksPerDay = content.calendar.ticksPerDay;

  const lineOf = (moment: string): string | null => {
    const id = `${prefix}.${moment}`;
    return table.has(id) ? id : null;
  };
  const yearNow = (): number => view.date().yearIndex;
  const monthNow = (): number => {
    const date = view.date();
    return date.yearIndex * monthsPerYear + date.monthIndex;
  };
  const goalIndex = (kind: "population" | "stock"): number => view.goals().findIndex((goal) => goal.kind === kind);
  const populationGoal = goalIndex("population");
  const stockGoal = goalIndex("stock");
  /** The good of the stock goal, or -1 when the goal counts all food or there is none. */
  const stockGood = view.goals()[stockGoal]?.good ?? -1;
  const half = (index: number): boolean => {
    const goal = view.goals()[index];
    return goal !== undefined && goal.target > 0 && goal.current * 2 >= goal.target;
  };
  const met = (index: number): boolean => view.goals()[index]?.met === true;

  const fresh = (): Memory => {
    const made: Memory = { said: {}, year: yearNow(), trouble: false, wonYear: -1, halfMonth: -1 };
    if (!options.continued) return made;
    // A town saved before it had this memory: nobody knows which first times it has had,
    // so none is told late. Its goals and its mission say where they stand themselves.
    const mark = (moment: string, done: boolean): void => {
      const id = lineOf(moment);
      if (id !== null && done) made.said[id] = made.year;
    };
    for (const moment of FIRST_TIMES) mark(moment, true);
    mark("goal.population.half", half(populationGoal));
    mark("goal.barley.half", half(stockGoal));
    mark("goal.population.met", met(populationGoal));
    mark("goal.barley.met", met(stockGoal));
    const status = view.mission.status;
    mark("victory", status !== "playing");
    mark("stay", status === "governing" || status === "movedOn");
    return made;
  };
  const kept = remembered(options.saved, yearNow()) ?? fresh();
  let lookedDay = -1;

  /** True when the line exists and its limit allows it now; it then counts as said. */
  // The recorded line says that new rings come only at the turn of the year. While the Council
  // still pays for a deed (D_council_pays_for_deeds) that is not true, so the line keeps for later.
  const councilWillPay = (): boolean => view.mission.councilSteps().some((step) => step.open);
  const take = (moment: string, out: string[]): boolean => {
    const id = lineOf(moment);
    const line = id === null ? undefined : table.get(id);
    if (id === null || line === undefined) return false;
    const last = kept.said[id];
    const year = yearNow();
    if (last !== undefined && (line.per === "mission" || last === year)) return false;
    kept.said[id] = year;
    out.push(id);
    return true;
  };
  /** Marks a line as said without saying it. */
  const skip = (moment: string): void => {
    const id = lineOf(moment);
    if (id !== null && kept.said[id] === undefined) kept.said[id] = yearNow();
  };
  const wasSaid = (moment: string): boolean => {
    const id = lineOf(moment);
    return id === null || kept.said[id] !== undefined;
  };

  /** The half-way lines of the two goals, read from where the goals stand. */
  const halves = (out: string[]): void => {
    if (!wasSaid("goal.population.half") && half(populationGoal)) take("goal.population.half", out);
    if (!wasSaid("goal.barley.half") && kept.halfMonth < 0 && half(stockGoal)) {
      if (met(stockGoal)) skip("goal.barley.half");
      else kept.halfMonth = monthNow();
    }
  };

  return {
    events(events, messages) {
      const out: string[] = [];
      const won = events.some((event) => event.kind === "missionWon");
      const burnt = new Set<number>();
      for (const event of events) if (event.kind === "buildingBurnt") burnt.add(event.id);
      let counted = false;
      /** The Council's grain of this batch, until the report that it entered the store has gone by. */
      let fromCouncil: Extract<SimEvent, { readonly kind: "councilGrain" }> | null = null;
      for (const event of events) {
        switch (event.kind) {
          case "councilGrain":
            fromCouncil = event;
            break;
          case "residentsChanged":
            if (event.change > 0) take("family.first", out);
            else if (event.change < 0) kept.trouble = true;
            counted = true;
            break;
          case "buildingAdded": {
            if (burnt.has(event.id)) break; // rubble takes the place of what burnt: nothing was built
            const role = content.buildings[event.building]?.role;
            if (role === "water_source") take("well.first", out);
            else if (role === "farm_plot") take("plot.first", out);
            break;
          }
          case "plotChanged":
            if (event.state === 1) take("sowing.first", out);
            break;
          case "plotHarvested":
            if (event.amount > 0) take("harvest.first", out);
            break;
          case "goodsStored":
            // The line speaks of the town's own barley; the Council's grain has its Herald card.
            if (fromCouncil !== null && fromCouncil.id === event.id && fromCouncil.good === event.good && fromCouncil.amount === event.amount) {
              fromCouncil = null;
              counted = true;
              break;
            }
            if (event.amount > 0 && (stockGood < 0 || event.good === stockGood)) take("granary.first", out);
            counted = true;
            break;
          case "houseTierChanged":
            if (event.tier > event.previous) take("house.rises", out);
            else kept.trouble = true;
            break;
          case "houseAbandoned":
            kept.trouble = true;
            take("family.leaves", out);
            break;
          case "fireRiskMarked":
            take("fire.risk", out);
            break;
          case "fireStarted":
            kept.trouble = true;
            take("fire.start", out);
            break;
          case "buildingRebuilt":
            take("ruin.rebuilt", out);
            break;
          case "goalChanged":
            counted = true;
            if (!event.met) break;
            if (event.goal === populationGoal) {
              if (won) skip("goal.population.met");
              else take("goal.population.met", out);
            } else if (event.goal === stockGoal) {
              // The whole goal in the month of its half: the half is not said (the script's rule).
              skip("goal.barley.half");
              kept.halfMonth = -1;
              if (won) skip("goal.barley.met");
              else take("goal.barley.met", out);
            }
            break;
          case "missionWon":
            kept.wonYear = yearNow();
            // What the goal lines would say, the Council's letter says now; none of them is said after it.
            for (const moment of GOAL_MOMENTS) skip(moment);
            kept.halfMonth = -1;
            take("victory", out);
            break;
          case "missionContinued":
            if (event.choice === "stayAndGovern") take("stay", out);
            break;
          default:
            break;
        }
      }
      for (const message of messages) {
        if (message.topic === "flood.came") take("flood.coming", out);
        else if (message.topic === "flood.gone") take("flood.going", out);
        else if (message.topic === "fundsLow" && !councilWillPay()) take("funds.low", out);
        else if (LEFT_FOR_FOOD.includes(message.topic)) take("family.leaves", out);
      }
      if (counted && !won) halves(out);
      return out;
    },
    look(messages) {
      const out: string[] = [];
      for (const message of messages) {
        if (message.topic === "flood.gone") take("flood.going", out);
        else if (message.topic === "fundsLow" && !councilWillPay()) take("funds.low", out);
      }
      const day = Math.floor(view.tick / ticksPerDay);
      if (day === lookedDay) return out;
      lookedDay = day;
      const year = yearNow();
      if (year !== kept.year) {
        // Asked of the year that ended. A town nobody lives in has no quiet year to be pleased with.
        if (year > kept.year && !kept.trouble && kept.wonYear !== kept.year && view.mission.status !== "won" && view.city().population > 0) {
          take("year.turn.quiet", out);
        }
        kept.year = year;
        kept.trouble = false;
      }
      const flood = view.flood;
      if (flood.active && flood.levelFp > flood.lowWaterLevel * LEVEL_ONE) {
        // The first day on which the water is no lower than it will be tomorrow, after a day of rising.
        const { tick } = view;
        if (flood.levelFpAt(tick + ticksPerDay) <= flood.levelFp && flood.levelFpAt(Math.max(0, tick - ticksPerDay)) < flood.levelFp) take("flood.peak", out);
      }
      halves(out);
      if (kept.halfMonth >= 0 && monthNow() > kept.halfMonth) {
        kept.halfMonth = -1;
        if (met(stockGoal)) skip("goal.barley.half");
        // Eaten below the half meanwhile: the line would not be true, and waits for the next time.
        else if (half(stockGoal)) take("goal.barley.half", out);
      }
      return out;
    },
    letterOpened() {
      const out: string[] = [];
      take("letter.open", out);
      return out[0] ?? null;
    },
    lineOf,
    saved() {
      return { said: { ...kept.said }, year: kept.year, trouble: kept.trouble, wonYear: kept.wonYear, halfMonth: kept.halfMonth };
    },
  };
}
