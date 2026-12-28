// Which voiced line belongs to what happens: every trigger of the mission 1 script, how
// often a line may be said, and what a save keeps of it. The town is a stand-in: its date,
// goals and river are set by hand; one test at the end runs the real mission through a flood.
import { loadVoice } from "@rc/content";
import { createSim, type SimEvent } from "@rc/sim-core";
import { describe, expect, it } from "vitest";

import { createTownWatch } from "../herald/watch";
import { content, mapFromRows } from "../loop/testSupport";
import { createVoiceCues, type VoiceCues } from "./cues";
import { PAIR_MOMENTS, TRADE_MOMENTS, WORKS_MOMENTS } from "./moments";
import { BARLEY, DAYS_PER_MONTH, MONTHS, TICKS_PER_DAY, fakeTown, kindOf, type FakeTown } from "./testSupport";

const VOICE = loadVoice();
const LINES = VOICE.lines;
const NUMBERS = VOICE.cues;
const YEAR_DAYS = DAYS_PER_MONTH * MONTHS;

interface SetUp { voice?: typeof VOICE; continued?: boolean; saved?: unknown; prefix?: string; town?: FakeTown; random?: () => number; hasFile?: (id: string) => boolean; calm?: () => boolean; openCouncilDeeds?: () => number | null }

/** With the default draw (always 0) the first line of a pool that was not said last is taken: the mission's recorded one the first time. */
function setUp(options: SetUp = {}): { town: FakeTown; cues: VoiceCues } {
  const town = options.town ?? fakeTown();
  const cues = createVoiceCues({
    view: town.view, content, voice: options.voice ?? VOICE, prefix: options.prefix ?? "m01", continued: options.continued ?? false, saved: options.saved,
    hasFile: options.hasFile ?? (() => true), random: options.random ?? (() => 0), ...(options.calm === undefined ? {} : { calm: options.calm }),
    ...(options.openCouncilDeeds === undefined ? {} : { openCouncilDeeds: options.openCouncilDeeds }),
  });
  return { town, cues };
}
const momentOf = (id: string): string => LINES.find((line) => line.id === id)?.moment ?? `no line ${id}`;
const moments = (ids: readonly string[]): string[] => ids.map(momentOf);
const poolOf = (moment: string, prefix = "m01"): string[] => LINES.filter((line) => line.moment === moment && (line.id.startsWith(`${prefix}.`) || line.id.startsWith("town."))).map((line) => line.id);
/** A fixed run of draws, over and over. */
const drawing = (...values: number[]): (() => number) => {
  let at = 0;
  return () => values[at++ % values.length] ?? 0;
};

const came = (change = 4): SimEvent => ({ kind: "residentsChanged", id: 1, residents: 4, change });
const built = (kind: string, id = 10): SimEvent => ({ kind: "buildingAdded", id, building: kindOf(kind), x: 3, y: 3 });
const topic = (name: string): { topic: string } => ({ topic: name });
const nextYear = (town: FakeTown): void => town.months(MONTHS);

describe("voice cues: the first times", () => {
  it("says the first family once", () => {
    const { cues } = setUp();
    expect(cues.events([came()], [])).toEqual(["m01.family.first"]);
    expect(cues.events([came()], [])).toEqual([]);
  });

  it("says the first well and the first plot by what was built", () => {
    const { cues } = setUp();
    expect(cues.events([built("granary")], [])).toEqual([]);
    expect(cues.events([built("well"), built("flood_plot", 11)], [])).toEqual(["m01.well.first", "m01.plot.first"]);
    expect(cues.events([built("well", 12), built("flood_plot", 13)], [])).toEqual([]);
  });

  it("does not take rubble for a new building", () => {
    const { cues } = setUp();
    const burnt: SimEvent[] = [
      { kind: "buildingRemoved", id: 10, building: kindOf("well"), x: 3, y: 3 },
      built("well", 20),
      { kind: "buildingBurnt", id: 20, previous: 10, building: kindOf("well"), x: 3, y: 3 },
    ];
    expect(moments(cues.events(burnt, []))).toEqual(["building.burnt"]);
    expect(cues.events([built("well", 21)], [])).toEqual(["m01.well.first"]);
  });

  it("keeps the granary line for the town's own barley: the Council's grain does not take it", () => {
    const { cues } = setUp();
    expect(cues.events([{ kind: "councilGrain", id: 7, good: BARLEY, amount: 20 }, { kind: "goodsStored", id: 7, good: BARLEY, amount: 20 }], [])).toEqual(["m01.grain.council.1"]);
    expect(cues.events([{ kind: "goodsStored", id: 7, good: BARLEY, amount: 8 }], [])).toEqual(["m01.granary.first"]);
  });

  it("says the sowing, the harvest, the first barley in store and the first house that rose", () => {
    const { cues } = setUp();
    expect(cues.events([{ kind: "plotChanged", id: 5, state: 0 }, { kind: "plotChanged", id: 5, state: 2 }], [])).toEqual([]);
    expect(cues.events([{ kind: "plotChanged", id: 5, state: 1 }], [])).toEqual(["m01.sowing.first"]);
    expect(cues.events([{ kind: "plotHarvested", id: 5, good: BARLEY, amount: 0 }], [])).toEqual([]);
    expect(cues.events([{ kind: "plotHarvested", id: 5, good: BARLEY, amount: 30 }], [])).toEqual(["m01.harvest.first"]);
    expect(cues.events([{ kind: "goodsStored", id: 7, good: BARLEY + 1, amount: 8 }], [])).toEqual([]);
    expect(cues.events([{ kind: "goodsStored", id: 7, good: BARLEY, amount: 8 }], [])).toEqual(["m01.granary.first"]);
    expect(cues.events([{ kind: "houseTierChanged", id: 1, tier: 0, previous: 1 }], [])).toEqual([]);
    expect(cues.events([{ kind: "houseTierChanged", id: 1, tier: 1, previous: 0 }], [])).toEqual(["m01.house.rises"]);
    expect(cues.events([{ kind: "plotChanged", id: 6, state: 1 }, { kind: "houseTierChanged", id: 2, tier: 1, previous: 0 }], [])).toEqual([]);
  });

  it("says nothing of walls that fell in from wear and stand again: the lines about ruins speak of soot", () => {
    const { cues } = setUp();
    const at = { building: 0, x: 1, y: 1 };
    expect(cues.events([{ kind: "buildingCollapsed", id: 5, previous: 3, ...at }, { kind: "buildingAdded", id: 5, ...at }], [])).toEqual([]);
    expect(cues.events([{ kind: "buildingRebuilt", id: 5, ...at, cost: 10, after: "wear" }], [])).toEqual([]);
  });

  it("says the fire lines once a year each", () => {
    const { cues, town } = setUp();
    const marked: SimEvent = { kind: "fireRiskMarked", id: 300, building: 0, x: 1, y: 1 };
    const fire: SimEvent = { kind: "fireStarted", id: 3, building: 0, x: 1, y: 1, spreadFrom: -1 };
    const rebuilt: SimEvent = { kind: "buildingRebuilt", id: 3, building: 0, x: 1, y: 1, cost: 10, after: "fire" };
    expect(cues.events([marked], [])).toEqual(["m01.fire.risk"]);
    expect(cues.events([marked, fire], [])).toEqual(["m01.fire.start"]);
    expect(cues.events([fire, rebuilt], [])).toEqual(["m01.ruin.rebuilt"]);
    nextYear(town);
    cues.look([]);
    expect(moments(cues.events([marked, fire, rebuilt], []))).toEqual(["fire.risk", "fire.start", "ruin.rebuilt"]);
  });

  it("says that rings are few when the watch does, and nothing for a debt while the Council still holds its gift", () => {
    const { cues } = setUp();
    expect(cues.look([topic("fundsDebt")])).toEqual([]);
    expect(cues.look([topic("fundsLow")])).toEqual(["m01.funds.low"]);
    expect(cues.events([], [topic("fundsLow")])).toEqual([]);
  });
});

