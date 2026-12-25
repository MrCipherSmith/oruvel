// Guards for SIM-M13: every state field is in the hash and in the save document, and
// nothing that is not state (allocated capacity, derived counters) leaks into either.
import { loadBaseContent } from "@rc/content";
import type { MapDoc } from "@rc/content";
import { describe, expect, it } from "vitest";
import { createSim } from "../api/sim";
import { BUILDING_COLUMN_NAMES } from "../entities/buildings";
import { WALKER_COLUMN_NAMES } from "../entities/walkers";
import { DERIVED_LAYER_NAMES, GRID_LAYER_NAMES, SCRATCH_LAYER_NAMES } from "../grid/grid";
import type { IntArray } from "../kernel/hash";
import { CITY_SCALAR_NAMES } from "../kernel/state";
import type { SimState } from "../kernel/state";
import { PATH_QUEUE_COLUMN_NAMES, requestPath } from "../routing/queue";
import { MODE_LAND, MODE_ROAD } from "../routing/route";
import { hashState } from "./canonical";
import { decodeState } from "./decode";
import { encodeState } from "./encode";

const content = loadBaseContent();
const WIDTH = 12;
const HEIGHT = 6;
const map: MapDoc = {
  id: "canonical-test",
  width: WIDTH,
  height: HEIGHT,
  terrainIds: ["land"],
  layers: { terrain: new Uint8Array(WIDTH * HEIGHT), height: new Uint8Array(WIDTH * HEIGHT).fill(2) },
};

/** A small city with two buildings, a road, a warden in mid-step and a family on its way, as raw state. */
function sampleState(): SimState {
  const sim = createSim(content, map, { id: "m0_sandbox" }, 7);
  const path: number[] = [];
  for (let x = 0; x < WIDTH; x++) path.push(x, 3);
  sim.enqueue({ kind: "placeRoad", road: "road_dirt", path });
  sim.enqueue({ kind: "placeBuilding", building: "watch_post", x: 4, y: 2 });
  sim.enqueue({ kind: "placeBuilding", building: "house_lot", x: 7, y: 0 });
  for (let i = 0; i < 17; i++) sim.step();
  sim.enqueue({ kind: "demolishArea", x0: 0, y0: 0, x1: 1, y1: 1 }); // stays queued
  const state = decodeState(sim.serialize(), content);
  // Two walkers wait for a route (no system asks for one yet, so the test does).
  requestPath(state.pathQueue, state.tick, 7, 3, 40, MODE_ROAD);
  requestPath(state.pathQueue, state.tick, 9, 5, 41, MODE_LAND);
  return state;
}

