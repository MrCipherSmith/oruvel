// The guests from far lands between the simulation and the screen (D_far_guests): the card, the window that
// never opens by itself and stops the clock, what each choice is told to bring, the words after it, a line of
// their own for every visit, and that every people has all its words in both languages.
import { loadContentFor, textCatalogues, type MissionDef, type MissionSpec } from "@rc/content";
import { createSim, loadSim, type Command, type Sim } from "@rc/sim-core";
import { createFormatter, type GuidanceSample } from "@rc/ui";
import { describe, expect, it } from "vitest";

import { createGameLoop } from "../loop/gameLoop";
import { fakeClock, manualFrames, mapFromRows, rowPath } from "../loop/testSupport";
import { createGuidance } from "./guidance";
import { afterKey, arrivedKey, leftKey } from "./guests";

const content = await loadContentFor("m02_clay_and_reed");
const mission = content.missions[0] as MissionSpec;
const terms = mission.guests;
if (terms === null) throw new Error("mission 2 names no guests");
const ROWS = Array.from({ length: 16 }, () => `${".".repeat(26)}ffff~~`);
const TICKS_PER_DAY = content.calendar.ticksPerDay;
const STAY = 12;
const idOf = (people: { readonly walker: number }): string => content.walkers.kinds[people.walker]?.id ?? "";

/** A town with houses, water, bread and a granary, which one of the peoples finds in its first year. */
function town(people: string): Sim {
  const guests = { ...terms, month: 2, firstFrom: 1, firstTo: 1, gapFrom: 1, gapTo: 1, stayDays: STAY, residents: 1, peoples: terms?.peoples.filter((one) => idOf(one) === people) };
  const sim = createSim(content, mapFromRows("guest-town", ROWS), { id: "guest-town", startFunds: 3000, guests } as unknown as MissionDef, 7);
  const orders: Command[] = [
    { kind: "placeRoad", road: "road_dirt", path: rowPath(2, 24, 8) }, { kind: "placeLots", building: "house_lot", x0: 12, y0: 9, x1: 21, y1: 10 },
    { kind: "placeBuilding", building: "well", x: 20, y: 7 }, { kind: "placeBuilding", building: "granary", x: 10, y: 9 },
  ];
  for (const order of orders) sim.enqueue(order);
  expect(sim.applyCommands().rejected).toEqual([]);
  return sim;
}

function shell(sim: Sim) {
  const clock = fakeClock();
  const loop = createGameLoop({ sim, clock, scheduler: manualFrames(), tickMs: content.calendar.tickMs });
  const guidance = createGuidance({
    view: sim.view, content, mission, loop, clock, time: loop, continued: true, moveView: () => undefined, select: () => undefined, caravanPicture: (category, id) => `${category}/${id}`,
  });
  let last: GuidanceSample | null = null;
  guidance.subscribe((sample) => (last = sample));
  const sample = (): GuidanceSample => last as unknown as GuidanceSample;
  const run = (days: number): void => {
    for (let i = 0; i < days * TICKS_PER_DAY; i++) {
      clock.advance(content.calendar.tickMs);
      loop.frame();
    }
  };
  /** What the Herald's log says of the guests, newest first, without what is over. */
  const cards = () => sample().herald.log.filter((line) => line.topic.startsWith("guests.") && line.over !== true);
  const arrived = (): void => {
    for (let i = 0; i < 260 && sample().guests?.stage !== "standing"; i++) run(1);
    expect(sample().guests).toMatchObject({ stage: "standing", open: false });
  };
  return { sim, loop, guidance, run, sample, cards, arrived };
}

