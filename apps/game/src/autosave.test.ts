// When the autosave writes: shortly after a command, every few seconds of a running town, at a
// pause, at a month's turn, on leaving, one at a time.
import { describe, expect, it } from "vitest";

import { createAutosaver } from "./autosave";

/** A timer that moves only when the test says so. */
function fakeTimer() {
  let now = 0;
  let waiting: { at: number; run: () => void }[] = [];
  return {
    timer: (delayMs: number, run: () => void) => {
      const entry = { at: now + delayMs, run };
      waiting.push(entry);
      return () => {
        waiting = waiting.filter((other) => other !== entry);
      };
    },
    pass(ms: number) {
      now += ms;
      for (const entry of waiting.filter((one) => one.at <= now)) {
        if (!waiting.includes(entry)) continue;
        waiting = waiting.filter((other) => other !== entry);
        entry.run();
      }
    },
    get waiting() {
      return waiting.length;
    },
  };
}

function setup() {
  const time = fakeTimer();
  const town = { tick: 250, commands: 0 };
  const writes: { tick: number; done: (ok: boolean) => void }[] = [];
  const saver = createAutosaver({
    ticksPerMonth: 100,
    tick: () => town.tick,
    commands: () => town.commands,
    write: () => new Promise((resolve) => writes.push({ tick: town.tick, done: resolve })),
    timer: time.timer,
    tunables: { commandDelayMs: 100, commandMaxDelayMs: 350, runningIntervalMs: 1000, runningFrameCapMs: 250 },
  });
  const settle = async (): Promise<void> => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
  };
  const command = (): void => {
    town.commands++;
    saver.onCommand();
  };
  return { town, writes, saver, settle, time, command };
}

