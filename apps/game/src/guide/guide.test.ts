// The guide of the first mission: its steps are read from the town as it stands, in any
// order, and the line is about the first step that is open.
import type { Command } from "@rc/sim-core";
import { describe, expect, it } from "vitest";

import ru from "../../../../packages/content/text/ru.json";
import { content, mapFromRows, rowPath, testSim } from "../loop/testSupport";
import { GUIDE_TUNABLES, postAsked, missionGuide, type GuideFacts } from "./guide";
import { createGroundwater, harvestMonthKey, townFacts, waterReach, type TownFacts } from "./townFacts";

const catalogue: Readonly<Record<string, string>> = ru;

const EMPTY: TownFacts = {
  roadTiles: 0, houses: 0, homes: 0, housesWithoutWater: 0, homesWithoutWater: 0, homesDry: 0, housesBeyondWells: 0, wells: 0, plots: 0, storages: 0, stalls: 0, posts: 0, fireRiskTop: 0,
  storedFood: 0, stallFood: 0, storagesWorking: 0, storagesWithRoom: 0, storagesRoomy: 0, storagesRoomyByRoad: 0,
};
const facts = (town: Partial<TownFacts>): GuideFacts => ({ town: { ...EMPTY, ...town }, lotReach: 2, wellReach: 5, harvestMonth: "calendar.month.sickle" });
const done = (town: Partial<TownFacts>): string[] => missionGuide(facts(town), false).steps.filter((step) => step.done).map((step) => step.id);

