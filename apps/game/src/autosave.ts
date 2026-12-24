// When the city is saved without being asked (FR-SAVE, kept small): shortly after the
// player's commands, every few seconds of real time while the town runs, when the town is
// paused, once at the turn of every in-game month, and when the page is hidden or left. A
// browser does not wait for a write that begins while the page is being left, so a reload
// relies on the others: it loses the seconds since the newest of them at most. This file
// decides when and makes sure that one write runs at a time; what is written, and where, is
// handed in. It reads no clock: the time of a frame is handed in by the loop, and a save
// begins after a frame's ticks or between two frames, never inside a tick.

export interface AutosaveTunables {
  /** Quiet time after an accepted command before the city is written, in milliseconds. */
  readonly commandDelayMs: number;
  /** Longest wait of an unsaved command while further commands keep coming, in milliseconds. */
  readonly commandMaxDelayMs: number;
  /** Real time a running town goes on between two saves, in milliseconds. A paused town does not count. */
  readonly runningIntervalMs: number;
  /** Longest time one frame adds to that count, in milliseconds: a tab that slept is not a town that ran. */
  readonly runningFrameCapMs: number;
}

export const AUTOSAVE_TUNABLES: AutosaveTunables = {
  // Long enough that a street and the houses beside it, placed in one go, make one write;
  // short enough that few players place something and reload within it. Provisional.
  commandDelayMs: 1500,
  // Somebody who builds without a pause still loses a few seconds of work at most.
  commandMaxDelayMs: 6000,
  // A reload, a closed lid or a crash of the browser costs ten seconds of a running town at
  // most (a quarter of a game day at 1x, one day at 4x). In a town of 250 residents one save
  // holds the frame for 0.7 ms (median; worst of fifteen 2.5 ms): 0.1 ms to copy the state
  // and 0.6 ms before the packing first waits. The rest, 5 ms more to a storage in memory,
  // runs between frames. Measured with `pnpm --filter @rc/settler save-cost`. Six such saves
  // a minute are not felt. Provisional.
  runningIntervalMs: 10_000,
  // The loop's own cap on a frame (`maxFrameDeltaMs`): time the town did not run is not counted.
  runningFrameCapMs: 250,
};

/** Runs something once after a while; the answer calls it off. The browser's timer in the game, a fake one in tests. */
export type AutosaveTimer = (delayMs: number, run: () => void) => () => void;

export interface AutosaverDeps {
  /** Ticks in a month of the calendar. */
  readonly ticksPerMonth: number;
  /** The tick the city is at now. */
  readonly tick: () => number;
  /** Commands accepted so far: a paused town changes without a tick. */
  readonly commands: () => number;
  /**
   * Takes the city as it is at this moment and writes it. The city must be copied before
   * the call returns; the promise tells whether the write succeeded.
   */
  readonly write: () => Promise<boolean>;
  readonly timer: AutosaveTimer;
  readonly tunables?: AutosaveTunables;
}

export interface Autosaver {
  /** Call after every frame: saves when a new month has begun. */
  onTick(): void;
  /**
   * Call after every frame with the loop's clock: saves when a new month has begun, and when
   * the town has run for `runningIntervalMs` since the last save and has changed since.
   */
  onFrame(nowMs: number, paused: boolean): void;
  /** Call when the town was paused: saves at once if anything changed. */
  onPause(): void;
  /** Call when a command of the player was accepted: saves once the player pauses for a moment. */
  onCommand(): void;
  /**
   * Call when something the save keeps beside the town has changed (the guide was put away):
   * saved like a command, also in a paused town that did not change otherwise.
   */
  onKept(): void;
  /** Saves now if anything changed since the last save. True when the city is safe afterwards. */
  flush(): Promise<boolean>;
}

/**
 * The city is taken as saved when this is called, just after it was founded or loaded:
 * nothing is written until something has changed since then.
 */
export function createAutosaver(deps: AutosaverDeps): Autosaver {
  const monthOf = (tick: number): number => Math.floor(tick / deps.ticksPerMonth);
  let month = monthOf(deps.tick());
  /** Counts the changes of what the save keeps beside the town. */
  let kept = 0;
  let saved = { tick: deps.tick(), commands: deps.commands(), kept };
  let running: Promise<boolean> | null = null;
  const tunables = deps.tunables ?? AUTOSAVE_TUNABLES;
  /** The quiet time after the newest command, and the longest wait since the first unsaved one. */
  let quiet: (() => void) | null = null;
  let longest: (() => void) | null = null;
  /** The wait ended while a write was running: the next one follows it. */
  let due = false;
  /** Real time the town has run since the last save began, and the time of the frame before. */
  let ranMs = 0;
  let lastFrameMs: number | null = null;

  const stopWaiting = (): void => {
    quiet?.();
    longest?.();
    quiet = longest = null;
  };

  const changed = (): boolean => saved.tick !== deps.tick() || saved.commands !== deps.commands() || saved.kept !== kept;

  const start = (): Promise<boolean> => {
    const before = saved;
    stopWaiting();
    due = false;
    ranMs = 0;
    saved = { tick: deps.tick(), commands: deps.commands(), kept };
    const run = deps.write().then(
      (ok) => ok,
      () => false,
    ).then((ok) => {
      // A failed write leaves the city unsaved: the next occasion tries again.
      if (!ok) saved = before;
      running = null;
      if (due) saveCommands();
      return ok;
    });
    running = run;
    return run;
  };

  const saveCommands = (): void => {
    stopWaiting();
    due = running !== null;
    if (!due && changed()) void start();
  };

  const wait = (): void => {
    quiet?.();
    quiet = deps.timer(tunables.commandDelayMs, saveCommands);
    longest ??= deps.timer(tunables.commandMaxDelayMs, saveCommands);
  };

  const onTick = (): void => {
    const now = monthOf(deps.tick());
    if (now === month || running !== null) return;
    month = now;
    if (changed()) void start();
  };

  return {
    onTick,
    onFrame(nowMs, paused) {
      const sinceFrame = lastFrameMs === null ? 0 : Math.max(0, nowMs - lastFrameMs);
      lastFrameMs = nowMs;
      onTick();
      if (paused) return;
      ranMs += Math.min(sinceFrame, tunables.runningFrameCapMs);
      // A write in flight is not waited for here: the frame after it ends finds the time up.
      if (ranMs < tunables.runningIntervalMs || running !== null) return;
      if (changed()) void start();
      else ranMs = 0;
    },
    onPause() {
      saveCommands();
    },
    onCommand: wait,
    onKept() {
      kept += 1;
      wait();
    },
    async flush() {
      // Not `if`: whoever waited for the same write may have begun the next one.
      while (running !== null) await running;
      return changed() ? start() : true;
    },
  };
}
