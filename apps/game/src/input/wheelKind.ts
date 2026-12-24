// Which device a scroll came from: a wheel that turns in notches, or a surface that two
// fingers move on (a laptop's trackpad, a mouse with a touch surface). The browser does not
// say; it sends the same wheel event for both. This file reads the device from what the
// event carries, because the two want different things over a map: a notch is a zoom step,
// two fingers push the ground.
//
// What an event carries, and what is read from it, in this order:
//
//   1. Lines or pages (`deltaMode` 1 or 2): a wheel. Only a wheel is counted in lines.
//   2. A sideways part (`deltaX` not 0): a surface. A wheel turns about one axis; two fingers
//      never move in one axis exactly. (A wheel turned with Shift held is sideways too, and is
//      then moved sideways with, which is what that gesture asks for.)
//   3. The legacy notch count (`wheelDeltaY`, where the browser still fills it): a wheel's
//      notch is 120 there, so a count that is no whole multiple of 120 is a surface. A whole
//      multiple that is not three times the pixels is a wheel: for a surface the browsers
//      derive the count from the pixels, times three. A whole multiple that IS three times
//      the pixels (40, 80 pixels) can be either.
//   4. Nothing of the above decides: an event that follows another within
//      `wheelGestureGapMs` belongs to the same movement of the hand and is read as that one
//      was. The first event of a movement is a wheel from `wheelNotchMinPx` pixels up (one
//      notch is reported as 100 or 120), and a surface below (fingers start slowly).
//
// The reading can be wrong: a wheel that scrolls smoothly through its driver reports as a
// surface does. So the reading is only the "auto" value of the scroll setting, and the
// player can say "always zoom" or "always move" instead (`tunables.ts`, the game's menu).
// Pure: the caller passes the time.

import type { InputTunables } from "./tunables";

export type WheelSource = "wheel" | "surface";

export interface WheelFacts {
  readonly deltaX: number;
  readonly deltaY: number;
  /** 0 pixels, 1 lines, 2 pages, as `WheelEvent.deltaMode`. */
  readonly deltaMode: number;
  /** `WheelEvent.wheelDeltaY`, or null where the browser does not give it. */
  readonly notches: number | null;
}

type KindTunables = Pick<InputTunables, "wheelNotchUnit" | "surfaceNotchPerPx" | "wheelNotchMinPx" | "wheelGestureGapMs">;

/** What one event says by itself (rules 1 to 3), or null when it does not decide. */
export function wheelSourceOf(facts: WheelFacts, tunables: Pick<KindTunables, "wheelNotchUnit" | "surfaceNotchPerPx">): WheelSource | null {
  if (facts.deltaMode !== 0) return "wheel";
  if (facts.deltaX !== 0) return "surface";
  const notches = facts.notches;
  if (notches === null || notches === 0 || !Number.isFinite(notches)) return null;
  if (notches % tunables.wheelNotchUnit !== 0) return "surface";
  // Half a unit of slack: the pixels of a surface may come as fractions.
  return Math.abs(Math.abs(notches) - Math.abs(facts.deltaY) * tunables.surfaceNotchPerPx) > 0.5 ? "wheel" : null;
}

export interface WheelReader {
  /** The device this event came from. */
  read(facts: WheelFacts, nowMs: number): WheelSource;
  reset(): void;
}

export function createWheelReader(tunables: KindTunables): WheelReader {
  let last: WheelSource | null = null;
  let lastMs = Number.NEGATIVE_INFINITY;
  return {
    read(facts, nowMs) {
      const sameMovement = last !== null && nowMs - lastMs < tunables.wheelGestureGapMs;
      const source = wheelSourceOf(facts, tunables) ?? (sameMovement && last !== null ? last : Math.abs(facts.deltaY) >= tunables.wheelNotchMinPx ? "wheel" : "surface");
      last = source;
      lastMs = nowMs;
      return source;
    },
    reset() {
      last = null;
      lastMs = Number.NEGATIVE_INFINITY;
    },
  };
}