describe("the guide's steps", () => {
  it("begins with the road, and asks for no road from the valley's entry", () => {
    const guide = missionGuide(facts({}), false);
    expect(guide.steps.map((step) => step.id)).toEqual(["road", "lots", "well", "plot", "store", "post"]);
    expect(guide).toMatchObject({ current: "road", lineKey: "guide.step.road", category: "roads", dismissed: false });
    expect(done({})).toEqual([]);
    // Any road will do: the step is done by a road anywhere.
    expect(done({ roadTiles: 1 })).toEqual(["road"]);
    expect(catalogue["guide.step.road"]).not.toMatch(/вход|отмеч/i);
  });

  it("goes through the steps one line at a time", () => {
    const order: [Partial<TownFacts>, string, string][] = [
      [{ roadTiles: 9 }, "lots", "guide.step.lots"],
      [{ roadTiles: 9, houses: 4, housesWithoutWater: 4 }, "well", "guide.step.well"],
      [{ roadTiles: 9, houses: 4, wells: 1 }, "plot", "guide.step.plot"],
      [{ roadTiles: 9, houses: 4, wells: 1, plots: 1 }, "store", "guide.step.store"],
      [{ roadTiles: 9, houses: 4, wells: 1, plots: 1, storages: 1 }, "store", "guide.step.stall"],
      [{ roadTiles: 9, houses: 4, wells: 1, plots: 1, stalls: 1 }, "store", "guide.step.granary"],
      [{ roadTiles: 9, houses: 4, wells: 1, plots: 1, storages: 1, stalls: 1 }, "post", "guide.step.post"],
    ];
    for (const [town, current, lineKey] of order) {
      expect(missionGuide(facts(town), false)).toMatchObject({ current, lineKey });
    }
  });

  it("while the Council's grain waits, the store step says that it comes to the first granary, once, and what the stall does with it", () => {
    const grain = { amount: 20, good: "good.barley.name" as const };
    const withGrain = (town: Partial<TownFacts>) => missionGuide({ ...facts(town), councilGrain: grain }, false);
    const params = { amount: 20, good: { key: "good.barley.name" } };
    expect(withGrain({ roadTiles: 9, houses: 4, wells: 1, plots: 1 })).toMatchObject({ current: "store", lineKey: "guide.step.store.grain", lineParams: params });
    expect(withGrain({ roadTiles: 9, houses: 4, wells: 1, plots: 1, stalls: 1 })).toMatchObject({ current: "store", lineKey: "guide.step.granary.grain", lineParams: params });
    // A granary stands: the plain line about the stall, whether or not the grain has come yet.
    expect(withGrain({ roadTiles: 9, houses: 4, wells: 1, plots: 1, storages: 1 })).toMatchObject({ current: "store", lineKey: "guide.step.stall" });
    for (const key of ["guide.step.store.grain", "guide.step.granary.grain"]) {
      expect(catalogue[key], key).toContain("{amount}");
      expect(catalogue[key], key).toContain("{good}");
    }
  });

  it("checks steps off in whatever order the town was built", () => {
    // A watch post and a granary first, as the owner did; the line is still about the first open step.
    expect(done({ roadTiles: 5, posts: 2, storages: 1, stalls: 3 })).toEqual(["road", "store", "post"]);
    expect(missionGuide(facts({ roadTiles: 5, posts: 2, storages: 1, stalls: 3 }), false).current).toBe("lots");
    // Take the road away and its step is open again.
    expect(done({ posts: 2, storages: 1, stalls: 3 })).toEqual(["store", "post"]);
  });

  it("keeps the water step open while a well exists but does not reach every house", () => {
    const guide = missionGuide(facts({ roadTiles: 9, houses: 6, wells: 1, housesWithoutWater: 2 }), false);
    expect(guide).toMatchObject({ current: "well", lineKey: "guide.step.wellMore", lineParams: { houses: { key: "guide.span.houses", count: 2 } }, category: "water_food" });
    expect(done({ roadTiles: 9, houses: 6, wells: 1, housesWithoutWater: 0 })).toContain("well");
    // A well dug before any house counts: nothing is without water.
    expect(done({ roadTiles: 9, wells: 1 })).toContain("well");
  });

  it("does not send the player to dig a well where no well can reach", () => {
    // Every house stands far from groundwater: "dig a well near the houses" would be false.
    const far = missionGuide(facts({ roadTiles: 9, houses: 3, housesWithoutWater: 3, housesBeyondWells: 3 }), false);
    // The line asks for lots nearer the plain, so its button opens the houses, not the well (D-12).
    expect(far).toMatchObject({ current: "well", lineKey: "guide.step.wellFar", category: "homes" });
    // Some of them can be reached: the plain advice holds.
    expect(missionGuide(facts({ roadTiles: 9, houses: 3, housesWithoutWater: 3, housesBeyondWells: 1 }), false)).toMatchObject({ lineKey: "guide.step.well", category: "water_food" });
    // With a well that serves every house it could serve, the step is done; the others are the Herald's matter.
    expect(done({ roadTiles: 9, houses: 3, wells: 1, housesWithoutWater: 1, housesBeyondWells: 1 })).toContain("well");
    expect(missionGuide(facts({ roadTiles: 9, houses: 4, wells: 1, housesWithoutWater: 3, homesWithoutWater: 2, housesBeyondWells: 1 }), false)).toMatchObject({
      // The number is the number of lots whose panel says "water: no", with the lived-in ones and those beyond any well beside it.
      lineKey: "guide.step.wellMore.far", lineParams: { houses: { key: "guide.span.houses", count: 3 }, homes: 2, beyond: 1 },
    });
    expect(missionGuide(facts({ roadTiles: 9, houses: 4, wells: 1, housesWithoutWater: 2, homesWithoutWater: 1 }), false)).toMatchObject({
      lineKey: "guide.step.wellMore", lineParams: { houses: { key: "guide.span.houses", count: 2 }, homes: 1, beyond: 0 },
    });
  });

  it("says so when everything is done, and carries the dismissed flag", () => {
    const all = { roadTiles: 9, houses: 4, wells: 1, plots: 1, storages: 1, stalls: 1, posts: 1 };
    expect(missionGuide(facts(all), true)).toMatchObject({ current: null, lineKey: "guide.done", category: null, dismissed: true });
    expect(missionGuide(facts(all), true).steps.every((step) => step.done)).toBe(true);
  });

  it("has every line and step name in the catalogue", () => {
    const towns: Partial<TownFacts>[] = [{}, { roadTiles: 1 }, { roadTiles: 1, houses: 1, housesWithoutWater: 1 }, { roadTiles: 1, houses: 1, wells: 1, housesWithoutWater: 1 }];
    for (const town of towns) {
      const guide = missionGuide(facts(town), false);
      expect(catalogue[guide.lineKey], guide.lineKey).toBeDefined();
      for (const step of guide.steps) expect(catalogue[step.nameKey], step.nameKey).toBeDefined();
    }
    for (const key of ["guide.step.wellFar", "guide.step.plot", "guide.step.store", "guide.step.granary", "guide.step.stall", "guide.step.post", "guide.done"]) expect(catalogue[key], key).toBeDefined();
  });
});

