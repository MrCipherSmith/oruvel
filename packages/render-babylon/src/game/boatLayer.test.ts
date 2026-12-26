import { describe, expect, it } from "vitest";

import { turnTowards } from "./boatLayer.js";

describe("the heading of a boat", () => {
  it("comes round by the shorter way and stops at the goal", () => {
    expect(turnTowards(0, 1, 0.25)).toBeCloseTo(0.25);
    expect(turnTowards(0, -1, 0.25)).toBeCloseTo(-0.25);
    expect(turnTowards(0.9, 1, 0.25)).toBe(1);
    // From just under half a turn to just over it: over the seam, not all the way back.
    expect(turnTowards(3, -3, 0.1)).toBeCloseTo(3.1);
    expect(turnTowards(-3, 3, 0.1)).toBeCloseTo(-3.1);
  });

  it("stays while no time passes", () => {
    expect(turnTowards(0.4, 2, 0)).toBeCloseTo(0.4);
  });
});
