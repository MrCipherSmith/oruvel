import { describe, expect, it } from "vitest";

import { allModelFiles, SIGN_MODELS } from "./modelTable.js";
import { idleSign } from "./workSigns.js";

describe("signs of work", () => {
  it("says why a building stands idle, by the simulation's own words", () => {
    expect(idleSign("report.noRoad")).toBe("noRoad");
    expect(idleSign("report.noWorkers")).toBe("noHands");
    expect(idleSign("report.idle")).toBe("noHands");
    expect(idleSign(null)).toBeNull();
    expect(idleSign("report.store.nothing")).toBeNull();
  });

  it("loads every sign", () => {
    for (const file of Object.values(SIGN_MODELS)) expect(allModelFiles()).toContain(file);
  });
});