describe("the town's facts, from a real simulation", () => {
  const rows = Array.from({ length: 16 }, () => `${".".repeat(26)}ffff~~`);
  const build = (commands: readonly Command[]) => {
    const sim = testSim(mapFromRows("guide-test", rows));
    for (const command of commands) sim.enqueue(command);
    expect(sim.applyCommands().rejected).toEqual([]);
    return townFacts(sim.view, content, createGroundwater(sim.view, waterReach(content)));
  };
  const road: Command = { kind: "placeRoad", road: "road_dirt", path: rowPath(2, 24, 8) };

  it("counts nothing in an empty valley", () => {
    expect(build([])).toEqual(EMPTY);
  });

  it("counts roads, houses, wells and the houses no well reaches", () => {
    const town = build([
      road,
      { kind: "placeLots", building: "house_lot", x0: 4, y0: 6, x1: 5, y1: 7 },
      { kind: "placeLots", building: "house_lot", x0: 20, y0: 6, x1: 21, y1: 7 },
      { kind: "placeBuilding", building: "well", x: 22, y: 5 },
      { kind: "placeBuilding", building: "granary", x: 10, y: 9 },
      { kind: "placeBuilding", building: "food_stall", x: 14, y: 9 },
      { kind: "placeBuilding", building: "watch_post", x: 16, y: 9 },
    ]);
    // The lot in the west has no water, and stands too far from the plain for any well.
    expect(town).toMatchObject({ roadTiles: 23, houses: 2, homes: 0, wells: 1, housesWithoutWater: 1, housesBeyondWells: 1, storages: 1, stalls: 1, posts: 1, plots: 0, storedFood: 0 });
  });

  it("reads the reach of a well and the month of the harvest from the content", () => {
    expect(waterReach(content)).toBe(content.buildings.find((kind) => kind.id === "well")?.water?.radius);
    expect(harvestMonthKey(content)).toBe("calendar.month.sickle");
  });
});

describe("the watch post does not wait for the steps before it (browser round 1, efficiency player D-1)", () => {
  const MARK = 60;
  it("asks for a watch post once the highest fire risk reaches the asking level in a town without one", () => {
    expect(GUIDE_TUNABLES.postAskPercentOfMark).toBe(50);
    expect(postAsked({ posts: 0, fireRiskTop: 29 }, MARK)).toBe(false);
    expect(postAsked({ posts: 0, fireRiskTop: 30 }, MARK)).toBe(true);
    expect(postAsked({ posts: 1, fireRiskTop: 90 }, MARK)).toBe(false);
    // A town in which nothing can burn is never asked.
    expect(postAsked({ posts: 0, fireRiskTop: 0 }, 0)).toBe(false);
  });

  it("the post becomes the current step although water, plot and stores are still open, and the line carries the risk", () => {
    const town = { roadTiles: 9, houses: 6, wells: 1, housesWithoutWater: 2, fireRiskTop: 32 };
    expect(missionGuide(facts(town), false).current).toBe("well");
    const asked = missionGuide({ ...facts(town), fire: { risk: 32, cap: 100 } }, false);
    expect(asked).toMatchObject({ current: "post", lineKey: "guide.step.post.risk", lineParams: { risk: 32, cap: 100 }, category: "care" });
    // With a post the order is the usual one again.
    expect(missionGuide({ ...facts({ ...town, posts: 1 }), fire: { risk: 32, cap: 100 } }, false).current).toBe("well");
    expect(catalogue["guide.step.post.risk"]).toBeDefined();
  });

  it("the well step says how near the plain groundwater lies", () => {
    const guide = missionGuide({ ...facts({ roadTiles: 9, houses: 6, wells: 1, housesWithoutWater: 2 }), groundwaterNear: 4 }, false);
    expect(guide.lineParams).toMatchObject({ near: { key: "guide.span.tiles", count: 4 } });
    for (const key of ["guide.step.wellMore", "guide.step.wellMore.far"]) expect(catalogue[key], key).toContain("{near}");
  });
});
