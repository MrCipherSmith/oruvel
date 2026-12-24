// M0-07: one apply routine serves step() (start of the tick) and applyCommands() (paused:
// no tick advance, no system runs). The command log carries tick and sequence, and a
// replay of either way of playing reproduces the same hashes.
import { describe, expect, it } from "vitest";
import { loadBaseContent } from "../../packages/content/src/index";
import { REJECT_REASONS, createSim, recordReplay, runReplay } from "../../packages/sim-core/src/index";
import type { Command, ReplayCheckpoint, Sim } from "../../packages/sim-core/src/index";
import { SANDBOX_MISSION, demolishArea, openLand, placeBuilding, placeRoad } from "./dsl";

const content = loadBaseContent();
const map = openLand(24, 16);
const SEED = 4711;
const END = 900;
const CHECK_EVERY = 100;

/** Orders by tick. Some are mistakes on purpose; they must be refused the same way in both runs. */
const SCRIPT: ReadonlyMap<number, readonly Command[]> = new Map([
  [0, [
    placeRoad("road_dirt", [1, 8], [22, 8]),
    placeRoad("road_dirt", [6, 2], [6, 14]),
    placeRoad("road_dirt", [14, 2], [14, 14]),
    placeBuilding("watch_post", 7, 7),
    placeBuilding("house_lot", 6, 8), // on the road: refused
    placeBuilding("house_lot", 8, 9),
  ]],
  [5, [placeBuilding("watch_post", 15, 9), placeRoad("road_dirt", [6, 12], [14, 12])]],
  [50, [placeBuilding("granary", 10, 3), demolishArea(0, 0, 3, 3), placeBuilding("well", 20, 2)]], // nothing to clear: refused
  [300, [demolishArea(7, 7, 7, 7), placeRoad("road_paved", [6, 8], [14, 8])]],
  [301, [placeBuilding("watch_post", 7, 7)]],
  [640, [placeRoad("road_dirt", [14, 14], [20, 14], [20, 9])]],
]);

interface Played {
  sim: Sim;
  hashes: number[]; // hash after each step: hashes[t] is the state when the counter reads t + 1
  checkpoints: ReplayCheckpoint[];
  rejectedReasons: string[];
}

/** Plays the script. `paused`: orders go through applyCommands(); otherwise step() applies them. */
function play(paused: boolean): Played {
  const sim = createSim(content, map, SANDBOX_MISSION, SEED);
  const hashes: number[] = [];
  const checkpoints: ReplayCheckpoint[] = [];
  const rejectedReasons: string[] = [];
  for (let tick = 0; tick < END; tick++) {
    if (tick % CHECK_EVERY === 0) checkpoints.push({ tick, hash: sim.hash() });
    const orders = SCRIPT.get(tick) ?? [];
    if (paused) {
      // As a shell does while paused: each order is queued and applied at once.
      for (const order of orders) {
        sim.enqueue(order);
        const applied = sim.applyCommands();
        expect(applied.tick).toBe(tick);
        for (const r of applied.rejected) rejectedReasons.push(r.reason);
      }
      expect(sim.step().rejected).toEqual([]);
    } else {
      for (const order of orders) sim.enqueue(order);
      for (const r of sim.step().rejected) rejectedReasons.push(r.reason);
    }
    hashes.push(sim.hash());
  }
  checkpoints.push({ tick: END, hash: sim.hash() });
  return { sim, hashes, checkpoints, rejectedReasons };
}

