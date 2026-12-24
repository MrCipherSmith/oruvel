// The frozen map of mission 1, the town of Naveth (M1-11; MAP-M4, MAP-X1). The owner picked
// the candidate with seed 10 (docs/planning/decisions.md, D_map_m01). The two files under
// packages/content/data/missions/m01_first_furrow/ are never regenerated: the first tests
// here fail when a byte of them changes, the last ones start a city on the map.
import { readFileSync } from "node:fs";
import { loadBaseContent } from "@rc/content";
import type { ContentDb, MissionSpec } from "@rc/content";
import { hashBytes } from "@rc/save";
import { createSim } from "@rc/sim-core";
import { describe, expect, it } from "vitest";
import { decodeMap } from "./codec";
import type { DecodedMap } from "./codec";
import { GENERATOR_VERSION, generateMap } from "./generator/generate";
import { parseGeneratorParams } from "./params";
import { contentForMap, joinMapForSim, toSimMapDoc } from "./sim-join";
import type { SimStart } from "./sim-join";
import { frozenMapFiles, missionSpec } from "./test-support";
import { validateMap } from "./validator";

const FOLDER = "m01_first_furrow";
/** What was frozen. A change of any of these values is a change of the frozen map. */
const FROZEN = {
  id: "naveth",
  seed: 10,
  hash: "1c0a2160",
  jsonBytes: 3906,
  jsonFileHash: "932afdaa",
  layersBytes: 46492,
  layersFileHash: "f71823df",
} as const;
/** What the mission file says while its map is not frozen (M1-11 replaces it). */
const PENDING_MAP_ID = "m01_map_pending";

function hex32(value: number): string {
  return (value >>> 0).toString(16).padStart(8, "0");
}

function frozen(): DecodedMap {
  const files = frozenMapFiles(FOLDER);
  const decoded = decodeMap(files.json, files.layers, { expectedHash: FROZEN.hash });
  if (!decoded.ok) throw new Error(`${decoded.reason}: ${decoded.detail}`);
  return decoded.value;
}

/**
 * Mission 1 of the shipped content. While its file still carries the placeholder, the
 * map id and hash are put in here, exactly as the frozen map's hand-over writes them into
 * mission.json; a mission that names any OTHER map is used as it is, and the join fails.
 */
function shippedMission(content: ContentDb): MissionSpec {
  const mission = content.missions.find((m) => m.id === FOLDER);
  if (mission === undefined) throw new Error("mission 1 is not in the shipped content");
  if (mission.mapId === PENDING_MAP_ID && mission.mapHash === null) return { ...mission, mapId: FROZEN.id, mapHash: FROZEN.hash };
  return mission;
}

function start(): SimStart {
  const content = loadBaseContent();
  const joined = joinMapForSim(content, frozen(), shippedMission(content));
  if (!joined.ok) throw new Error(`${joined.reason}: ${joined.detail}`);
  return joined.value;
}

