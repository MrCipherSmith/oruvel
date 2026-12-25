// The frozen map of mission 2, Soku Bend (roadmap M2-27, the map part; decisions.md
// D_m2_data_and_map). As with mission 1's map, the two files are never regenerated: the first
// tests fail when a byte of them changes. The ground tests say what the map promises the
// builder of the rules: room for each kind that needs a site, and level ground by the wells.
import { readFileSync } from "node:fs";
import { loadMission2Content } from "@rc/content/mission-2";
import type { BuildingKindDef, ContentDb, MissionSpec } from "@rc/content";
import { hashBytes } from "@rc/save";
import { createSim } from "@rc/sim-core";
import { describe, expect, it } from "vitest";
import { decodeMap } from "./codec";
import type { DecodedMap } from "./codec";
import { GENERATOR_VERSION, generateMap } from "./generator/generate";
import { measureGround } from "./ground";
import type { FootprintGround } from "./ground";
import { parseGeneratorParams } from "./params";
import { joinMapForSim } from "./sim-join";
import { frozenMapFiles, missionSpec } from "./test-support";
import { validateMap } from "./validator";

const FOLDER = "m02_clay_and_reed";
const FROZEN = {
  id: "soku_bend", seed: 25, hash: "b3c4894c", jsonBytes: 4112, jsonFileHash: "075f5890", layersBytes: 63140, layersFileHash: "81c22a2a",
} as const;

const hex32 = (value: number): string => (value >>> 0).toString(16).padStart(8, "0");

function frozen(): DecodedMap {
  const files = frozenMapFiles(FOLDER);
  const decoded = decodeMap(files.json, files.layers, { expectedHash: FROZEN.hash });
  if (!decoded.ok) throw new Error(`${decoded.reason}: ${decoded.detail}`);
  return decoded.value;
}

const missionOf = (content: ContentDb): MissionSpec => content.missions[0] as MissionSpec;

describe("frozen map of mission 2", () => {
  it("is the two files that were frozen, byte for byte", () => {
    const files = frozenMapFiles(FOLDER);
    expect([files.jsonBytes.length, hex32(hashBytes(files.jsonBytes))]).toEqual([FROZEN.jsonBytes, FROZEN.jsonFileHash]);
    expect([files.layers.length, hex32(hashBytes(files.layers))]).toEqual([FROZEN.layersBytes, FROZEN.layersFileHash]);
  });

  it("is named by the mission and passes every static rule", () => {
    const { map, hash } = frozen();
    expect([map.id, map.seed, map.width, map.height]).toEqual([FROZEN.id, FROZEN.seed, 112, 112]);
    const mission = missionOf(loadMission2Content());
    expect([mission.id, mission.mapId, mission.mapHash, mission.mapWidth, mission.mapHeight]).toEqual([FOLDER, map.id, hash, 112, 112]);
    expect(validateMap(map, missionSpec("m02-soku-bend").rules).problems).toEqual([]);
  });

  it("is what its generator version makes from the parameters it records, which are the parameter file's", () => {
    const { map } = frozen();
    const recorded = parseGeneratorParams(map.generator?.params);
    expect(missionSpec("m02-soku-bend").generator).toEqual(recorded);
    if (map.generator?.version !== GENERATOR_VERSION) return;
    expect(generateMap({ id: map.id, nameKey: map.nameKey, seed: map.seed, params: recorded }).map).toEqual(map);
  });

  it("has an origin record that names both files, the seed and the hash", () => {
    const record = JSON.parse(readFileSync(new URL("../../../assets/origin-log/map-m02-soku-bend.jsonl", import.meta.url), "utf8")) as Record<string, unknown>;
    expect(record).toMatchObject({
      id: "map.soku_bend", kind: "map", seed: FROZEN.seed, licence: "own-work",
      paths: [`packages/content/data/missions/${FOLDER}/map.json`, `packages/content/data/missions/${FOLDER}/layers.bin`],
    });
    expect(JSON.stringify(record["originalityCheck"])).toContain(FROZEN.hash);
  });
});

