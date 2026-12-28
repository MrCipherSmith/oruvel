// Carriers who water a lot nobody lives in, too (D_water_for_empty_lots), so that a street beyond every well
// gets its first family. Off in every shipped mission, so the switch is laid over mission 2's documents here.
import { describe, expect, it } from "vitest";
import { compileContent } from "../../packages/content/src/index";
import type { ContentDb } from "../../packages/content/src/index";
import { rawMission2Content } from "../../packages/content/src/mission2";
import { days } from "./chain-town";
import { placeBuilding, slotAt } from "./dsl";
import { fillGranary, purseTown } from "./purse-town";
import type { Town } from "./town";

type Json = Record<string, unknown>;
/** Mission 2's content with fields laid over one kind. The plain of the drawn valley is wide, so the river may be 10 tiles away. */
const contentWith = (id: string, more: Json): ContentDb => compileContent({
  ...rawMission2Content,
  buildingRules: rawMission2Content.buildingRules.map((file) => {
    const rules = file as { kinds: Json[] };
    return { ...rules, kinds: rules.kinds.map((kind) => (kind["id"] === id ? { ...kind, ...more } : kind)) };
  }),
});
const RIVER = { site: { resources: [], terrain: ["river"], distance: 10 } };
const plainRule = contentWith("carrier_station", RIVER);
const wateringLots = contentWith("carrier_station", { ...RIVER, watersEmptyLots: true });

/** The town of the purse scenarios with a full granary, grown until it "has stood"; then a station, and one lot that only its carrier passes. */
const STATION = [32, 5] as const;
const FAR = [4, 5] as const;
const month = 24;
function town(db: ContentDb): Town {
  const made = purseTown({ startFunds: 9000 }, { hall: false, reckoner: false }, 11, db);
  for (let m = 0; m < 14 && made.view.city().population < 70; m++) {
    fillGranary(made);
    made.run(made.view.tick + days(month));
  }
  expect(made.view.city().population).toBeGreaterThanOrEqual(60);
  expect(made.order(placeBuilding("carrier_station", STATION[0], STATION[1]), placeBuilding("house_lot", FAR[0], FAR[1]))).toEqual([]);
  fillGranary(made);
  return made;
}
const far = (made: Town) => made.view.house(slotAt(made.view, FAR[0], FAR[1]));
/** Runs day by day, the granary kept full, until `until` holds or the days are over. */
function daily(made: Town, most: number, until: () => boolean = () => false): void {
  for (let d = 0; d < most && !until(); d++) {
    made.run(made.view.tick + days(1));
    if (d % month === 0) fillGranary(made);
  }
}

describe("water carried to an empty lot", () => {
  it("is not counted by the rule of the shipped missions: nobody moves in", () => {
    const made = town(plainRule);
    daily(made, 6 * month);
    expect(far(made)).toMatchObject({ residents: 0, waterLevel: 0 });
  });

  it("stays over the turn of a month and brings the first family", () => {
    const made = town(wateringLots);
    let watered = 0;
    let lost = 0;
    daily(made, 6 * month, () => {
      if ((far(made)?.waterLevel ?? 0) > 0) watered += 1;
      else if (watered > 0) lost += 1;
      return (far(made)?.residents ?? 0) > 0;
    });
    expect(watered).toBeGreaterThan(0);
    expect(lost).toBe(0);
    expect(far(made)?.residents).toBeGreaterThan(0);
  });

  it("runs out when the carrier comes no more", () => {
    const made = town(wateringLots);
    daily(made, 6 * month, () => (far(made)?.waterLevel ?? 0) > 0);
    expect(far(made)).toMatchObject({ waterLevel: 2, residents: 0 });
    expect(made.order({ kind: "demolishArea", x0: STATION[0], y0: STATION[1], x1: STATION[0] + 1, y1: STATION[1] + 1 })).toEqual([]);
    daily(made, 31, () => (far(made)?.waterLevel ?? 0) === 0);
    expect(far(made)?.waterLevel).toBe(0);
  });

  it("goes on after a save exactly as without it", () => {
    const made = town(wateringLots);
    made.run(made.view.tick + days(20));
    const again = made.fork();
    made.run(made.view.tick + days(48));
    again.run(made.view.tick);
    expect(again.sim.hash()).toBe(made.sim.hash());
  });

  it("is refused for a kind that carries no water", () => {
    expect(() => contentWith("healer_hut", { watersEmptyLots: true })).toThrow(/watersEmptyLots/);
  });
});