describe("frozen map of mission 1", () => {
  it("is the two files that were frozen, byte for byte", () => {
    const files = frozenMapFiles(FOLDER);
    expect(files.jsonBytes.length).toBe(FROZEN.jsonBytes);
    expect(hex32(hashBytes(files.jsonBytes))).toBe(FROZEN.jsonFileHash);
    expect(files.layers.length).toBe(FROZEN.layersBytes);
    expect(hex32(hashBytes(files.layers))).toBe(FROZEN.layersFileHash);
  });

  it("loads with the frozen hash and is the picked candidate", () => {
    const { map, hash } = frozen();
    expect(hash).toBe(FROZEN.hash);
    expect(map.id).toBe(FROZEN.id);
    expect(map.nameKey).toBe("map.naveth.name");
    expect(map.seed).toBe(FROZEN.seed);
    expect([map.width, map.height]).toEqual([96, 96]);
    expect(map.generator?.version).toBe(1);
    expect(map.water).toEqual({ lowWaterLevel: 3, floodSteps: [2, 3, 4, 5, 6] });
    expect(map.entry).toEqual({ x: 72, y: 0 });
    expect(map.exit).toEqual({ x: 74, y: 95 });
  });

  it("does not load against another hash", () => {
    const files = frozenMapFiles(FOLDER);
    const other = decodeMap(files.json, files.layers, { expectedHash: "00000000" });
    expect(other.ok).toBe(false);
    if (!other.ok) expect(other.reason).toBe("map.corrupt.frozenHashMismatch");
  });

  it("passes every static rule of its mission", () => {
    const report = validateMap(frozen().map, missionSpec("m01-naveth").rules);
    expect(report.problems).toEqual([]);
    expect(report.ok).toBe(true);
  });

  it("is what the generator of its version makes from the seed and parameters it records", () => {
    const { map, hash } = frozen();
    // A later generator version makes other maps from the same seed; the frozen files stay.
    if (map.generator === null || map.generator.version !== GENERATOR_VERSION) return;
    const again = generateMap({ id: map.id, nameKey: map.nameKey, seed: map.seed, params: parseGeneratorParams(map.generator.params) });
    expect(again.map).toEqual(map);
    expect(hash).toBe(FROZEN.hash);
  });

  it("is still described by the mission's parameter file", () => {
    // The origin record names that file as the map's source: its generator values are frozen with the map.
    const { map } = frozen();
    const spec = missionSpec("m01-naveth");
    expect(spec.mapId).toBe(map.id);
    expect(spec.nameKey).toBe(map.nameKey);
    expect(spec.generator).toEqual(parseGeneratorParams(map.generator?.params));
  });

  it("has one origin record that names both files, the seed and the hash", () => {
    const lines = readFileSync(new URL("../../../assets/origin-log/maps.jsonl", import.meta.url), "utf8").trim().split("\n");
    const records = lines.map((line) => JSON.parse(line) as Record<string, unknown>).filter((r) => r["id"] === "map.naveth");
    expect(records).toHaveLength(1);
    const record = records[0] as Record<string, unknown>;
    expect(record).toMatchObject({
      id: "map.naveth",
      paths: [`packages/content/data/missions/${FOLDER}/map.json`, `packages/content/data/missions/${FOLDER}/layers.bin`],
      kind: "map",
      method: "code",
      tool: "@rc/map-tools",
      seed: FROZEN.seed,
      licence: "own-work",
    });
    expect(String(record["toolVersion"])).toContain("generator version 1");
    expect(JSON.stringify(record["originalityCheck"])).toContain(FROZEN.hash);
  });

  it("is named by the shipped mission, or the mission still waits for it", () => {
    const mission = loadBaseContent().missions.find((m) => m.id === FOLDER);
    expect(mission).toBeDefined();
    if (mission === undefined) return;
    expect([mission.mapWidth, mission.mapHeight]).toEqual([96, 96]);
    if (mission.mapHash === null) expect(mission.mapId).toBe(PENDING_MAP_ID);
    else expect({ id: mission.mapId, hash: mission.mapHash }).toEqual({ id: FROZEN.id, hash: FROZEN.hash });
  });
});

