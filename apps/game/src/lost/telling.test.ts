// What a player is told on the way to a lost town (D_town_lost): the cards of a famine and a
// thirst with their time to go, the card and the two letters of a nearly empty town, what is
// missing now and where, and that the clock stands while a letter is read. On a small strict
// town whose save is changed to the moment in question, since playing there takes years.
import type { MissionDef, MissionSpec } from "@rc/content";
import { ANNAL_FIELDS, createSim, loadSim, type Command, type SaveDoc, type Sim } from "@rc/sim-core";
import { t, takeMissingKeys, type GuidanceSample } from "@rc/ui";
import { describe, expect, it } from "vitest";

import { createGuidance } from "../guide/guidance";
import { createGroundwater, waterReach } from "../guide/townFacts";
import { createGameLoop } from "../loop/gameLoop";
import { content, fakeClock, manualFrames, mapFromRows, rowPath } from "../loop/testSupport";
import { lampHouses } from "./ending";
import { whatIsMissing } from "./missing";

const ROWS = Array.from({ length: 16 }, () => `${".".repeat(26)}ffff~~`);
const TICKS_PER_DAY = content.calendar.ticksPerDay;
const TICKS_PER_MONTH = TICKS_PER_DAY * content.calendar.daysPerMonth;
const road: Command = { kind: "placeRoad", road: "road_dirt", path: rowPath(2, 24, 8) };
const lots: Command = { kind: "placeLots", building: "house_lot", x0: 12, y0: 9, x1: 21, y1: 10 };
const well: Command = { kind: "placeBuilding", building: "well", x: 20, y: 7 };
const stall: Command = { kind: "placeBuilding", building: "food_stall", x: 14, y: 7 };
const granary: Command = { kind: "placeBuilding", building: "granary", x: 10, y: 9 };

/** A town with these buildings, on the last tick of a month, with `people` in its houses and its counts as `city` says. */
function townWith(commands: readonly Command[], people: number, city: Partial<SaveDoc["city"]> = {}): Sim {
  const sim = createSim(content, mapFromRows("lost-telling", ROWS), { id: "lost-telling", startFunds: 3000 } as MissionDef, 7);
  for (const command of commands) sim.enqueue(command);
  expect(sim.applyCommands().rejected).toEqual([]);
  const doc = sim.serialize();
  const residents = doc.buildings.columns["residents"] as Uint8Array;
  let left = people;
  for (let slot = 0; slot < sim.view.buildings.slots; slot++) {
    if (content.buildings[sim.view.buildings.kind[slot] ?? -1]?.role !== "house") continue;
    residents[slot] = Math.min(8, left);
    left -= residents[slot] as number;
  }
  // As many lived there a month ago: a month in which a town grew would be passed over.
  const annals = Int32Array.from(ANNAL_FIELDS, (field) => (field === "residents" ? people : 0));
  Object.assign(doc.city, { townStood: 1, annals, ...city });
  const changed = loadSim(content, doc);
  while ((changed.view.tick + 1) % TICKS_PER_MONTH !== 0) changed.step();
  return changed;
}
const lacksOf = (sim: Sim): string[] => {
  const wellReach = waterReach(content);
  return whatIsMissing({ view: sim.view, content, wellReach, wellCouldReach: createGroundwater(sim.view, wellReach) }).map((lack) => lack.id);
};

function telling(sim: Sim) {
  const clock = fakeClock();
  const loop = createGameLoop({ sim, clock, scheduler: manualFrames(), tickMs: content.calendar.tickMs });
  const moved: { x: number; y: number }[] = [];
  const guidance = createGuidance({
    view: sim.view, content, mission: content.missions[0] as MissionSpec, loop, clock, time: loop, continued: true,
    moveView: (x, y) => moved.push({ x, y }), select: () => undefined,
  });
  let last: GuidanceSample | null = null;
  guidance.subscribe((sample) => (last = sample));
  const run = (ticks: number): void => {
    for (let i = 0; i < ticks; i++) {
      clock.advance(content.calendar.tickMs);
      loop.frame();
    }
  };
  return { guidance, loop, moved, run, sample: () => last as unknown as GuidanceSample, card: (topic: string) => [...(last?.herald.cards ?? []), ...(last?.herald.chips ?? [])].flatMap((line) => [line, ...(line.others ?? [])]).find((line) => line.topic === topic) };
}