describe("createAutosaver", () => {
  it("writes once when a month turns, not in between", async () => {
    const { town, writes, saver, settle } = setup();
    for (town.tick = 250; town.tick < 300; town.tick++) saver.onTick();
    expect(writes).toHaveLength(0);
    saver.onTick();
    expect(writes.map((write) => write.tick)).toEqual([300]);
    writes[0]?.done(true);
    await settle();
    for (; town.tick < 400; town.tick++) saver.onTick();
    expect(writes).toHaveLength(1);
    town.tick = 405;
    saver.onTick();
    expect(writes).toHaveLength(2);
  });

  it("runs one write at a time and catches the month up afterwards", async () => {
    const { town, writes, saver, settle } = setup();
    town.tick = 300;
    saver.onTick();
    town.tick = 400;
    saver.onTick();
    expect(writes).toHaveLength(1);
    writes[0]?.done(true);
    await settle();
    saver.onTick();
    expect(writes.map((write) => write.tick)).toEqual([300, 400]);
  });

  it("flushes on leaving only when something changed, a command in a paused town included", async () => {
    const { town, writes, saver, settle } = setup();
    expect(await saver.flush()).toBe(true);
    expect(writes).toHaveLength(0);
    town.commands = 1;
    const flushed = saver.flush();
    await settle();
    writes[0]?.done(true);
    expect(await flushed).toBe(true);
    expect(await saver.flush()).toBe(true);
    expect(writes).toHaveLength(1);
  });

  it("tries again after a write that failed", async () => {
    const { town, writes, saver, settle } = setup();
    town.tick = 260;
    const first = saver.flush();
    await settle();
    writes[0]?.done(false);
    expect(await first).toBe(false);
    const second = saver.flush();
    await settle();
    writes[1]?.done(true);
    expect(await second).toBe(true);
  });

  it("writes once, a moment after the last of several commands", () => {
    const { writes, time, command } = setup();
    command();
    time.pass(60);
    command();
    time.pass(60);
    expect(writes).toHaveLength(0);
    time.pass(40);
    expect(writes).toHaveLength(1);
    time.pass(1000);
    expect(writes).toHaveLength(1);
    expect(time.waiting).toBe(0);
  });

  it("does not wait for ever while commands keep coming", () => {
    const { writes, time, command } = setup();
    for (let i = 0; i < 8; i++) {
      command();
      time.pass(50);
    }
    expect(writes).toHaveLength(1);
  });

  it("never has two writes in flight: commands given during a write are saved after it", async () => {
    const { writes, time, command, settle } = setup();
    command();
    time.pass(100);
    command();
    time.pass(100);
    expect(writes).toHaveLength(1);
    writes[0]?.done(true);
    await settle();
    expect(writes).toHaveLength(2);
    writes[1]?.done(true);
    await settle();
    time.pass(1000);
    expect(writes).toHaveLength(2);
  });

  it("does not write again when leaving the page has saved the command already", async () => {
    const { writes, time, command, saver, settle } = setup();
    command();
    const flushed = saver.flush();
    await settle();
    writes[0]?.done(true);
    expect(await flushed).toBe(true);
    time.pass(1000);
    expect(writes).toHaveLength(1);
  });

  it("begins one write when two callers flush during a write", async () => {
    const { town, writes, saver, settle } = setup();
    town.tick = 300;
    saver.onTick();
    town.tick = 310;
    void saver.flush();
    void saver.flush();
    writes[0]?.done(true);
    await settle();
    await settle();
    expect(writes).toHaveLength(2);
  });

  it("saves a running town every interval of real time, whatever the player does or does not do", async () => {
    const { town, writes, saver, settle } = setup();
    // Frames of 100 ms, a tick each, and no command at all.
    let now = 0;
    const run = (frames: number, paused = false): void => {
      for (let i = 0; i < frames; i++) {
        now += 100;
        if (!paused) town.tick++;
        saver.onFrame(now, paused);
      }
    };
    town.tick = 201;
    saver.onFrame(now, false);
    run(9);
    expect(writes).toHaveLength(0);
    run(1);
    expect(writes.map((write) => write.tick)).toEqual([211]);
    writes[0]?.done(true);
    await settle();
    run(9);
    expect(writes).toHaveLength(1);
    run(1);
    expect(writes.map((write) => write.tick)).toEqual([211, 221]);
  });

  it("does not count the time a town stands still, and writes nothing when nothing changed", async () => {
    const { town, writes, saver, settle } = setup();
    town.tick = 201;
    saver.onFrame(0, false);
    // Half an interval of running, then a long pause: the pause is saved once, by `onPause`.
    for (let now = 100; now <= 500; now += 100) {
      town.tick++;
      saver.onFrame(now, false);
    }
    saver.onPause();
    expect(writes).toHaveLength(1);
    writes[0]?.done(true);
    await settle();
    for (let now = 600; now <= 60_000; now += 100) saver.onFrame(now, true);
    saver.onPause();
    expect(writes).toHaveLength(1);
    // Running again: the count begins anew with the save of the pause.
    for (let now = 60_100; now <= 60_900; now += 100) {
      town.tick++;
      saver.onFrame(now, false);
    }
    expect(writes).toHaveLength(1);
    town.tick++;
    saver.onFrame(61_000, false);
    expect(writes).toHaveLength(2);
  });

  it("saves what the save keeps beside the town, in a paused town that did not change otherwise", async () => {
    const { writes, saver, settle, time } = setup();
    // The guide was put away: no command, no tick.
    saver.onKept();
    time.pass(99);
    expect(writes).toHaveLength(0);
    time.pass(1);
    expect(writes).toHaveLength(1);
    writes[0]?.done(true);
    await settle();
    // Saved: leaving the page finds nothing to write.
    expect(await saver.flush()).toBe(true);
    expect(writes).toHaveLength(1);
    // A failed write keeps it owed.
    saver.onKept();
    saver.onPause();
    writes[1]?.done(false);
    await settle();
    void saver.flush();
    await settle();
    expect(writes).toHaveLength(3);
  });

  it("does not take a tab that slept for a town that ran", () => {
    const { town, writes, saver } = setup();
    town.tick = 201;
    saver.onFrame(0, false);
    town.tick++;
    // One frame an hour later adds the cap of one frame, not the hour.
    saver.onFrame(3_600_000, false);
    expect(writes).toHaveLength(0);
  });

  it("waits for a write in flight and saves in the frame after it", async () => {
    const { town, writes, saver, settle } = setup();
    town.tick = 201;
    saver.onFrame(0, false);
    let now = 0;
    const run = (frames: number): void => {
      for (let i = 0; i < frames; i++) {
        now += 100;
        town.tick++;
        saver.onFrame(now, false);
      }
    };
    run(10);
    expect(writes).toHaveLength(1);
    // The write takes longer than an interval: no second one begins beside it.
    run(15);
    expect(writes).toHaveLength(1);
    writes[0]?.done(true);
    await settle();
    run(1);
    expect(writes).toHaveLength(2);
  });
});