describe("canonical state hash", () => {
  it("is the same for equal states and survives encode -> decode", () => {
    const state = sampleState();
    expect(state.walkers.count).toBe(2);
    expect(state.buildings.count).toBe(2);
    expect(hashState(sampleState())).toBe(hashState(state));
    expect(hashState(decodeState(encodeState(state, content), content))).toBe(hashState(state));
  });

  it("changes when any city scalar changes", () => {
    for (const name of CITY_SCALAR_NAMES) {
      const state = sampleState();
      const before = hashState(state);
      state[name] += 1;
      expect(hashState(state), name).not.toBe(before);
    }
  });

  it("changes when a ledger line, an allowed kind or a goal changes", () => {
    const base = sampleState();
    const before = hashState(base);
    const changes: ((state: SimState) => void)[] = [
      (state) => { state.ledgerThisYear[0] = (state.ledgerThisYear[0] as number) - 1; },
      (state) => { state.ledgerLastYear[state.ledgerLastYear.length - 1] = 7; },
      (state) => { state.allowedBuildings[0] = state.allowedBuildings[0] === 1 ? 0 : 1; },
      (state) => { state.allowedRoads[state.allowedRoads.length - 1] = state.allowedRoads[state.allowedRoads.length - 1] === 1 ? 0 : 1; },
      (state) => { state.goals = Int32Array.of(0, 0, 250); },
      (state) => { state.sectorOrder.reverse(); },
      (state) => { state.sectorsOff[3] = 1; },
      (state) => { state.annalNow[2] = (state.annalNow[2] as number) + 1; },
      (state) => { state.annals = new Int32Array(state.annalNow.length); },
    ];
    const seen = new Set<number>([before]);
    for (const change of changes) {
      const state = sampleState();
      change(state);
      seen.add(hashState(state));
    }
    expect(seen.size).toBe(changes.length + 1);
  });

  it("changes when any word of any random stream changes", () => {
    const base = sampleState();
    const before = hashState(base);
    for (let word = 0; word < base.rng.length; word++) {
      const state = sampleState();
      state.rng[word] = (state.rng[word] ?? 0) ^ 0x10000;
      expect(hashState(state), `rng word ${String(word)}`).not.toBe(before);
    }
  });

  it("changes when a weight of the flood draw changes", () => {
    const state = sampleState();
    const before = hashState(state);
    expect(state.floodWeights.length).toBe(5);
    for (let i = 0; i < state.floodWeights.length; i++) {
      const changed = sampleState();
      changed.floodWeights[i] = (changed.floodWeights[i] ?? 0) + 1;
      expect(hashState(changed), `floodWeights[${String(i)}]`).not.toBe(before);
    }
  });

  it("changes when the path queue changes", () => {
    const base = sampleState();
    const before = hashState(base);
    expect(base.pathQueue.count).toBe(2);
    for (const name of PATH_QUEUE_COLUMN_NAMES) {
      const state = sampleState();
      state.pathQueue[name][1] = (state.pathQueue[name][1] ?? 0) + 1;
      expect(hashState(state), `pathQueue.${name}`).not.toBe(before);
    }
    const shorter = sampleState();
    shorter.pathQueue.count = 1;
    expect(hashState(shorter)).not.toBe(before);
  });

  it("does not change with derived or scratch layers: they are not state (SIM-M14, MAP-M2)", () => {
    for (const name of [...DERIVED_LAYER_NAMES, ...SCRATCH_LAYER_NAMES]) {
      const state = sampleState();
      const before = hashState(state);
      state.grid.layers[name].fill(3);
      expect(hashState(state), name).toBe(before);
    }
  });

  it("changes when any grid layer changes", () => {
    for (const name of GRID_LAYER_NAMES) {
      const state = sampleState();
      const before = hashState(state);
      const layer = state.grid.layers[name];
      layer[layer.length - 1] = (layer[layer.length - 1] ?? 0) + 1;
      expect(hashState(state), name).not.toBe(before);
    }
  });

  it("changes when any column of either store changes", () => {
    for (const name of BUILDING_COLUMN_NAMES) {
      const state = sampleState();
      const before = hashState(state);
      state.buildings[name][1] = (state.buildings[name][1] ?? 0) + 1;
      expect(hashState(state), `buildings.${name}`).not.toBe(before);
    }
    for (const name of WALKER_COLUMN_NAMES) {
      const state = sampleState();
      const before = hashState(state);
      state.walkers[name][0] = (state.walkers[name][0] ?? 0) + 1;
      expect(hashState(state), `walkers.${name}`).not.toBe(before);
    }
  });

  it("changes when the queue changes", () => {
    const state = sampleState();
    const before = hashState(state);
    expect(state.queue).toHaveLength(1);
    const queued = state.queue.pop();
    const without = hashState(state);
    expect(without).not.toBe(before);
    state.queue.push({ ticket: 99, command: { kind: "demolishArea", x0: 0, y0: 0, x1: 1, y1: 2 } });
    expect(hashState(state)).not.toBe(before);
    state.queue.length = 0;
    if (queued !== undefined) state.queue.push({ ticket: 1234, command: queued.command });
    expect(hashState(state)).toBe(before); // the ticket is not state
  });

  it("ignores what is not state: capacity, slots past the high-water mark, the log, ids of map and mission", () => {
    const state = sampleState();
    const before = hashState(state);
    state.pathQueue.walker[state.pathQueue.count + 2] = 77; // beyond the count
    // Grow every column as an allocation would, and scribble beyond the high-water mark.
    for (const [store, names] of [[state.buildings, BUILDING_COLUMN_NAMES], [state.walkers, WALKER_COLUMN_NAMES]] as const) {
      const bag = store as unknown as Record<string, IntArray>;
      for (const name of names) {
        const old = bag[name] as IntArray;
        const grown = new (old.constructor as new (n: number) => IntArray)(old.length * 4);
        grown.set(old);
        grown[store.highWater + 3] = 1;
        bag[name] = grown;
      }
      store.capacity *= 4;
    }
    state.log.push({ tick: 0, seq: 0, command: { kind: "placeBuilding", building: "well", x: 0, y: 0 } });
    state.mapId = "another-name";
    state.missionId = "another-mission";
    expect(hashState(state)).toBe(before);
  });
});

describe("save document", () => {
  it("lists exactly the canonical fields, each trimmed to the high-water mark", () => {
    const state = sampleState();
    const doc = encodeState(state, content);
    expect(Object.keys(doc.grid.layers)).toEqual([...GRID_LAYER_NAMES]);
    expect(Object.keys(doc.buildings.columns)).toEqual([...BUILDING_COLUMN_NAMES]);
    expect(Object.keys(doc.walkers.columns)).toEqual([...WALKER_COLUMN_NAMES]);
    expect(Object.keys(doc.city).sort()).toEqual([
      ...CITY_SCALAR_NAMES, "allowedBuildings", "allowedRoads", "annalNow", "annals", "bookLast", "bookNow", "councilQuestions", "councilSteps", "debtKinds", "floodWeights", "freshRoads", "goals", "knotMonths", "knotsOn", "knotsTied", "ledgerLastYear", "ledgerThisYear", "orderGoods", "orderTerms", "questionsAsked", "rng", "sectorOrder", "sectorsOff", "undoPieces",
    ].sort());
    expect(Object.keys(doc.pathQueue.columns)).toEqual([...PATH_QUEUE_COLUMN_NAMES]);
    expect(doc.pathQueue.count).toBe(2);
    for (const name of PATH_QUEUE_COLUMN_NAMES) expect(doc.pathQueue.columns[name]?.length).toBe(2);
    for (const name of [...DERIVED_LAYER_NAMES, ...SCRATCH_LAYER_NAMES]) expect(doc.grid.layers[name]).toBeUndefined();
    expect(doc.buildings.slots).toBe(state.buildings.highWater);
    for (const name of BUILDING_COLUMN_NAMES) expect(doc.buildings.columns[name]?.length).toBe(state.buildings.highWater);
    for (const name of WALKER_COLUMN_NAMES) expect(doc.walkers.columns[name]?.length).toBe(state.walkers.highWater);
    expect(doc.walkers.columns["fromTile"]).toBeInstanceOf(Int32Array);
    expect(doc.walkers.columns["progress"]).toBeInstanceOf(Uint16Array);
  });

  it("shares no memory with the live state", () => {
    const state = sampleState();
    const doc = encodeState(state, content);
    state.grid.layers.road.fill(9);
    state.rng.fill(0);
    state.buildings.x.fill(77);
    expect(hashState(decodeState(doc, content))).toBe(hashState(sampleState()));
  });
});
