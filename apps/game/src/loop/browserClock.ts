// The only place where the game reads the wall clock and asks the browser for frames
// (architecture "Game loop": "The wall clock exists only here"). Everything else takes a
// `LoopClock` and a `FrameScheduler`, so it can be tested with a fake pair.

import type { FrameScheduler, LoopClock } from "./gameLoop";

export const browserClock: LoopClock = {
  now: () => performance.now(),
};

export const browserFrames: FrameScheduler = {
  request: (callback) => requestAnimationFrame(callback),
  cancel: (handle) => {
    cancelAnimationFrame(handle);
  },
};
