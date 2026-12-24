// `Sim.restore`: the city goes back to a document it gave earlier, in place. The shell uses it
// to take a clearing back (it then steps to where it was): what counts is that the object
// and its view stay the same, that the state is exactly the document's, and that the town
// goes on from there as a town loaded from that document would.
import { describe, expect, it } from "vitest";
import { loadBaseContent } from "../../packages/content/src/index";
import { SimLoadError, createSim, loadSim } from "../../packages/sim-core/src/index";
import type { Sim } from "../../packages/sim-core/src/index";
import { SANDBOX_MISSION, demolishArea, openLand, placeBuilding, placeRoad } from "./dsl";
import { firstStreets } from "./first-streets";

const content = loadBaseContent();

/** The reference city, stopped at a tick where wardens are out and mid-step. */
function cityAt(tick: number): Sim {
  return firstStreets().runPrefix(tick).sim;
}

function stepMany(sim: Sim, ticks: number): number[] {
  const hashes: number[] = [];
  for (let i = 0; i < ticks; i++) {
    sim.step();
    hashes.push(sim.hash());
  }
  return hashes;
}

describe("restore in place", () => {
  it("puts the state back exactly, with the same object, view and grid arrays", () => {
    const sim = cityAt(733);
    const view = sim.view;
    const roadLayer = view.grid.layers.road;
    const before = sim.hash();
    const doc = sim.serialize();
    // The town moves on: roads, a building, a clearing, three hundred ticks.
    sim.enqueue(placeRoad("road_dirt", [2, 13], [12, 13]));
    sim.enqueue(placeBuilding("watch_post", 3, 12));
    stepMany(sim, 150);
    sim.enqueue(demolishArea(0, 0, 40, 40));
    stepMany(sim, 150);
    expect(sim.hash()).not.toBe(before);
    expect(view.buildings.count).toBe(0);

    sim.restore(doc);
    expect(sim.hash()).toBe(before);
    expect(sim.view).toBe(view);
    expect(view.tick).toBe(733);
    expect(view.grid.layers.road).toBe(roadLayer);
    expect(view.buildings.count).toBeGreaterThan(0);
    expect(view.walkers.count).toBeGreaterThan(0);
    expect(sim.debugCheck()).toEqual([]);
  });

  it("goes on from there as a town loaded from the document does", () => {
    const sim = cityAt(733);
    const doc = sim.serialize();
    const twin = loadSim(content, doc);
    sim.enqueue(demolishArea(0, 0, 40, 40));
    stepMany(sim, 220);
    sim.restore(doc);
    for (const town of [sim, twin]) town.enqueue(placeRoad("road_dirt", [2, 13], [12, 13]));
    expect(stepMany(sim, 900)).toEqual(stepMany(twin, 900));
    expect(sim.debugCheck()).toEqual([]);
  });

  it("keeps the log of what was accepted before the document's moment, and its own queue", () => {
    const sim = createSim(content, openLand(24, 16), SANDBOX_MISSION, 5);
    sim.enqueue(placeRoad("road_dirt", [1, 1], [8, 1]));
    sim.step();
    sim.enqueue(placeBuilding("well", 2, 2));
    sim.applyCommands();
    const doc = sim.serialize();
    const logged = sim.view.commandLog.length;
    sim.enqueue(placeBuilding("well", 4, 2));
    sim.applyCommands();
    sim.enqueue(demolishArea(0, 0, 20, 10));
    sim.step();
    expect(sim.view.commandLog.length).toBe(logged + 2);
    sim.enqueue(placeBuilding("well", 6, 2)); // waiting when the town goes back
    sim.restore(doc);
    expect(sim.view.commandLog.length).toBe(logged);
    expect(sim.view.pendingCommands).toBe(1);
    sim.applyCommands();
    expect(sim.view.buildings.count).toBe(2);
    // The next command is logged where the document stood.
    const last = sim.view.commandLog[sim.view.commandLog.length - 1];
    expect(last?.tick).toBe(doc.city.tick);
    expect(last?.seq).toBe(doc.city.seqInTick);
  });

  it("refuses the document of another map and changes nothing", () => {
    const sim = createSim(content, openLand(24, 16), SANDBOX_MISSION, 5);
    const other = createSim(content, openLand(20, 16), SANDBOX_MISSION, 5).serialize();
    sim.enqueue(placeRoad("road_dirt", [1, 1], [8, 1]));
    sim.step();
    const before = sim.hash();
    expect(() => sim.restore(other)).toThrow(SimLoadError);
    expect(sim.hash()).toBe(before);
    expect(sim.debugCheck()).toEqual([]);
  });
});