describe("voice cues: once a year", () => {
  it("says the water coming and going with the watch, once in a year", () => {
    const { cues, town } = setUp();
    expect(cues.events([], [topic("flood.came")])).toEqual(["m01.flood.coming"]);
    expect(cues.events([], [topic("flood.came")])).toEqual([]);
    expect(cues.look([topic("flood.gone")])).toEqual(["m01.flood.going"]);
    expect(cues.events([], [topic("flood.gone")])).toEqual([]);
    nextYear(town);
    const next = cues.events([], [topic("flood.came"), topic("flood.gone")]).filter((id) => momentOf(id).startsWith("flood."));
    expect(moments(next)).toEqual(["flood.coming", "flood.going"]);
    expect(next).not.toContain("m01.flood.coming");
    expect(next).not.toContain("m01.flood.going");
  });

  it("says a family leaving for want of food, once in a year", () => {
    const { cues, town } = setUp();
    expect(cues.events([], [topic("left.fell.need.water"), topic("left.fire")])).toEqual([]);
    expect(cues.events([], [topic("left.fell.need.food")])).toEqual(["m01.family.leaves"]);
    expect(cues.events([{ kind: "houseAbandoned", id: 2 }], [topic("left.noWaterNoFood")])).toEqual([]);
    nextYear(town);
    expect(moments(cues.events([{ kind: "houseAbandoned", id: 2 }], [topic("left.noWaterNoFood")]))).toEqual(["family.leaves"]);
  });

  it("says the high water on the day it stops rising, and on no other day", () => {
    const { cues, town } = setUp();
    const said: string[] = [];
    // From the start of the mission through the next flood, a day at a time.
    for (let day = 0; day < DAYS_PER_MONTH * MONTHS; day++) {
      for (const id of cues.look([])) said.push(`${id} ${String(town.view.date().monthIndex)}/${String(town.view.date().dayIndex)}`);
      town.days(1);
    }
    expect(said).toEqual(["m01.flood.peak 1/0"]);
  });

  it("says the quiet year when the year turns on a town where nothing went wrong", () => {
    const { cues, town } = setUp();
    town.population = 12;
    expect(cues.look([])).toEqual([]);
    town.months(MONTHS - 3); // day 1 of year 2
    expect(cues.look([])).toEqual(["m01.year.turn.quiet"]);
    town.days(1);
    expect(cues.look([])).toEqual([]);
  });

  it.each([
    ["a fire started", { kind: "fireStarted", id: 3, building: 0, x: 1, y: 1, spreadFrom: -1 }],
    ["a house fell a tier", { kind: "houseTierChanged", id: 1, tier: 0, previous: 1 }],
    ["residents left", { kind: "residentsChanged", id: 1, residents: 2, change: -2 }],
    ["a house was abandoned", { kind: "houseAbandoned", id: 1 }],
  ] as const)("keeps the quiet year to itself when %s", (_what, event) => {
    const { cues, town } = setUp();
    town.population = 12;
    cues.events([event], []);
    town.months(MONTHS - 3);
    expect(cues.look([])).not.toContain("m01.year.turn.quiet");
    // The year after it is a new count.
    nextYear(town);
    expect(cues.look([])).toContain("m01.year.turn.quiet");
  });

  it("keeps the quiet year to itself in an empty town and in the year of the victory", () => {
    const empty = setUp();
    empty.town.months(MONTHS - 3);
    expect(empty.cues.look([])).toEqual([]);

    const won = setUp();
    won.town.population = 250;
    won.cues.events([{ kind: "missionWon", tick: won.town.tick }], []);
    won.town.status = "governing";
    won.town.months(MONTHS - 3);
    expect(won.cues.look([])).not.toContain("m01.year.turn.quiet");
    nextYear(won.town);
    expect(won.cues.look([])).toContain("m01.year.turn.quiet");
  });
});

