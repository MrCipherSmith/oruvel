// Which voiced line belongs to what happens in the town (docs/story: the scripts give every
// line its trigger and how often it may be said). This file reads the events of a step, the
// messages the town watch made of them, and the simulation view. It gives the simulation no
// order and changes nothing in it (FR-AUD-06): its answer is a list of line ids, and what it
// remembers is kept in the save's interface section, never hashed.
//
// MOMENTS AND POOLS (D_voice_variants). What happens is a MOMENT ("flood.coming"); the table
// of voiced lines (data/voice.json) says how often a moment may be spoken of and which lines
// belong to it. The pool of a moment is this mission's own lines (`m01.*`) with those of any
// town (`town.*`). One of them is drawn when the moment comes: among those with a recording in
// the language of the page (among all where the language has none: they are shown then), and
// never the one said last. The draw is the shell's own (`random`), outside the simulation. The
// limit counts the moment, whichever line was said. A moment without a line is not said, so
// a mission without lines of its own needs no change here. A line whose words are not true in
// every town says when it may be drawn (`when` in the table); a moment whose lines are all
// held back is not spoken of, and its limit is not used up.
//
//   moment                 trigger
//   family.first           residents came to a house (the first time)
//   families.arrive        residents came, from the year after the first family on
//   well.first             a water source was built
//   plot.first             a farm plot was marked out
//   sowing.first           a plot was sown
//   harvest.first          a plot was cut and something lies on it
//   harvest.year           the first such plot of a year, from the year after the first harvest on
//   granary.first          the good of the stock goal was put into a store
//   grain.council          the Council's grain reached the first granary
//   stall.first, post.first   the first food stall, the first watch post was placed
//   stall.built, post.built   another one was, from the year after the first on
//   house.rises            a house rose a tier
//   forecast.*             the marker was read: weak, fair or strong (`FORECAST_MOMENTS`)
//   flood.coming           the watch says "the water came" (topic flood.came)
//   flood.peak             the water stands above low water and has stopped rising
//   flood.going            the watch says "the water is gone" (topic flood.gone)
//   plots.dry              with it: the flood did not reach a plot (topic flood.dryPlot)
//   hands.short            the watch says a building has no workers and no hands are free
//   house.dry              the watch says a house has no water
//   hunger                 stores and stalls are empty and no house has food
//   family.leaves          the watch says residents left for want of food, or a house was abandoned
//   fire.risk              a building's fire risk reached the warning mark
//   post.short             the same, although a watch post works: its round does not come there
//   fire.start             a building caught fire
//   fire.out               a warden put a fire out
//   building.burnt         a building burnt down
//   ruin.rebuilt           rubble was rebuilt
//   fire.none.long         some full years passed without a fire; once in such a stretch, some
//                          weeks after the turn of the year
//   town.idle              nothing was placed for about a year, the mission is not won and no
//                          warning stands
//   funds.low, debt.start, gift.rescue, allowance   the purse (`COUNCIL_MOMENTS`)
//   goal.population.half   the population goal stands at half or more
//   goal.barley.half       the stock goal stands at half or more: held back until the month
//                          has ended, and not said when the whole goal is met by then
//   goal.*.met             a goal began to hold
//   goal.*.lost, goal.lost a goal that held does so no more (the second for a goal without a line of its own)
//   goal.again             a goal that was lost holds again
//   letter.*               the Council's letters inside a mission (`LETTER_MOMENTS`)
//   victory                the mission is won
//   stay                   the player chose to stay and govern
//   year.turn.quiet        the year turned, and in the year that ended no fire started, no
//                          house fell a tier and nobody left; not in the year of the victory
//   year.turn.trouble      the same turn after a year in which one of these happened
//
// A goal line that falls into the tick of the victory is left out, and none is said after
// it: the Council's letter says it. A letter inside a mission is not said when it comes: it
// lies on the table (`letters`) until the player opens it.

import type { ContentDb, VoiceCondition, VoiceDef, VoiceLineDef, VoiceMomentDef } from "@rc/content";
import type { JsonObject } from "@rc/save";
import type { SimEvent, SimView } from "@rc/sim-core";

