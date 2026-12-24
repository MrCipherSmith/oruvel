// What fingers on the map mean: sequences of points in, pans, zoom steps, quarter turns and
// taps out. No browser and no clock: the recogniser reads positions only.
import { describe, expect, it } from "vitest";

import { createTouchGestures, type TouchOutput } from "./touchGestures";
import { INPUT_TUNABLES } from "./tunables";

const show = (outputs: readonly TouchOutput[]): string[] =>
  outputs.map((output) => {
    if (output.kind === "pan") return `pan ${output.dx},${output.dy}`;
    if (output.kind === "zoom") return `zoom ${output.direction} at ${output.x},${output.y}`;
    if (output.kind === "turn") return `turn ${output.direction}`;
    return `tap ${output.x},${output.y}`;
  });

/** A point on a circle about (200, 300), `degrees` clockwise on the screen from "to the right". */
const around = (radius: number, degrees: number): [number, number] => {
  const angle = (degrees * Math.PI) / 180;
  return [200 + radius * Math.cos(angle), 300 + radius * Math.sin(angle)];
};

describe("one finger", () => {
  it("taps when it lifts where it went down, and within the slop of it", () => {
    const touch = createTouchGestures();
    expect(touch.down(1, 100, 100)).toBe(true);
    expect(show(touch.up(1, 100, 100))).toEqual(["tap 100,100"]);
    touch.down(2, 50, 50);
    // It rolled a little: nothing moves, and it is still a tap.
    expect(show(touch.move(2, 50 + INPUT_TUNABLES.tapSlopPx, 50))).toEqual([]);
    expect(show(touch.up(2, 56, 54))).toEqual(["tap 56,54"]);
    expect(touch.count).toBe(0);
  });

  it("moves the ground once it has left the slop, the whole way at once, and taps no more", () => {
    const touch = createTouchGestures();
    touch.down(1, 100, 100);
    expect(show(touch.move(1, 104, 100))).toEqual([]);
    // Past the slop: the ground is under the finger at once, not ten pixels behind it.
    expect(show(touch.move(1, 120, 100))).toEqual(["pan 20,0"]);
    expect(show(touch.move(1, 125, 90))).toEqual(["pan 5,-10"]);
    // Back at its start it is still a pan, and lifting there is no tap.
    expect(show(touch.move(1, 100, 100))).toEqual(["pan -25,10"]);
    expect(show(touch.up(1, 100, 100))).toEqual([]);
  });

  it("gives no tap when the browser takes the pointer away", () => {
    const touch = createTouchGestures();
    touch.down(1, 100, 100);
    touch.cancel(1);
    expect(touch.count).toBe(0);
    expect(show(touch.up(1, 100, 100))).toEqual([]);
    // A cancel of a pointer that is not followed changes nothing.
    touch.down(2, 10, 10);
    touch.cancel(7);
    expect(show(touch.up(2, 10, 10))).toEqual(["tap 10,10"]);
  });
});