describe("voice cues: the goals", () => {
  it("says half of the people when the count reaches it", () => {
    const { cues, town } = setUp();
    cues.events([came()], []);
    town.residents = 124;
    expect(cues.events([came()], [])).toEqual([]);
    town.residents = 125;
    expect(cues.events([came()], [])).toEqual(["m01.goal.population.half"]);
    expect(cues.events([came()], [])).toEqual([]);
  });

  it("holds half of the barley back until the month has ended", () => {
    const { cues, town } = setUp();
    town.barley = 30;
    expect(cues.events([{ kind: "goodsStored", id: 7, good: BARLEY, amount: 30 }], [])).toEqual(["m01.granary.first"]);
    town.days(DAYS_PER_MONTH - 1);
    expect(cues.look([])).toEqual([]);
    town.days(1);
    expect(cues.look([])).toEqual(["m01.goal.barley.half"]);
    town.months(1);
    expect(cues.look([])).toEqual([]);
  });

  it("leaves half of the barley out when the whole goal is met in the same month", () => {
    const { cues, town } = setUp();
    town.barley = 40;
    cues.events([{ kind: "goodsStored", id: 7, good: BARLEY, amount: 40 }], []);
    town.days(5);
    town.barley = 64;
    expect(cues.events([{ kind: "goodsStored", id: 7, good: BARLEY, amount: 24 }, { kind: "goalChanged", goal: 1, met: true }], [])).toEqual(["m01.goal.barley.met"]);
    town.months(2);
    expect(cues.look([])).toEqual([]);
  });

  it("does not say half of the barley of a store that was eaten below it meanwhile", () => {
    const { cues, town } = setUp();
    town.barley = 30;
    cues.events([{ kind: "goodsStored", id: 7, good: BARLEY, amount: 30 }], []);
    town.barley = 10;
    town.months(1);
    expect(cues.look([])).toEqual([]);
    town.barley = 31;
    cues.events([{ kind: "goodsStored", id: 7, good: BARLEY, amount: 21 }], []);
    town.months(1);
    expect(cues.look([])).toEqual(["m01.goal.barley.half"]);
  });

  it("says a goal that began to hold once, then its loss and its return once a year", () => {
    const { cues, town } = setUp();
    const holds = (goal: number, met: boolean): string[] => cues.events([{ kind: "goalChanged", goal, met }], []);
    expect(holds(0, false)).toEqual([]); // it never held
    expect(holds(0, true)).toEqual(["m01.goal.population.met"]);
    expect(holds(0, false)).toEqual(["m01.goal.population.lost.1"]);
    expect(holds(0, true)).toEqual(["town.goal.again.1"]);
    expect(holds(0, false)).toEqual([]);
    expect(holds(0, true)).toEqual([]);
    expect(holds(1, true)).toEqual(["m01.goal.barley.met"]);
    expect(holds(1, false)).toEqual(["m01.goal.barley.lost.1"]);
    nextYear(town);
    cues.look([]);
    expect(holds(1, true)).toEqual(["town.goal.again.2"]);
    expect(holds(1, false)).toEqual(["m01.goal.barley.lost.2"]);
  });

  it("speaks of a lost goal in the words of any town where the mission has none of its own", () => {
    const { cues } = setUp({ prefix: "m02" });
    expect(cues.events([{ kind: "goalChanged", goal: 0, met: true }], [])).toEqual([]);
    expect(cues.events([{ kind: "goalChanged", goal: 0, met: false }], [])).toEqual(["town.goal.lost.1"]);
  });

  it("says no loss and no return in the tick of the victory or after it", () => {
    const { cues, town } = setUp();
    cues.events([{ kind: "goalChanged", goal: 0, met: true }], []);
    cues.events([{ kind: "goalChanged", goal: 0, met: false }], []);
    expect(moments(cues.events([{ kind: "goalChanged", goal: 0, met: true }, { kind: "goalChanged", goal: 1, met: true }, { kind: "missionWon", tick: 1 }], []))).toEqual(["victory"]);
    town.status = "governing";
    expect(cues.events([{ kind: "goalChanged", goal: 1, met: false }], [])).toEqual([]);
    expect(cues.events([{ kind: "goalChanged", goal: 1, met: true }], [])).toEqual([]);
  });

  it("says the victory, and leaves the goal that fell into its tick to the Council's letter", () => {
    const { cues, town } = setUp();
    town.residents = 250;
    town.barley = 60;
    expect(cues.events([{ kind: "goalChanged", goal: 1, met: true }, { kind: "missionWon", tick: town.tick }], [])).toEqual(["m01.victory"]);
    expect(cues.events([{ kind: "missionContinued", choice: "stayAndGovern" }], [])).toEqual(["m01.stay"]);
    expect(cues.events([{ kind: "goalChanged", goal: 1, met: true }], [])).toEqual([]);
    // Nor is a goal line said after the victory: not the half that was never reached before it.
    expect(cues.events([came(), { kind: "goodsStored", id: 7, good: BARLEY, amount: 8 }, { kind: "goalChanged", goal: 0, met: true }], [])).toEqual(["m01.family.first", "m01.granary.first"]);
  });

  it("says nothing when the steward moves on", () => {
    const { cues } = setUp();
    expect(cues.events([{ kind: "missionContinued", choice: "moveOn" }], [])).toEqual([]);
  });
});

