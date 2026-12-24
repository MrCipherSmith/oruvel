import { RUIN_NONE, RUIN_REBUILT, RUIN_RUBBLE } from "@rc/sim-core";
import { describe, expect, it } from "vitest";

import { allModelFiles, SIGN_MODELS } from "./modelTable.js";
import { idleSign, isAblazeOrRubble } from "./workSigns.js";

describe("signs of work", () => {
  it("says why a building stands idle, by the simulation's own words", () => {
    expect(idleSign("report.noRoad")).toBe("noRoad");
    expect(idleSign("report.noWorkers")).toBe("noHands");
    expect(idleSign("report.idle")).toBe("noHands");
    expect(idleSign(null)).toBeNull();
    expect(idleSign("report.store.nothing")).toBeNull();
  });

  it("puts nobody into a burning building or on its rubble", () => {
    const buildings = { burnDays: [0, 3, 0, 0], ruin: [RUIN_NONE, RUIN_NONE, RUIN_RUBBLE, RUIN_REBUILT] };
    expect([0, 1, 2, 3].map((slot) => isAblazeOrRubble(buildings, slot))).toEqual([false, true, true, false]);
  });

  it("loads every sign", () => {
    for (const file of Object.values(SIGN_MODELS)) expect(allModelFiles()).toContain(file);
  });
});
