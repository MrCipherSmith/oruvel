import { loadBaseContent, loadViewSigns } from "@rc/content";
import { describe, expect, it } from "vitest";

import { PATH_PIECE_ORDER } from "./groundMath.js";
import { allModelFiles, BUILDING_MODELS, buildingModelFile, buildingStage, FALLBACK_ROAD, PROP_MODELS, ROAD_MODELS, rubbleModelFile } from "./modelTable.js";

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

  it("picks the stage by the building's state and holds it to the last stage", () => {
    expect(buildingModelFile("house_lot", 0)?.file).toBe(BUILDING_MODELS["house_lot"]?.stages[0]);
    expect(buildingModelFile("house_lot", 1)?.file).toBe(BUILDING_MODELS["house_lot"]?.stages[1]);
    expect(buildingModelFile("house_lot", 99)?.file).toBe(BUILDING_MODELS["house_lot"]?.stages.at(-1));
    expect(buildingModelFile("house_lot", -3)?.file).toBe(BUILDING_MODELS["house_lot"]?.stages[0]);
    expect(buildingModelFile("flood_plot", 0)?.perTile).toBe(true);
  });

  it("answers null for a kind without a model, which is then drawn as a fallback box", () => {
    expect(buildingModelFile("no_such_kind", 0)).toBeNull();
    expect(PROP_MODELS["no_such_decor"]).toBeUndefined();
  });
});

describe("rubble", () => {
  it("has a model for every footprint a building that burns can have, and the loader fetches it", () => {
    for (const kind of loadBaseContent().buildings) {
      if (kind.fireRisePerMonth === 0) continue;
      const file = rubbleModelFile(kind.w, kind.h);
      expect(file, kind.id).not.toBeNull();
      expect(allModelFiles()).toContain(file);
    }
    expect(rubbleModelFile(5, 4)).toBeNull();
  });
});

describe("building stages", () => {
  const plot = { first: 3, harvest: 7 };
  const facts = { state: 0, tier: 0, month: 0, residents: 0, arriving: 0, stockPercent: 0, works: true };
  const fileOf = (kind: string, stage: number): string => buildingModelFile(kind, stage)?.file ?? "";
  it("draws a house by its tier", () => {
    const file = (tier: number): string => fileOf("house_lot", buildingStage("house", { ...facts, tier, residents: 5 }, null));
    expect([0, 1, 2, 3, 7].map(file)).toEqual([1, 2, 2, 4, 4].map((tier) => `buildings/house_lot_tier${String(tier)}`));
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