describe("voice cues: what is remembered", () => {
  it("reads the opening letter aloud by itself once", () => {
    const { cues } = setUp();
    expect(cues.unread("m01.letter.open")).toBe(true);
    expect(cues.readLetter("m01.letter.open")).toBe(true);
    expect(cues.readLetter("m01.letter.open")).toBe(false);
    expect(cues.lineOf("letter.open")).toBe("m01.letter.open");
  });

  it("keeps in the save which lines were said, as plain data", () => {
    const first = setUp();
    first.cues.readLetter("m01.letter.open");
    first.cues.events([came(), built("well")], [topic("flood.came")]);
    const saved = JSON.parse(JSON.stringify(first.cues.saved())) as unknown;
    const again = setUp({ continued: true, saved, town: first.town });
    expect(again.cues.readLetter("m01.letter.open")).toBe(false);
    expect(again.cues.events([came(), built("well"), built("flood_plot", 11)], [topic("flood.came")])).toEqual(["m01.plot.first"]);
    nextYear(again.town);
    // Which line was said last is kept too: another one comes.
    expect(again.cues.events([], [topic("flood.came")])).toEqual(["town.flood.coming.2"]);
  });

  it("keeps the trouble of a year and a waiting half across a save", () => {
    const first = setUp();
    first.town.population = 30;
    first.town.barley = 30;
    first.cues.events([{ kind: "residentsChanged", id: 1, residents: 2, change: -2 }, { kind: "goodsStored", id: 7, good: BARLEY, amount: 30 }], []);
    const again = setUp({ continued: true, saved: first.cues.saved(), town: first.town });
    again.town.months(1);
    expect(again.cues.look([])).toEqual(["m01.goal.barley.half"]);
    again.town.months(MONTHS - 4);
    expect(moments(again.cues.look([]))).toEqual(["year.turn.trouble"]);
  });

  it("tells a town that was saved without this memory no first time late, and reads its goals as they stand", () => {
    const town = fakeTown();
    town.population = 130;
    town.residents = 130;
    town.barley = 12;
    const { cues } = setUp({ continued: true, saved: { something: "else" }, town });
    expect(cues.readLetter("m01.letter.open")).toBe(false);
    expect(cues.events([came(), built("well"), { kind: "plotChanged", id: 5, state: 1 }], [])).toEqual([]);
    // Its yearly lines and the goals it has not reached are still ahead of it.
    expect(cues.events([], [topic("flood.came")])).toEqual(["m01.flood.coming"]);
    expect(cues.events([{ kind: "goalChanged", goal: 0, met: true }], [])).toEqual(["m01.goal.population.met"]);
    town.barley = 30;
    cues.events([{ kind: "goodsStored", id: 7, good: BARLEY, amount: 18 }], []);
    town.months(1);
    expect(cues.look([])).toEqual(["m01.goal.barley.half"]);
  });

  it("reads a save from before the pools: a line that was said stands for its moment, and the town for the moments that are new", () => {
    const town = fakeTown();
    town.months(MONTHS);
    town.population = 120;
    town.buildings.push({ kind: "food_stall" }, { kind: "granary", stock: 400 });
    const saved = { said: { "m01.letter.open": 0, "m01.flood.coming": 1, "m01.fire.risk": 0, "m01.family.first": 0, "m01.goal.population.met": 0 }, year: 1, trouble: true, wonYear: -1, halfMonth: -1 };
    const { cues } = setUp({ continued: true, saved, town });
    expect(cues.readLetter("m01.letter.open")).toBe(false);
    expect(cues.events([], [topic("flood.came")])).toEqual([]);
    expect(cues.events([{ kind: "fireRiskMarked", id: 300, building: 0, x: 1, y: 1 }], [])).toEqual(["town.fire.risk.2"]);
    // It has a stall, a hundred people and a full granary, and its first year is over: none of it is told late.
    expect(moments(cues.events([built("food_stall")], []))).toEqual([]);
    expect(moments(cues.events([built("watch_post", 11)], []))).toEqual(["post.first"]);
    cues.look([]);
    expect(cues.letters()).toEqual([]);
    // Its goal was met once and is not now: it was lost.
    expect(cues.events([{ kind: "goalChanged", goal: 0, met: true }], [])).toEqual(["town.goal.again.1"]);
  });

  it("does not take what is no memory for one", () => {
    const { cues } = setUp({ continued: true, saved: { said: { "flood.coming": "never", nonsense: 3 }, last: { "flood.coming": "m01.well.first" }, letters: ["x", 4], unread: "no", goals: { 0: 7 } } });
    expect(cues.saved()).toMatchObject({ said: {}, last: {}, letters: [], unread: [], goals: {} });
  });

  it("says the lines of any town, and only those, in a mission that has none of its own", () => {
    const { cues, town } = setUp({ prefix: "m02" });
    town.population = 10;
    expect(cues.lineOf("letter.open")).toBeNull();
    expect(cues.events([came(), built("well"), { kind: "missionWon", tick: 1 }], [topic("flood.came")])).toEqual(["town.families.arrive.1", "town.flood.coming.2"]);
    expect(cues.lineOf("victory")).toBeNull();
    expect(cues.playable().every((id) => id.startsWith("town."))).toBe(true);
  });

  it("has a trigger for every moment of the table", () => {
    // Every moment, brought about once: together they are the whole table.
    const { cues, town } = setUp();
    const said = new Set<string>(["letter.open"]); // read when its panel opens
    const add = (ids: readonly string[]): void => moments(ids).forEach((moment) => said.add(moment));
    const fire = { id: 300, building: 0, x: 1, y: 1 };
    town.population = 20;
    const day = (): SimEvent[] => [
      came(), built("well"), built("flood_plot", 11), built("food_stall", 12), built("watch_post", 13), { kind: "plotChanged", id: 11, state: 1 },
      { kind: "plotHarvested", id: 11, good: BARLEY, amount: 30 }, { kind: "councilGrain", id: 7, good: BARLEY, amount: 20 }, { kind: "goodsStored", id: 7, good: BARLEY, amount: 20 },
      { kind: "goodsStored", id: 7, good: BARLEY, amount: 8 }, { kind: "houseTierChanged", id: 1, tier: 1, previous: 0 },
      { kind: "councilGift", reason: "council.gift.rescue", amount: 1500, funds: 900 },
    ];
    const told = [topic("flood.came"), topic("flood.gone"), topic("flood.dryPlot"), topic("noWorkers"), topic("houseDry"), topic("fundsLow"), { topic: "storesEmpty", severity: "warning" }];
    add(cues.events(day(), told));
    town.rescueGift = 0;
    add(cues.events([], [topic("fundsDebt")]));
    nextYear(town); // a quiet year ends, with the letter about it
    town.residents = 125;
    town.barley = 30;
    town.funds = -1000;
    add(cues.events([...day(), { kind: "floodForecast", strength: 1, year: 2 }, { kind: "floodForecast", strength: 2, year: 2 }, { kind: "floodForecast", strength: 3, year: 2 }], []));
    town.population = 100;
    town.buildings.push({ kind: "granary", stock: 590 });
    town.months(1);
    add(cues.look([]));
    for (const met of [true, false, true]) for (const goal of [0, 1]) add(cues.events([{ kind: "goalChanged", goal, met }], []));
    nextYear(town);
    add(cues.events([{ kind: "councilGift", reason: "council.gift.allowance", amount: 130, funds: 0 }], []));
    nextYear(town);
    town.days(YEAR_DAYS);
    for (let i = 0; i <= YEAR_DAYS; i++) {
      add(cues.look([]));
      town.days(1);
    }
    town.buildings.push({ kind: "watch_post", works: true, steps: 99 });
    add(cues.events([
      { kind: "fireRiskMarked", ...fire }, { kind: "fireRiskMarked", ...fire, id: 0 }, { kind: "fireStarted", ...fire, spreadFrom: -1 }, { kind: "fireOut", id: 300, by: 1 },
      { kind: "buildingBurnt", ...fire, previous: 9 }, { kind: "buildingRebuilt", ...fire, cost: 10, after: "fire" }, { kind: "houseAbandoned", id: 2 },
    ], []));
    nextYear(town);
    add(cues.look([]));
    add(cues.letters());
    add(cues.events([{ kind: "missionWon", tick: town.tick }], []));
    add(cues.events([{ kind: "missionContinued", choice: "stayAndGovern" }], []));
    // The one moment that mission 1 says in its own words instead.
    said.add("goal.lost");
    // Those of great works (D_works), which mission 1 does not have: brought about in the tests of the third mission's words below.
    for (const moment of Object.values(WORKS_MOMENTS).flat()) said.add(moment);
    // And those of routes and requests (D_mission_4), likewise.
    for (const moment of Object.values(TRADE_MOMENTS).flat()) said.add(moment);
    expect([...said].sort()).toEqual(VOICE.moments.map((moment) => moment.id).sort());
  });
});

