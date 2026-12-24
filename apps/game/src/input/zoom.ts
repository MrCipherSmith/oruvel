// Wheel and pinch deltas into fixed zoom steps (PRD 9.3, FR-UI-16). Deltas are summed, and
// one step is taken when the sum passes `zoomStepDelta`. After a step the rest of the same
// gesture is thrown away: every further delta in that direction is discarded until the
// stream has been silent for `zoomSettleMs`, so one flick with its long inertial tail
// moves exactly one step. A delta in the other direction is a new gesture and counts at
// once. A sum that never reached a step is forgotten after the same silence, so stray
// pixels do not add up over a minute. Pure: the caller passes the time.

import type { InputTunables } from "./tunables";

export interface ZoomAccumulator {
  /**
   * Feeds one delta (CSS pixels; negative = wheel forward or fingers apart = nearer).
   * Returns the zoom step to take now: 1 nearer, -1 farther, 0 none.
   */
  feed(delta: number, nowMs: number): 1 | -1 | 0;
  reset(): void;
}

export function createZoomAccumulator(tunables: Pick<InputTunables, "zoomStepDelta" | "zoomSettleMs">): ZoomAccumulator {
  let sum = 0;
  let lastMs = Number.NEGATIVE_INFINITY;
  /** Sign of the gesture whose step was already taken, or 0. */
  let spent = 0;
  return {
    feed(delta, nowMs) {
      if (delta === 0 || !Number.isFinite(delta)) return 0;
      if (nowMs - lastMs >= tunables.zoomSettleMs) {
        sum = 0;
        spent = 0;
      }
      lastMs = nowMs;
      const sign = delta < 0 ? -1 : 1;
      if (spent === sign) return 0;
      if (spent !== 0 || (sum !== 0 && Math.sign(sum) !== sign)) {
        spent = 0;
        sum = 0;
      }
      sum += delta;
      if (Math.abs(sum) < tunables.zoomStepDelta) return 0;
      sum = 0;
      spent = sign;
      return sign < 0 ? 1 : -1;
    },
    reset() {
      sum = 0;
      spent = 0;
      lastMs = Number.NEGATIVE_INFINITY;
    },
  };
}