import {
  AFTER_FIRST, COUNCIL_MOMENTS, FORECAST_MOMENTS, LETTER_MOMENTS, PAIR_MOMENTS, TRADE_MOMENTS, WORKS_MOMENTS, anyStands, foodIn, kindOfNews, newestBuildingDay, roundFallsShort, startYear, tradeMoment,
  type LetterMoment, type MomentFacts, type ToldMessage,
} from "./moments";

export type { ToldMessage } from "./moments";

/** The first part of the ids of lines that may be said in every town. */
export const TOWN_PREFIX = "town";

export interface VoiceCuesOptions {
  readonly view: SimView;
  readonly content: ContentDb;
  /** The moments, the voiced lines and the numbers of the cues. */
  readonly voice: Pick<VoiceDef, "moments" | "lines" | "cues">;
  /** The first part of this mission's line ids ("m01"). */
  readonly prefix: string;
  /** True for a line with a recording in the language of the page. */
  hasFile(id: string): boolean;
  /** A number from 0 up to 1, for the choice among a moment's lines. Never the simulation's. */
  random(): number;
  /** How many deeds the Council still pays for are not done yet; null, or no such option, for a town whose Council pays for none. */
  openCouncilDeeds?(): number | null;
  /** True while no warning stands in the town; asked rarely. Without it none is known of. */
  calm?(): boolean;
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
  /** The Council's letters that came during the mission, oldest first, as line ids. The letter that opened it is not among them. */
  letters(): readonly string[];
  /** True while a letter (also the opening one) was not opened yet. */
  unread(id: string): boolean;
  /** A letter was opened. True the first time: it is read aloud by itself then. */
  readLetter(id: string): boolean;
  /** The line of a moment that was said last, or the first of its pool; null when this mission has none. */
  lineOf(moment: string): string | null;
  /** Every line this mission can say: its own first, then those of any town. */
  playable(): readonly string[];
  saved(): JsonObject;
}

/** Watch topics that mean "residents left because food did not reach them". */
const LEFT_FOR_FOOD: readonly string[] = ["left.fell.need.food", "left.noWaterNoFood"];
const HOUSE_DRY: readonly string[] = ["houseDry", "houseFalling.need.water"];
/** The moments that are "the first time something happened": a town without a memory of them is not told them late. */
const FIRST_TIMES: readonly string[] = ["letter.open", "family.first", "well.first", "plot.first", "sowing.first", "harvest.first", "granary.first"];
/** The lines about the goals on the way to the victory. */
const GOAL_MOMENTS: readonly string[] = ["goal.population.half", "goal.barley.half", "goal.population.met", "goal.barley.met"];
/** One height step in the unit of `FloodView.levelFp`. */
const LEVEL_ONE = 1024;

interface Memory {
  /** Moment to the year index in which it was last spoken of. */
  said: Record<string, number>;
  /** Moment to the line that was said for it last. */
  last: Record<string, string>;
  /** The Council's letters that came during the mission, oldest first, and those not opened yet. */
  letters: string[];
  unread: string[];
  /** The year index the look last saw. */
  year: number;
  /** True when a fire started, a house fell or residents left in that year; true when a fire did. */
  trouble: boolean;
  burnt: boolean;
  /** Full years without a fire up to now; whether the running year was joined after its first day; whether the herald is to speak of them this year. */
  fireFree: number;
  partYear: boolean;
  fireFreeDue: boolean;
  /** The year index of the victory, or -1. */
  wonYear: number;
  /** The month (counted from the first of year 1) in which the stock goal reached its half and the line waits, or -1. */
  halfMonth: number;
  /** By goal index: 1 for a goal that holds, -1 for one that held and was lost. */
  goals: Record<string, number>;
}

const recordOf = (value: unknown): Record<string, unknown> => (typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {});
const isInt = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value);