describe("join of the frozen map with the simulation", () => {
  it("hands over every layer the simulation keeps, the entry, the exit and the low-water level", () => {
    const { map } = frozen();
    const joined = start();
    expect(joined.map).toEqual(toSimMapDoc(map));
    expect(joined.map.layers.height).toEqual(map.layers.height);
    expect(joined.map.layers.terrain).toEqual(map.layers.terrain);
    expect(joined.map.layers.fertility).toEqual(map.layers.fertility);
    expect(joined.map.layers.resource).toEqual(map.layers.resource);
    expect(joined.map.resourceIds).toEqual(["reeds", "clay"]);
    expect(joined.map.entry).toEqual(map.entry);
    expect(joined.map.exit).toEqual(map.exit);
    expect(joined.map.lowWaterLevel).toBe(3);
    expect(joined.content.flood.lowWaterLevel).toBe(3);
    expect(joined.mission.id).toBe(FOLDER);
  });

  it("changes nothing else in the content and leaves the caller's content alone", () => {
    const content = loadBaseContent();
    const low = content.flood.lowWaterLevel;
    const forMap = contentForMap(content, frozen().map);
    expect(content.flood.lowWaterLevel).toBe(low);
    expect(forMap.dataVersion).toBe(content.dataVersion);
    expect(forMap.version).toBe(content.version);
    expect({ ...forMap.flood, lowWaterLevel: low }).toEqual(content.flood);
    expect(forMap.terrain).toBe(content.terrain);
    expect(contentForMap(forMap, frozen().map)).toBe(forMap);
  });

  it("refuses a mission that names another map, another hash, another size or no frozen map", () => {
    const content = loadBaseContent();
    const mission = shippedMission(content);
    const decoded = frozen();
    const tries: MissionSpec[] = [
      { ...mission, mapId: "elsewhere" },
      { ...mission, mapHash: "0badc0de" },
      { ...mission, mapHash: null },
      { ...mission, mapWidth: 128 },
    ];
    for (const other of tries) {
      const joined = joinMapForSim(content, decoded, other);
      expect(joined.ok).toBe(false);
      if (!joined.ok) expect(joined.reason).toBe("map.join.missionMismatch");
    }
  });

  it("refuses a map with a terrain the content lacks, and content with other flood peaks", () => {
    const content = loadBaseContent();
    const mission = shippedMission(content);
    const decoded = frozen();
    const noMarsh = joinMapForSim({ ...content, terrain: content.terrain.filter((kind) => kind.id !== "marsh") }, decoded, mission);
    expect(noMarsh.ok).toBe(false);
    if (!noMarsh.ok) expect(noMarsh).toMatchObject({ reason: "map.join.unknownTerrain", detail: "marsh" });
    const strengths = content.flood.strengths.map((s, i) => (i === 0 ? { ...s, peakLevelSteps: 1 } : s));
    const otherPeaks = joinMapForSim({ ...content, flood: { ...content.flood, strengths } }, decoded, mission);
    expect(otherPeaks.ok).toBe(false);
    if (!otherPeaks.ok) expect(otherPeaks.reason).toBe("map.join.floodMismatch");
  });
});