describe("voice cues: the pool of a moment", () => {
  const flood = (cues: VoiceCues, town: FakeTown, years: number): string[] => {
    const said: string[] = [];
    for (let year = 0; year < years; year++) {
      said.push(...cues.events([], [topic("flood.came")]).filter((id) => momentOf(id) === "flood.coming"));
      nextYear(town);
    }
    return said;
  };

  it("draws among the mission's own line and those of any town", () => {
    const pool = poolOf("flood.coming");
    expect(pool).toEqual(["m01.flood.coming", "town.flood.coming.2", "town.flood.coming.3", "town.flood.coming.4"]);
    for (const [index, id] of pool.entries()) {
      const { cues } = setUp({ random: () => (index + 0.5) / pool.length });
      expect(cues.events([], [topic("flood.came")])).toEqual([id]);
    }
  });

  it("follows a fixed run of draws, one line a year and never the one said last", () => {
    const { cues, town } = setUp({ random: drawing(0.1, 0.9, 0.9, 0.5, 0.999, 0) });
    const said = flood(cues, town, 60);
    expect(said).toHaveLength(60);
    said.forEach((id, i) => expect(id).not.toBe(said[i - 1]));
    expect(new Set(said)).toEqual(new Set(poolOf("flood.coming")));
    const again = setUp({ random: drawing(0.1, 0.9, 0.9, 0.5, 0.999, 0) });
    expect(flood(again.cues, again.town, 60)).toEqual(said);
  });

  it("takes only lines with a recording, and all of them in a language that has none", () => {
    const recorded = ["town.flood.coming.3", "town.flood.coming.4"];
    const some = setUp({ hasFile: (id) => recorded.includes(id), random: drawing(0, 0.4, 0.99) });
    expect(new Set(flood(some.cues, some.town, 12))).toEqual(new Set(recorded));
    const one = setUp({ hasFile: (id) => id === "m01.flood.coming" });
    expect(flood(one.cues, one.town, 3)).toEqual(["m01.flood.coming", "m01.flood.coming", "m01.flood.coming"]);
    const none = setUp({ hasFile: () => false, random: drawing(0, 0.4, 0.99, 0.6) });
    expect(new Set(flood(none.cues, none.town, 30))).toEqual(new Set(poolOf("flood.coming")));
  });

  it("counts the limit by the moment, whichever of its lines was said", () => {
    const { cues, town } = setUp({ random: drawing(0, 0.99) });
    const rose = (): string[] => cues.events([{ kind: "houseTierChanged", id: 1, tier: 1, previous: 0 }], []);
    expect(rose()).toHaveLength(1);
    expect(rose()).toEqual([]);
    nextYear(town);
    expect(rose()).toHaveLength(1);
    expect(rose()).toEqual([]);
  });

  describe("lines whose words depend on the deeds the Council pays for", () => {
    /** Every line that is ever drawn for a moment, over many years and many draws. */
    const drawn = (moment: string, open: number | null | undefined, bring: (cues: VoiceCues) => string[]): string[] => {
      const { cues, town } = setUp({ random: drawing(0, 0.3, 0.6, 0.99, 0.45), ...(open === undefined ? {} : { openCouncilDeeds: () => open }) });
      const said = new Set<string>();
      for (let year = 0; year < 40; year++) {
        for (const id of bring(cues)) if (momentOf(id) === moment) said.add(id);
        nextYear(town);
      }
      return [...said].sort();
    };
    const low = (cues: VoiceCues): string[] => cues.events([], [topic("fundsLow")]);
    const rings = (cues: VoiceCues): string[] => cues.events([{ kind: "councilGift", reason: "council.gift.allowance", amount: 130, funds: 0 }], []);

    it("holds back the words that say no rings come while a deed is open, and only then", () => {
      for (const open of [undefined, null, 0]) {
        expect(drawn("funds.low", open, low)).toEqual(poolOf("funds.low").sort());
        expect(drawn("allowance", open, rings)).toEqual(poolOf("allowance").sort());
      }
      expect(drawn("funds.low", 3, low)).toEqual(["m01.funds.low.2", "m01.funds.low.3", "town.funds.low.4"]);
      expect(drawn("allowance", 1, rings)).toEqual(["m01.allowance.1", "m01.allowance.3"]);
    });

    it("sends the other letter about the first year, and none about a deep debt, in a town that has deeds, done or not", () => {
      for (const open of [undefined, null, 4, 0]) {
        const { cues, town } = setUp(open === undefined ? {} : { openCouncilDeeds: () => open });
        town.rescueGift = 0;
        town.funds = -1500;
        town.months(MONTHS - 3);
        cues.look([]);
        expect(cues.letters(), String(open)).toEqual(typeof open === "number" ? ["m01.letter.year.first.2"] : ["m01.letter.year.first.1", "m01.letter.debt.1"]);
      }
    });

    it("does not use up the limit of a moment whose lines are all held back", () => {
      let open: number | null = 2;
      const { cues, town } = setUp({ openCouncilDeeds: () => open });
      town.rescueGift = 0;
      town.funds = -1500;
      cues.look([]);
      expect(cues.letters()).toEqual([]);
      open = null;
      town.days(1);
      cues.look([]);
      expect(moments(cues.letters())).toEqual(["letter.debt"]);
    });
  });

  it("keeps the drafts out: every line that can be said belongs to a mission that is in the game or to any town", () => {
    expect(LINES.filter((line) => !/^(m01|m03|m04|town)\./.test(line.id))).toEqual([]);
  });
});