export function createVoiceCues(options: VoiceCuesOptions): VoiceCues {
  const { view, content, prefix } = options;
  const numbers = options.voice.cues;
  const moments = new Map<string, VoiceMomentDef>(options.voice.moments.map((moment) => [moment.id, moment]));
  const lines = new Map<string, VoiceLineDef>(options.voice.lines.map((line) => [line.id, line]));
  const { ticksPerDay, daysPerMonth } = content.calendar;
  const monthsPerYear = content.calendar.months.length;

  const ofPrefix = (first: string): string[] => options.voice.lines.filter((line) => line.id.startsWith(`${first}.`)).map((line) => line.id);
  const playable = prefix === TOWN_PREFIX ? ofPrefix(prefix) : [...ofPrefix(prefix), ...ofPrefix(TOWN_PREFIX)];
  const pools = new Map<string, string[]>();
  for (const id of playable) {
    const moment = lines.get(id)?.moment ?? "";
    pools.set(moment, [...(pools.get(moment) ?? []), id]);
  }
  const poolOf = (moment: string): readonly string[] => pools.get(moment) ?? [];
  const has = (moment: string): boolean => poolOf(moment).length > 0;

  const yearNow = (): number => view.date().yearIndex;
  const monthNow = (): number => {
    const date = view.date();
    return date.yearIndex * monthsPerYear + date.monthIndex;
  };
  /** Day of the year, 1 is the first. */
  const dayOfYear = (): number => {
    const date = view.date();
    return date.monthIndex * daysPerMonth + date.dayIndex + 1;
  };
  const today = (): number => Math.floor(view.tick / ticksPerDay);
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
  const factsOf = (events: readonly SimEvent[], messages: readonly ToldMessage[]): MomentFacts => ({ view, content, numbers, events, messages });

  const fresh = (): Memory => ({
    said: {}, last: {}, letters: [], unread: [], year: yearNow(), trouble: false, burnt: false,
    fireFree: 0, partYear: dayOfYear() > 1, fireFreeDue: false, wonYear: -1, halfMonth: -1, goals: {},
  });

  /** What the town itself says about moments it had before anybody remembered them: they are not told late. */
  const markFromTown = (made: Memory): void => {
    const mark = (moment: string, done: boolean): void => {
      if (done && made.said[moment] === undefined) made.said[moment] = made.year;
    };
    mark("stall.first", anyStands(view, content, "stall"));
    mark("post.first", anyStands(view, content, "post"));
    mark("grain.council", view.mission.councilGrainWaiting === 0);
    mark("gift.rescue", view.mission.rescueGiftWaiting === 0);
    const facts = factsOf([], []);
    for (const letter of LETTER_MOMENTS) mark(letter.moment, letter.asked === "turn" ? yearNow() > startYear(view, content) : letter.when(facts));
    view.goals().forEach((goal, index) => {
      const known = index === populationGoal ? "goal.population.met" : index === stockGoal ? "goal.barley.met" : "";
      if (goal.met) made.goals[String(index)] = 1;
      else if (made.said[known] !== undefined && made.wonYear < 0) made.goals[String(index)] = -1;
    });
  };

  const withoutMemory = (): Memory => {
    const made = fresh();
    if (!options.continued) return made;
    // A town saved before it had this memory: nobody knows which first times it has had,
    // so none is told late. Its goals and its mission say where they stand themselves.
    const mark = (moment: string, done: boolean): void => {
      if (done) made.said[moment] = made.year;
    };
    for (const moment of FIRST_TIMES) mark(moment, true);
    mark("goal.population.half", half(populationGoal));
    mark("goal.barley.half", half(stockGoal));
    mark("goal.population.met", met(populationGoal));
    mark("goal.barley.met", met(stockGoal));
    const status = view.mission.status;
    mark("victory", status !== "playing");
    mark("stay", status === "governing" || status === "movedOn");
    markFromTown(made);
    return made;
  };

  const remembered = (saved: unknown): Memory | null => {
    const from = recordOf(saved);
    if (typeof from["said"] !== "object" || from["said"] === null) return null;
    const made = fresh();
    // A save from before the moments had pools remembers line ids: a line's id stands for its moment.
    for (const [key, at] of Object.entries(recordOf(from["said"]))) {
      const line = lines.get(key);
      const moment = line?.moment ?? key;
      if (!moments.has(moment) || !isInt(at)) continue;
      made.said[moment] = Math.max(at, made.said[moment] ?? at);
      if (line !== undefined) made.last[moment] = line.id;
    }
    if (isInt(from["year"])) made.year = from["year"];
    made.trouble = from["trouble"] === true;
    if (isInt(from["wonYear"])) made.wonYear = from["wonYear"];
    if (isInt(from["halfMonth"])) made.halfMonth = from["halfMonth"];
    if (typeof from["last"] !== "object" || from["last"] === null) {
      markFromTown(made);
      return made;
    }
    for (const [moment, id] of Object.entries(recordOf(from["last"]))) if (typeof id === "string" && lines.get(id)?.moment === moment) made.last[moment] = id;
    const known = (list: unknown): string[] => (Array.isArray(list) ? list.filter((id): id is string => typeof id === "string" && lines.has(id)) : []);
    made.letters = known(from["letters"]);
    made.unread = known(from["unread"]).filter((id) => made.letters.includes(id));
    made.burnt = from["burnt"] === true;
    made.partYear = from["partYear"] === true;
    made.fireFreeDue = from["fireFreeDue"] === true;
    if (isInt(from["fireFree"])) made.fireFree = from["fireFree"];
    for (const [index, state] of Object.entries(recordOf(from["goals"]))) if (state === 1 || state === -1) made.goals[index] = state;
    return made;
  };

  const kept = remembered(options.saved) ?? withoutMemory();
  let lookedDay = -1;
  /** The day on which something was placed last: read from the buildings, then kept up by the events (a road leaves no date). */
  let placedDay = newestBuildingDay(view, content);
  /** The stores ran empty while stalls or larders still held food: from then on the day on which nothing is left is looked for. */
  let lean = false;

  const holds = (when: VoiceCondition | null | undefined): boolean => {
    if (when === null || when === undefined) return true;
    const open = options.openCouncilDeeds?.() ?? null;
    return open === null || (when === "noOpenDeeds" && open === 0);
  };
  /** One line of a moment's pool, drawn as the header says. */
  const draw = (moment: string): string | null => {
    const pool = poolOf(moment).filter((id) => holds(lines.get(id)?.when));
    const recorded = pool.filter((id) => options.hasFile(id));
    const from = recorded.length > 0 ? recorded : pool;
    const others = from.length > 1 ? from.filter((id) => id !== kept.last[moment]) : from;
    return others[Math.min(others.length - 1, Math.floor(options.random() * others.length))] ?? null;
  };
  /** True when the moment has a line and its limit allows it now; it then counts as spoken of. */
  const take = (moment: string, out: string[]): boolean => {
    const def = moments.get(moment);
    if (def === undefined || !has(moment)) return false;
    const last = kept.said[moment];
    const year = yearNow();
    if (last !== undefined && (def.per === "mission" || (def.per === "year" && last === year))) return false;
    const id = draw(moment);
    if (id === null) return false;
    kept.said[moment] = year;
    kept.last[moment] = id;
    if (def.place === "letter") {
      kept.letters.push(id);
      kept.unread.push(id);
    } else out.push(id);
    return true;
  };
  /** Marks a moment as spoken of without a word. */
  const skip = (moment: string): void => {
    if (has(moment) && kept.said[moment] === undefined) kept.said[moment] = yearNow();
  };
  const wasSaid = (moment: string): boolean => !has(moment) || kept.said[moment] !== undefined;
  /** The first time of something, or, from the year after it, the next one of a year. */
  const firstOrLater = (later: string, out: string[]): void => {
    const first = AFTER_FIRST[later] ?? "";
    if (take(first, out)) return;
    if (has(first) && kept.said[first] === yearNow()) return;
    take(later, out);
  };
  /** The mission is being played and its victory has not come: goals and letters are spoken of. */
  const playing = (): boolean => kept.wonYear < 0 && view.mission.status === "playing";

  /** The half-way lines of the two goals, read from where the goals stand. */
  const halves = (out: string[]): void => {
    if (!wasSaid("goal.population.half") && half(populationGoal)) take("goal.population.half", out);
    if (!wasSaid("goal.barley.half") && kept.halfMonth < 0 && half(stockGoal)) {
      if (met(stockGoal)) skip("goal.barley.half");
      else kept.halfMonth = monthNow();
    }
  };

  const lettersOf = (asked: LetterMoment["asked"], out: string[]): void => {
    if (!playing()) return;
    const facts = factsOf([], []);
    for (const letter of LETTER_MOMENTS) {
      if (letter.asked !== asked || wasSaid(letter.moment) || !letter.when(facts)) continue;
      if (take(letter.moment, out) && letter.instead !== undefined) kept.said[letter.instead] = yearNow();
    }
  };

  const works = (what: keyof typeof WORKS_MOMENTS, out: string[]): void => {
    if (playing()) for (const moment of WORKS_MOMENTS[what]) take(moment, out);
  };

  /** The turn of the year, seen by whichever comes first: the first events of the new year or the look. */
  const turn = (out: string[]): void => {
    const year = yearNow();
    if (year === kept.year) return;
    if (year > kept.year) {
      // Asked of the year that ended. A town nobody lives in has no year to look back on, and
      // in the year of the victory the Council's letter has done so.
      const lived = view.city().population > 0;
      if (lived && kept.wonYear !== kept.year && view.mission.status !== "won") take(kept.trouble ? "year.turn.trouble" : "year.turn.quiet", out);
      if (kept.burnt) kept.fireFree = 0;
      else if (lived && !kept.partYear) kept.fireFree += 1;
      kept.fireFreeDue = kept.fireFree === numbers.fireFreeYears && !kept.burnt;
      lettersOf("turn", out);
    }
    kept.year = year;
    kept.trouble = false;
    kept.burnt = false;
    kept.partYear = false;
  };

  const told = (messages: readonly ToldMessage[], out: string[]): void => {
    for (const { topic, severity } of messages) {
      if (topic === "flood.came") take("flood.coming", out);
      else if (topic === "flood.gone") take("flood.going", out);
      else if (topic === "flood.dryPlot") take("plots.dry", out);
      else if (topic === "noWorkers") take("hands.short", out);
      else if (topic === "storesEmpty") {
        // A notice says that food is left elsewhere, a warning that there is none.
        if (severity === "warning") take("hunger", out);
        else lean = true;
      } else if (HOUSE_DRY.includes(topic)) take("house.dry", out);
      else if (LEFT_FOR_FOOD.includes(topic)) take("family.leaves", out);
    }
  };
  const council = (events: readonly SimEvent[], messages: readonly ToldMessage[], out: string[]): void => {
    if (events.length === 0 && messages.length === 0) return;
    const facts = factsOf(events, messages);
    for (const { moment, when } of COUNCIL_MOMENTS) if (when(facts)) take(moment, out);
  };

  /** A goal began to hold or stopped: the line depends on what it did before. */
  const goalChanged = (index: number, holds: boolean, won: boolean, out: string[]): void => {
    const before = kept.goals[String(index)] ?? 0;
    const name = index === populationGoal ? "goal.population" : index === stockGoal ? "goal.barley" : "";
    if (!holds) {
      if (before !== 1) return;
      kept.goals[String(index)] = -1;
      if (playing() && !won) take(has(`${name}.lost`) ? `${name}.lost` : "goal.lost", out);
      return;
    }
    kept.goals[String(index)] = 1;
    if (index === stockGoal) {
      // The whole goal in the month of its half: the half is not said (the script's rule).
      skip("goal.barley.half");
      kept.halfMonth = -1;
    }
    if (won) skip(`${name}.met`);
    else if (before === -1) {
      if (playing()) take("goal.again", out);
    } else take(`${name}.met`, out);
  };

  const unread = (id: string): boolean => (lines.get(id)?.moment === "letter.open" ? kept.said["letter.open"] === undefined : kept.unread.includes(id));

  return {
    events(events, messages) {
      const out: string[] = [];
      turn(out);
      const won = events.some((event) => event.kind === "missionWon");
      const burnt = new Set<number>();
      for (const event of events) if (event.kind === "buildingBurnt" || event.kind === "buildingCollapsed") burnt.add(event.id);
      let counted = false;
      /** The Council's grain of this batch, until the report that it entered the store has gone by. */
      let fromCouncil: Extract<SimEvent, { readonly kind: "councilGrain" }> | null = null;
      for (const event of events) {
        switch (event.kind) {
          case "councilGrain":
            fromCouncil = event;
            take("grain.council", out);
            break;
          case "residentsChanged":
            if (event.change > 0) firstOrLater("families.arrive", out);
            else if (event.change < 0) kept.trouble = true;
            counted = true;
            break;
          case "roadsChanged":
            placedDay = today();
            break;
          case "buildingAdded": {
            if (burnt.has(event.id)) break; // rubble takes the place of what burnt or fell in: nothing was built
            placedDay = today();
            const role = content.buildings[event.building]?.role;
            const news = kindOfNews(content, event.building);
            if (role === "water_source") take("well.first", out);
            else if (role === "farm_plot") take("plot.first", out);
            else if (news !== null) firstOrLater(`${news}.built`, out);
            break;
          }
          case "plotChanged":
            if (event.state === 1) take("sowing.first", out);
            break;
          case "plotHarvested":
            if (event.amount > 0) firstOrLater("harvest.year", out);
            break;
          case "goodsStored":
            // The line speaks of the town's own barley; the Council's grain has its own.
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
          case "monumentStageDone":
            if (event.first) works("stair", out);
            break;
          case "lowYear":
            works(event.moment, out);
            break;
          case "thinPair":
            if (playing()) for (const moment of PAIR_MOMENTS[event.moment]) take(moment, out);
            break;
          case "handsFree":
          case "fieldsWait":
            works(event.kind, out);
            break;
          case "floodForecast":
            if (events.some((other) => other.kind === "lowYear" && other.moment === "reading") && has("low.reading")) break;
            if (events.some((other) => other.kind === "thinPair" && other.moment === "told") && has("pair.told")) break;
            take(FORECAST_MOMENTS[view.flood.strengths[event.strength]?.id ?? ""] ?? "", out);
            break;
          case "fireRiskMarked":
            take(roundFallsShort(view, content, event.id) ? "post.short" : "fire.risk", out);
            break;
          case "fireStarted":
            kept.trouble = true;
            kept.burnt = true;
            kept.fireFreeDue = false;
            take("fire.start", out);
            break;
          case "fireOut":
            take("fire.out", out);
            break;
          case "buildingBurnt":
            take("building.burnt", out);
            break;
          case "buildingRebuilt":
            placedDay = today();
            // The lines speak of soot and embers: walls that fell in from wear come back without a word.
            if (event.after === "fire") take("ruin.rebuilt", out);
            break;
          case "goalChanged":
            counted = true;
            goalChanged(event.goal, event.met, won, out);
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
          default: {
            const what = tradeMoment(event);
            if (what !== null && playing()) for (const moment of TRADE_MOMENTS[what]) take(moment, out);
            break;
          }
        }
      }
      told(messages, out);
      council(events, messages, out);
      if (counted && !won) halves(out);
      return out;
    },
    look(messages) {
      const out: string[] = [];
      turn(out);
      told(messages, out);
      council([], messages, out);
      const day = today();
      if (day === lookedDay) return out;
      lookedDay = day;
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
      const lived = view.city().population > 0;
      if (lean) {
        if (foodIn(view, content, "storage") > 0) lean = false;
        else if (lived && view.city().fedResidents === 0 && foodIn(view, content, "vendor") === 0) {
          lean = false;
          take("hunger", out);
        }
      }
      if (kept.fireFreeDue && dayOfYear() >= numbers.fireFreeDay) {
        kept.fireFreeDue = false;
        if (lived) take("fire.none.long", out);
      }
      if (lived && playing() && day - placedDay >= numbers.idleDays && kept.said["town.idle"] !== yearNow() && (options.calm?.() ?? true)) take("town.idle", out);
      lettersOf("day", out);
      return out;
    },
    letters: () => kept.letters,
    unread,
    readLetter(id) {
      if (!unread(id)) return false;
      if (lines.get(id)?.moment === "letter.open") {
        kept.said["letter.open"] = yearNow();
        kept.last["letter.open"] = id;
      } else kept.unread = kept.unread.filter((other) => other !== id);
      return true;
    },
    lineOf: (moment) => kept.last[moment] ?? poolOf(moment)[0] ?? null,
    playable: () => playable,
    saved() {
      return {
        said: { ...kept.said }, last: { ...kept.last }, letters: [...kept.letters], unread: [...kept.unread], year: kept.year, trouble: kept.trouble,
        burnt: kept.burnt, fireFree: kept.fireFree, partYear: kept.partYear, fireFreeDue: kept.fireFreeDue, wonYear: kept.wonYear, halfMonth: kept.halfMonth,
        goals: { ...kept.goals },
      };
    },
  };
}
