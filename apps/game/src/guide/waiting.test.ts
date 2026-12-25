// The one word about the faster speeds (D_families_and_waiting): when it is said, how often,
// and that it is never said to a player who has used one.
import type { MissionSpec } from "@rc/content";
import { createSim } from "@rc/sim-core";
import type { GuidanceSample } from "@rc/ui";
import { describe, expect, it } from "vitest";

import { createGameLoop } from "../loop/gameLoop";
import { content, fakeClock, manualFrames, mapFromRows, rowPath } from "../loop/testSupport";
import { createGuidance } from "./guidance";
import { WAITING_TUNABLES, createWaiting, stepWaitsForRings } from "./waiting";

const QUIET_MS = WAITING_TUNABLES.quietSeconds * 1000;
const at = (nowMs: number, more: Partial<Parameters<ReturnType<typeof createWaiting>["look"]>[0]> = {}) =>
  ({ nowMs, day: 10, paused: false, speed: 1, waits: () => true, ...more });
/** Looks every half second for so long; the times at which the word was said. */
function watchFor(waiting: ReturnType<typeof createWaiting>, fromMs: number, ms: number, more: Parameters<typeof at>[1] = {}): number[] {
  const said: number[] = [];
  for (let now = fromMs; now <= fromMs + ms; now += 500) if (waiting.look(at(now, more))) said.push(now - fromMs);
  return said;
}

describe("the wait", () => {
  it("speaks once after the quiet time at 1x, and again only after its span of days", () => {
    const waiting = createWaiting(undefined);
    expect(watchFor(waiting, 0, QUIET_MS * 3)).toEqual([QUIET_MS]);
    expect(watchFor(waiting, 1e6, QUIET_MS * 3, { day: 10 + WAITING_TUNABLES.againAfterDays - 1 })).toEqual([]);
    expect(watchFor(waiting, 2e6, QUIET_MS * 3, { day: 10 + WAITING_TUNABLES.againAfterDays })).toHaveLength(1);
  });

  it("starts anew when there is something to do or the player built; a pause neither counts nor ends it; a page that slept did not wait", () => {
    const waiting = createWaiting(undefined);
    expect(watchFor(waiting, 0, QUIET_MS - 1000)).toEqual([]);
    expect(waiting.look(at(QUIET_MS - 500, { waits: () => false }))).toBe(false);
    expect(watchFor(waiting, QUIET_MS, QUIET_MS - 1000)).toEqual([]);
    waiting.acted();
    expect(watchFor(waiting, 2 * QUIET_MS, QUIET_MS - 3000)).toEqual([]);
    expect(watchFor(waiting, 3 * QUIET_MS, QUIET_MS * 5, { paused: true })).toEqual([]);
    expect(watchFor(waiting, 8 * QUIET_MS + 500, 4000)).toHaveLength(1);
    const slept = createWaiting(undefined);
    slept.look(at(0));
    expect(slept.look(at(3_600_000))).toBe(false);
  });

  it("is never said once a faster speed was used, also after a save", () => {
    const waiting = createWaiting(undefined);
    waiting.look(at(0, { speed: 2 }));
    expect(watchFor(waiting, 500, QUIET_MS * 3)).toEqual([]);
    const kept = JSON.parse(JSON.stringify(waiting.memory())) as unknown;
    expect(watchFor(createWaiting(kept), 0, QUIET_MS * 3, { day: 5000 })).toEqual([]);
    for (const broken of [null, 7, { saidOnDay: "x" }]) expect(watchFor(createWaiting(broken), 0, QUIET_MS)).toEqual([QUIET_MS]);
  });

  it("a step of the guide the purse cannot pay for is a wait; one it can pay for is not", () => {
    const purse = (rings: number) => ({ spendable: () => rings });
    for (const step of ["road", "lots", "well", "plot", "store", "post"]) {
      expect(stepWaitsForRings(step, purse(0), content, { storages: 0, standing: new Map() }), step).toBe(true);
      expect(stepWaitsForRings(step, purse(1000), content, { storages: 0, standing: new Map() }), step).toBe(false);
    }
  });
});

describe("the word in a running town", () => {
  const mission = content.missions[0] as MissionSpec;
  function town(purse: number, saved?: unknown) {
    const sim = createSim(content, mapFromRows("waiting", Array.from({ length: 16 }, () => `${".".repeat(26)}ffff~~`)), { ...mission, startFunds: purse, debtLimit: 0, debtOnlyFor: null } as MissionSpec, 5);
    const clock = fakeClock();
    const loop = createGameLoop({ sim, clock, scheduler: manualFrames(), tickMs: content.calendar.tickMs });
    const guidance = createGuidance({
      view: sim.view, content, mission, loop, clock, continued: true, time: loop, speedKeys: ["X", "C"], moveView: () => undefined, select: () => undefined,
      ...(saved === undefined ? {} : { saved }),
    });
    let last: GuidanceSample | null = null;
    guidance.subscribe((sample) => {
      last = sample;
    });
    const run = (ms: number): void => {
      for (let passed = 0; passed < ms; passed += 100) {
        clock.advance(100);
        loop.frame();
      }
    };
    const lines = () => (last as GuidanceSample | null)?.herald.log.filter((line) => line.topic === "speed") ?? [];
    const cards = () => (last as GuidanceSample | null)?.herald.cards.filter((line) => line.topic === "speed") ?? [];
    return { sim, loop, guidance, run, lines, cards };
  }

  it("a town that can only wait is told once, with both keys; the speed stays as it is; a faster speed takes the card away for good", () => {
    // Too poor for the first tile of road: there is nothing to do but wait.
    const { loop, run, lines, cards, guidance } = town(0);
    run(QUIET_MS - 1000);
    expect(lines()).toEqual([]);
    run(3000);
    expect(cards()).toMatchObject([{ severity: "notice", textKey: "herald.speed", adviceKey: "herald.speed.advice", adviceParams: { double: "X", fast: "C" } }]);
    expect(loop.speed).toBe(1);
    run(QUIET_MS * 2);
    expect(lines()).toHaveLength(1);
    loop.setSpeed(4);
    run(1000);
    expect(cards()).toEqual([]);
    expect(guidance.saved()).toMatchObject({ waiting: { fasterUsed: true } });
    const again = town(0, guidance.saved());
    again.run(QUIET_MS * 2);
    expect(again.lines()).toHaveLength(1); // the line of the log that was saved, and no other
  });

  it("a town with a step to take is told nothing", () => {
    const { run, lines, loop } = town(3000);
    run(QUIET_MS * 2);
    expect(lines()).toEqual([]);
    loop.enqueue({ kind: "placeRoad", road: "road_dirt", path: rowPath(2, 24, 8) });
    run(QUIET_MS * 2);
    expect(lines()).toEqual([]);
  });
});
