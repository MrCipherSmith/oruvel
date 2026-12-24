// M1-12: stored and derived grid layers, the rebuild-from-scratch functions and the debug
// check that compares each derived layer with its rebuild (SIM-M14, MAP-M2).
import { loadBaseContent } from "@rc/content";
import type { ContentDb, MapDoc } from "@rc/content";
import { describe, expect, it } from "vitest";
import { createSim, loadSim } from "../api/sim";
import type { Sim } from "../api/sim";
import { DERIVED_LAYER_NAMES, GRID_LAYER_NAMES, SCRATCH_LAYER_NAMES } from "../grid/grid";
import { currentRoadGraph } from "../routing/roadroute";
import type { DesirabilityStamp } from "../systems/desirability/desirability";
import { newCity } from "./context";
import { checkDerived } from "./derived";

const base = loadBaseContent();
/** The shipped content with two stamps added (no shipped kind has one yet). */
const stamps: Readonly<Record<string, DesirabilityStamp>> = { well: { amount: 6, reach: 2 }, granary: { amount: -4, reach: 1 } };
const content: ContentDb = {
  ...base,
  buildings: base.buildings.map((kind) => (stamps[kind.id] === undefined ? kind : { ...kind, desirability: stamps[kind.id] })),
};

/** 14 x 8: land with a two-tile river down the middle and floodplain on its west bank. */
function valley(): MapDoc {
  const rows = [
    "......ff~~....",
    "......ff~~....",
    "......ff~~....",
    "......ff~~....",
    "......ff~~....",
    "......ff~~....",
    "......ff~~....",
    "......ff~~....",
  ];
  const width = 14;
  const terrain = new Uint8Array(width * rows.length);
  const height = new Uint8Array(width * rows.length);
  rows.forEach((row, y) => [...row].forEach((letter, x) => {
    terrain[y * width + x] = letter === "." ? 0 : letter === "f" ? 1 : 2;
    height[y * width + x] = letter === "." ? 3 : letter === "f" ? (x === 7 ? 1 : 2) : 0;
  }));
  return { id: "derived-test", width, height: rows.length, terrainIds: ["land", "floodplain", "river"], layers: { terrain, height } };
}

function town(): Sim {
  const sim = createSim(content, valley(), { id: "derived-test" }, 3);
  const path: number[] = [];
  for (let x = 0; x <= 7; x++) path.push(x, 4);
  sim.enqueue({ kind: "placeRoad", road: "road_dirt", path });
  sim.enqueue({ kind: "placeBuilding", building: "well", x: 2, y: 2 });
  sim.enqueue({ kind: "placeBuilding", building: "granary", x: 4, y: 1 });
  sim.enqueue({ kind: "placeBuilding", building: "watch_post", x: 1, y: 5 });
  const applied = sim.applyCommands();
  if (applied.rejected.length > 0) throw new Error(`rejected: ${String(applied.rejected[0]?.reason)}`);
  return sim;
}

const layer = (sim: Sim, name: (typeof DERIVED_LAYER_NAMES)[number]): Uint8Array =>
  sim.view.grid.layers[name] as unknown as Uint8Array;