describe("voice cues: conditions of the new moments", () => {
  const gift = (reason: "council.gift.rescue" | "council.gift.allowance"): SimEvent => ({ kind: "councilGift", reason, amount: 100, funds: 100 });
  const harvest: SimEvent = { kind: "plotHarvested", id: 5, good: BARLEY, amount: 30 };

  it("speaks of new neighbours, a new harvest, another stall and another post from the year after the first one on", () => {
    const { cues, town } = setUp();
    const all = [came(), harvest, built("food_stall"), built("watch_post", 11)];
    expect(moments(cues.events(all, []))).toEqual(["family.first", "harvest.first", "stall.first", "post.first"]);
    expect(cues.events(all, [])).toEqual([]);
    nextYear(town);
    cues.look([]);
    expect(moments(cues.events(all, []))).toEqual(["families.arrive", "harvest.year", "stall.built", "post.built"]);
    expect(cues.events(all, [])).toEqual([]);
  });

  it("speaks of the round and not of the risk only where a post works and its round does not come", () => {
    const risk = (post: { works: boolean; steps: number } | null): string[] => {
      const { cues, town } = setUp();
      town.buildings.push({ kind: "house_lot" });
      if (post !== null) town.buildings.push({ kind: "watch_post", ...post });
      return moments(cues.events([{ kind: "fireRiskMarked", id: 0, building: 0, x: 1, y: 1 }], []));
    };
    expect(risk(null)).toEqual(["fire.risk"]);
    expect(risk({ works: false, steps: 99 })).toEqual(["fire.risk"]);
    expect(risk({ works: true, steps: 99 })).toEqual(["post.short"]);
    expect(risk({ works: true, steps: -1 })).toEqual(["post.short"]);
    // The round comes here and has only not passed yet: "one more post nearer" would be bad advice.
    expect(risk({ works: true, steps: 10 })).toEqual(["fire.risk"]);
  });

  it.each([["meagre", ["forecast.weak"]], ["low", ["forecast.weak"]], ["fair", ["forecast.fair"]], ["generous", ["forecast.strong"]], ["wild", []]] as const)("reads a %s forecast as %j", (id, expected) => {
    const { cues } = setUp();
    const strength = content.flood.strengths.findIndex((known) => known.id === id);
    expect(moments(cues.events([{ kind: "floodForecast", strength, year: 1 }], []))).toEqual(expected);
  });

  it("speaks of the dry plots once, after the water has gone", () => {
    const { cues } = setUp();
    expect(moments(cues.look([topic("flood.gone"), topic("flood.dryPlot"), topic("flood.dryPlot")]))).toEqual(["flood.going", "plots.dry"]);
  });

  it("speaks of hunger only when nothing is left anywhere, also when that comes later than the empty stores", () => {
    const { cues, town } = setUp();
    town.population = 20;
    town.fed = 12;
    town.buildings.push({ kind: "granary", stock: 0 }, { kind: "food_stall", stock: 9 });
    expect(cues.look([{ topic: "storesEmpty", severity: "notice" }])).toEqual([]);
    town.days(1);
    expect(cues.look([])).toEqual([]);
    (town.buildings[1] as { stock: number }).stock = 0;
    town.fed = 0;
    town.days(1);
    expect(moments(cues.look([]))).toEqual(["hunger"]);

    const filled = setUp();
    filled.town.population = 20;
    filled.town.buildings.push({ kind: "granary", stock: 30 });
    filled.cues.look([{ topic: "storesEmpty", severity: "notice" }]);
    filled.town.buildings.length = 0;
    filled.town.days(1);
    expect(filled.cues.look([])).toEqual([]); // the stores had been filled again
  });

  it("speaks of a debt only when no rescue gift is there or on its way", () => {
    const { cues, town } = setUp();
    expect(cues.events([], [topic("fundsDebt")])).toEqual([]); // bought while the clock stands: the gift is still to come
    expect(moments(cues.events([gift("council.gift.rescue")], [topic("fundsDebt")]))).toEqual(["gift.rescue"]);
    town.rescueGift = 0;
    expect(moments(cues.events([], [topic("fundsDebt")]))).toEqual(["debt.start"]);
    expect(cues.events([], [topic("fundsDebt")])).toEqual([]);
    expect(cues.events([gift("council.gift.rescue")], [])).toEqual([]);
  });

  it("puts the line of the turning year before the allowance, and lets the letter speak of the first one", () => {
    const { cues, town } = setUp();
    town.population = 12;
    town.months(MONTHS - 3);
    expect(moments(cues.events([gift("council.gift.allowance")], []))).toEqual(["year.turn.quiet"]);
    expect(moments(cues.letters())).toEqual(["letter.year.first"]);
    nextYear(town);
    expect(moments(cues.events([gift("council.gift.allowance")], []))).toEqual(["year.turn.quiet", "allowance"]);
    expect(cues.letters()).toHaveLength(1);
  });

  it("sends no letter about the rings of the year where the Council sends none, and none in a mission that is won", () => {
    const poor = setUp();
    poor.town.allowance = 0;
    poor.town.months(MONTHS - 3);
    poor.cues.look([]);
    expect(poor.cues.letters()).toEqual([]);

    const won = setUp();
    won.town.status = "governing";
    won.town.population = 300;
    won.town.funds = -1500;
    won.town.rescueGift = 0;
    won.town.buildings.push({ kind: "granary", stock: 600 });
    won.town.months(MONTHS - 3);
    won.cues.look([]);
    expect(won.cues.letters()).toEqual([]);
  });

  it("sends the letters of the town's milestones once each, when their number is reached", () => {
    const { cues, town } = setUp();
    town.population = NUMBERS.letterPopulation - 1;
    town.buildings.push({ kind: "granary", stock: (600 * NUMBERS.letterGranaryPercent) / 100 - 6 });
    town.funds = (-2000 * NUMBERS.letterDebtPercent) / 100 + 1;
    const look = (): string[] => {
      town.days(1);
      expect(cues.look([])).toEqual([]); // a letter is no line on the strip
      return moments(cues.letters());
    };
    expect(look()).toEqual([]);
    town.population += 1;
    expect(look()).toEqual(["letter.hundred"]);
    (town.buildings[0] as { stock: number }).stock += 6;
    expect(look()).toEqual(["letter.hundred", "letter.granary"]);
    town.funds -= 1;
    expect(look()).toEqual(["letter.hundred", "letter.granary"]); // the gift is still to come
    town.rescueGift = 0;
    expect(look()).toEqual(["letter.hundred", "letter.granary", "letter.debt"]);
    expect(look()).toHaveLength(3);
    const [first] = cues.letters();
    expect(cues.unread(first ?? "")).toBe(true);
    const again = setUp({ continued: true, saved: JSON.parse(JSON.stringify(cues.saved())), town });
    expect(again.cues.letters()).toEqual(cues.letters());
    expect(again.cues.readLetter(first ?? "")).toBe(true);
    expect(again.cues.readLetter(first ?? "")).toBe(false);
    expect(again.cues.letters()).toHaveLength(3);
  });

  it("speaks of the years without a fire once in a stretch, some weeks after the turn, and counts full years only", () => {
    const { cues, town } = setUp();
    town.population = 12;
    const said: string[] = [];
    const live = (days: number): void => {
      for (let day = 0; day < days; day++) {
        for (const id of cues.look([])) if (momentOf(id) === "fire.none.long") said.push(`${String(town.view.date().yearIndex)}/${String(town.view.date().monthIndex * DAYS_PER_MONTH + town.view.date().dayIndex + 1)}`);
        town.days(1);
      }
    };
    live(7 * YEAR_DAYS);
    // Begun in the fourth month of year 0, which does not count: years 1 and 2 do.
    const first = `${String(NUMBERS.fireFreeYears + 1)}/${String(NUMBERS.fireFreeDay)}`;
    expect(said).toEqual([first]);
    const year = town.view.date().yearIndex;
    cues.events([{ kind: "fireStarted", id: 3, building: 0, x: 1, y: 1, spreadFrom: -1 }], []);
    live((NUMBERS.fireFreeYears + 2) * YEAR_DAYS);
    expect(said).toEqual([first, `${String(year + NUMBERS.fireFreeYears + 1)}/${String(NUMBERS.fireFreeDay)}`]);
  });

  it("does not speak of them when a fire comes before the day", () => {
    const { cues, town } = setUp();
    town.population = 12;
    for (let year = 0; year < NUMBERS.fireFreeYears; year++) {
      cues.look([]);
      nextYear(town);
    }
    town.months(MONTHS - 3);
    cues.look([]);
    cues.events([{ kind: "fireStarted", id: 3, building: 0, x: 1, y: 1, spreadFrom: -1 }], []);
    town.days(NUMBERS.fireFreeDay);
    expect(moments(cues.look([]))).not.toContain("fire.none.long");
  });

  it("calls a town idle when nothing was placed for long, no warning stands and the mission is not won", () => {
    const idleAfter = (change: (town: FakeTown, cues: VoiceCues) => void, calm = true): string[] => {
      const { cues, town } = setUp({ calm: () => calm });
      town.population = 12;
      town.days(NUMBERS.idleDays - 1);
      expect(moments(cues.look([]))).not.toContain("town.idle");
      change(town, cues);
      town.days(1);
      return moments(cues.look([])).filter((moment) => moment === "town.idle");
    };
    expect(idleAfter(() => undefined)).toEqual(["town.idle"]);
    expect(idleAfter(() => undefined, false)).toEqual([]);
    expect(idleAfter((town) => { town.status = "governing"; })).toEqual([]);
    expect(idleAfter((town) => { town.population = 0; })).toEqual([]);
    expect(idleAfter((_town, cues) => void cues.events([built("house_lot")], []))).toEqual([]);
    expect(idleAfter((_town, cues) => void cues.events([{ kind: "roadsChanged", x0: 0, y0: 0, x1: 1, y1: 1 }], []))).toEqual([]);
  });

  it("reads from the buildings when something was placed last: a loaded town needs no memory of it", () => {
    const town = fakeTown();
    town.population = 12;
    town.days(NUMBERS.idleDays);
    town.buildings.push({ kind: "house_lot", builtDay: Math.floor(town.tick / TICKS_PER_DAY) - 5 });
    const { cues } = setUp({ continued: true, saved: { said: {}, last: {} }, town });
    expect(moments(cues.look([]))).not.toContain("town.idle");
    town.days(NUMBERS.idleDays - 5);
    expect(moments(cues.look([]))).toContain("town.idle");
  });
});