describe("two fingers", () => {
  it("are no tap, whichever lifts first", () => {
    for (const order of [[1, 2], [2, 1]] as const) {
      const touch = createTouchGestures();
      touch.down(1, 100, 300);
      touch.down(2, 300, 300);
      expect(touch.count).toBe(2);
      expect(show(touch.up(order[0], order[0] === 1 ? 100 : 300, 300))).toEqual([]);
      expect(show(touch.up(order[1], order[1] === 1 ? 100 : 300, 300))).toEqual([]);
      expect(touch.count).toBe(0);
    }
  });

  it("move the ground by the point between them", () => {
    const touch = createTouchGestures();
    touch.down(1, 100, 300);
    touch.down(2, 300, 300);
    // One finger moves 40 px: the middle moves 20.
    expect(show(touch.move(1, 100, 340))).toEqual(["pan 0,20"]);
    expect(show(touch.move(2, 300, 340))).toEqual(["pan 0,20"]);
    expect(touch.pair).toBeNull();
  });

  it("zoom one step each time they spread by the ratio between two steps, about the point between them", () => {
    const touch = createTouchGestures();
    touch.down(1, 100, 300);
    touch.down(2, 300, 300);
    // 200 px apart. A fifth wider is not yet a step.
    expect(show(touch.move(2, 340, 300))).toEqual(["pan 20,0"]);
    expect(touch.pair).toBeNull();
    // 1.3 times as far apart: past 0.6 of the way to the next step.
    expect(show(touch.move(2, 360, 300))).toEqual(["pan 10,0", "zoom 1 at 230,300"]);
    expect(touch.pair).toBe("pinch");
    // Resting there, and trembling, takes no second step and gives none back.
    expect(show(touch.move(2, 356, 300))).toEqual(["pan -2,0"]);
    expect(show(touch.move(2, 362, 300))).toEqual(["pan 3,0"]);
    // 1.5 x 1.3 times as far apart: the second step.
    expect(show(touch.move(2, 490, 300))).toEqual(["pan 64,0", "zoom 1 at 295,300"]);
    // Closing again: a step back only when the fingers have come well under the last bound.
    expect(show(touch.move(2, 460, 300)).filter((line) => line.startsWith("zoom"))).toEqual([]);
    expect(show(touch.move(2, 430, 300)).filter((line) => line.startsWith("zoom"))).toEqual(["zoom -1 at 265,300"]);
  });

  it("zoom out when they close, and take two steps at once when the hand moved that far between two events", () => {
    const touch = createTouchGestures();
    touch.down(1, 0, 300);
    touch.down(2, 400, 300);
    expect(show(touch.move(2, 150, 300)).filter((line) => line.startsWith("zoom"))).toEqual(["zoom -1 at 75,300", "zoom -1 at 75,300"]);
  });

  it("turn the view a quarter when the line between them has turned far enough, and again after as much again", () => {
    const touch = createTouchGestures();
    touch.down(1, ...around(100, 180));
    touch.down(2, ...around(100, 0));
    const step = INPUT_TUNABLES.twistStepDeg;
    // Both fingers go round the middle: nothing spreads, the middle stays.
    const turnTo = (degrees: number): string[] => [...show(touch.move(1, ...around(100, 180 + degrees))), ...show(touch.move(2, ...around(100, degrees)))];
    expect(turnTo(step - 5).filter((line) => !line.startsWith("pan"))).toEqual([]);
    expect(touch.pair).toBeNull();
    expect(turnTo(step + 1).filter((line) => !line.startsWith("pan"))).toEqual(["turn 1"]);
    expect(touch.pair).toBe("twist");
    // Holding still turns no further.
    expect(turnTo(step + 2).filter((line) => !line.startsWith("pan"))).toEqual([]);
    // As far again: the next quarter.
    expect(turnTo(2 * step + 3).filter((line) => !line.startsWith("pan"))).toEqual(["turn 1"]);
    // And back the other way from there.
    expect(turnTo(step).filter((line) => !line.startsWith("pan"))).toEqual(["turn -1"]);
  });

  it("turn the other way for a twist against the clock", () => {
    const touch = createTouchGestures();
    touch.down(1, ...around(100, 180));
    touch.down(2, ...around(100, 0));
    touch.move(1, ...around(100, 180 - 30));
    expect(show(touch.move(2, ...around(100, -30))).filter((line) => !line.startsWith("pan"))).toEqual(["turn -1"]);
  });

  it("do one thing at a time: a pinch never turns, a twist never zooms", () => {
    const pinch = createTouchGestures();
    pinch.down(1, ...around(100, 180));
    pinch.down(2, ...around(100, 0));
    // Spread first, then swing the line far round: still a pinch.
    pinch.move(1, ...around(140, 180));
    pinch.move(2, ...around(140, 0));
    expect(pinch.pair).toBe("pinch");
    const swung = [...show(pinch.move(1, ...around(140, 230))), ...show(pinch.move(2, ...around(140, 50)))];
    expect(swung.filter((line) => line.startsWith("turn"))).toEqual([]);

    const twist = createTouchGestures();
    twist.down(1, ...around(100, 180));
    twist.down(2, ...around(100, 0));
    twist.move(1, ...around(100, 210));
    twist.move(2, ...around(100, 30));
    expect(twist.pair).toBe("twist");
    // Then spread to twice the distance: still a twist.
    const spread = [...show(twist.move(1, ...around(200, 210))), ...show(twist.move(2, ...around(200, 30)))];
    expect(spread.filter((line) => line.startsWith("zoom"))).toEqual([]);
  });

  it("read no angle from fingers that nearly touch", () => {
    const touch = createTouchGestures();
    touch.down(1, ...around(15, 180));
    touch.down(2, ...around(15, 0));
    touch.move(1, ...around(15, 250));
    expect(show(touch.move(2, ...around(15, 70))).filter((line) => line.startsWith("turn"))).toEqual([]);
    expect(touch.pair).toBeNull();
  });
});

