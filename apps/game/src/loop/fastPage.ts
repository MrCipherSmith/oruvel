// Time for tests (`debug=1&fast=<n>`, D_fast_mode_for_tests): the whole page lives n times as
// fast while the town runs. No player is offered it, and nothing of it reaches the rules: a tick
// is the same tick, and the same commands at the same ticks give the same hash.
//
// How. The loop, the bridge and the Herald are not told of it. They are given another clock and
// another scheduler: between two frames of the browser the page takes as many TURNS as n asks for
// and the time allows, and each turn moves the clock by a quarter of a second at most, which is
// the longest frame the loop knows. So the town goes through exactly the frames it would have at
// 4x on a machine that draws four pictures a second, only one after the other: the Herald
// looks at every day, a card folds after its own time, a month is settled as ever. Raising the
// speed itself would not do: the Herald looks once a frame, and would miss days.
//
// A picture costs far more than a turn, so it is drawn now and then while the town runs, and at the
// usual rate while it stands: whoever decides has the full picture.

import type { FrameScheduler, LoopClock } from "./gameLoop";
import { FAST_TUNABLES, type FastTunables } from "./tunables";

export interface FastPageOptions {
  /** The real pair. */
  readonly clock: LoopClock;
  readonly scheduler: FrameScheduler;
  /** How many times as fast the page lives while the town runs. */
  readonly factor: number;
  /** Pictures while the town runs; false draws only the standing town. */
  readonly draws: boolean;
  /** Whether the town's clock runs. While it stands the page's time is the real time. */
  readonly running: () => boolean;
  readonly tunables?: Partial<FastTunables>;
}

export interface FastPage {
  /** The page's time. */
  readonly clock: LoopClock;
  readonly scheduler: FrameScheduler;
  /** Whether this turn of a running town is one to draw. */
  readonly drawsNow: () => boolean;
  /**
   * True in the turns that nobody sees: all but the last before the browser gets the page back. That one
   * passes no time and is there for what only has to be right when it is looked at (the interface's numbers).
   */
  readonly unseen: () => boolean;
  /** Turns taken and frames of the browser used since the start: what a measurement divides. */
  readonly counts: () => { readonly turns: number; readonly frames: number; readonly realMs: number };
}

export function createFastPage(options: FastPageOptions): FastPage {
  const { clock, scheduler, running } = options;
  const tunables: FastTunables = { ...FAST_TUNABLES, ...options.tunables };
  if (!(options.factor >= 1)) throw new Error("the fast page needs a factor of 1 or more");

  let pageNow = clock.now();
  let lastReal = pageNow;
  let drawnReal = Number.NEGATIVE_INFINITY;
  let drawing = true;
  let unseen = false;
  let waiting: (() => void) | null = null;
  let handle: number | null = null;
  let inTurns = false;
  let turns = 0;
  let frames = 0;
  const startReal = pageNow;

  const turn = (ms: number, draw: boolean, seen: boolean): void => {
    pageNow += ms;
    drawing = draw;
    unseen = !seen;
    turns += 1;
    const callback = waiting;
    waiting = null;
    // It asks for the next turn itself, as it asks a browser for the next frame.
    callback?.();
  };

  const onFrame = (): void => {
    handle = null;
    frames += 1;
    const real = clock.now();
    const passed = Math.max(0, real - lastReal);
    lastReal = real;
    inTurns = true;
    try {
      if (!running()) {
        turn(passed, true, true);
      } else {
        const draw = options.draws && real - drawnReal >= tunables.drawEveryMs;
        if (draw) drawnReal = real;
        // What a slow machine cannot live through is dropped, as the loop drops it: the page is slower then.
        let owed = Math.min(passed, tunables.longestFrameMs) * options.factor;
        const until = real + tunables.frameBudgetMs;
        for (let first = true; first || (owed > 0 && waiting !== null && running() && clock.now() < until); first = false) {
          const step = Math.min(owed, tunables.turnMs);
          owed -= step;
          turn(step, false, false);
        }
        turn(0, draw, true);
      }
    } finally {
      inTurns = false;
      ask();
    }
  };
  const ask = (): void => {
    if (waiting !== null && handle === null) handle = scheduler.request(onFrame);
  };

  return {
    clock: { now: () => pageNow },
    scheduler: {
      request(callback) {
        waiting = callback;
        if (!inTurns) ask();
        return 1;
      },
      cancel() {
        waiting = null;
        if (handle !== null) scheduler.cancel(handle);
        handle = null;
      },
    },
    drawsNow: () => drawing,
    unseen: () => unseen,
    counts: () => ({ turns, frames, realMs: clock.now() - startReal }),
  };
}