describe("voice cues: the words of the third mission (D_works)", () => {
  const low = (moment: Extract<SimEvent, { kind: "lowYear" }>["moment"]): SimEvent => ({ kind: "lowYear", moment, strength: 1 });
  const stage = (first: boolean): SimEvent => ({ kind: "monumentStageDone", id: 9, building: 0, stage: first ? 0 : 1, complete: false, first });

  it("speaks of the first stage once, with a letter, and of no later stage", () => {
    const { cues } = setUp({ prefix: "m03" });
    expect(moments(cues.events([stage(true)], []))).toEqual(["works.announced"]);
    expect(moments(cues.letters())).toContain("letter.stair.first");
    expect(cues.events([stage(false)], [])).toEqual([]);
  });

  it("goes through the thin year in its order, each part with its own words", () => {
    const { cues, town } = setUp({ prefix: "m03" });
    expect(moments(cues.events([low("season")], []))).toEqual(["low.season"]);
    // The Reading that names it is told in its own words, not in those of any forecast.
    expect(moments(cues.events([{ kind: "floodForecast", strength: 1, year: 6 }, low("reading")], []))).toEqual(["low.reading"]);
    nextYear(town);
    expect(moments(cues.events([low("peak")], []))).toContain("low.peak");
    expect(moments(cues.events([low("met")], []))).toEqual(["low.met"]);
    expect(moments(cues.letters())).toEqual(expect.arrayContaining(["letter.low.reading", "letter.low.met"]));
    const other = setUp({ prefix: "m03" }).cues;
    expect(moments(other.events([low("missed")], []))).toEqual(["low.missed"]);
    expect(moments(other.letters())).toContain("letter.low.missed");
  });

  it("speaks of hands that are free and of fields that wait, and says none of it in a mission without such words", () => {
    const news: SimEvent[] = [{ kind: "handsFree", hands: 24 }, { kind: "fieldsWait", fields: 3 }];
    expect(moments(setUp({ prefix: "m03" }).cues.events(news, []))).toEqual(["hands.free", "fields.wait"]);
    expect(setUp({ prefix: "m02" }).cues.events([...news, stage(true), low("peak")], [])).toEqual([]);
  });
});

