// The game loop with a clock that moves only when the test says so (M1-31).
import type { Rejection, SimEvent } from "@rc/sim-core";
import { describe, expect, it } from "vitest";

import { createGameLoop, type CommandResult, type GameLoop, type GameLoopOptions } from "./gameLoop";
import { content, fakeClock, manualFrames, rowPath, testSim, type FakeClock } from "./testSupport";

const TICK_MS = content.calendar.tickMs;

function setup(options: Partial<GameLoopOptions> = {}) {
  const sim = testSim();
  const clock = fakeClock();
  const scheduler = manualFrames();
  const loop = createGameLoop({ sim, clock, scheduler, tickMs: TICK_MS, ...options });
  loop.frame(); // the first frame only notes the time
  return { sim, clock, scheduler, loop };
}

/** Runs frames of `frameMs` until `totalMs` of real time have passed. */
function run(loop: GameLoop, clock: FakeClock, totalMs: number, frameMs: number): void {
  for (let passed = 0; passed < totalMs; passed += frameMs) {
    clock.advance(frameMs);
    loop.frame();
  }
}

describe("game loop: time", () => {
  it("is built on the calendar's tick of 100 ms", () => {
    expect(TICK_MS).toBe(100);
  });

  it("steps 10, 20 and 40 ticks in a real second at 1x, 2x and 4x (FR-TIME-01)", () => {
    for (const [speed, ticks] of [[1, 10], [2, 20], [4, 40]] as const) {
      const { loop, clock } = setup({ speed });
      run(loop, clock, 1000, 20);
      expect(loop.tick, `${speed}x`).toBe(ticks);
      expect(loop.effectiveSpeed, `${speed}x`).toBe(speed);
    }
  });

  it("changes speed on the fly and keeps the remainder of a tick", () => {
    const { loop, clock } = setup();
    run(loop, clock, 150, 50);
    expect(loop.tick).toBe(1);
    expect(loop.alpha).toBeCloseTo(0.5);
    loop.setSpeed(4);
    run(loop, clock, 100, 50);
    expect(loop.tick).toBe(5);
    expect(loop.alpha).toBeCloseTo(0.5);
  });

  it("gives the renderer an interpolation factor between ticks", () => {
    const { loop, clock } = setup();
    const alphas: number[] = [];
    for (let i = 0; i < 4; i++) {
      clock.advance(30);
      alphas.push(Math.round(loop.frame().alpha * 100) / 100);
    }
    expect(alphas).toEqual([0.3, 0.6, 0.9, 0.2]);
    expect(loop.tick).toBe(1);
  });

  it("does not move the date while paused, however long the pause (FR-TIME-02)", () => {
    const { loop, clock, sim } = setup();
    run(loop, clock, 400, 20);
    const tick = loop.tick;
    const date = { ...sim.view.date() };
    const hash = sim.hash();
    loop.setPaused(true);
    expect(loop.effectiveSpeed).toBe(0);
    run(loop, clock, 60_000, 250);
    expect(loop.tick).toBe(tick);
    expect(sim.view.date()).toEqual(date);
    expect(sim.hash()).toBe(hash);
    // The pause does not pile up time: the town goes on from where it stood.
    loop.setPaused(false);
    run(loop, clock, 100, 20);
    expect(loop.tick).toBe(tick + 1);
  });

  it("starts paused when asked and toggles", () => {
    const { loop, clock } = setup({ paused: true });
    run(loop, clock, 500, 50);
    expect(loop.tick).toBe(0);
    loop.togglePause();
    expect(loop.paused).toBe(false);
    run(loop, clock, 500, 50);
    expect(loop.tick).toBe(5);
  });

  it("feeds at most a quarter of a second of one long frame into the town", () => {
    const { loop, clock } = setup();
    clock.advance(5000);
    const info = loop.frame();
    expect(info.realDeltaMs).toBe(5000);
    expect(info.steps).toBe(2);
    expect(info.alpha).toBeCloseTo(0.5);
  });
});

