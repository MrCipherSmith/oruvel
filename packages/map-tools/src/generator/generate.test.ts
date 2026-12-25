import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { analyseMap } from "../analysis";
import { decodeMap, encodeMap, mapHash } from "../codec";
import { TERRAIN } from "../model";
import type { MapData, MapSide } from "../model";
import { parseGeneratorParams } from "../params";
import type { GeneratorParams } from "../params";
import { SMALL_PARAMS, missionSpec } from "../test-support";
import { validateMap } from "../validator";
import { GENERATOR_STAGE_NAMES, GENERATOR_VERSION, generateMap } from "./generate";

/** Rules a generated map must pass whatever ranges a mission sets. */
const STRUCTURAL = [
  "map.layers.invalid", "map.heights.inconsistent", "map.river.notContinuous", "map.entryExit.notConnected", "map.entryExit.misplaced",
] as const;

function hashOf(map: MapData): string {
  const result = mapHash(map);
  if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
  return result.value;
}

function small(seed: number, params: GeneratorParams = SMALL_PARAMS): MapData {
  return generateMap({ id: "small", nameKey: "map.small.name", seed, params }).map;
}

describe("map generator", () => {
  it("has eight stages", () => {
    expect(GENERATOR_STAGE_NAMES).toEqual(["height", "river", "floodplain", "terrain", "fertility", "resources", "sites", "decor"]);
  });

  it("gives the same map hash for the same seed and parameters on two runs", () => {
    const spec = missionSpec("m01-naveth");
    const first = generateMap({ id: spec.mapId, nameKey: spec.nameKey, seed: 20260101, params: spec.generator });
    // The second run reads the parameters again, as a fresh process would.
    const again = missionSpec("m01-naveth");
    const second = generateMap({ id: again.mapId, nameKey: again.nameKey, seed: 20260101, params: again.generator });
    expect(hashOf(second.map)).toBe(hashOf(first.map));
    expect(second.stageHashes).toEqual(first.stageHashes);
    expect(second.map).toEqual(first.map);
  });

  it("keeps giving the map it gave when this generator version was fixed", () => {
    // Whole-number arithmetic makes this hash the same on every machine. If a change to the
    // generator moves it, raise GENERATOR_VERSION and write the new hash here.
    expect(GENERATOR_VERSION).toBe(1);
    expect(hashOf(small(77))).toBe("0f5610b6");
  });

  it("the bend, the shelf and the backwaters are optional, and a document without them says nothing of them", () => {
    const text = JSON.stringify(parseGeneratorParams(JSON.parse(JSON.stringify(SMALL_PARAMS)) as unknown));
    for (const key of ["bend", "shelfWidth", "backMarsh"]) expect(text).not.toContain(key);
  });

  it("a bend moves the river towards the town and narrows the plain there; the ends stay", () => {
    const straight = small(77);
    const bent = small(77, { ...SMALL_PARAMS, river: { ...SMALL_PARAMS.river, bend: { atPercent: 50, reach: 10, halfLength: 16, plainPercent: 25 } } });
    // The river of the small map runs along the east side, so the town side is west of it.
    const row = (map: MapData, y: number) => Array.from(map.layers.terrain.subarray(y * map.width, (y + 1) * map.width));
    const west = (map: MapData, y: number) => row(map, y).indexOf(TERRAIN.river);
    expect(west(straight, 23) - west(bent, 23)).toBeGreaterThanOrEqual(9);
    for (const y of [0, 47]) expect(row(bent, y).map((t) => t === TERRAIN.river)).toEqual(row(straight, y).map((t) => t === TERRAIN.river));
    const plainWest = (map: MapData) => row(map, 23).slice(0, west(map, 23)).filter((t) => t === TERRAIN.floodplain || t === TERRAIN.marsh).length;
    expect(plainWest(bent)).toBeLessThan(plainWest(straight));
    const a = analyseMap(bent);
    expect(a.riverMainTiles).toBe(a.riverTiles);
    expect(a.heightMisfits).toBe(0);
  });

  it("a shelf makes level ground behind the low bank, and a backwater touches dry land", () => {
    const { bank, terrain } = SMALL_PARAMS;
    const map = small(77, { ...SMALL_PARAMS, bank: { ...bank, shelfWidth: 6 }, terrain: { ...terrain, marshPockets: 0, backMarsh: { pockets: 3, tiles: [6, 9] } } });
    const level = (m: MapData) => m.layers.height.filter((h, i) => m.layers.terrain[i] === TERRAIN.land && h === 10).length;
    expect(level(map)).toBeGreaterThan(level(small(77)));
    const marsh = Array.from(map.layers.terrain.keys()).filter((i) => map.layers.terrain[i] === TERRAIN.marsh);
    expect(marsh.length).toBeGreaterThanOrEqual(18);
    const dry = (i: number) => map.layers.terrain[i] === TERRAIN.land;
    expect(marsh.filter((i) => dry(i - 1) || dry(i + 1) || dry(i - map.width) || dry(i + map.width)).length).toBeGreaterThanOrEqual(3);
    expect(analyseMap(map).heightMisfits).toBe(0);
  });

  it("gives different maps for different seeds", () => {
    const hashes = new Set([1, 2, 3, 4, 5, 6].map((seed) => hashOf(small(seed))));
    expect(hashes.size).toBe(6);
  });

  it("gives each stage its own random stream: decor does not move the ground", () => {
    const withDecor = small(9);
    const without = small(9, { ...SMALL_PARAMS, decor: null });
    const denser = small(9, { ...SMALL_PARAMS, decor: { palmPerMille: 900, shrubPerMille: 900, reedClumpPerMille: 900, boulderPerMille: 900 } });
    expect(without.layers.decor).toBeNull();
    expect(without.decorIds).toEqual([]);
    for (const other of [without, denser]) {
      expect(other.layers.height).toEqual(withDecor.layers.height);
      expect(other.layers.terrain).toEqual(withDecor.layers.terrain);
      expect(other.layers.fertility).toEqual(withDecor.layers.fertility);
      expect(other.layers.resource).toEqual(withDecor.layers.resource);
      expect(other.entry).toEqual(withDecor.entry);
    }
    expect(denser.layers.decor).not.toEqual(withDecor.layers.decor);
  });

  it("does not change the parameters it is given, and records them in the map", () => {
    const before = JSON.stringify(SMALL_PARAMS);
    const map = small(3);
    expect(JSON.stringify(SMALL_PARAMS)).toBe(before);
    expect(map.generator).toEqual({ version: GENERATOR_VERSION, params: JSON.parse(before) as unknown });
    expect(map.seed).toBe(3);
    expect(map.width).toBe(64);
    expect(map.height).toBe(48);
  });

  it("uses whole-number arithmetic only: no float functions, no clock, no Math.random", () => {
    const dirs = [new URL("./", import.meta.url), new URL("../", import.meta.url)];
    const checked: string[] = [];
    for (const dir of dirs) {
      for (const name of readdirSync(dir)) {
        if (!name.endsWith(".ts") || name.endsWith(".test.ts") || name === "test-support.ts") continue;
        const text = readFileSync(new URL(name, dir), "utf8");
        expect(text, name).not.toMatch(/Math\.(sin|cos|tan|asin|acos|atan|atan2|exp|log|log2|log10|pow|sqrt|cbrt|hypot|random|fround)\b/);
        expect(text, name).not.toMatch(/\b(Date|performance)\b\s*[.(]/);
        checked.push(name);
      }
    }
    expect(checked).toContain("stages-ground.ts");
    expect(checked).toContain("noise.ts");
    expect(checked).toContain("validator.ts");
  });

  it("makes mission 1 candidates that load and pass the static validator", () => {
    const spec = missionSpec("m01-naveth");
    let valid = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const { map } = generateMap({ id: spec.mapId, nameKey: spec.nameKey, seed, params: spec.generator });
      const files = encodeMap(map);
      expect(files.ok).toBe(true);
      if (!files.ok) continue;
      const loaded = decodeMap(files.value.json, files.value.layers, { expectedHash: files.value.hash });
      expect(loaded.ok).toBe(true);
      if (!loaded.ok) continue;
      const report = validateMap(loaded.value.map, spec.rules);
      // Every candidate is sound in itself, whatever the mission's own ranges say.
      const codes = report.problems.map((problem) => problem.code);
      for (const structural of STRUCTURAL) expect(codes, `seed ${String(seed)}`).not.toContain(structural);
      if (report.ok) valid++;
    }
    expect(valid).toBeGreaterThanOrEqual(6);
  });

  it("shapes mission 1 as the PRD describes it: 96x96, one bank, a wide gentle floodplain", () => {
    const spec = missionSpec("m01-naveth");
    const { map } = generateMap({ id: spec.mapId, nameKey: spec.nameKey, seed: 4, params: spec.generator });
    const a = analyseMap(map);
    expect([map.width, map.height]).toEqual([96, 96]);
    // Wide: about a quarter of the map. Gentle: no height band has less than 15 percent of it.
    expect(a.floodplainTiles).toBeGreaterThan(2000);
    for (const band of a.bandTiles) expect(band * 100).toBeGreaterThan(a.floodplainTiles * 15);
    // One bank: all building land lies east of the river, and nothing can be built west of it.
    const { terrain } = map.layers;
    for (let y = 0; y < map.height; y++) {
      let x = 0;
      while (terrain[y * map.width + x] !== TERRAIN.river) {
        expect(terrain[y * map.width + x] === TERRAIN.rock || terrain[y * map.width + x] === TERRAIN.dune).toBe(true);
        x++;
      }
    }
    // The flood reaches more ground with every strength, and the dry land stays the larger part.
    for (let s = 1; s < a.floodReach.length; s++) expect(a.floodReach[s] as number).toBeGreaterThan(a.floodReach[s - 1] as number);
    expect(a.largestBuildable).toBeGreaterThan(a.floodplainTiles);
  });

  it("lays the river along any of the four sides", () => {
    const spec = missionSpec("m01-naveth");
    const ends: Record<MapSide, readonly string[]> = {
      west: ["north", "south"], east: ["north", "south"], north: ["west", "east"], south: ["west", "east"],
    };
    for (const side of ["west", "east", "north", "south"] as const) {
      const vertical = side === "west" || side === "east";
      const [fromPercent, toPercent] = side === "west" || side === "north" ? [55, 80] : [20, 45];
      const params: GeneratorParams = {
        ...spec.generator,
        river: { ...spec.generator.river, side },
        entry: { edge: vertical ? "north" : "west", fromPercent: fromPercent as number, toPercent: toPercent as number },
        exit: { edge: vertical ? "south" : "east", fromPercent: fromPercent as number, toPercent: toPercent as number },
      };
      const { map } = generateMap({ id: "sides", nameKey: "map.sides.name", seed: 5, params });
      const report = validateMap(map, spec.rules);
      const codes = report.problems.map((problem) => problem.code);
      for (const structural of STRUCTURAL) expect(codes, side).not.toContain(structural);
      expect(report.analysis?.riverEdges, side).toEqual(ends[side]);
      expect(report.analysis?.riverMainTiles, side).toBe(report.analysis?.riverTiles);
      expect(map.river.side).toBe(side);
    }
  });
});
