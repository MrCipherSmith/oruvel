import { describe, expect, it } from "vitest";

import { compileBuildingModels, loadBuildingModels, rawBuildingModels } from "./buildingModels";

const raw = rawBuildingModels as { readonly _note: string; readonly models: Readonly<Record<string, unknown>> };
const one = (model: unknown): unknown => ({ ...raw, models: { kiln: model } });

describe("the models of the buildings", () => {
  it("are read in their short and their long form", () => {
    expect(compileBuildingModels(one(["buildings/kiln"]))).toEqual({ kiln: { stages: ["buildings/kiln"], perTile: false } });
    const { kiln, flood_plot, well } = loadBuildingModels();
    expect(kiln).toEqual({ stages: ["buildings/kiln_idle", "buildings/kiln_working"], perTile: false, byHands: true });
    const grove = { stages: ["buildings/young", "buildings/grown", "buildings/bearing"], byAge: true };
    expect(compileBuildingModels(one(grove))).toEqual({ kiln: { ...grove, perTile: false } });
    expect([flood_plot?.perTile, well?.perTile]).toEqual([true, false]);
  });

  it("are refused without a note, with an unknown word, without a file, and with one look for two", () => {
    expect(() => compileBuildingModels({ ...raw, _note: "" })).toThrow("note");
    expect(() => compileBuildingModels(one({ stages: ["buildings/kiln"], tall: true }))).toThrow("tall");
    expect(() => compileBuildingModels(one([]))).toThrow("stages");
    expect(() => compileBuildingModels(one(["kiln.glb"]))).toThrow("built model");
    expect(() => compileBuildingModels(one({ stages: ["buildings/kiln"], byHands: true }))).toThrow("two looks");
    expect(() => compileBuildingModels(one({ stages: ["buildings/young", "buildings/grown"], byAge: true }))).toThrow("three looks");
  });
});
