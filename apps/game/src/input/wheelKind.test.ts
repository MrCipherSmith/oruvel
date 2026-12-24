// Telling a wheel from a surface by what a wheel event carries. The cases are what browsers
// send for each device as far as this project knows it; the last block is what the check
// browser of this repository sends for the events its tools make.
import { describe, expect, it } from "vitest";

import { INPUT_TUNABLES } from "./tunables";
import { createWheelReader, wheelSourceOf, type WheelFacts } from "./wheelKind";

const facts = (deltaY: number, more: Partial<WheelFacts> = {}): WheelFacts => ({ deltaX: 0, deltaY, deltaMode: 0, notches: null, ...more });

describe("what one wheel event says by itself", () => {
  it("lines and pages are a wheel", () => {
    expect(wheelSourceOf(facts(3, { deltaMode: 1 }), INPUT_TUNABLES)).toBe("wheel");
    expect(wheelSourceOf(facts(1, { deltaMode: 2, deltaX: 1 }), INPUT_TUNABLES)).toBe("wheel");
  });

  it("a sideways part is a surface", () => {
    expect(wheelSourceOf(facts(7, { deltaX: 3 }), INPUT_TUNABLES)).toBe("surface");
    expect(wheelSourceOf(facts(0, { deltaX: -100, notches: 0 }), INPUT_TUNABLES)).toBe("surface");
  });

  it("the legacy count: no whole notch is a surface, a whole notch that is not three times the pixels is a wheel", () => {
    // Two fingers: the count is the pixels times three.
    expect(wheelSourceOf(facts(7, { notches: -21 }), INPUT_TUNABLES)).toBe("surface");
    expect(wheelSourceOf(facts(-1.5, { notches: 4.5 }), INPUT_TUNABLES)).toBe("surface");
    // A wheel: one notch is 120, whatever pixels the system makes of it.
    expect(wheelSourceOf(facts(100, { notches: -120 }), INPUT_TUNABLES)).toBe("wheel");
    expect(wheelSourceOf(facts(-120, { notches: 120 }), INPUT_TUNABLES)).toBe("wheel");
    expect(wheelSourceOf(facts(4.000244140625, { notches: -120 }), INPUT_TUNABLES)).toBe("wheel");
    expect(wheelSourceOf(facts(300, { notches: -360 }), INPUT_TUNABLES)).toBe("wheel");
    expect(wheelSourceOf(facts(33.33, { notches: -120 }), INPUT_TUNABLES)).toBe("wheel");
  });

  it("does not decide on a whole notch that is three times the pixels, nor without a count", () => {
    expect(wheelSourceOf(facts(40, { notches: -120 }), INPUT_TUNABLES)).toBeNull();
    expect(wheelSourceOf(facts(-80, { notches: 240 }), INPUT_TUNABLES)).toBeNull();
    expect(wheelSourceOf(facts(12), INPUT_TUNABLES)).toBeNull();
    expect(wheelSourceOf(facts(12, { notches: 0 }), INPUT_TUNABLES)).toBeNull();
  });
});

describe("reading a stream of wheel events", () => {
  it("reads an event that does not decide as the one just before it", () => {
    const reader = createWheelReader(INPUT_TUNABLES);
    expect(reader.read(facts(3, { deltaX: 1, notches: -9 }), 0)).toBe("surface");
    // The inertia of a flick passes through 40 pixels an event: still the surface.
    expect(reader.read(facts(40, { notches: -120 }), 16)).toBe("surface");
    expect(reader.read(facts(80, { notches: -240 }), 32)).toBe("surface");
    // After a silence the hand may be on another device.
    expect(reader.read(facts(80, { notches: -240 }), 32 + INPUT_TUNABLES.wheelGestureGapMs)).toBe("wheel");
    expect(reader.read(facts(40, { notches: -120 }), 300)).toBe("wheel");
  });

  it("without a count, reads the first event of a movement by its size", () => {
    const reader = createWheelReader(INPUT_TUNABLES);
    expect(reader.read(facts(2), 0)).toBe("surface");
    expect(reader.read(facts(64), 16)).toBe("surface");
    expect(reader.read(facts(100), 1000)).toBe("wheel");
    expect(reader.read(facts(100), 1100)).toBe("wheel");
    reader.reset();
    expect(reader.read(facts(INPUT_TUNABLES.wheelNotchMinPx - 1), 1116)).toBe("surface");
  });

  it("an event that decides wins over the movement it comes in", () => {
    const reader = createWheelReader(INPUT_TUNABLES);
    expect(reader.read(facts(100, { notches: -120 }), 0)).toBe("wheel");
    expect(reader.read(facts(5, { deltaX: 2, notches: -15 }), 20)).toBe("surface");
  });

  it("reads the events the check browser makes: a turned wheel, and a scroll given a sideways part", () => {
    // Measured in the headless browser of `tools/shots`: every made wheel event carries one
    // notch (120) in the legacy field, whatever its pixels are.
    const reader = createWheelReader(INPUT_TUNABLES);
    expect(reader.read(facts(120, { notches: -120 }), 0)).toBe("wheel");
    expect(reader.read(facts(-100, { notches: 120 }), 500)).toBe("wheel");
    expect(reader.read(facts(7, { deltaX: 3, notches: -120 }), 1000)).toBe("surface");
  });
});
