// Shell values of the game loop and the bridge to the interface. None of them reaches the
// simulation core (API-M4, SIM-X3): they decide how often the core is stepped and how
// often the interface is told, never what a tick does. How each starting value was chosen
// is written beside it; all are provisional until the performance pass of M1-53.

export interface LoopTunables {
  /** Longest real time one frame may feed into the accumulator, in milliseconds. */
  readonly maxFrameDeltaMs: number;
  /** Most simulation steps taken in one frame; above it the game runs slower (FR-TIME-04). */
  readonly maxStepsPerFrame: number;
  /** Real time over which the effective speed is measured, in milliseconds. */
  readonly effectiveSpeedWindowMs: number;
}

export const LOOP_TUNABLES: LoopTunables = {
  // The architecture's value ("Game loop"): a frame that took longer than a quarter of a
  // second (a hidden tab, a long garbage collection) is not replayed in full afterwards.
  maxFrameDeltaMs: 250,
  // At 4x and the 100 ms tick, 10 steps cover the longest frame that counts (250 ms, four
  // frames a second): a step costs far less than a drawn frame, so a machine that draws
  // slowly still keeps the chosen speed, and only one slower than that slows the town down
  // instead of queueing work it cannot catch up on.
  maxStepsPerFrame: 10,
  // One second: long enough that the shown speed does not flicker from frame to frame,
  // short enough that the indicator follows a slow-down while the player still watches it.
  effectiveSpeedWindowMs: 1000,
};

/** The page that lives faster, for tests only (`fastPage.ts`). */
export interface FastTunables {
  /** Most page time one turn passes, in milliseconds. */
  readonly turnMs: number;
  /** Real time the turns between two frames of the browser may take, in milliseconds. */
  readonly frameBudgetMs: number;
  /** Real time between two pictures while the town runs, in milliseconds. */
  readonly drawEveryMs: number;
  /** Longest real time one frame of the browser counts for, in milliseconds. */
  readonly longestFrameMs: number;
}

export const FAST_TUNABLES: FastTunables = {
  // The longest frame the loop takes in full (`maxFrameDeltaMs`): at 4x ten ticks, a quarter of a day,
  // so nothing that looks at the town once a day misses one.
  turnMs: 250,
  // A press is answered between two batches of turns: 40 ms is felt as at once.
  frameBudgetMs: 40,
  // Two pictures a second say that the town lives; each costs the software renderer of the
  // checks as much as many days of the town.
  drawEveryMs: 500,
  // As in the loop: a tab that slept is not a town that ran.
  longestFrameMs: 250,
};

export interface BridgeTunables {
  /** Samples of simulation values per second sent to the interface (UI-M5: 4 to 10). */
  readonly sampleHz: number;
  /** Seconds a refusal message stays at the pointer (FR-UI-04). */
  readonly refusalSeconds: number;
  /** Seconds the undo chip stays after a placement (`ui.undoChipSeconds`, PRD 7.1). */
  readonly undoChipSeconds: number;
  /** Points of the year's river level curve handed to the Year Ring. */
  readonly riverCurvePoints: number;
}

export const BRIDGE_TUNABLES: BridgeTunables = {
  // 6 a second: above the floor of 4 (FR-UI-10), and a day lasts 4 s at 1x and 1 s at 4x,
  // so the date never skips a day between two samples.
  sampleHz: 6,
  // Long enough to read one short sentence twice, short enough not to cover the next try.
  refusalSeconds: 4,
  // The PRD's provisional value.
  undoChipSeconds: 20,
  // One point per four days of the 240-day year: the dial is about 72 pixels wide, so more
  // points would not change a pixel.
  riverCurvePoints: 60,
};
