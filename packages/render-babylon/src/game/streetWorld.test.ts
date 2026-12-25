// The honesty of the townspeople against the real simulation: what a figure carries and what
// its hover text says must agree with what the panel of its house says about water.
import { loadBaseContent, loadStreetLife, type MapDoc } from "@rc/content";
import { createSim, type Command } from "@rc/sim-core";
import { describe, expect, it } from "vitest";

import { WATER_SURFACE_LIFT_STEPS } from "./groundMath.js";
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
      ticksPerDay: calendar.ticksPerDay, ticksPerMonth: calendar.ticksPerDay * calendar.daysPerMonth, monthsPerYear: calendar.months.length, sowMonths: [], cutMonths: [],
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

  it("keep out of the water through floods of every strength, and never jump or vanish because of one", () => {
    // Dry land in the west, a plain that falls step by step, and the river within a walk.
    const terrain = new Uint8Array(WIDTH * HEIGHT);
    const height = new Uint8Array(WIDTH * HEIGHT);
    const of = (id: string): number => content.terrain.findIndex((kind) => kind.id === id);
    for (let i = 0; i < terrain.length; i++) {
      const x = i % WIDTH;
      const band = Math.max(0, 6 - Math.floor((x - 14) / 2));
      terrain[i] = of(x < 14 ? "land" : x < 28 ? "floodplain" : "river");
      height[i] = x < 14 ? 7 : x < 28 ? band : 0;
    }
    const sim = createSim(content, { id: "flood-valley", width: WIDTH, height: HEIGHT, terrainIds: content.terrain.map((kind) => kind.id), layers: { terrain, height } }, { id: "flood" }, 5);
    const { view } = sim;
    const street = new StreetLife(streetWorldOf(view, content), streetPlaces(content), loadStreetLife(), {
      ticksPerDay: content.calendar.ticksPerDay, ticksPerMonth: content.calendar.ticksPerDay * content.calendar.daysPerMonth, monthsPerYear: content.calendar.months.length, sowMonths: [3], cutMonths: [7],
    });
    const run: number[] = [];
    for (let x = 2; x <= 24; x++) run.push(x, 8);
    for (const command of [
      { kind: "placeRoad", road: "road_dirt", path: run }, lot(8, 6), lot(10, 6), lot(12, 6), lot(8, 9), lot(10, 9), lot(12, 9),
      { kind: "placeBuilding", building: "flood_plot", x: 14, y: 9 }, { kind: "placeBuilding", building: "flood_plot", x: 16, y: 6 }, { kind: "placeBuilding", building: "flood_plot", x: 18, y: 9 },
    ] as const satisfies readonly Command[]) sim.enqueue(command);
    sim.applyCommands();

    const { buildings, grid } = view;
    const seen = new Set<string>();
    const strengths = new Set<number>();
    let before = new Map<string, { x: number; y: number }>();
    let crowd = "";
    let wet = 0;
    let popped = "";
    const years = 8 * content.calendar.ticksPerDay * content.calendar.daysPerMonth * content.calendar.months.length;
    for (let i = 0; i < years; i++) {
      if (sim.step().events.length > 0) street.markDirty();
      strengths.add(view.flood.strength);
      const surface = Math.max(view.flood.levelFp, view.flood.levelFpAt(view.tick + 1)) / 1024 + WATER_SURFACE_LIFT_STEPS;
      const now = new Map<string, { x: number; y: number }>();
      street.each(view.tick, emptyPerson(), (person) => {
        const tile = Math.floor(person.y) * grid.width + Math.floor(person.x);
        if (content.terrain[grid.layers.terrain[tile] ?? -1]?.id !== "land" && (grid.layers.height[tile] ?? 0) <= surface) wet++;
        seen.add(STREET_DOINGS[person.doing] ?? "");
        now.set(`${String(person.house)}:${String(person.index)}`, { x: person.x, y: person.y });
        return true;
      });
      // Who moves in or out, or a fire, changes errands too; the drawing fades those. A flood changes none.
      const homes = Array.from({ length: buildings.slots }, (_, slot) => `${String(buildings.residents[slot])}/${String(buildings.burnDays[slot])}/${String(buildings.ruin[slot])}/${String(buildings.alive[slot])}`).join();
      if (homes === crowd) {
        for (const [who, at] of before) {
          const next = now.get(who);
          const slot = buildings.slotOf(Number(who.split(":")[0]));
          const atHome = Math.hypot(at.x - (buildings.x[slot] ?? 0) - 1, at.y - (buildings.y[slot] ?? 0) - 1) < 1.6;
          if (next === undefined ? !atHome : Math.hypot(next.x - at.x, next.y - at.y) > 0.34) popped ||= `tick ${String(view.tick)}: ${who} from ${String(at.x)}, ${String(at.y)}`;
        }
      }
      crowd = homes;
      before = now;
    }
    expect(wet).toBe(0);
    expect(popped).toBe("");
    // The test means something: there were floods of more than one strength, work on the plain and ways to the river.
    expect(strengths.size).toBeGreaterThan(1);
    expect([...seen]).toEqual(expect.arrayContaining(["field", "bank"]));
  }, 60_000);
});