describe("what is missing now", () => {
  it("names the first thing in the way of food, a well where one could reach, and room", () => {
    expect(lacksOf(townWith([road, lots], 5))).toEqual(["stall", "well"]);
    expect(lacksOf(townWith([road, lots, well, stall], 5))).toEqual(["store"]);
    expect(lacksOf(townWith([road, lots, well, stall, granary], 5))).toEqual(["food"]);
    // No lots at all: nowhere to settle, and nothing a well could serve.
    expect(lacksOf(townWith([road, stall, granary], 0))).toEqual(["food", "lots"]);
    // Far from the plain no well reaches a lot: lots elsewhere, not a well, are the advice.
    expect(lacksOf(townWith([road, { kind: "placeLots", building: "house_lot", x0: 3, y0: 6, x1: 4, y1: 7 }], 5))).toContain("lots");
  });

  it("round 3: food in a store that no road joins to the stall is said as that, and leads to the break", () => {
    const pieces = [{ kind: "placeRoad", road: "road_dirt", path: rowPath(2, 12, 8) }, { kind: "placeRoad", road: "road_dirt", path: rowPath(14, 24, 8) }] as Command[];
    const sim = townWith([...pieces, lots, well, stall, { kind: "placeBuilding", building: "granary", x: 4, y: 9 }], 40);
    sim.enqueue({ kind: "devFillStorage", x: 4, y: 9, good: "barley" });
    expect(sim.applyCommands().rejected).toEqual([]);
    const wellReach = waterReach(content);
    const lack = whatIsMissing({ view: sim.view, content, wellReach, wellCouldReach: createGroundwater(sim.view, wellReach) })[0];
    expect(lack).toMatchObject({ id: "reach", textKey: "report.supply.apart", place: { x: 13, y: 8, building: -1 } });
    // While the famine is counted the guide's line says it too, before the watch post and before what is not built yet.
    const { run, sample } = telling(sim);
    run(5);
    expect(sample().guide).toMatchObject({ current: "store", lineKey: "report.supply.apart" });
  });

  it("with food in the store and water at the houses nothing is missing; the few who are still hungry keep the mood low until they have eaten", () => {
    for (const [people, lacks] of [[0, []], [5, ["mood"]]] as const) {
      const sim = townWith([road, lots, well, stall, granary], people);
      sim.enqueue({ kind: "devFillStorage", x: 10, y: 9, good: "barley" });
      expect(sim.applyCommands().rejected).toEqual([]);
      expect(lacksOf(sim)).toEqual(lacks);
    }
  });
});

describe("the cards of a famine and a thirst", () => {
  it("one pressing card each with the months left, that counts down, and tells who left from the fourth month on", () => {
    const { run, card, sample } = telling(townWith([road, lots, well], 40));
    run(5);
    expect(card("town.famine")).toMatchObject({ severity: "warning", textKey: "herald.town.famine", textParams: { percent: 0, months: { count: 3 } }, adviceKey: "town.missing.stall", hasPlace: true });
    expect(card("town.thirst")).toBeUndefined();
    run(TICKS_PER_MONTH);
    expect(card("town.famine")?.textParams).toMatchObject({ months: { count: 2 } });
    run(2 * TICKS_PER_MONTH);
    expect(card("town.famine")).toMatchObject({ textKey: "herald.town.famine.leaving", count: 1 });
    // No letter, and the clock runs: there is time.
    expect(sample().townLetter).toBeNull();
  });

  it("goes when the town is fed again, with a word that families can come", () => {
    const { run, card } = telling(townWith([road, lots], 40, { thirstMonths: 2, famineMonths: 2 }));
    run(5);
    expect(card("town.thirst")).toMatchObject({ textKey: "herald.town.thirst", adviceKey: "town.missing.well" });
    const { run: runWet, card: wet } = telling(townWith([road, lots, well], 40, { thirstMonths: 2 }));
    runWet(5);
    expect(wet("town.thirst")).toBeUndefined();
    expect(wet("town.watered")).toMatchObject({ severity: "notice" });
  });
});

