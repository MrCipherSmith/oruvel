// What fingers on the map mean (the touch plan, MT-02; D_touch_upright_phone). Pure: points
// in, a list of meanings out. The router feeds it the touch pointers that went down on the
// map and applies what it answers; a mouse and a pen never come here.
//
//   one finger    lifts within a small slop of where it went down: a tap.
//                 moves farther: the ground follows it (a pan), and no tap comes any more.
//   two fingers   the ground follows the point between them (a pan), and the pair is watched
//                 for one of two things; whichever passes its threshold first is what the
//                 pair does until a finger lifts, so that the two never fight:
//                   a pinch   the distance between the fingers changed by most of the ratio
//                             between two zoom steps: one zoom step, about the point between
//                             them, and another each time it changes by that ratio again;
//                   a twist   the line between the fingers turned by a set angle: a quarter
//                             turn of the view, and another each time it turns that far again.
//                 A second finger ends the first one's chance of a tap; fingers that lift
//                 one after the other are no tap either. The finger that stays goes on
//                 moving the ground.
//   more fingers  the third and later ones are not followed.
//
// A pointer the browser takes away (a cancel) is a finger that lifted without a tap.

import { INPUT_TUNABLES, type InputTunables } from "./tunables";

export type TouchOutput =
  /** The fingers moved by this much on the screen; the ground goes with them. */
  | { readonly kind: "pan"; readonly dx: number; readonly dy: number }
  /** One zoom step: 1 nearer, -1 farther, about a screen point. */
  | { readonly kind: "zoom"; readonly direction: 1 | -1; readonly x: number; readonly y: number }
  /** A quarter turn: 1 when the fingers turned clockwise on the screen, -1 the other way. */
  | { readonly kind: "turn"; readonly direction: 1 | -1 }
  /** A finger went down and up in one place. */
  | { readonly kind: "tap"; readonly x: number; readonly y: number };

export interface TouchGestures {
  /** A finger went down. False when it is not followed (a third finger). */
  down(pointerId: number, x: number, y: number): boolean;
  move(pointerId: number, x: number, y: number): readonly TouchOutput[];
  up(pointerId: number, x: number, y: number): readonly TouchOutput[];
  /** The browser took the pointer away: no tap. */
  cancel(pointerId: number): void;
  /** Every finger is forgotten (the window lost the focus, a dialog opened). */
  reset(): void;
  has(pointerId: number): boolean;
  /** Fingers followed now: 0, 1 or 2. */
  readonly count: number;
  /** What the two fingers were found to be doing, or null before either threshold was passed. */
  readonly pair: "pinch" | "twist" | null;
}

interface Finger {
  readonly id: number;
  readonly startX: number;
  readonly startY: number;
  x: number;
  y: number;
}

const NOTHING: readonly TouchOutput[] = [];
const HALF_TURN = Math.PI;

type TouchTunables = Pick<InputTunables, "tapSlopPx" | "pinchStepRatio" | "pinchStepShare" | "twistStepDeg" | "twistMinSpanPx">;

