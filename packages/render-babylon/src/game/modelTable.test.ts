import { loadBaseContent, loadViewSigns, MISSIONS } from "@rc/content";
import { loadMission2Content } from "@rc/content/mission-2";
import { describe, expect, it } from "vitest";

import { PATH_PIECE_ORDER } from "./groundMath.js";
import { allModelFiles, BUILDING_MODELS, buildingModelFile, buildingStage, FALLBACK_ROAD, groveStage, modelFilesFor, PROP_MODELS, RAMP_MODELS, ROAD_MODELS, rubbleModelFile, secondBuild } from "./modelTable.js";

const missions = await Promise.all(MISSIONS.map(async (mission) => ({ id: mission.id, content: await mission.content() })));

describe("model table", () => {
  it("lists every file once", () => {
    const files = allModelFiles();
    expect(new Set(files).size).toBe(files.length);
    for (const spec of Object.values(BUILDING_MODELS)) {
      for (const file of spec.stages) {
        expect(files).toContain(file);
      }
    }
  });

  it("has one file per path piece for every road kind, and a fallback road that exists", () => {
    for (const pieces of Object.values(ROAD_MODELS)) {
      expect(pieces.length).toBe(PATH_PIECE_ORDER.length);
    }
    expect(ROAD_MODELS[FALLBACK_ROAD]).toBeDefined();
  });

  it.each(missions)("has a model for every building kind and road in the data of $id", ({ content }) => {
    for (const kind of content.buildings) expect(BUILDING_MODELS[kind.id], kind.id).toBeDefined();
    for (const road of content.roads) {
      expect(ROAD_MODELS[road.id], road.id).toBeDefined();
      expect(RAMP_MODELS[road.id], road.id).toBeDefined();
    }
  });

  it("asks a mission for its own models and no others", () => {
    const first = modelFilesFor(loadBaseContent());
    const second = modelFilesFor(loadMission2Content());
    for (const file of ["buildings/kiln_idle", "buildings/goods_yard_full", "ground/road_paved_ramp", "props/push_cart_clay", "buildings/rubble_4x4", "buildings/mender_yard_idle", "props/home_sickbed"]) {
      expect(first).not.toContain(file);
      expect(second).toContain(file);
    }
    expect(second.every((file) => allModelFiles().includes(file))).toBe(true);
  });

  it("picks the stage by the building's state and holds it to the last stage", () => {
    expect(buildingModelFile("house_lot", 0)?.file).toBe(BUILDING_MODELS["house_lot"]?.stages[0]);
    expect(buildingModelFile("house_lot", 1)?.file).toBe(BUILDING_MODELS["house_lot"]?.stages[1]);
    expect(buildingModelFile("house_lot", 99)?.file).toBe(BUILDING_MODELS["house_lot"]?.stages.at(-1));
    expect(buildingModelFile("house_lot", -3)?.file).toBe(BUILDING_MODELS["house_lot"]?.stages[0]);
    expect(buildingModelFile("flood_plot", 0)?.perTile).toBe(true);
  });

  it("shows a grove young, then grown, and with fruit in the months up to the picking once it bears", () => {
    const picking = 7;
    const looks = (age: number, bears: boolean): number[] => [3, 4, 5, 6, 7, 8].map((month) => groveStage({ age, bears, nextMonth: picking }, month));
    expect(looks(0, false)).toEqual([0, 0, 0, 0, 0, 0]);
    expect(looks(1, false)).toEqual([1, 1, 1, 1, 1, 1]);
    expect(looks(2, true)).toEqual([1, 1, 2, 2, 2, 1]);
  });

  it("answers null for a kind without a model, which is then drawn as a fallback box", () => {
    expect(buildingModelFile("no_such_kind", 0)).toBeNull();
    expect(PROP_MODELS["no_such_decor"]).toBeUndefined();
  });
});

describe("rubble", () => {
  it.each(missions)("has a model for every footprint a building of $id that burns can have, and the loader fetches it", ({ content }) => {
    const burning = content.buildings.filter((kind) => kind.fireRisePerMonth > 0);
    expect(burning.length).toBeGreaterThan(0);
    for (const kind of burning) {
      const file = rubbleModelFile(kind.w, kind.h);
      expect(file, kind.id).not.toBeNull();
      expect(allModelFiles()).toContain(file);
      expect(modelFilesFor(content), kind.id).toContain(file);
    }
  });

  it("is not there for a footprint no building has", () => {
    expect(rubbleModelFile(5, 4)).toBeNull();
  });
});