describe("fingers that come and go", () => {
  it("a second finger in the middle of a pan: no jump, and the pair is measured from there", () => {
    const touch = createTouchGestures();
    touch.down(1, 100, 100);
    expect(show(touch.move(1, 150, 100))).toEqual(["pan 50,0"]);
    touch.down(2, 350, 100);
    // The middle is now at 250: the first move is measured from it, not from the finger.
    expect(show(touch.move(1, 150, 120))).toEqual(["pan 0,10"]);
    // Spreading from the 200 px they were apart zooms.
    expect(show(touch.move(2, 420, 120)).filter((line) => line.startsWith("zoom"))).toEqual(["zoom 1 at 285,120"]);
  });

  it("a second finger before the first has moved ends its chance of a tap", () => {
    const touch = createTouchGestures();
    touch.down(1, 100, 100);
    touch.down(2, 300, 100);
    expect(show(touch.up(2, 300, 100))).toEqual([]);
    // The first finger never moved, and still it is no tap.
    expect(show(touch.up(1, 100, 100))).toEqual([]);
  });

  it("the finger that stays goes on moving the ground from where it is, whichever it is", () => {
    for (const lifted of [1, 2]) {
      const touch = createTouchGestures();
      touch.down(1, 100, 300);
      touch.down(2, 300, 300);
      touch.up(lifted, lifted === 1 ? 100 : 300, 300);
      expect(touch.count).toBe(1);
      const stays = lifted === 1 ? 2 : 1;
      const x = stays === 1 ? 100 : 300;
      // No slop any more, and no jump to the lost middle.
      expect(show(touch.move(stays, x + 3, 300))).toEqual(["pan 3,0"]);
      expect(show(touch.up(stays, x + 3, 300))).toEqual([]);
    }
  });

  it("one of two is cancelled: the other pans on; a new second finger starts a new pair", () => {
    const touch = createTouchGestures();
    touch.down(1, 100, 300);
    touch.down(2, 300, 300);
    touch.move(2, 380, 300);
    expect(touch.pair).toBe("pinch");
    touch.cancel(2);
    expect(touch.pair).toBeNull();
    expect(show(touch.move(1, 110, 300))).toEqual(["pan 10,0"]);
    touch.down(3, 310, 300);
    // 200 px apart again: the same spread as before is one step, counted anew.
    expect(show(touch.move(3, 390, 300)).filter((line) => line.startsWith("zoom"))).toEqual(["zoom 1 at 250,300"]);
  });

  it("a third finger is not followed, and the first two go on", () => {
    const touch = createTouchGestures();
    touch.down(1, 100, 300);
    touch.down(2, 300, 300);
    expect(touch.down(3, 200, 400)).toBe(false);
    expect(touch.has(3)).toBe(false);
    expect(show(touch.move(3, 250, 450))).toEqual([]);
    expect(show(touch.up(3, 250, 450))).toEqual([]);
    expect(show(touch.move(2, 300, 320))).toEqual(["pan 0,10"]);
  });

  it("forgets every finger at a reset", () => {
    const touch = createTouchGestures();
    touch.down(1, 100, 300);
    touch.down(2, 300, 300);
    touch.reset();
    expect(touch.count).toBe(0);
    expect(show(touch.move(1, 150, 300))).toEqual([]);
    touch.down(5, 10, 10);
    expect(show(touch.up(5, 10, 10))).toEqual(["tap 10,10"]);
  });
});
