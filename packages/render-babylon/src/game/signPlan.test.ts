import { loadBaseContent, loadSignPictures, loadViewSigns, SIGN_FORMS, SIGN_PICTURES, type MapDoc, type MissionDef } from "@rc/content";
import { slotIndex, type SlotName } from "@rc/asset-kit";
import { createSim, type Command, type SimView } from "@rc/sim-core";
import { describe, expect, it } from "vitest";

import { meetsBox, signPixels } from "./buildingSigns.js";
import { ZOOM_STEPS_PIXELS_PER_UNIT } from "./camera.js";
import { idleSign, planSigns, roofPoint } from "./signPlan.js";

const content = loadBaseContent();
const tuning = loadViewSigns();
const WIDTH = 48;
const HEIGHT = 16;

function plain(): MapDoc {
  const land = content.terrain.findIndex((kind) => kind.id === "land");
  return {
    id: "sign-plain", width: WIDTH, height: HEIGHT, terrainIds: content.terrain.map((kind) => kind.id),
    layers: { terrain: new Uint8Array(WIDTH * HEIGHT).fill(land), height: new Uint8Array(WIDTH * HEIGHT).fill(6) },
  };
}

/** A town without people, whose hands are counted: posts along a road, a few granaries among them and one far from it. */
function idleTown(): ReturnType<typeof createSim> {
  const sim = createSim(content, plain(), { id: "signs", startFunds: 5000 } as MissionDef, 3);
  const path: number[] = [];
  for (let x = 1; x < 46; x++) path.push(x, 8);
  const place = (building: string, x: number, y: number): Command => ({ kind: "placeBuilding", building, x, y });
  sim.enqueue({ kind: "placeRoad", road: "road_dirt", path });
  for (let i = 0; i < 6; i++) sim.enqueue(place("watch_post", 2 + i * 4, 9));
  sim.enqueue(place("granary", 30, 9));
  sim.enqueue(place("well", 3, 2));
  sim.step();
  return sim;
}