describe("grid layers", () => {
  it("every layer is stored, derived or scratch, and only stored layers are saved", () => {
    expect([...GRID_LAYER_NAMES]).toEqual(["terrain", "height", "road", "occupant", "resource", "fertility"]);
    expect([...DERIVED_LAYER_NAMES]).toEqual(["flood", "desirability", "region"]);
    expect([...SCRATCH_LAYER_NAMES]).toEqual(["overlayScratch"]);
    expect(Object.keys(town().serialize().grid.layers)).toEqual([...GRID_LAYER_NAMES]);
  });

  it("regions: the river parts the banks, roads and buildings do not", () => {
    const sim = town();
    const region = sim.view.grid.layers.region;
    expect(region[0]).toBe(1);
    expect(region[4 * 14 + 3]).toBe(1); // a road tile
    expect(region[2 * 14 + 2]).toBe(1); // under the well
    expect(region[8]).toBe(0); // river
    expect(region[10]).toBe(2); // the east bank
    expect(sim.view.route(0, 0, 5, 7, true).reason).toBeNull();
    expect(sim.view.route(0, 0, 12, 0, true).reason).toBe("route.none");
  });

  it("desirability is the sum of the stamps and returns to zero when the buildings go", () => {
    const sim = town();
    const at = (x: number, y: number): number => sim.view.grid.layers.desirability[y * 14 + x] ?? 0;
    // The well (6, reach 2) at 2,2: 6 on its tile, 4 one tile away, 2 two tiles away, 0 beyond.
    expect([at(2, 2), at(1, 1), at(0, 0), at(2, 0), at(0, 5)]).toEqual([6, 4, 2, 2, 0]);
    // The granary (-4, reach 1) covers 4..5 x 1..3: -4 inside, -2 around it; overlaps add up.
    expect(at(5, 3)).toBe(-4);
    expect(at(6, 0)).toBe(-2);
    expect(at(3, 2)).toBe(4 - 2);
    expect(at(4, 2)).toBe(2 - 4);
    expect(sim.debugCheck()).toEqual([]);
    sim.enqueue({ kind: "demolishArea", x0: 2, y0: 1, x1: 5, y1: 3 });
    expect(sim.applyCommands().rejected).toEqual([]);
    expect(Array.from(sim.view.grid.layers.desirability as ArrayLike<number>).every((v) => v === 0)).toBe(true);
    expect(sim.debugCheck()).toEqual([]);
  });
});

describe("debug check of derived data (SIM-M14)", () => {
  it("passes on a new city, after commands, through a flood and after a load", () => {
    const sim = town();
    expect(sim.debugCheck()).toEqual([]);
    let wet = 0;
    for (let i = 0; i < 2000; i++) {
      sim.step();
      const problems = sim.debugCheck();
      if (problems.length > 0) throw new Error(`tick ${String(sim.view.tick)}: ${problems.join("; ")}`);
      if (layer(sim, "flood").some((v) => v !== 0)) wet++;
    }
    expect(wet).toBeGreaterThan(500); // the river did rise over the floodplain in these 50 days
    const loaded = loadSim(content, sim.serialize());
    expect(loaded.debugCheck()).toEqual([]);
    for (const name of DERIVED_LAYER_NAMES) {
      expect(Array.from(layer(loaded, name)), name).toEqual(Array.from(layer(sim, name)));
    }
    expect(loaded.hash()).toBe(sim.hash());
  });

  it("names a derived layer that no longer equals its rebuild, and such a layer never touches the hash", () => {
    for (const name of DERIVED_LAYER_NAMES) {
      const sim = town();
      const before = sim.hash();
      const live = layer(sim, name);
      live[5] = (live[5] ?? 0) + 1;
      const problems = sim.debugCheck();
      expect(problems.length, name).toBeGreaterThan(0);
      expect(problems.join(" "), name).toContain(`${name}: tile 5 `);
      expect(sim.hash(), name).toBe(before);
    }
  });

  it("notices a road change that did not raise the road version", () => {
    const ctx = newCity(content, valley(), { id: "derived-test" }, 3);
    const road = ctx.state.grid.layers.road;
    for (let x = 0; x < 5; x++) road[14 + x] = 1;
    ctx.derived.roads.roadVersion += 1;
    currentRoadGraph(ctx.derived.roads, ctx.state.grid);
    expect(checkDerived(ctx.state, ctx.derived, content)).toEqual([]);
    road[14 + 5] = 1; // a change of state that forgets its derived data
    expect(checkDerived(ctx.state, ctx.derived, content).join(" ")).toContain("roadGraph");
  });

  it("notices a store counter that disagrees with the columns", () => {
    const ctx = newCity(content, valley(), { id: "derived-test" }, 3);
    ctx.state.walkers.count = 3;
    expect(checkDerived(ctx.state, ctx.derived, content).join(" ")).toContain("walkers: count");
  });
});
