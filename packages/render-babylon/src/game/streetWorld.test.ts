// The honesty of the townspeople against the real simulation: what a figure carries and what
// its hover text says must agree with what the panel of its house says about water.
import { loadBaseContent, loadStreetLife, type MapDoc } from "@rc/content";
import { createSim, type Command } from "@rc/sim-core";
import { describe, expect, it } from "vitest";

import { CARRY_JAR_FULL, emptyPerson, STREET_DOINGS, StreetLife } from "./streetLife.js";
import { streetPlaces, streetWorldOf } from "./streetWorld.js";

const content = loadBaseContent();
const WIDTH = 32;
const HEIGHT = 16;

/** Dry land, a strip of floodplain and the river in the east. */
function valley(): MapDoc {
  const terrain = new Uint8Array(WIDTH * HEIGHT);
  const height = new Uint8Array(WIDTH * HEIGHT);
  const of = (id: string): number => content.terrain.findIndex((kind) => kind.id === id);
  for (let i = 0; i < terrain.length; i++) {
    const x = i % WIDTH;
    terrain[i] = of(x < 26 ? "land" : x < 30 ? "floodplain" : "river");
    height[i] = x < 26 ? 6 : x < 30 ? 2 : 0;
  }
  return { id: "honest-valley", width: WIDTH, height: HEIGHT, terrainIds: content.terrain.map((kind) => kind.id), layers: { terrain, height } };
}

const path: number[] = [];
for (let x = 2; x <= 24; x++) path.push(x, 8);
const lot = (x: number, y: number): Command => ({ kind: "placeBuilding", building: "house_lot", x, y });

describe("townspeople of a real town", () => {
  it("carry water home, or go to a well, only from a house that has water by its panel", () => {
    const sim = createSim(content, valley(), { id: "honest" }, 7);
    const { view } = sim;
    // Three houses beside the well, three far from it: within a walk, but out of its service.
    for (const command of [
      { kind: "placeRoad", road: "road_dirt", path }, { kind: "placeBuilding", building: "well", x: 22, y: 5 },
      lot(20, 6), lot(18, 6), lot(20, 9), lot(4, 6), lot(6, 6), lot(4, 9),
    ] as const satisfies readonly Command[]) sim.enqueue(command);
    expect(sim.applyCommands().rejected).toEqual([]);

    const { calendar } = content;
    const street = new StreetLife(streetWorldOf(view, content), streetPlaces(content), loadStreetLife(), {
      ticksPerMonth: calendar.ticksPerDay * calendar.daysPerMonth, monthsPerYear: calendar.months.length, sowMonths: [], cutMonths: [],
    });
    const wet = new Set<string>();
    const dry = new Set<string>();
    for (let tick = 0; tick < 6000; tick++) {
      if (sim.step().events.length > 0) street.markDirty();
      if (tick < 2000 || tick % 11 !== 0) continue;
      street.each(view.tick, emptyPerson(), (person) => {
        const doing = STREET_DOINGS[person.doing] ?? "";
        const hasWater = (view.house(view.buildings.slotOf(person.house))?.waterLevel ?? 0) > 0;
        if (!hasWater) expect(person.carry).not.toBe(CARRY_JAR_FULL);
        (hasWater ? wet : dry).add(doing);
        return true;
      });
    }
    expect([...wet]).toContain("fromWell");
    expect([...wet]).not.toContain("waitWater");
    expect(dry.has("waitWater") || dry.has("toBank")).toBe(true);
    expect([...dry]).not.toContain("toWell");
    expect([...dry]).not.toContain("fromWell");
  });
});