describe("applyCommands() and step() share one apply routine", () => {
  const running = play(false);
  const paused = play(true);

  it("the script exercises walkers and rejections", () => {
    expect(running.sim.view.walkers.count + running.sim.view.buildings.count).toBeGreaterThan(4);
    expect(running.rejectedReasons).toEqual(["reject.building.road", "reject.demolish.nothingThere"]);
  });

  it("orders applied while paused and orders applied at tick start give identical hashes at every tick", () => {
    expect(paused.hashes).toHaveLength(END);
    expect(paused.hashes).toEqual(running.hashes);
    expect(paused.sim.hash()).toBe(running.sim.hash());
    expect(paused.rejectedReasons).toEqual(running.rejectedReasons);
  });

  it("both ways write the same command log: tick and sequence number within the tick", () => {
    const log = running.sim.view.commandLog;
    expect(paused.sim.view.commandLog).toEqual(log);
    expect(log.map((entry) => [entry.tick, entry.seq])).toEqual([
      [0, 0], [0, 1], [0, 2], [0, 3], [0, 4], // the refused house lot takes no sequence number
      [5, 0], [5, 1],
      [50, 0], [50, 1],
      [300, 0], [300, 1],
      [301, 0],
      [640, 0],
    ]);
    expect(log[4]?.command).toEqual(placeBuilding("house_lot", 8, 9));
  });

  it("a replay of either log reproduces the live hashes", () => {
    const fromRunning = recordReplay(running.sim, running.checkpoints);
    const fromPaused = recordReplay(paused.sim, paused.checkpoints);
    expect(fromPaused.commands).toEqual(fromRunning.commands);
    expect(fromRunning.endTick).toBe(END);
    expect(fromPaused).toEqual(fromRunning);
    expect(fromPaused.checkpoints.map((c) => c.tick)).toEqual([0, 100, 200, 300, 400, 500, 600, 700, 800, 900]);

    for (const replay of [fromRunning, fromPaused]) {
      const result = runReplay(content, map, SANDBOX_MISSION, replay);
      expect(result.problem).toBeNull();
      expect(result.ok).toBe(true);
      expect(result.rejected).toEqual([]);
      expect(result.checkpoints.map((c) => c.actual)).toEqual(replay.checkpoints.map((c) => c.hash));
      expect(result.finalHash).toBe(running.sim.hash());
      expect(result.finalHash).toBe(paused.sim.hash());
    }
    // The replay document is plain JSON.
    const copy = JSON.parse(JSON.stringify(fromPaused)) as typeof fromPaused;
    expect(runReplay(content, map, SANDBOX_MISSION, copy).ok).toBe(true);
  });

  it("mixing both within one tick keeps one sequence", () => {
    const sim = createSim(content, map, SANDBOX_MISSION, SEED);
    sim.step();
    sim.enqueue(placeBuilding("well", 1, 1));
    sim.applyCommands();
    sim.enqueue(placeBuilding("well", 1, 1)); // refused: occupied
    sim.enqueue(placeBuilding("well", 3, 1));
    expect(sim.applyCommands().rejected.map((r) => r.reason)).toEqual(["reject.building.occupied"]);
    sim.enqueue(placeBuilding("well", 5, 1)); // applied by the step, still tick 1
    sim.step();
    sim.enqueue(placeBuilding("well", 7, 1));
    sim.step();
    expect(sim.view.commandLog.map((e) => [e.tick, e.seq])).toEqual([[1, 0], [1, 1], [1, 2], [2, 0]]);
  });
});