describe("guests on their way to the player", () => {
  it("come as a notice with a place, no window opens by itself, and the clock runs on", () => {
    const { arrived, cards, loop, sample } = shell(town("ilmeshta"));
    arrived();
    expect(loop.paused).toBe(false);
    expect(cards().map((card) => [card.topic, card.severity, card.hasPlace, card.textKey])).toEqual([["guests.here", "notice", true, "herald.guests.ilmeshta.1"]]);
    expect(sample().visitors ?? null).toBeNull();
    expect(sample().guests).toMatchObject({ people: "ilmeshta", face: "people/ilmeshta_face", bodyKey: "guest.ilmeshta.body.1", choices: [{ bringsKey: "guest.brings.slow_fire" }, { bringsKey: "guest.brings.mood" }] });
  });

  it("the window stops the clock; the choice is told afterwards, and a load brings all of it back", () => {
    const { arrived, cards, guidance, loop, run, sample, sim } = shell(town("berrolum"));
    guidance.setGuestsOpen?.(true); // nobody is there yet
    expect(loop.paused).toBe(false);
    arrived();
    guidance.setGuestsOpen?.(true);
    expect([loop.paused, sample().guests?.open]).toEqual([true, true]);
    loop.enqueue({ kind: "answerGuests", choice: 1 });
    guidance.setGuestsOpen?.(true);
    loop.frame();
    guidance.setGuestsOpen?.(false);
    run(1);
    expect(sample().guests).toMatchObject({ bodyKey: "guest.berrolum.second.after.1", choices: [] });
    expect(cards().some((card) => card.topic === "guests.here")).toBe(false);
    expect(shell(loadSim(content, sim.serialize())).sample().guests).toEqual(sample().guests);
    run(STAY);
    expect(sample().guests?.stage).not.toBe("standing");
  });

  it("the sapling's place is named, and what is lacking is said", () => {
    const { arrived, sample } = shell(town("dorruvan"));
    arrived();
    const [first] = sample().guests?.choices ?? [];
    expect(first).toMatchObject({ bringsKey: "guest.brings.tree", brings: { place: { key: "guest.place.store" } } });
    expect([null, "reject.guests.stores"]).toContain(first?.refusedKey);
  });
});

describe("their words", () => {
  it("every people has its card, window, choices, what came of them and leaving, a new one for each visit, in both languages", () => {
    for (const language of ["ru", "en"] as const) {
      const catalogue = textCatalogues[language] as Readonly<Record<string, unknown>>;
      for (const people of terms.peoples) {
        const kind = people.walker;
        const id = idOf(people);
        const visits = [1, 2, 3];
        const [arrivals, bodies] = [visits.map((visit) => arrivedKey(content, kind, visit)), visits.map((visit) => `guest.${id}.body.${String(visit)}`)];
        const ends = [1, 2].flatMap((visit) => [leftKey(content, kind, visit), afterKey(content, kind, 0, visit), afterKey(content, kind, 1, visit)]);
        const keys = [...arrivals, ...bodies, ...ends, `guest.${id}.name`, `guest.${id}.home`, `guest.${id}.first`, `guest.${id}.second`, `book.guests.${id}.1`, `book.guests.${id}.2`, ...people.choices.map((choice) => `guest.brings.${choice.kind}`)];
        for (const key of keys) expect(catalogue[key], `${language} ${key}`).toBeDefined();
        expect(new Set(keys).size).toBe(keys.length - (new Set(people.choices.map((choice) => choice.kind)).size === 2 ? 0 : 1));
        expect(arrivedKey(content, kind, 4)).toBe(arrivals[0]);
      }
    }
  });

  it("no sentence is left with an open place", () => {
    for (const language of ["ru", "en"] as const) {
      const catalogue = textCatalogues[language];
      const missing: string[] = [];
      const { t } = createFormatter(language, catalogue, (key) => void missing.push(key));
      const days = { key: "guide.span.days", count: 21 };
      const units = { key: "book.n.measures", count: 20 };
      const params = { days, lasts: days, units, amount: 5, value: 5, count: 2, place: { key: "guest.place.garden" }, month: "x", year: 3, people: days };
      const keys = Object.keys(catalogue).filter((key) => /^(guest\.|herald\.guests|book\.guests|book\.(fig|val)\.guests|reject\.guests|ui\.people\.guests|walker\.(ilmeshta|dorruvan|berrolum))/.test(key));
      expect(keys.length).toBeGreaterThan(80);
      for (const key of keys) expect(t(key, params), key).not.toMatch(/[{}[\]]/);
      expect(missing).toEqual([]);
    }
  });
});
