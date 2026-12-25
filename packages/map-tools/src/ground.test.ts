import { describe, expect, it } from "vitest";
import { decodeMap } from "./codec";
import { measureGround } from "./ground";
import type { FootprintAsk, GroundRules } from "./ground";
import { TERRAIN } from "./model";
import type { MapData } from "./model";
import { copyMap, frozenMapFiles, handMap } from "./test-support";

const RULES: GroundRules = { groundwaterDistance: 8, groundwaterTerrain: ["river", "floodplain", "marsh"], wellReach: 5 };
const LOT: FootprintAsk = { id: "lot", w: 2, h: 2 };

function frozen(folder: string): MapData {
  const files = frozenMapFiles(folder);
  const loaded = decodeMap(files.json, files.layers);
  if (!loaded.ok) throw new Error(loaded.reason);
  return loaded.value.map;
}

describe("room for buildings", () => {
  it("counts places on a map laid out by hand", () => {
    // Land from x = 16 to 31; x = 16 is the low bank, one step lower. Groundwater reaches x = 23, a well there x = 28.
    const report = measureGround(handMap(), RULES, [LOT]);
    expect(report.wellTiles).toBe(8 * 32);
    expect(report.footprints).toEqual([{
      id: "lot", positions: 15 * 31, level: 14 * 31, overGroundwater: 8 * 31, levelOverGroundwater: 7 * 31, servable: 13 * 31, levelServable: 12 * 31,
    }]);
  });

  it("takes only land and keeps a site rule", () => {
    const map = copyMap(handMap());
    map.layers.terrain[5 * 32 + 25] = TERRAIN.rock;
    expect(measureGround(map, RULES, [LOT]).footprints[0]?.positions).toBe(15 * 31 - 4);
    // Clay lies on x 20 to 22, y 10 to 11: a 2x2 building touches it from x 18 to 23 and y 8 to 12.
    const pit: FootprintAsk = { ...LOT, id: "pit", site: { resources: ["clay"], terrain: [], distance: 1 } };
    expect(measureGround(handMap(), RULES, [pit]).footprints[0]?.positions).toBe(6 * 5);
    const nowhere: FootprintAsk = { ...LOT, site: { resources: ["amber"], terrain: ["marsh"], distance: 3 } };
    expect(measureGround(handMap(), RULES, [nowhere]).footprints[0]?.positions).toBe(0);
    const granary: FootprintAsk = { id: "granary", w: 2, h: 3 };
    expect(measureGround(handMap(), RULES, [granary]).footprints[0]?.positions).toBe(15 * 30);
  });

  it("gives the numbers the played sessions of mission 1 were judged by (D_food_and_fields)", () => {
    const report = measureGround(frozen("m01_first_furrow"), RULES, [LOT, { id: "granary", w: 2, h: 3 }]);
    expect(report.wellTiles).toBe(854);
    expect(report.footprints[0]).toMatchObject({ servable: 1345, levelServable: 785, levelOverGroundwater: 343 });
    expect(report.footprints[1]).toMatchObject({ servable: 1323, levelServable: 692 });
  });
});