describe("the letters of a nearly empty town", () => {
  it("the first month: the clock stands, the letter says how long there is and what is missing, and closing it lets time run", () => {
    const { run, sample, loop, card, guidance } = telling(townWith([road, lots], 5));
    expect(sample().townLetter).toBeNull();
    run(5);
    expect(loop.paused).toBe(true);
    const letter = sample().townLetter;
    expect(letter).toMatchObject({ stage: "few", bodyParams: { people: { count: 5 }, months: { count: 4 }, few: { count: 20 } } });
    expect(letter?.lacks.map((lack) => [lack.id, lack.hasPlace])).toEqual([["stall", true], ["well", true]]);
    expect(card("town.few")).toMatchObject({ textKey: "herald.town.hardly", textParams: { months: { count: 4 } } });
    // Shares of five people say nothing: the other two cards are silent.
    expect([card("town.famine"), card("town.thirst")]).toEqual([undefined, undefined]);
    takeMissingKeys();
    for (const line of [t(letter?.titleKey ?? ""), t(letter?.bodyKey ?? "", letter?.bodyParams), ...(letter?.lacks ?? []).map((lack) => t(lack.textKey, lack.textParams))]) expect(line).not.toMatch(/[{}]/);
    expect(takeMissingKeys()).toEqual([]);
    guidance.closeTownLetter();
    expect([loop.paused, sample().townLetter]).toEqual([false, null]);
    // The months between the first and the last bring a card, no letter.
    run(TICKS_PER_MONTH);
    expect([loop.paused, sample().townLetter]).toEqual([false, null]);
  });

  it("the last month: another letter; \"show\" leads to the place and leaves the clock standing", () => {
    const { run, sample, loop, moved, guidance } = telling(townWith([road, lots], 5, { fewMonths: 3 }));
    run(5);
    expect(sample().townLetter).toMatchObject({ stage: "lastMonth" });
    guidance.showTownLack("well");
    expect(moved).toHaveLength(1);
    expect([loop.paused, sample().townLetter]).toEqual([true, null]);
  });

  it("a clock the player had stopped stays stopped", () => {
    const { run, loop, guidance } = telling(townWith([road, lots], 5));
    run(5);
    guidance.closeTownLetter();
    loop.setPaused(true);
    guidance.closeTownLetter();
    expect(loop.paused).toBe(true);
  });

  it("no letter and no card when the count ends the town: the last evening says it", () => {
    const sim = townWith([road, lots], 5, { fewMonths: 4 });
    const { run, sample } = telling(sim);
    run(5);
    expect(sim.view.mission.status).toBe("lost");
    expect(sample().townLetter).toBeNull();
    expect(sample().herald.log.some((line) => line.topic === "town.few")).toBe(false);
  });
});

describe("the lamps of the last evening", () => {
  it("in the houses nearest to the middle, and last where somebody still lived", () => {
    const sim = townWith([road, lots], 5);
    const { houses, middle } = lampHouses(sim.view, content, 5);
    expect(houses).toHaveLength(5);
    const off = (at: { x: number; y: number }): number => Math.hypot(at.x - (middle?.x ?? 0), at.y - (middle?.y ?? 0));
    const people = houses.map((at) => sim.view.buildings.residents[Array.from({ length: sim.view.buildings.slots }, (_, slot) => slot).find((slot) => sim.view.buildings.x[slot] === at.x && sim.view.buildings.y[slot] === at.y) ?? -1]);
    expect(people).toEqual([0, 0, 0, 0, 5]);
    expect(houses.slice(0, 4).map(off)).toEqual(houses.slice(0, 4).map(off).sort((a, b) => b - a));
    expect(lampHouses(townWith([road], 0).view, content)).toEqual({ houses: [], middle: null });
  });
});