describe("the ground of Soku Bend", () => {
  const content = loadMission2Content();
  const { map } = frozen();
  const kinds = ["house_lot", "granary", "basket_weaver", "goods_yard", "steward_hall", "carrier_station", "clay_pit", "reed_camp"];
  const names = (indices: readonly number[]) => indices.map((t) => String(content.terrain[t]?.id));
  const report = measureGround(map, {
    groundwaterDistance: content.flood.groundwaterDistance,
    groundwaterTerrain: names(content.flood.groundwaterTerrain),
    wellReach: content.buildings.find((b) => b.id === "well")?.water?.radius ?? 0,
  }, kinds.map((id) => {
    const kind = content.buildings.find((b) => b.id === id) as BuildingKindDef;
    const { site } = kind;
    return { id, w: kind.w, h: kind.h, ...(site === null ? {} : { site: { resources: site.resources, terrain: names(site.terrain), distance: site.distance } }) };
  }));
  const of = (id: string): FootprintGround => report.footprints.find((f) => f.id === id) as FootprintGround;

  it("takes a level house, granary and workshop at most places a well could serve", () => {
    // Mission 1: 785 of 1345 lots (58%) and 692 of 1323 granaries (52%), and wells on 854 tiles.
    expect(report.wellTiles).toBe(1232);
    expect(of("house_lot")).toMatchObject({ servable: 1889, levelServable: 1557 });
    expect(of("basket_weaver")).toMatchObject({ servable: 1889, levelServable: 1557 });
    expect(of("granary")).toMatchObject({ servable: 1849, levelServable: 1441 });
    expect(of("goods_yard").levelServable).toBe(1116);
    expect(of("steward_hall").levelServable).toBe(1032);
  });

  it("has room for every kind with a site rule, several times over", () => {
    expect(of("carrier_station").level).toBe(38);
    expect(of("clay_pit").level).toBe(154);
    expect(of("reed_camp").level).toBe(18);
  });
});

describe("a city on the map of mission 2", () => {
  it("runs a flood year on today's rules: the way in stays dry and the plain floods", () => {
    const content = loadMission2Content();
    const shipped = missionOf(content);
    // The core does not know the strand goal and the housing steps yet, and says so instead of playing a wrong mission.
    const whole = joinMapForSim(content, frozen(), shipped);
    if (!whole.ok) throw new Error(whole.detail);
    expect(() => createSim(whole.value.content, whole.value.map, whole.value.mission, 7)).toThrow(/mission goals\[2\]/);
    // Without them today's core can stand the map up. The line that builds those rules removes this cut.
    const known: MissionSpec = {
      ...shipped, goals: shipped.goals.filter((g) => g.kind !== "strand"), councilSteps: shipped.councilSteps.filter((s) => s.kind !== "housing_tier"),
    };
    const sim = createSim(whole.value.content, whole.value.map, known, 7);
    const { view } = sim;
    const { layers } = view.grid;
    const entry = tileOf(whole.value.map.entry);
    const exit = tileOf(whole.value.map.exit);
    const calendar = content.calendar;
    const ticks = calendar.ticksPerDay * calendar.daysPerMonth * calendar.months.length;
    let most = 0;
    for (let n = 0; n < ticks; n++) {
      if (n % calendar.ticksPerDay === 0) {
        let wet = 0;
        for (let t = 0; t < 112 * 112; t++) if (layers.flood[t] !== 0) wet++;
        most = Math.max(most, wet);
        if (layers.flood[entry] !== 0 || layers.flood[exit] !== 0) throw new Error(`tick ${String(view.tick)}: the way in is under water`);
      }
      sim.step();
    }
    // At least the two lowest bands (a Low year) and never more than the plain.
    expect(most).toBeGreaterThanOrEqual(481 + 471);
    expect(most).toBeLessThanOrEqual(2275);
    expect(sim.debugCheck()).toEqual([]);
  });
});

function tileOf(at: { readonly x: number; readonly y: number }): number {
  return at.y * 112 + at.x;
}