describe("a city on the frozen map through one flood year", () => {
  it("floods the plain up to the year's peak, dries at low water, leaves silt, and keeps the way in dry", () => {
    const { content, map, mission } = start();
    const sim = createSim(content, map, mission, 20260110);
    const view = sim.view;
    const layers = view.grid.layers;
    const tiles = map.width * map.height;
    const calendar = content.calendar;
    const ticksPerYear = calendar.ticksPerDay * calendar.daysPerMonth * calendar.months.length;
    const terrainOf = (id: string): number => content.terrain.findIndex((kind) => kind.id === id);
    const entry = map.entry.y * map.width + map.entry.x;
    const exit = map.exit.y * map.width + map.exit.x;
    const underWater = (): number => {
      let n = 0;
      for (let t = 0; t < tiles; t++) if (layers.flood[t] !== 0) n++;
      return n;
    };

    // What the simulation holds of the map.
    expect(view.mapId).toBe("naveth");
    expect(view.missionId).toBe("m01_first_furrow");
    expect([view.grid.width, view.grid.height]).toEqual([96, 96]);
    expect(Array.from(layers.height)).toEqual(Array.from(map.layers.height));
    for (let t = 0; t < tiles; t++) {
      if (content.terrain[layers.terrain[t] as number]?.id !== map.terrainIds[map.layers.terrain[t] as number]) throw new Error(`terrain differs at tile ${String(t)}`);
    }
    expect(view.flood.active).toBe(true);
    expect(view.flood.lowWaterLevel).toBe(3);
    // The mission's first flood is a Fair one: the typical year.
    expect(view.flood.strengths[view.flood.strength]?.id).toBe("fair");
    // The way in and the way out are open ground on the map's edge.
    expect(map.entry.y === 0 || map.entry.x === 0 || map.entry.y === map.height - 1 || map.entry.x === map.width - 1).toBe(true);
    expect(layers.terrain[entry]).toBe(terrainOf("land"));
    expect(layers.terrain[exit]).toBe(terrainOf("land"));
    expect(view.flood.reach(view.flood.strength)[entry]).toBe(0);

    const FP = 1024;
    const lowFp = view.flood.lowWaterLevel * FP;
    const floodplain = terrainOf("floodplain");
    let plainTiles = 0;
    for (let t = 0; t < tiles; t++) if (layers.terrain[t] === floodplain) plainTiles++;
    expect(plainTiles).toBe(2608);

    const before = Uint8Array.from(layers.fertility);
    const wetted = new Uint8Array(tiles);
    let lowTicks = 0;
    let peakTicks = 0;
    let mostUnderWater = 0;
    let floodsOver = 0;
    for (let n = 0; n <= ticksPerYear; n++) {
      const strength = view.flood.strength;
      const peakFp = lowFp + (content.flood.strengths[strength]?.peakLevelSteps ?? 0) * FP;
      const wet = underWater();
      mostUnderWater = Math.max(mostUnderWater, wet);
      expect(layers.flood[entry]).toBe(0);
      expect(layers.flood[exit]).toBe(0);
      if (view.flood.levelFp === lowFp) {
        // Low water: the river is in its bed and no tile is under water.
        lowTicks++;
        if (wet !== 0) throw new Error(`tick ${String(view.tick)}: ${String(wet)} tiles under water at low water`);
        if (wetted.some((w) => w === 1)) {
          // The water has just left. Every tile it stood on holds more silt than before
          // (or was full already); no other tile has changed.
          floodsOver++;
          let richer = 0;
          for (let t = 0; t < tiles; t++) {
            const was = before[t] as number;
            const now = layers.fertility[t] as number;
            if (wetted[t] === 1) {
              if (now > was) richer++;
              else if (was !== content.flood.fertilityCap || now !== was) throw new Error(`tile ${String(t)}: fertility ${String(was)} -> ${String(now)} after the flood`);
            } else if (now !== was) throw new Error(`tile ${String(t)}: dry all year, fertility ${String(was)} -> ${String(now)}`);
          }
          expect(richer).toBeGreaterThan(0);
          wetted.fill(0);
        }
        before.set(layers.fertility as Uint8Array);
      } else {
        for (let t = 0; t < tiles; t++) if (layers.flood[t] !== 0) wetted[t] = 1;
      }
      if (view.flood.levelFp === peakFp) {
        peakTicks++;
        if (peakTicks === 1) {
          // The peak of a Fair year: every floodplain tile up to four steps above low
          // water is under water, the band above stays dry, and so does all other ground.
          const reach = view.flood.reach(strength);
          let expected = 0;
          for (let t = 0; t < tiles; t++) {
            const should = layers.terrain[t] === floodplain && (layers.height[t] as number) <= (peakFp / FP);
            if (should) expected++;
            if ((layers.flood[t] !== 0) !== should || (reach[t] === 1) !== should) throw new Error(`tile ${String(t)}: wrong water at the peak`);
          }
          expect(wet).toBe(expected);
          expect(wet).toBe(2082);
          expect(wet).toBeLessThan(plainTiles);
          // The road through the town's land stays open while the plain is under water.
          expect(view.route(map.entry.x, map.entry.y, map.exit.x, map.exit.y, true).reason).toBeNull();
          expect(sim.debugCheck()).toEqual([]);
        }
      }
      const result = sim.step();
      expect(result.rejected).toEqual([]);
      if ((view.tick - 1) % ticksPerYear === 0) before.set(layers.fertility as Uint8Array); // the year turned: every tile kept its carry-over share
    }
    expect(view.tick).toBe(view.start.startTick + ticksPerYear + 1);
    expect(view.date().yearIndex).toBe(1);
    expect(lowTicks).toBeGreaterThan(0);
    expect(peakTicks).toBeGreaterThan(0);
    expect(mostUnderWater).toBe(2082);
    expect(floodsOver).toBe(1);
    expect(underWater()).toBe(0);
    expect(sim.debugCheck()).toEqual([]);
  });

  it("the simulation reads the map's own low-water level, with or without the join", () => {
    // The flood table's low-water level is a default; the map carries its own. A simulation
    // made from the content as shipped must flood the same tiles as one made after the join.
    const content = loadBaseContent();
    const { map } = frozen();
    const mission = shippedMission(content);
    const sum = (reach: Uint8Array): number => reach.reduce((a, b) => a + b, 0);
    const unjoined = createSim(content, toSimMapDoc(map), mission, 20260110);
    const joined = createSim(contentForMap(content, map), toSimMapDoc(map), mission, 20260110);
    expect(sum(unjoined.view.flood.reach(0))).toBe(1052);
    expect(sum(joined.view.flood.reach(0))).toBe(1052);
  });
});
