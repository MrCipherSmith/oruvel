// The facts of the mood, read from real small towns in the real core.
import { loadMusic } from "@rc/content";
import type { Command, Sim } from "@rc/sim-core";
import { describe, expect, it } from "vitest";

import { content, openLand, rowPath, testSim } from "../loop/testSupport";
import { createTownMood, moodFacts } from "./townMood";

const { rule } = loadMusic();
const give = (sim: Sim, ...commands: Command[]): void => {
  for (const command of commands) sim.enqueue(command);
  expect(sim.applyCommands().rejected).toEqual([]);
};
const day = (sim: Sim, count = 1): void => {
  for (let i = 0; i < count * content.calendar.ticksPerDay; i++) sim.step();
};

describe("the facts of a town", () => {
  it("an empty valley has nothing to worry about, and its age is counted in days", () => {
    const sim = testSim(openLand(24, 16));
    expect(moodFacts(sim.view, content, rule)).toMatchObject({ age: 0, residents: 0, foodTenths: 0, burning: 0, plots: 0, dryPlots: 0, inDebt: false, failing: false });
    day(sim, 3);
    expect(moodFacts(sim.view, content, rule).age).toBe(3);
  });

  it("counts residents who have no food, and a mood that is read twice a day is the same", () => {
    const sim = testSim(openLand(24, 16));
    give(sim, { kind: "placeRoad", road: "road_dirt", path: rowPath(0, 20, 5) }, { kind: "placeLots", building: "house_lot", x0: 4, y0: 6, x1: 9, y1: 6 });
    const mood = createTownMood(sim.view, content, rule);
    day(sim, 60);
    const facts = moodFacts(sim.view, content, rule);
    expect(facts.residents).toBe(sim.view.city().population);
    expect(facts.residents).toBeGreaterThan(0);
    expect(facts.foodTenths).toBe(0);
    expect(mood.look()).toBe(mood.look());
    expect(mood.look().mood).toBe("start");
  });

  it("reading changes nothing in the town", () => {
    const sim = testSim(openLand(24, 16));
    give(sim, { kind: "placeRoad", road: "road_dirt", path: rowPath(0, 20, 5) }, { kind: "placeLots", building: "house_lot", x0: 4, y0: 6, x1: 9, y1: 6 });
    day(sim, 20);
    const before = sim.hash();
    moodFacts(sim.view, content, rule);
    expect(sim.hash()).toBe(before);
  });
});