describe("voice cues: two thin years on end (D_thin_pair)", () => {
  const pair = (moment: Extract<SimEvent, { kind: "thinPair" }>["moment"]): SimEvent => ({ kind: "thinPair", moment });
  const forecast: SimEvent = { kind: "floodForecast", strength: 0, year: 6 };
  // No shipped mission has these moments yet: they are laid behind the game's own, one line each, as a draft lays them.
  const more = Object.values(PAIR_MOMENTS).flat();
  const voice = {
    ...VOICE,
    moments: [...VOICE.moments, ...more.map((id) => ({ id, per: "mission" as const, rank: id.startsWith("letter.") ? "letter" as const : "news" as const, place: id.startsWith("letter.") ? "letter" as const : "strip" as const }))],
    lines: [...VOICE.lines, ...more.map((id) => ({ id: `m02.${id}`, moment: id, textKey: `test.${id}`, when: null }))],
  };

  it("goes through both years in their order, with a letter beside the words of the Reading, of the Council and of the end", () => {
    const { cues } = setUp({ prefix: "m02", voice });
    const said = (...events: SimEvent[]): readonly string[] => cues.events(events, []);
    expect(said(pair("first"))).toEqual(["m02.pair.first"]);
    // The certain Reading is told in its own words, not in those of any forecast.
    expect(said(forecast, pair("told"))).toEqual(["m02.pair.told"]);
    expect(said(pair("council"))).toEqual([]);
    expect(["season", "second", "met", "after"].flatMap((moment) => said(pair(moment as "season")))).toEqual(["season", "second", "met", "after"].map((moment) => `m02.pair.${moment}`));
    expect(cues.letters()).toEqual(expect.arrayContaining(["m02.letter.pair.told", "m02.letter.pair.council", "m02.letter.pair.met"]));
    expect(cues.letters()).not.toContain("m02.letter.pair.missed");
  });

  it("a mission without such words tells the forecast as ever", () => {
    expect(moments(setUp({ prefix: "m02" }).cues.events([forecast, pair("told")], []))).toHaveLength(1);
  });
});

describe("voice cues: the words of trade and of a word given (D_mission_4)", () => {
  const row = { from: "orrin_marsh", good: BARLEY, units: 100 };
  const asked = (turn: boolean): SimEvent[] => [
    { kind: "requestForetold", ...row, turn }, { kind: "requestAsked", ...row, turn, amount: 200, answerBy: 9, lastDay: 90 }, { kind: "requestKept", ...row, turn, amount: 200, kept: 1, funds: 300 },
  ];

  it("goes with the great request from the news of it to its end, with a letter for each part", () => {
    const { cues } = setUp({ prefix: "m04" });
    expect(asked(true).flatMap((event) => moments(cues.events([event], [])))).toEqual(["turn.early", "turn.asked", "turn.kept"]);
    expect(moments(cues.letters())).toEqual(expect.arrayContaining(["letter.turn.early", "letter.turn.asked", "letter.turn.kept"]));
    const end = (event: SimEvent): string[] => moments(setUp({ prefix: "m04" }).cues.events([event], []));
    expect(end({ kind: "requestAnswered", ...row, turn: true, taken: false, late: false })).toEqual(["turn.declined"]);
    expect(end({ kind: "requestAnswered", ...row, turn: true, taken: true, late: false })).toEqual([]);
    expect(end({ kind: "requestBroken", ...row, turn: true, sent: 10, broken: 1 })).toEqual(["turn.broken"]);
  });

  it("leaves every other request to its card", () => {
    expect(setUp({ prefix: "m04" }).cues.events(asked(false), [])).toEqual([]);
  });

  it("speaks of the first sale and of the first boat, once each, and not where the mission has no such words", () => {
    const sale: SimEvent = { kind: "routeTraded", partner: "hollow_of_imrel", id: 4, bought: [], sold: [{ good: BARLEY, units: 5, rings: 20 }], funds: 100 };
    const boat: SimEvent = { kind: "routeArrived", partner: "upper_nabet", route: "river", id: 7, lastDay: 50 };
    const { cues } = setUp({ prefix: "m04" });
    expect(cues.events([{ ...sale, sold: [] }, { ...boat, route: "land" }], [])).toEqual([]);
    expect(moments(cues.events([sale], []))).toEqual(["route.first"]);
    expect(moments(cues.events([boat], []))).toEqual(["boat.first"]);
    expect(cues.events([sale, boat], [])).toEqual([]);
    expect(setUp({ prefix: "m02" }).cues.events([sale, boat, ...asked(true)], [])).toEqual([]);
  });
});

describe("voice cues: on a real river", () => {
  it("says the water coming, standing and going in that order, with the town watch", () => {
    // Dry land, a strip of plain two steps above low water, the river: a flood of any strength covers the plain.
    const rows = Array.from({ length: 12 }, () => `${".".repeat(14)}ffff~~`);
    const sim = createSim(content, mapFromRows("voice-flood", rows), { id: "voice-flood" }, 7);
    const watch = createTownWatch({ view: sim.view, content });
    const cues = createVoiceCues({ view: sim.view, content, voice: VOICE, prefix: "m01", continued: false, hasFile: () => true, random: () => 0 });
    const said: string[] = [];
    for (let tick = 0; tick < 4 * DAYS_PER_MONTH * TICKS_PER_DAY; tick++) {
      const { events } = sim.step();
      said.push(...cues.events(events, watch.events(events)));
      said.push(...cues.look(watch.look()));
    }
    expect(said).toEqual(["m01.flood.coming", "m01.flood.peak", "m01.flood.going"]);
  });
});