describe("game loop: step cap and effective speed (FR-TIME-04)", () => {
  it("takes no more than the cap in one frame and drops the time it could not simulate", () => {
    const { loop, clock } = setup({ speed: 4, tunables: { maxStepsPerFrame: 4 } });
    clock.advance(250); // 1000 ms of town time: 10 ticks wanted
    const info = loop.frame();
    expect(info.steps).toBe(4);
    expect(loop.tick).toBe(4);
    expect(info.alpha).toBeLessThan(1);
    // The six ticks that did not fit are not made up later.
    clock.advance(10);
    expect(loop.frame().steps).toBe(0);
  });

  it("runs slower instead of spiralling, and says how fast it really runs", () => {
    const { loop, clock } = setup({ speed: 4, tunables: { maxStepsPerFrame: 4 } });
    // A machine that draws 5 frames a second: 8 ticks wanted per frame, 4 granted.
    run(loop, clock, 2000, 200);
    expect(loop.tick).toBe(40);
    expect(loop.effectiveSpeed).toBe(2);
    // The same machine at 2x keeps up: 4 ticks wanted, 4 granted.
    loop.setSpeed(2);
    const before = loop.tick;
    run(loop, clock, 2000, 200);
    expect(loop.tick - before).toBe(40);
    expect(loop.effectiveSpeed).toBe(2);
  });

  it("shows the chosen speed again once the frames are fast again", () => {
    const { loop, clock } = setup({ speed: 4, tunables: { maxStepsPerFrame: 4 } });
    run(loop, clock, 1000, 200);
    expect(loop.effectiveSpeed).toBeLessThan(4);
    run(loop, clock, 1500, 20);
    expect(loop.effectiveSpeed).toBe(4);
  });

  it("keeps 4x on a machine that draws four frames a second", () => {
    const { loop, clock } = setup({ speed: 4 });
    run(loop, clock, 2000, 250);
    expect(loop.tick).toBe(80);
    expect(loop.effectiveSpeed).toBe(4);
  });

  it("takes the cap from the tunables", () => {
    const { loop, clock } = setup({ speed: 4, tunables: { maxStepsPerFrame: 2 } });
    clock.advance(100);
    expect(loop.frame().steps).toBe(2);
  });

  it("gives the same town whatever speeds were used (US-014)", () => {
    const fast = setup({ speed: 4 });
    const slow = setup({ speed: 1 });
    const path = rowPath(2, 12, 5);
    for (const { loop } of [fast, slow]) loop.enqueue({ kind: "placeRoad", road: "road_dirt", path });
    run(fast.loop, fast.clock, 3000, 200); // capped and slowed
    while (slow.loop.tick < fast.loop.tick) {
      slow.clock.advance(17);
      slow.loop.frame();
    }
    expect(slow.loop.tick).toBe(fast.loop.tick);
    expect(slow.sim.hash()).toBe(fast.sim.hash());
  });
});

describe("game loop: commands", () => {
  const road = { kind: "placeRoad", road: "road_dirt", path: rowPath(2, 9, 4) } as const;
  const roadAt = (sim: ReturnType<typeof testSim>, x: number, y: number): number => sim.view.grid.layers.road[y * sim.view.grid.width + x] ?? 0;

  it("applies a command at once while paused, and the date does not move (FR-TIME-02)", () => {
    const { loop, sim, clock } = setup({ paused: true });
    const results: CommandResult[] = [];
    loop.onCommandResults((batch) => results.push(...batch));
    const before = sim.view.tick;
    const receipt = loop.enqueue(road);
    // No frame has run since: the road is there for the very next preview.
    expect(roadAt(sim, 5, 4)).toBeGreaterThan(0);
    expect(sim.view.pendingCommands).toBe(0);
    expect(sim.view.tick).toBe(before);
    expect(results).toEqual([{ ticket: receipt.ticket, command: road, rejection: null, tick: before }]);
    // The next preview depends on the road: building on it is now refused for that reason.
    expect(sim.view.canPlaceBuilding("well", 5, 4)).toBe("reject.building.road");
    expect(sim.view.canPlaceBuilding("well", 5, 5)).toBeNull();
    run(loop, clock, 1000, 50);
    expect(sim.view.tick).toBe(before);
  });

  it("applies commands that reached the core another way at the next paused frame", () => {
    const { loop, sim, clock } = setup({ paused: true });
    sim.enqueue(road);
    expect(roadAt(sim, 5, 4)).toBe(0);
    clock.advance(16);
    loop.frame();
    expect(roadAt(sim, 5, 4)).toBeGreaterThan(0);
    expect(sim.view.tick).toBe(0);
  });

  it("applies a command at the start of the next tick while running", () => {
    const { loop, sim, clock } = setup();
    const results: CommandResult[] = [];
    loop.onCommandResults((batch) => results.push(...batch));
    loop.enqueue(road);
    expect(roadAt(sim, 5, 4)).toBe(0);
    expect(results).toEqual([]);
    run(loop, clock, 100, 50);
    expect(roadAt(sim, 5, 4)).toBeGreaterThan(0);
    expect(results.map((result) => [result.rejection, result.tick])).toEqual([[null, 1]]);
  });

  it("reports a refusal with its reason code and tile, paused or running", () => {
    for (const paused of [true, false]) {
      const { loop, clock } = setup({ paused });
      const rejections: (Rejection | null)[] = [];
      loop.onCommandResults((batch) => rejections.push(...batch.map((result) => result.rejection)));
      loop.enqueue(road);
      const second = loop.enqueue({ kind: "placeBuilding", building: "well", x: 4, y: 4 });
      run(loop, clock, 100, 50);
      expect(rejections, String(paused)).toEqual([
        null,
        { ticket: second.ticket, commandKind: "placeBuilding", reason: "reject.building.road", x: 4, y: 4 },
      ]);
    }
  });

  it("reports a command that cannot even be read", () => {
    const { loop } = setup({ paused: true });
    const reasons: (string | undefined)[] = [];
    loop.onCommandResults((batch) => reasons.push(...batch.map((result) => result.rejection?.reason)));
    const receipt = loop.enqueue({ kind: "placeRoad", road: "road_dirt", path: [1] });
    expect(receipt.queued).toBe(false);
    expect(reasons).toEqual(["reject.command.malformed"]);
  });
});

