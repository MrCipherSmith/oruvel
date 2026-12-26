// The page that lives faster, for tests: it may change nothing but the real time a town takes.
import { loadBaseContent, type MissionSpec } from "@rc/content";
import type { Command } from "@rc/sim-core";
import type { GuidanceSample } from "@rc/ui";
import { describe, expect, it } from "vitest";

import { createGuidance } from "../guide/guidance";
import { createFastPage } from "./fastPage";
import { createGameLoop } from "./gameLoop";
import { createRunUntil } from "./runUntil";
import { content, fakeClock, manualFrames, mapFromRows, rowPath, testSim } from "./testSupport";

const mission = loadBaseContent().missions[0] as MissionSpec;
const { ticksPerDay, daysPerMonth, tickMs } = content.calendar;
const MAP = mapFromRows("fast-test", Array.from({ length: 16 }, () => `${".".repeat(26)}ffff~~`));
/** A street with houses and a well, then a stall and a post: given at fixed ticks. */
const ORDERS: readonly { readonly tick: number; readonly give: readonly Command[] }[] = [
  { tick: 40, give: [{ kind: "placeRoad", road: "road_dirt", path: rowPath(0, 24, 8) }, { kind: "placeLots", building: "house_lot", x0: 4, y0: 6, x1: 13, y1: 7 }] },
  { tick: 280, give: [{ kind: "placeBuilding", building: "well", x: 8, y: 9 }] },
  { tick: 1500, give: [{ kind: "placeBuilding", building: "watch_post", x: 14, y: 9 }] },
];

/** The town with its guidance, on the browser's own time or on the fast page's. `frameMs`: real time from one frame to the next; `turnCostMs`: what a turn takes of it. */
function town({ factor, draws = true, frameMs = 50, turnCostMs = 1 }: { factor: number | null; draws?: boolean; frameMs?: number; turnCostMs?: number }) {
  const sim = testSim(MAP);
  const real = fakeClock();
  const frames = manualFrames();
  const fast = factor === null ? null : createFastPage({ clock: real, scheduler: frames, factor, draws, running: () => !loop.paused });
  const clock = fast?.clock ?? real;
  let next = 0;
  const loop = createGameLoop({
    sim: {
      view: sim.view, enqueue: (command) => sim.enqueue(command), applyCommands: () => sim.applyCommands(),
      step() {
        // The orders come at their ticks, however many steps a frame takes.
        while (next < ORDERS.length && (ORDERS[next]?.tick ?? 0) <= sim.view.tick) for (const command of ORDERS[next++]?.give ?? []) sim.enqueue(command);
        return sim.step();
      },
    },
    clock, scheduler: fast?.scheduler ?? frames, tickMs, speed: 4,
  });
  const guidance = createGuidance({ view: sim.view, content, mission, loop, clock, continued: true, moveView: () => undefined, select: () => undefined });
  let newest: GuidanceSample | null = null;
  guidance.subscribe((sample) => (newest = sample));
  let pictures = 0;
  loop.onFrame(() => {
    if (factor !== null) real.advance(turnCostMs);
    if (fast?.drawsNow() === true) pictures += 1;
  });
  loop.start();
  const frame = (): void => {
    real.advance(frameMs);
    frames.run();
  };
  return {
    sim, loop, fast, frame, real, frames, sample: () => newest as unknown as GuidanceSample, pictures: () => pictures,
    until(tick: number) {
      for (let i = 0; i < 200_000 && loop.tick < tick; i++) frame();
    },
    log: () => (newest as unknown as GuidanceSample).herald.log.map(({ topic, count, year, monthKey, day }) => ({ topic, count, year, monthKey, day })),
  };
}