describe("applyCommands() while paused", () => {
  function cityWithWalker(): Sim {
    const sim = createSim(content, map, SANDBOX_MISSION, SEED);
    sim.enqueue(placeRoad("road_dirt", [1, 8], [22, 8]));
    sim.enqueue(placeBuilding("watch_post", 7, 7));
    for (let i = 0; i < 13; i++) sim.step();
    expect(sim.view.walkers.count).toBe(1);
    return sim;
  }

  it("leaves the tick and the date unchanged and runs no system", () => {
    const sim = cityWithWalker();
    const tick = sim.view.tick;
    const date = sim.view.date();
    const progress = sim.view.walkers.progress[0];
    const walkerTo = sim.view.walkers.toTile[0];
    sim.enqueue(placeBuilding("granary", 2, 2));
    sim.enqueue(placeRoad("road_dirt", [3, 9], [3, 14]));
    for (let i = 0; i < 5; i++) {
      const result = sim.applyCommands();
      expect(result.tick).toBe(tick);
      expect(result.events.filter((e) => e.kind === "walkerSpawned" || e.kind === "walkerDespawned")).toEqual([]);
    }
    expect(sim.view.tick).toBe(tick);
    expect(sim.view.date()).toEqual(date);
    expect(sim.view.walkers.progress[0]).toBe(progress); // nobody walked
    expect(sim.view.walkers.toTile[0]).toBe(walkerTo);
    expect(sim.view.buildings.count).toBe(2); // but the granary stands
  });

  it("does nothing at all when the queue is empty", () => {
    const sim = cityWithWalker();
    const before = sim.hash();
    expect(sim.applyCommands()).toEqual({ tick: sim.view.tick, events: [], rejected: [] });
    expect(sim.hash()).toBe(before);
  });

  it("takes effect at once, so the next preview is correct", () => {
    const sim = createSim(content, map, SANDBOX_MISSION, SEED);
    expect(sim.view.canPlaceBuilding("granary", 4, 4)).toBeNull();
    sim.enqueue(placeRoad("road_dirt", [4, 4], [9, 4]));
    expect(sim.view.canPlaceBuilding("granary", 4, 4)).toBeNull(); // queued, not yet applied
    expect(sim.view.pendingCommands).toBe(1);
    const result = sim.applyCommands();
    expect(result.events).toEqual([{ kind: "roadsChanged", x0: 4, y0: 4, x1: 9, y1: 4 }]);
    expect(sim.view.pendingCommands).toBe(0);
    expect(sim.view.canPlaceBuilding("granary", 4, 4)).toBe("reject.building.road");
    expect(sim.view.canPlaceBuilding("granary", 4, 5)).toBeNull();
    expect(sim.view.tick).toBe(0);
  });

  it("a rejected command returns a text-key code, does not throw, and changes nothing", () => {
    const sim = cityWithWalker();
    const before = sim.hash();
    const logLength = sim.view.commandLog.length;
    const receipt = sim.enqueue(placeBuilding("granary", 7, 6)); // overlaps the watch post and the road
    expect(receipt).toMatchObject({ queued: true, reason: null });
    let result = sim.applyCommands();
    expect(() => { result = sim.applyCommands(); }).not.toThrow(); // and an empty second call is harmless
    expect(result.rejected).toEqual([]);
    const second = sim.enqueue(placeBuilding("granary", 7, 6));
    result = sim.applyCommands();
    expect(result.events).toEqual([]);
    expect(result.rejected).toHaveLength(1);
    const rejection = result.rejected[0];
    expect(rejection?.ticket).toBe(second.ticket);
    expect(second.ticket).toBe(receipt.ticket + 1);
    expect(rejection?.commandKind).toBe("placeBuilding");
    expect(REJECT_REASONS).toContain(rejection?.reason);
    expect(rejection?.reason).toBe("reject.building.occupied");
    expect([rejection?.x, rejection?.y]).toEqual([7, 7]);
    expect(sim.hash()).toBe(before);
    expect(sim.view.commandLog).toHaveLength(logLength);
    // The same mistake through step() is reported the same way.
    sim.enqueue(placeBuilding("granary", 7, 6));
    expect(sim.step().rejected.map((r) => r.reason)).toEqual(["reject.building.occupied"]);
  });

  it("the caller's command object is copied when queued", () => {
    const sim = createSim(content, map, SANDBOX_MISSION, SEED);
    const path = [2, 2, 3, 2];
    sim.enqueue({ kind: "placeRoad", road: "road_dirt", path });
    path[0] = 15; // a later change by the caller must not reach the queue or the log
    sim.applyCommands();
    expect(sim.view.grid.layers.road[2 * 24 + 2]).toBe(1);
    expect(sim.view.commandLog[0]?.command).toEqual({ kind: "placeRoad", road: "road_dirt", path: [2, 2, 3, 2] });
  });
});

describe("replay runner", () => {
  it("reports a diverging or damaged replay instead of throwing", () => {
    const sim = createSim(content, map, SANDBOX_MISSION, SEED);
    sim.enqueue(placeBuilding("well", 1, 1));
    for (let i = 0; i < 10; i++) sim.step();
    const good = recordReplay(sim, [{ tick: 10, hash: sim.hash() }]);
    expect(runReplay(content, map, SANDBOX_MISSION, good).ok).toBe(true);

    const wrongHash = { ...good, checkpoints: [{ tick: 10, hash: (sim.hash() ^ 1) >>> 0 }] };
    expect(runReplay(content, map, SANDBOX_MISSION, wrongHash)).toMatchObject({ ok: false, problem: "replay.hashMismatch", firstMismatchTick: 10 });
    const wrongFinal = { ...good, checkpoints: [], finalHash: (sim.hash() ^ 1) >>> 0 };
    expect(runReplay(content, map, SANDBOX_MISSION, wrongFinal)).toMatchObject({ ok: false, problem: "replay.hashMismatch", firstMismatchTick: 10 });

    const extra = { ...good, commands: [...good.commands, { tick: 4, seq: 0, command: placeBuilding("well", 1, 1) }] };
    expect(runReplay(content, map, SANDBOX_MISSION, extra)).toMatchObject({ ok: false, problem: "replay.commandRejected" });

    const unordered = { ...good, commands: [{ tick: 4, seq: 0, command: placeBuilding("well", 5, 5) }, ...good.commands] };
    expect(runReplay(content, map, SANDBOX_MISSION, unordered)).toMatchObject({ ok: false, problem: "replay.badDocument" });

    expect(runReplay(content, openLand(8, 8), SANDBOX_MISSION, good)).toMatchObject({ ok: false, problem: "replay.mapMismatch" });
    // The seed is part of the state, so another seed is another city even with no random draw.
    expect(runReplay(content, map, SANDBOX_MISSION, { ...good, seed: SEED + 1 })).toMatchObject({ ok: false, problem: "replay.hashMismatch" });
  });
});