export function createTouchGestures(overrides: Partial<TouchTunables> = {}): TouchGestures {
  const tunables: TouchTunables = { ...INPUT_TUNABLES, ...overrides };
  const fingers: Finger[] = [];
  /** The one finger may still be a tap: it has not left the slop and no other finger has come. */
  let tapPossible = false;
  /** The point the ground was last moved to: the finger, or the point between two. */
  let lastX = 0;
  let lastY = 0;
  let pair: "pinch" | "twist" | null = null;
  /** The pair when it formed, or when it last made a step: what the next step is measured from. */
  let spanAtStart = 0;
  let angleAtStart = 0;
  /** Zoom steps taken by this pair; a step is counted in units of the ratio between two zoom steps. */
  let zoomSteps = 0;

  const centre = (): { x: number; y: number } => {
    const [a, b] = fingers;
    if (a === undefined) return { x: lastX, y: lastY };
    return b === undefined ? { x: a.x, y: a.y } : { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };
  const span = (a: Finger, b: Finger): number => Math.hypot(b.x - a.x, b.y - a.y);
  const angle = (a: Finger, b: Finger): number => Math.atan2(b.y - a.y, b.x - a.x);
  /** The pair is measured anew, and the ground's point is where the fingers are: nothing jumps. */
  const settle = (): void => {
    const at = centre();
    lastX = at.x;
    lastY = at.y;
    pair = null;
    zoomSteps = 0;
    const [a, b] = fingers;
    if (a !== undefined && b !== undefined) {
      spanAtStart = span(a, b);
      angleAtStart = angle(a, b);
    }
  };
  const remove = (pointerId: number): Finger | null => {
    const index = fingers.findIndex((finger) => finger.id === pointerId);
    if (index < 0) return null;
    const [gone] = fingers.splice(index, 1);
    return gone ?? null;
  };
  /** The turn from one angle to another, in degrees, the short way round; clockwise on the screen is positive. */
  const turned = (from: number, to: number): number => {
    let delta = to - from;
    while (delta > HALF_TURN) delta -= 2 * HALF_TURN;
    while (delta < -HALF_TURN) delta += 2 * HALF_TURN;
    return (delta * 180) / HALF_TURN;
  };

  return {
    get count() {
      return fingers.length;
    },
    get pair() {
      return pair;
    },
    has: (pointerId) => fingers.some((finger) => finger.id === pointerId),

    down(pointerId, x, y) {
      if (fingers.some((finger) => finger.id === pointerId)) return true;
      if (fingers.length >= 2) return false;
      fingers.push({ id: pointerId, startX: x, startY: y, x, y });
      tapPossible = fingers.length === 1;
      settle();
      return true;
    },

    move(pointerId, x, y) {
      const finger = fingers.find((found) => found.id === pointerId);
      if (finger === undefined) return NOTHING;
      finger.x = x;
      finger.y = y;
      const [a, b] = fingers;
      if (a === undefined) return NOTHING;
      if (b === undefined) {
        if (tapPossible) {
          if (Math.hypot(x - a.startX, y - a.startY) <= tunables.tapSlopPx) return NOTHING;
          // The finger has left its place: from here on it moves the ground, and the first
          // step is the whole way it has come, so that the ground is under it at once.
          tapPossible = false;
        }
        const out: TouchOutput[] = [{ kind: "pan", dx: x - lastX, dy: y - lastY }];
        lastX = x;
        lastY = y;
        return out;
      }
      const out: TouchOutput[] = [];
      const at = centre();
      if (at.x !== lastX || at.y !== lastY) out.push({ kind: "pan", dx: at.x - lastX, dy: at.y - lastY });
      lastX = at.x;
      lastY = at.y;
      const now = span(a, b);
      // Zoom steps the fingers have spread or closed by since the pair formed, as a fraction.
      const spread = spanAtStart > 0 && now > 0 ? Math.log(now / spanAtStart) / Math.log(tunables.pinchStepRatio) : 0;
      // Fingers that nearly touch give no angle worth reading.
      const twist = Math.min(now, spanAtStart) < tunables.twistMinSpanPx ? 0 : turned(angleAtStart, angle(a, b));
      if (pair === null) {
        if (Math.abs(spread) >= tunables.pinchStepShare) pair = "pinch";
        else if (Math.abs(twist) >= tunables.twistStepDeg) pair = "twist";
      }
      if (pair === "pinch") {
        // A step is taken at `pinchStepShare` of the way to it and given back only that far
        // on the other side: a hand that trembles at the bound does not zoom in and out.
        while (spread - zoomSteps >= tunables.pinchStepShare) {
          zoomSteps += 1;
          out.push({ kind: "zoom", direction: 1, x: at.x, y: at.y });
        }
        while (spread - zoomSteps <= -tunables.pinchStepShare) {
          zoomSteps -= 1;
          out.push({ kind: "zoom", direction: -1, x: at.x, y: at.y });
        }
      } else if (pair === "twist" && Math.abs(twist) >= tunables.twistStepDeg) {
        out.push({ kind: "turn", direction: twist > 0 ? 1 : -1 });
        // The next quarter turn is measured from where the fingers are now.
        angleAtStart = angle(a, b);
      }
      return out;
    },

    up(pointerId, x, y) {
      const finger = remove(pointerId);
      if (finger === null) return NOTHING;
      const wasTap = tapPossible && fingers.length === 0 && Math.hypot(x - finger.startX, y - finger.startY) <= tunables.tapSlopPx;
      tapPossible = false;
      settle();
      return wasTap ? [{ kind: "tap", x, y }] : NOTHING;
    },

    cancel(pointerId) {
      if (remove(pointerId) === null) return;
      tapPossible = false;
      settle();
    },

    reset() {
      fingers.length = 0;
      tapPossible = false;
      pair = null;
      zoomSteps = 0;
    },
  };
}
