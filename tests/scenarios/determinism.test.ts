// M0-09 / TST-M1: same seed + same command log gives identical hashes at every
// checkpoint. The reference run is made twice in one process; CI runs the job once per
// Node version on top of that.
import { describe, expect, it } from "vitest";
import { runReplay } from "../../packages/sim-core/src/index";
import { FIRST_STREETS_CHECKPOINT_EVERY, FIRST_STREETS_TICKS, firstStreets } from "./first-streets";

describe("determinism", () => {
  const first = firstStreets().run(FIRST_STREETS_TICKS);
  const second = firstStreets().run(FIRST_STREETS_TICKS);

  it("the reference run is not trivial: buildings, wardens and random choices all happen", () => {
    expect(first.checkpoints.map((c) => c.tick)).toEqual(
      Array.from({ length: FIRST_STREETS_TICKS / FIRST_STREETS_CHECKPOINT_EVERY + 1 }, (_, i) => i * FIRST_STREETS_CHECKPOINT_EVERY),
    );
    expect(first.eventsOf("buildingAdded").length).toBeGreaterThanOrEqual(10);
    expect(first.eventsOf("buildingRemoved").length).toBeGreaterThanOrEqual(2);
    expect(first.eventsOf("walkerSpawned").length).toBeGreaterThanOrEqual(6);
    expect(first.eventsOf("walkerDespawned").length).toBeGreaterThanOrEqual(4);
    expect(first.rejections.map((r) => r.rejection.reason)).toEqual(["reject.building.terrain"]);
    expect(new Set(first.checkpoints.map((c) => c.hash)).size).toBe(first.checkpoints.length);
  });

  it("two runs with the same seed and commands give identical hashes at every checkpoint", () => {
    expect(second.checkpoints).toEqual(first.checkpoints);
    expect(second.finalHash).toBe(first.finalHash);
    expect(second.view.commandLog).toEqual(first.view.commandLog);
    expect(second.events).toEqual(first.events);
  });

  it("identical at every single tick, not only at checkpoints", () => {
    const a = firstStreets().runPrefix(600).sim;
    const b = firstStreets().runPrefix(600).sim;
    for (let i = 0; i < 700; i++) {
      a.step();
      b.step();
      if (a.hash() !== b.hash()) throw new Error(`diverged at tick ${String(a.view.tick)}`);
    }
    expect(a.view.tick).toBe(1300);
  });

  it("another seed gives another city, so the hashes do depend on the random streams", () => {
    const other = firstStreets({ seed: 99 }).run(FIRST_STREETS_TICKS);
    expect(other.finalHash).not.toBe(first.finalHash);
    // Same buildings and roads (commands do not draw)...
    expect(other.view.buildings.count).toBe(first.view.buildings.count);
    expect(other.view.commandLog).toEqual(first.view.commandLog);
    // ...but the wardens choose other ways at the junctions.
    const route = (seed: number): string => {
      const sim = firstStreets({ seed }).runPrefix(1).sim;
      const tiles: number[] = [];
      for (let i = 0; i < 300; i++) {
        sim.step();
        tiles.push(sim.view.walkers.toTile[0] ?? -1);
      }
      return tiles.join(",");
    };
    expect(route(99)).not.toBe(route(20261223));
    expect(route(99)).toBe(route(99));
  });

  it("the recorded log replays to the same hashes", () => {
    const replay = first.toReplay();
    const result = runReplay(first.content, first.map, first.mission, replay);
    expect(result.problem).toBeNull();
    expect(result.checkpoints.map((c) => ({ tick: c.tick, hash: c.actual }))).toEqual(first.checkpoints);
    expect(result.finalHash).toBe(first.finalHash);
  });
});