describe("game loop: events, frames, scheduler", () => {
  it("routes events to listeners, all of them and by kind", () => {
    const { loop } = setup({ paused: true });
    const kinds: string[] = [];
    const added: number[] = [];
    const stop = loop.onEvents((events: readonly SimEvent[]) => kinds.push(...events.map((event) => event.kind)));
    loop.onEvent("buildingAdded", (event) => added.push(event.x, event.y));
    loop.enqueue({ kind: "placeRoad", road: "road_dirt", path: rowPath(2, 9, 4) });
    loop.enqueue({ kind: "placeBuilding", building: "well", x: 3, y: 6 });
    expect(kinds).toContain("roadsChanged");
    expect(kinds).toContain("buildingAdded");
    expect(added).toEqual([3, 6]);
    stop();
    const count = kinds.length;
    loop.enqueue({ kind: "placeBuilding", building: "well", x: 7, y: 7 });
    expect(kinds.length).toBe(count);
    expect(added).toEqual([3, 6, 7, 7]);
  });

  it("tells frame listeners about every frame, with the state of time", () => {
    const { loop, clock } = setup({ speed: 2 });
    const frames: [number, number, boolean][] = [];
    loop.onFrame((info) => frames.push([info.steps, info.tick, info.paused]));
    clock.advance(100);
    loop.frame();
    loop.setPaused(true);
    clock.advance(100);
    loop.frame();
    expect(frames).toEqual([[2, 2, false], [0, 2, true]]);
  });

  it("tells listeners when pause or speed change, and only then", () => {
    const { loop } = setup();
    let changes = 0;
    loop.onTimeChange(() => {
      changes += 1;
    });
    loop.setSpeed(1);
    loop.setPaused(false);
    expect(changes).toBe(0);
    loop.setSpeed(2);
    loop.setPaused(true);
    expect(changes).toBe(2);
  });

  it("asks the scheduler for one frame at a time and stops when told", () => {
    const { loop, clock, scheduler } = setup({ speed: 1 });
    expect(loop.running).toBe(false);
    loop.start();
    loop.start();
    expect(scheduler.waiting).toBe(1);
    for (let i = 0; i < 10; i++) {
      clock.advance(50);
      expect(scheduler.run()).toBe(true);
    }
    expect(loop.tick).toBe(5);
    expect(scheduler.waiting).toBe(1);
    loop.stop();
    expect(scheduler.waiting).toBe(0);
    expect(scheduler.run()).toBe(false);
    expect(loop.running).toBe(false);
  });

  it("pauses for good when a step throws, and tells the error listeners", () => {
    const sim = testSim();
    const clock = fakeClock();
    let broken = false;
    const loop = createGameLoop({
      clock, scheduler: manualFrames(), tickMs: TICK_MS,
      sim: {
        enqueue: (command) => sim.enqueue(command),
        applyCommands: () => sim.applyCommands(),
        step: () => {
          if (broken) throw new Error("invariant");
          return sim.step();
        },
        view: sim.view,
      },
    });
    const errors: unknown[] = [];
    loop.onError((error) => errors.push(error));
    loop.frame();
    run(loop, clock, 200, 100);
    broken = true;
    run(loop, clock, 300, 100);
    expect(errors).toHaveLength(1);
    expect(loop.failed).toBe(true);
    expect(loop.paused).toBe(true);
    expect(loop.tick).toBe(2);
    loop.setPaused(false);
    expect(loop.paused).toBe(true);
  });
});
