// Which voiced line belongs to what happens: every trigger of the mission 1 script, how
// often a line may be said, and what a save keeps of it. The town is a stand-in: its date,
// goals and river are set by hand; one test at the end runs the real mission through a flood.
import { loadVoice } from "@rc/content";
import { createSim, type SimEvent } from "@rc/sim-core";
import { describe, expect, it } from "vitest";

import { createTownWatch } from "../herald/watch";
import { content, mapFromRows } from "../loop/testSupport";
import { createVoiceCues, type VoiceCues } from "./cues";
import { BARLEY, DAYS_PER_MONTH, MONTHS, TICKS_PER_DAY, fakeTown, kindOf, type FakeTown } from "./testSupport";

const LINES = loadVoice().lines;

function setUp(options: { continued?: boolean; saved?: unknown; prefix?: string; town?: FakeTown } = {}): { town: FakeTown; cues: VoiceCues } {
  const town = options.town ?? fakeTown();
  const cues = createVoiceCues({ view: town.view, content, lines: LINES, prefix: options.prefix ?? "m01", continued: options.continued ?? false, saved: options.saved });
  return { town, cues };
}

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
    expect(cues.events(burnt, [])).toEqual([]);
    expect(cues.events([built("well", 21)], [])).toEqual(["m01.well.first"]);
  });

  it("keeps the granary line for the town's own barley: the Council's grain does not take it", () => {
    const { cues } = setUp();
    expect(cues.events([{ kind: "councilGrain", id: 7, good: BARLEY, amount: 20 }, { kind: "goodsStored", id: 7, good: BARLEY, amount: 20 }], [])).toEqual([]);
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

  it("says the fire lines: the warning once, a fire once a year, the rebuilding once", () => {
    const { cues, town } = setUp();
    const marked: SimEvent = { kind: "fireRiskMarked", id: 3, building: 0, x: 1, y: 1 };
    const fire: SimEvent = { kind: "fireStarted", id: 3, building: 0, x: 1, y: 1, spreadFrom: -1 };
    const rebuilt: SimEvent = { kind: "buildingRebuilt", id: 3, building: 0, x: 1, y: 1, cost: 10 };
    expect(cues.events([marked], [])).toEqual(["m01.fire.risk"]);
    expect(cues.events([marked, fire], [])).toEqual(["m01.fire.start"]);
    expect(cues.events([fire, rebuilt], [])).toEqual(["m01.ruin.rebuilt"]);
    nextYear(town);
    cues.look([]);
    expect(cues.events([marked, fire, rebuilt], [])).toEqual(["m01.fire.start"]);
  });

  it("says that rings are few when the watch does, and nothing for a debt", () => {
    const { cues } = setUp();
    expect(cues.look([topic("fundsDebt")])).toEqual([]);
    expect(cues.look([topic("fundsLow")])).toEqual(["m01.funds.low"]);
    expect(cues.events([], [topic("fundsLow")])).toEqual([]);
  });

  it("keeps the line about few rings while the Council still pays for a deed: it names the turn of the year only", () => {
    const { cues, town } = setUp();
    town.openDeeds = 1;
    expect(cues.look([topic("fundsLow")])).toEqual([]);
    expect(cues.events([], [topic("fundsLow")])).toEqual([]);
    town.openDeeds = 0;
    expect(cues.look([topic("fundsLow")])).toEqual(["m01.funds.low"]);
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
    expect(cues.events([], [topic("flood.came"), topic("flood.gone")])).toEqual(["m01.flood.coming", "m01.flood.going"]);
  });

  it("says a family leaving for want of food, once in a year", () => {
    const { cues, town } = setUp();
    expect(cues.events([], [topic("left.fell.need.water"), topic("left.fire")])).toEqual([]);
    expect(cues.events([], [topic("left.fell.need.food")])).toEqual(["m01.family.leaves"]);
    expect(cues.events([{ kind: "houseAbandoned", id: 2 }], [topic("left.noWaterNoFood")])).toEqual([]);
    nextYear(town);
    expect(cues.events([{ kind: "houseAbandoned", id: 2 }], [topic("left.noWaterNoFood")])).toEqual(["m01.family.leaves"]);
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

  it("says a goal that began to hold, once, and not one that stopped holding", () => {
    const { cues } = setUp();
    expect(cues.events([{ kind: "goalChanged", goal: 0, met: false }], [])).toEqual([]);
    expect(cues.events([{ kind: "goalChanged", goal: 0, met: true }], [])).toEqual(["m01.goal.population.met"]);
    expect(cues.events([{ kind: "goalChanged", goal: 0, met: true }], [])).toEqual([]);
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
    expect(cues.letterOpened()).toBe("m01.letter.open");
    expect(cues.letterOpened()).toBeNull();
    expect(cues.lineOf("letter.open")).toBe("m01.letter.open");
  });

  it("keeps in the save which lines were said, as plain data", () => {
    const first = setUp();
    first.cues.letterOpened();
    first.cues.events([came(), built("well")], [topic("flood.came")]);
    const saved = JSON.parse(JSON.stringify(first.cues.saved())) as unknown;
    const again = setUp({ continued: true, saved, town: first.town });
    expect(again.cues.letterOpened()).toBeNull();
    expect(again.cues.events([came(), built("well"), built("flood_plot", 11)], [topic("flood.came")])).toEqual(["m01.plot.first"]);
    nextYear(again.town);
    expect(again.cues.events([], [topic("flood.came")])).toEqual(["m01.flood.coming"]);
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
    expect(again.cues.look([])).toEqual([]); // the year turned, and it was not a quiet one
  });

  it("tells a town that was saved without this memory no first time late, and reads its goals as they stand", () => {
    const town = fakeTown();
    town.population = 130;
    town.residents = 130;
    town.barley = 12;
    const { cues } = setUp({ continued: true, saved: { something: "else" }, town });
    expect(cues.letterOpened()).toBeNull();
    expect(cues.events([came(), built("well"), { kind: "plotChanged", id: 5, state: 1 }, { kind: "fireRiskMarked", id: 3, building: 0, x: 1, y: 1 }], [topic("fundsLow")])).toEqual([]);
    // Its yearly lines and the goals it has not reached are still ahead of it.
    expect(cues.events([], [topic("flood.came")])).toEqual(["m01.flood.coming"]);
    expect(cues.events([{ kind: "goalChanged", goal: 0, met: true }], [])).toEqual(["m01.goal.population.met"]);
    town.barley = 30;
    cues.events([{ kind: "goodsStored", id: 7, good: BARLEY, amount: 18 }], []);
    town.months(1);
    expect(cues.look([])).toEqual(["m01.goal.barley.half"]);
  });

  it("says nothing in a mission that has no lines", () => {
    const { cues, town } = setUp({ prefix: "m02" });
    town.population = 10;
    expect(cues.letterOpened()).toBeNull();
    expect(cues.events([came(), built("well"), { kind: "missionWon", tick: 1 }], [topic("flood.came")])).toEqual([]);
    nextYear(town);
    expect(cues.look([topic("fundsLow")])).toEqual([]);
    expect(cues.lineOf("victory")).toBeNull();
  });

  it("has a trigger for every line of the table", () => {
    // Every moment this file names, said once: together they are the whole table.
    const { cues, town } = setUp();
    const said = new Set<string>();
    const take = (ids: readonly string[]): void => ids.forEach((id) => said.add(id));
    const letter = cues.letterOpened();
    if (letter !== null) said.add(letter);
    town.population = 20;
    take(cues.events([
      came(), built("well"), built("flood_plot", 11), { kind: "plotChanged", id: 11, state: 1 }, { kind: "plotHarvested", id: 11, good: BARLEY, amount: 30 },
      { kind: "goodsStored", id: 7, good: BARLEY, amount: 8 }, { kind: "houseTierChanged", id: 1, tier: 1, previous: 0 }, { kind: "houseAbandoned", id: 2 },
      { kind: "fireRiskMarked", id: 3, building: 0, x: 1, y: 1 }, { kind: "fireStarted", id: 3, building: 0, x: 1, y: 1, spreadFrom: -1 },
      { kind: "buildingRebuilt", id: 3, building: 0, x: 1, y: 1, cost: 10 },
    ], [topic("flood.came"), topic("flood.gone"), topic("fundsLow")]));
    town.residents = 125;
    town.barley = 30;
    take(cues.events([came(), { kind: "goodsStored", id: 7, good: BARLEY, amount: 22 }], []));
    town.months(1);
    take(cues.look([]));
    take(cues.events([{ kind: "goalChanged", goal: 0, met: true }, { kind: "goalChanged", goal: 1, met: true }], []));
    nextYear(town); // the year of the fire ends
    take(cues.look([]));
    nextYear(town); // a quiet one ends
    take(cues.look([]));
    town.months(MONTHS - 4); // the first day of a year: the water begins to rise
    for (let day = 0; day <= DAYS_PER_MONTH; day++) {
      take(cues.look([]));
      town.days(1);
    }
    take(cues.events([{ kind: "missionWon", tick: town.tick }], []));
    take(cues.events([{ kind: "missionContinued", choice: "stayAndGovern" }], []));
    expect([...said].sort()).toEqual(LINES.map((line) => line.id).sort());
  });
});

describe("voice cues: on a real river", () => {
  it("says the water coming, standing and going in that order, with the town watch", () => {
    // Dry land, a strip of plain two steps above low water, the river: a flood of any strength covers the plain.
    const rows = Array.from({ length: 12 }, () => `${".".repeat(14)}ffff~~`);
    const sim = createSim(content, mapFromRows("voice-flood", rows), { id: "voice-flood" }, 7);
    const watch = createTownWatch({ view: sim.view, content });
    const cues = createVoiceCues({ view: sim.view, content, lines: LINES, prefix: "m01", continued: false });
    const said: string[] = [];
    for (let tick = 0; tick < 4 * DAYS_PER_MONTH * TICKS_PER_DAY; tick++) {
      const { events } = sim.step();
      said.push(...cues.events(events, watch.events(events)));
      said.push(...cues.look(watch.look()));
    }
    expect(said).toEqual(["m01.flood.coming", "m01.flood.peak", "m01.flood.going"]);
  });
});