describe("the fast page", () => {
  it("gives the same hash as the ordinary one after the same commands at the same ticks", () => {
    const end = 3 * daysPerMonth * ticksPerDay;
    const plain = town({ factor: null });
    plain.until(end);
    for (const factor of [1, 8, 16, 64]) {
      const quick = town({ factor });
      quick.until(end);
      // Both may have gone a few ticks beyond: bring the slower one level, step by step.
      const [behind, ahead] = quick.loop.tick < plain.loop.tick ? [quick, plain] : [plain, quick];
      while (behind.loop.tick < ahead.loop.tick) behind.sim.step();
      expect(quick.sim.hash(), `${String(factor)} times`).toBe(plain.sim.hash());
    }
  });

  it("tells the same news on the same days as 4x does", () => {
    const end = 4 * daysPerMonth * ticksPerDay;
    const plain = town({ factor: null });
    plain.until(end);
    const quick = town({ factor: 32 });
    quick.until(end);
    expect(plain.log().length).toBeGreaterThan(2);
    expect(quick.log()).toEqual(plain.log());
  });

  it("runs so many times as fast as the machine allows, and slower when it does not", () => {
    // 50 ms a frame at 4x are 2 ticks; 16 times that is 32.
    const quick = town({ factor: 16 });
    for (let i = 0; i < 20; i++) quick.frame();
    expect(quick.loop.tick).toBeGreaterThanOrEqual(600);
    expect(quick.loop.tick).toBeLessThanOrEqual(20 * 40);
    // A turn of 30 ms: the budget of 40 ms lets two of them into a frame, and what is owed is dropped.
    const slow = town({ factor: 16, turnCostMs: 30 });
    for (let i = 0; i < 20; i++) slow.frame();
    expect(slow.loop.tick).toBeLessThanOrEqual(20 * 2 * 10);
    expect(slow.fast?.counts().turns).toBeLessThanOrEqual(60);
  });

  it("draws a running town now and then, or not at all, and a standing one at every frame", () => {
    const drawn = town({ factor: 16 });
    for (let i = 0; i < 40; i++) drawn.frame(); // some three seconds
    expect(drawn.pictures()).toBeGreaterThan(2);
    expect(drawn.pictures()).toBeLessThan(10);
    const dark = town({ factor: 16, draws: false });
    for (let i = 0; i < 40; i++) dark.frame();
    expect(dark.pictures()).toBe(0);
    dark.loop.setPaused(true);
    for (let i = 0; i < 5; i++) dark.frame();
    expect(dark.pictures()).toBe(5);
  });

  it("lives by the real time while the town stands", () => {
    const quick = town({ factor: 16 });
    quick.loop.setPaused(true);
    quick.frame();
    const before = quick.fast?.clock.now() ?? 0;
    quick.frame();
    expect((quick.fast?.clock.now() ?? 0) - before).toBeLessThan(60);
    expect(quick.loop.tick).toBe(0);
  });

  it("stops asking for frames when the loop is stopped", () => {
    const quick = town({ factor: 16 });
    quick.loop.stop();
    expect(quick.frames.waiting).toBe(0);
  });
});

describe("run until", () => {
  const runner = (quick: ReturnType<typeof town>, held = false) => createRunUntil({
    loop: quick.loop, guidance: quick.sample, month: () => quick.sim.view.date().monthIndex, status: () => quick.sim.view.mission.status, held: () => held, now: () => quick.real.now(),
  });
  const finish = async <T>(quick: ReturnType<typeof town>, run: Promise<T>): Promise<T> => {
    let over = false;
    void run.finally(() => (over = true)).catch(() => undefined);
    for (let i = 0; i < 100_000 && !over; i++) {
      quick.frame();
      if (quick.loop.paused) await Promise.resolve();
      await Promise.resolve();
    }
    return run;
  };

  it("stands still on the first day of the next month, a quarter of a day late at most", async () => {
    const quick = town({ factor: 16 });
    const report = await finish(quick, runner(quick)("month", 5000));
    expect(report.why).toBe("month");
    expect(quick.loop.paused).toBe(true);
    expect(report.tick % (daysPerMonth * ticksPerDay)).toBeLessThanOrEqual(10);
    expect(report.tick).toBeGreaterThan(report.fromTick);
  });

  it("stands still when the Herald says something new", async () => {
    const quick = town({ factor: 16 });
    const before = quick.log().length;
    const report = await finish(quick, runner(quick)("herald", 20_000));
    expect(report).toMatchObject({ why: "herald" });
    expect(report.what).toMatch(/^line:/);
    expect(quick.log().length).toBeGreaterThan(before);
  });

  it("stands still at another step of the guide or a warning, and says which", async () => {
    const quick = town({ factor: 16 });
    const report = await finish(quick, runner(quick)("decide", 20_000));
    expect(report.why).toBe("decide");
    expect(report.what).toMatch(/^(guide|line):/);
  });

  it("goes so many ticks at most, and no second run beside the first", async () => {
    const quick = town({ factor: 16 });
    const run = runner(quick);
    const first = run("payDay", 100);
    await expect(run("month", 100)).rejects.toThrow("has not ended");
    const report = await finish(quick, first);
    expect(report.why).toBe("atMost");
    expect(report.tick - report.fromTick).toBeLessThanOrEqual(110);
  });

  it("does not run past an open window, nor for an unknown goal", async () => {
    const quick = town({ factor: 16 });
    await expect(runner(quick, true)("month", 100)).rejects.toThrow("window");
    await expect(runner(quick)("never" as "month", 100)).rejects.toThrow("run until what");
    await expect(runner(quick)("month", 0)).rejects.toThrow("positive");
  });
});
