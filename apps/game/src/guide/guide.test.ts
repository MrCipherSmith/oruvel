// The guide of the first mission: its steps are read from the town as it stands, in any
// order, and the line is about the first step that is open.
import type { Command } from "@rc/sim-core";
import { describe, expect, it } from "vitest";

import en from "../../../../packages/content/text/en.json";
import ru from "../../../../packages/content/text/ru.json";
import { content, mapFromRows, rowPath, testSim } from "../loop/testSupport";
import { createDoneFold, GUIDE_TUNABLES, postAsked, missionGuide, type GuideFacts } from "./guide";
import { goalFields } from "./townSteps";
import { createGroundwater, harvestMonthKey, townFacts, waterReach, type TownFacts } from "./townFacts";

const catalogue: Readonly<Record<string, string>> = ru;

const EMPTY: TownFacts = {
  roadTiles: 0, houses: 0, homes: 0, housesWithoutWater: 0, homesWithoutWater: 0, homesDry: 0, housesBeyondWells: 0, homesWellCouldServe: 0,
  room: { watered: 0, dryLots: 0, dryLotsBeyond: 0, emptyDryLots: 0 }, wells: 0, plots: 0, storages: 0, stalls: 0, posts: 0, fireRiskTop: 0,
  storedFood: 0, stallFood: 0, storagesWorking: 0, storagesWithRoom: 0, storagesRoomy: 0, storagesRoomyByRoad: 0, fieldTiles: 0, fieldFeeds: 0, coming: 0, standing: new Map(), offRoad: new Map(),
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

  it("the first step already sends the town to the plain and says where the plain lies from the view (decision D_food_and_fields)", () => {
    const first = missionGuide({ ...facts({}), where: "guide.where.left" }, false);
    expect(first).toMatchObject({ current: "road", lineKey: "guide.step.road", lineParams: { reach: { key: "guide.span.tiles", count: 2 }, where: { key: "guide.where.left" } } });
    // Without a view to speak of the gap is empty, not a key; and while the line still says how the view is moved, it is empty too.
    expect(missionGuide(facts({}), false).lineParams).toMatchObject({ where: "" });
    expect(missionGuide({ ...facts({}), where: "guide.where.left", moveHint: true }, false).lineParams).toMatchObject({ where: "" });
    for (const texts of [catalogue, en as Record<string, string>]) expect(texts["guide.step.road"]).toContain("{where}");
    expect(catalogue["guide.step.road"]).toContain("пойм");
  });

  it("browser round 2, first-time player D-1: plots that all lie where the flood seldom comes leave the plot step open, with the reason; one plot on sure ground closes it", () => {
    const town = { roadTiles: 9, houses: 4, wells: 1, plots: 9 };
    const high = missionGuide({ ...facts(town), plotsOnSureGround: 0, plotReach: 2 }, false);
    expect(high).toMatchObject({ current: "plot", lineKey: "guide.step.plot.high", lineParams: { count: 9, reach: { key: "guide.span.tiles", count: 2 } } });
    expect(high.steps.find((step) => step.id === "plot")?.done).toBe(false);
    const sure = missionGuide({ ...facts(town), plotsOnSureGround: 1, plotReach: 2 }, false);
    expect(sure.steps.find((step) => step.id === "plot")?.done).toBe(true);
    expect(sure.current).toBe("store");
    // A city without a flood to speak of (the count is not known) keeps the old rule: a plot is a plot.
    expect(missionGuide(facts(town), false).steps.find((step) => step.id === "plot")?.done).toBe(true);
    // The step says how near a path must be, and both catalogues name the marks the plot tool lays.
    expect(missionGuide({ ...facts({ roadTiles: 9, houses: 4, wells: 1 }), plotReach: 2 }, false)).toMatchObject({ lineKey: "guide.step.plot", lineParams: { reach: { key: "guide.span.tiles", count: 2 } } });
    // With the residents the mission asks for, the step says how many fields they need: 250 want five, 700 want 12 to 14.
    expect(missionGuide({ ...facts({ roadTiles: 9, houses: 4, wells: 1 }), goalPeople: 250 }, false)).toMatchObject({ lineKey: "guide.step.plot.goal", lineParams: { people: 250, fields: { key: "guide.span.fields", count: 5 } } });
    expect(goalFields(700)).toEqual({ key: "guide.fields.range", params: { from: 12, to: 14 } });
    for (const key of ["guide.step.plot", "guide.step.plot.goal", "guide.step.plot.high"]) {
      expect(catalogue[key], key).toMatch(/сплошн\S+( бел\S+)? метк/);
      expect((en as Record<string, string>)[key], key).toMatch(/filled( white)? marks/);
    }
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

  it("round 3, D-6: a piece of path in the desert does not tick the first step; the line then says why", () => {
    expect(missionGuide({ ...facts({ roadTiles: 1 }), roadByPlain: false }, false)).toMatchObject({ current: "road", lineKey: "guide.step.road.far", category: "roads" });
    expect(missionGuide({ ...facts({ roadTiles: 1 }), roadByPlain: true }, false).current).toBe("lots");
    expect(missionGuide({ ...facts({}), roadByPlain: false }, false).lineKey).toBe("guide.step.road");
  });

  it("round 3: while famine is counted the line is about what is missing, before the watch post and before every other step", () => {
    const grown = { roadTiles: 9, houses: 40, wells: 2, plots: 6, storages: 1, stalls: 3, fireRiskTop: 60 };
    const fire = { risk: 60, cap: 100 };
    expect(missionGuide({ ...facts(grown), fire }, false)).toMatchObject({ current: "post", lineKey: "guide.step.post.risk" });
    const starving = missionGuide({ ...facts(grown), fire, lack: { step: "store", key: "report.supply.apart" } }, false);
    expect(starving).toMatchObject({ current: "store", lineKey: "report.supply.apart", category: "stores_trade" });
    expect(starving.steps.find((step) => step.id === "store")?.done).toBe(false);
    // Nothing else is open, and the guide is still not finished.
    expect(missionGuide({ ...facts({ ...grown, posts: 1 }), lack: { step: "plot", key: "town.missing.food", params: { month: "x" } } }, false)).toMatchObject({ current: "plot", lineParams: { month: "x" } });
    // A step that was never done keeps its own words: they say what to build.
    expect(missionGuide({ ...facts({ ...grown, stalls: 0 }), fire, lack: { step: "store", key: "town.missing.stall" } }, false)).toMatchObject({ current: "store", lineKey: "guide.step.stall" });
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

  it("keeps the water step open while a well exists but does not reach every lived-in house", () => {
    const guide = missionGuide(facts({ roadTiles: 9, houses: 6, wells: 1, housesWithoutWater: 2, homesWithoutWater: 1, homesWellCouldServe: 1 }), false);
    expect(guide).toMatchObject({ current: "well", lineKey: "guide.step.wellMore", lineParams: { houses: { key: "guide.span.houses", count: 2 } }, category: "water_food" });
    expect(done({ roadTiles: 9, houses: 6, wells: 1, housesWithoutWater: 0 })).toContain("well");
    // A well dug before any house counts: nothing is without water.
    expect(done({ roadTiles: 9, wells: 1 })).toContain("well");
  });

  it("round 3, efficiency player D-2, D-5: an empty lot without water holds the step only when no place with water is free, and is told as what it is", () => {
    const town = { roadTiles: 9, houses: 9, wells: 1, housesWithoutWater: 1 };
    const room = { watered: 26, dryLots: 1, dryLotsBeyond: 0, emptyDryLots: 1 };
    // Room for 26 by the water and one lot at the edge: the next step is the plot.
    expect(missionGuide(facts({ ...town, room }), false).current).toBe("plot");
    expect(missionGuide(facts({ ...town, room: { ...room, watered: 0 } }), false)).toMatchObject({
      current: "well", lineKey: "guide.step.wellMore.empty", lineParams: { lots: { key: "guide.dryLots", count: 1 } }, category: "water_food",
    });
    // Somebody lives without water: that comes first, in its own words.
    expect(missionGuide(facts({ ...town, homesWithoutWater: 1, homesWellCouldServe: 1, room }), false)).toMatchObject({ current: "well", lineKey: "guide.step.wellMore" });
    // Lots beyond any well are no matter for a well.
    expect(done({ ...town, housesBeyondWells: 1, room: { watered: 0, dryLots: 0, dryLotsBeyond: 1, emptyDryLots: 0 } })).toContain("well");
    for (const texts of [catalogue, en as Record<string, string>]) {
      for (const form of ["one", "few", "many", "other"]) expect(texts[`guide.dryLots.${form}`], form).toContain("{count}");
      expect(texts["guide.step.wellMore.empty"]).toContain("{near}");
    }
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
    expect(missionGuide(facts({ roadTiles: 9, houses: 4, wells: 1, housesWithoutWater: 3, homesWithoutWater: 2, homesWellCouldServe: 1, housesBeyondWells: 1 }), false)).toMatchObject({
      // The number is the number of lots whose panel says "water: no", with the lived-in ones and those beyond any well beside it.
      lineKey: "guide.step.wellMore.far", lineParams: { houses: { key: "guide.span.houses", count: 3 }, homes: 2, beyond: 1 },
    });
    expect(missionGuide(facts({ roadTiles: 9, houses: 4, wells: 1, housesWithoutWater: 2, homesWithoutWater: 1, homesWellCouldServe: 1 }), false)).toMatchObject({
      lineKey: "guide.step.wellMore", lineParams: { houses: { key: "guide.span.houses", count: 2 }, homes: 1, beyond: 0 },
    });
  });

  it("says so when everything is done, and carries the dismissed flag", () => {
    const all = { roadTiles: 9, houses: 4, wells: 1, plots: 1, storages: 1, stalls: 1, posts: 1 };
    expect(missionGuide(facts(all), true)).toMatchObject({ current: null, lineKey: "guide.done", category: null, dismissed: true });
    expect(missionGuide(facts(all), true).steps.every((step) => step.done)).toBe(true);
  });

  it("folds the finished line by itself after its time, unfolds it when called back, and brings it back with a step that opens again (D_compact_top_bar)", () => {
    const all = { roadTiles: 9, houses: 4, wells: 1, plots: 1, storages: 1, stalls: 1, posts: 1 };
    const finished = missionGuide(facts(all), false);
    const open = missionGuide(facts({ ...all, posts: 0 }), false);
    const time = GUIDE_TUNABLES.doneSeconds * 1000;
    const fold = createDoneFold();
    const away = (sample: typeof finished, at: number): boolean => fold.fold(sample, at).dismissed;
    expect([away(open, 0), away(finished, 5000), away(finished, 5000 + time - 1), away(finished, 5000 + time)]).toEqual([false, false, false, true]);
    fold.calledBack(100_000);
    expect([away(finished, 100_000), away(finished, 100_000 + time)]).toEqual([false, true]);
    expect([away(open, 200_000), away(finished, 201_000)]).toEqual([false, false]);
    // A town opened with every step done says nothing new: folded from the start, and it can be called back.
    const opened = createDoneFold();
    expect(opened.fold(finished, 0).dismissed).toBe(true);
    opened.calledBack(10);
    expect(opened.fold(finished, 10).dismissed).toBe(false);
    // What the player put away stays put away.
    expect(opened.fold({ ...finished, dismissed: true }, 11).dismissed).toBe(true);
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
    const town = { roadTiles: 9, houses: 6, wells: 1, housesWithoutWater: 2, homesWithoutWater: 2, homesWellCouldServe: 2, fireRiskTop: 32 };
    expect(missionGuide(facts(town), false).current).toBe("well");
    const asked = missionGuide({ ...facts(town), fire: { risk: 32, cap: 100 } }, false);
    expect(asked).toMatchObject({ current: "post", lineKey: "guide.step.post.risk", lineParams: { risk: 32, cap: 100 }, category: "care" });
    // With a post the order is the usual one again.
    expect(missionGuide({ ...facts({ ...town, posts: 1 }), fire: { risk: 32, cap: 100 } }, false).current).toBe("well");
    expect(catalogue["guide.step.post.risk"]).toBeDefined();
  });

  it("the well step says how near the plain groundwater lies", () => {
    const guide = missionGuide({ ...facts({ roadTiles: 9, houses: 6, wells: 1, housesWithoutWater: 2, homesWithoutWater: 2, homesWellCouldServe: 2 }), groundwaterNear: 4 }, false);
    expect(guide.lineParams).toMatchObject({ near: { key: "guide.span.tiles", count: 4 } });
    for (const key of ["guide.step.wellMore", "guide.step.wellMore.far"]) expect(catalogue[key], key).toContain("{near}");
  });
});