describe("signs over buildings: which and how", () => {
  it("say why a building stands idle, by the simulation's own words", () => {
    expect(idleSign("report.noRoad")).toBe("noRoad");
    expect(idleSign("report.noWorkers")).toBe("noHands");
    expect(idleSign("report.idle")).toBe("noHands");
    expect(idleSign(null)).toBeNull();
    expect(idleSign("report.store.nothing")).toBeNull();
  });

  it("stand over a stall that has nothing to sell and got nothing from the stores, and go when it has goods", () => {
    const sim = createSim(content, plain(), { id: "signs" } as MissionDef, 3);
    const path: number[] = [];
    for (let x = 1; x < 30; x++) path.push(x, 8);
    sim.enqueue({ kind: "placeRoad", road: "road_dirt", path });
    sim.enqueue({ kind: "placeBuilding", building: "food_stall", x: 20, y: 9 });
    sim.enqueue({ kind: "placeBuilding", building: "granary", x: 2, y: 9 });
    const noGoods = (): number[] => planSigns(sim.view, content, tuning).filter((sign) => sign.kind === "noGoods").map((sign) => sign.slot);
    const run = (days: number): void => {
      for (let i = 0; i < content.calendar.ticksPerDay * days; i++) sim.step();
    };
    run(3);
    const stall = sim.view.buildings.slotOf(sim.view.grid.layers.occupant[9 * WIDTH + 20] ?? -1);
    expect(sim.view.buildings.report(stall)).toBe("report.store.nothing");
    expect(noGoods()).toEqual([stall]);
    sim.enqueue({ kind: "devFillStorage", x: 2, y: 9, good: "barley" });
    run(20);
    expect(sim.view.buildings.stockTotal(stall)).toBeGreaterThan(0);
    expect(noGoods()).toEqual([]);
  });

  it("wait until the hands have been shared out once, then show the first few in full and the others small", () => {
    const sim = idleTown();
    const day = content.calendar.ticksPerDay;
    expect(planSigns(sim.view, content, tuning).filter((sign) => sign.kind === "noHands")).toHaveLength(0);
    for (let i = 0; i < day * (tuning.handsGraceDays + 1); i++) sim.step();
    const plan = planSigns(sim.view, content, tuning).filter((sign) => sign.kind === "noHands");
    expect(plan.length).toBeGreaterThan(tuning.fullSigns.noHands);
    expect(plan.filter((sign) => sign.full)).toHaveLength(tuning.fullSigns.noHands);
    // The full ones are those which are served first.
    const sectorOf = (slot: number): number => content.buildings[sim.view.buildings.kind[slot] ?? -1]?.sector ?? -1;
    const sectors = plan.map((sign) => sectorOf(sign.slot));
    expect(sectors).toEqual([...sectors].sort((a, b) => a - b));
    expect(plan.findIndex((sign) => !sign.full)).toBe(tuning.fullSigns.noHands);
  });

  it("make one message of a street in danger: a large sign, small ones about it, and the next large one farther on", () => {
    // Houses side by side, two tiles each, every one with the mark; the seventh is in the greatest danger.
    const count = 14;
    const house = content.buildings.findIndex((kind) => kind.role === "house");
    const all = (value: number): number[] => Array.from({ length: count }, () => value);
    const buildings = {
      slots: count, alive: all(1), kind: all(house), burnDays: all(0), builtDay: all(0), y: all(4), w: all(2), h: all(2),
      x: all(0).map((_, i) => i * 2), fireRisk: all(70).map((risk, i) => (i === 7 ? 90 : risk)),
      idAt: (slot: number) => slot, report: () => null, fireMarked: () => true, wearMarked: () => false, sickDays: all(0),
    };
    const plan = planSigns({ tick: 0, buildings } as unknown as SimView, content, { ...tuning, fullSigns: { ...tuning.fullSigns, fireRisk: 3 }, fullSignSpacing: { ...tuning.fullSignSpacing, fireRisk: 10 } });
    expect(plan).toHaveLength(count);
    expect(plan.filter((sign) => sign.full).map((sign) => sign.slot)).toEqual([7, 0, 13]);
    // A house that burns has no sign: its fire is seen.
    const burning = planSigns({ tick: 0, buildings: { ...buildings, burnDays: all(1) } } as unknown as SimView, content, tuning);
    expect(burning).toEqual([]);
  });

  it("say that walls are worn and that people are ill, the worst first, and nothing of it while the house burns", () => {
    const count = 8;
    const house = content.buildings.findIndex((kind) => kind.role === "house");
    const all = (value: number): number[] => Array.from({ length: count }, () => value);
    const buildings = {
      slots: count, alive: all(1), kind: all(house), burnDays: all(0), builtDay: all(0), y: all(4), w: all(2), h: all(2), x: all(0).map((_, i) => i * 12),
      fireRisk: all(0), idAt: (slot: number) => slot, report: () => null, fireMarked: () => false,
      wear: [70, 95, 60, 0, 0, 0, 0, 0], wearMarked: (slot: number) => slot < 3, sickDays: [0, 0, 0, 5, 12, 0, 0, 0],
    };
    const plan = planSigns({ tick: 0, buildings } as unknown as SimView, content, tuning);
    expect(plan.filter((sign) => sign.kind === "worn").map((sign) => sign.slot)).toEqual([1, 0, 2]);
    expect(plan.filter((sign) => sign.kind === "sick").map((sign) => sign.slot)).toEqual([4, 3]);
    expect(planSigns({ tick: 0, buildings: { ...buildings, burnDays: all(1) } } as unknown as SimView, content, tuning)).toEqual([]);
  });

  it("have a size of their own at every zoom step, in between and beyond", () => {
    ZOOM_STEPS_PIXELS_PER_UNIT.forEach((scale, i) => expect(signPixels(tuning.signPixels, scale)).toBeCloseTo(tuning.signPixels[i] ?? 0));
    expect(signPixels([10, 20], 20)).toBeCloseTo(15);
    expect(signPixels(tuning.signPixels, 1000)).toBe(tuning.signPixels.at(-1));
  });

  it("are drawn in colours of the palette", () => {
    const { pictures } = loadSignPictures();
    for (const kind of SIGN_PICTURES) for (const form of SIGN_FORMS) for (const shape of pictures[kind][form].shapes) expect(slotIndex(shape.slot as SlotName)).toBeGreaterThanOrEqual(0);
  });
});

/** A flat square of a height, as two triangles. */
const slab = (x0: number, z0: number, x1: number, z1: number, y: number): number[] => [x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z0, x1, y, z1, x0, y, z1];
const everyCorner = (positions: readonly number[]): number[] => positions.map((_, i) => i).slice(0, positions.length / 3);

describe("where a sign stands on a roof", () => {
  it("is the middle of the highest part, and not of the plot", () => {
    const positions = [...slab(-1, -1, 1, 1, 0), ...slab(0, 0, 1, 1, 2)];
    const point = roofPoint(positions, everyCorner(positions));
    expect(point.y).toBeCloseTo(2);
    expect(point.x).toBeGreaterThan(0.3);
    expect(point.z).toBeGreaterThan(0.3);
  });

  it("is a roof, and not the yard between two", () => {
    const positions = [...slab(-1, -1, 1, 1, 0), ...slab(-1, -1, -0.6, 1, 2), ...slab(0.6, -1, 1, 1, 2)];
    const point = roofPoint(positions, everyCorner(positions));
    expect(point.y).toBeCloseTo(2);
    expect(Math.abs(point.x)).toBeGreaterThan(0.5);
  });
});

describe("a pointer's ray and a building's body", () => {
  const down = { ox: 0, oy: 10, oz: 0, dx: 0, dy: -1, dz: 0 };
  it("meets the box under it, and passes beside it", () => {
    expect(meetsBox(down, -1, 0, -1, 1, 3, 1)).toBeCloseTo(7);
    expect(meetsBox(down, 1, 0, 1, 2, 3, 2)).toBe(Number.POSITIVE_INFINITY);
    expect(meetsBox({ ...down, dx: 0.1 }, 0.5, 0, -1, 0.9, 5, 1)).toBeCloseTo(5);
  });
});