describe("building stages", () => {
  const plot = { first: 3, harvest: 7 };
  const facts = { state: 0, tier: 0, month: 0, residents: 0, arriving: 0, stockPercent: 0, works: true };
  const fileOf = (kind: string, stage: number): string => buildingModelFile(kind, stage)?.file ?? "";
  it("draws a house by its tier, with one of two builds in tiers 3 and 4", () => {
    const file = (tier: number, second: boolean): string => fileOf("house_lot", buildingStage("house", { ...facts, tier, residents: 5, secondBuild: second }, null));
    const named = (...builds: string[]): string[] => builds.map((build) => `buildings/house_lot_tier${build}`);
    expect([0, 1, 2, 3, 4, 5].map((tier) => file(tier, false))).toEqual(named("1", "2", "3", "4", "5", "5"));
    expect([0, 1, 2, 3, 4, 5].map((tier) => file(tier, true))).toEqual(named("1", "2", "3b", "4b", "5", "5"));
    expect([6, 7].map((tier) => file(tier, false))).toEqual(["buildings/house_tier7", "buildings/house_tier7"]);
  });

  it("draws a monument by the stage of its work, and the finished one last", () => {
    const file = (siteStage: number): string => fileOf("marker_stair", buildingStage("monument", { ...facts, siteStage }, null));
    expect([0, 1, 2, 3].map(file)).toEqual(["p1", "p2", "p2", "p3"].map((stage) => `buildings/marker_stair_${stage}`));
  });

  it("chooses the build by the tile alone, and mixes every street of lots", () => {
    // Lots are two tiles wide: the streets of a town run east over every second tile.
    for (const y of [22, 23, 26, 40, 57]) {
      const street = (from: number): boolean[] => Array.from({ length: 40 }, (_, i) => secondBuild(from + 2 * i, y));
      expect(street(10)).toEqual(street(10));
      const seconds = street(10).filter(Boolean).length;
      expect(seconds, `y ${String(y)}`).toBeGreaterThan(10);
      expect(seconds, `y ${String(y)}`).toBeLessThan(30);
    }
  });

  it("draws a kind with two looks idle without hands and working with them", () => {
    for (const kind of ["kiln", "healer_hut", "steward_hall", "reckoner_office", "mender_yard"]) {
      const file = (hands: boolean): string => fileOf(kind, buildingStage("service_post", { ...facts, hands }, null, [], BUILDING_MODELS[kind]?.byHands));
      expect([file(false), file(true)]).toEqual([`buildings/${kind}_idle`, `buildings/${kind}_working`]);
    }
  });

  it("tells an empty lot, an awaited one and a home apart", () => {
    const file = (residents: number, arriving: number): string => fileOf("house_lot", buildingStage("house", { ...facts, residents, arriving }, null));
    expect(file(0, 0)).toBe("buildings/house_lot_empty");
    expect(file(0, 4)).toBe("buildings/house_lot_awaited");
    expect(file(4, 0)).toBe("buildings/house_lot_tier1");
    expect(file(2, 2)).toBe("buildings/house_lot_tier1");
    // One that was given up stands closed for a while, unless somebody is on the way.
    const closed = (arriving: number): string => fileOf("house_lot", buildingStage("house", { ...facts, arriving, closed: true }, null));
    expect(closed(0)).toBe("buildings/house_lot_tier1");
    expect(closed(4)).toBe("buildings/house_lot_awaited");
  });

  it("shows how full a store is, and goods on a stall only while it hands them out", () => {
    const levels = loadViewSigns().storeLevels;
    expect(BUILDING_MODELS["granary"]?.stages.length).toBe(levels.length + 1);
    const store = (stockPercent: number): number => buildingStage("storage", { ...facts, stockPercent }, null, levels);
    expect([0, 1, 29, 30, 65, 100].map(store)).toEqual([0, 1, 1, 2, 3, 3]);
    const stall = (stockPercent: number, works: boolean): number => buildingStage("vendor", { ...facts, stockPercent, works }, null, levels);
    expect([stall(0, true), stall(50, false), stall(1, true)]).toEqual([0, 0, 1]);
  });

  it("draws a plot bare, sown, growing and ripe through the season", () => {
    const stage = (state: number, month: number): number => buildingStage("farm_plot", { ...facts, state, month }, plot);
    expect([3, 4, 5, 6, 7].map((month) => stage(1, month))).toEqual([1, 2, 2, 3, 3]);
    expect(stage(0, 5)).toBe(0);
    expect(stage(2, 7)).toBe(0);
  });

  it("draws every other kind by its state", () => {
    expect(buildingStage("plain", { ...facts, month: 5 }, null)).toBe(0);
  });
});
