// The static map validator (M1-10; MAP-M5, TST-M6, TR-05). It is headless and reads only
// the stored map: tests run it on every frozen map and the generator loop runs it on every
// candidate. Each rule has one reason code; a report lists every rule that failed, not only
// the first.
//
// The dynamic half of map validation, the scripted settler, is a separate tool (M1-45).
import { analyseMap, findMonumentSite } from "./analysis";
import type { MapAnalysis } from "./analysis";
import { REQUIRED_MAP_LAYERS } from "./model";
import type { MapData } from "./model";
import type { ValidationRules } from "./params";

export const VALIDATION_CODES = [
  /** A layer has the wrong length or holds a value outside its id table. */
  "map.layers.invalid",
  /** A map side is outside the allowed range (MAP-S1). */
  "map.size.outOfRange",
  /** Heights disagree with terrain: river above low water, floodplain outside its bands, or dry ground within them. */
  "map.heights.inconsistent",
  /** The largest connected region of buildable land is too small. */
  "map.buildable.tooSmall",
  /** The number of floodplain tiles is outside the mission's range. */
  "map.floodplain.outOfRange",
  /** A floodplain height band has too few tiles: some flood strength would reach almost nothing new. */
  "map.floodplain.bandTooSmall",
  /** A required resource is missing or cannot be reached from the entry point. */
  "map.resource.unreachable",
  /** The river is not one body of water from one map edge to another. */
  "map.river.notContinuous",
  /** The monument footprint does not fit on flat, dry, buildable land. */
  "map.monument.noFit",
  /** The entry or the exit point is not on a map edge or not on ground one can walk all year. */
  "map.entryExit.misplaced",
  /** There is no way over dry ground from the entry point to the exit point. */
  "map.entryExit.notConnected",
  /** Too many tiny buildable pockets cut off from the main region. */
  "map.pockets.tooMany",
] as const;
export type ValidationCode = (typeof VALIDATION_CODES)[number];

export interface ValidationProblem {
  readonly code: ValidationCode;
  /** For the score sheet and logs: the numbers behind the failure. */
  readonly detail: string;
}

export interface ValidationReport {
  readonly ok: boolean;
  readonly problems: readonly ValidationProblem[];
  /** The measurements the rules were checked against; null when the layers themselves are broken. */
  readonly analysis: MapAnalysis | null;
}

function layerFault(map: MapData): string | null {
  const tiles = map.width * map.height;
  for (const name of REQUIRED_MAP_LAYERS) {
    if (map.layers[name]?.length !== tiles) return `layer ${name} does not have one value per tile`;
  }
  if (map.layers.decor !== null && map.layers.decor.length !== tiles) return "layer decor does not have one value per tile";
  for (let i = 0; i < tiles; i++) {
    if ((map.layers.terrain[i] as number) >= map.terrainIds.length) return `terrain value at tile ${String(i)} is not in the id table`;
    if ((map.layers.resource[i] as number) > map.resourceIds.length) return `resource value at tile ${String(i)} is not in the id table`;
  }
  const inside = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < map.width && y < map.height;
  if (!inside(map.entry.x, map.entry.y) || !inside(map.exit.x, map.exit.y)) return "entry or exit lies outside the map";
  const m = map.monument;
  if (m !== null && (!inside(m.x, m.y) || m.w < 1 || m.h < 1 || !inside(m.x + m.w - 1, m.y + m.h - 1))) return "monument rectangle lies outside the map";
  return null;
}

export function validateMap(map: MapData, rules: ValidationRules): ValidationReport {
  const problems: ValidationProblem[] = [];
  const add = (code: ValidationCode, detail: string): void => {
    problems.push({ code, detail });
  };
  const fault = layerFault(map);
  if (fault !== null) return { ok: false, problems: [{ code: "map.layers.invalid", detail: fault }], analysis: null };

  const a = analyseMap(map);
  const [sideMin, sideMax] = rules.size;
  if (map.width < sideMin || map.width > sideMax || map.height < sideMin || map.height > sideMax) {
    add("map.size.outOfRange", `${String(map.width)}x${String(map.height)}, allowed ${String(sideMin)} to ${String(sideMax)}`);
  }
  if (a.heightMisfits > 0) add("map.heights.inconsistent", `${String(a.heightMisfits)} tiles`);
  if (a.largestBuildable < rules.minBuildableRegion) {
    add("map.buildable.tooSmall", `${String(a.largestBuildable)} tiles, at least ${String(rules.minBuildableRegion)}`);
  }
  const [plainMin, plainMax] = rules.floodplainTiles;
  if (a.floodplainTiles < plainMin || a.floodplainTiles > plainMax) {
    add("map.floodplain.outOfRange", `${String(a.floodplainTiles)} tiles, allowed ${String(plainMin)} to ${String(plainMax)}`);
  }
  const thin = a.bandTiles.findIndex((count) => count < rules.minBandTiles);
  if (thin !== -1) {
    add("map.floodplain.bandTooSmall", `band ${String(thin + 1)} has ${String(a.bandTiles[thin] as number)} tiles, at least ${String(rules.minBandTiles)}`);
  }
  for (const wanted of rules.requiredResources) {
    const found = a.resources.find((r) => r.id === wanted.id);
    const reachable = found === undefined ? 0 : found.reachable;
    if (reachable < wanted.minTiles) {
      add("map.resource.unreachable", `${wanted.id}: ${String(reachable)} reachable tiles of ${String(found === undefined ? 0 : found.tiles)}, at least ${String(wanted.minTiles)}`);
    }
  }
  if (a.riverTiles === 0 || a.riverMainTiles !== a.riverTiles || a.riverEdges.length < 2) {
    add("map.river.notContinuous", `${String(a.riverMainTiles)} of ${String(a.riverTiles)} river tiles in the main body, which touches ${a.riverEdges.length === 0 ? "no edge" : a.riverEdges.join(" and ")}`);
  }
  if (rules.monument !== null) {
    const { w, h } = rules.monument;
    if (a.monument === null) {
      if (findMonumentSite(map, a, w, h) === null) add("map.monument.noFit", `no flat dry ${String(w)}x${String(h)} place on buildable land`);
    } else if (a.monument.rect.w < w || a.monument.rect.h < h) {
      add("map.monument.noFit", `the reserved rectangle is ${String(a.monument.rect.w)}x${String(a.monument.rect.h)}, needed ${String(w)}x${String(h)}`);
    } else if (a.monument.fault !== null) {
      add("map.monument.noFit", a.monument.fault);
    }
  }
  if (!a.entryOnEdge || !a.exitOnEdge || !a.entryOnDryWay || !a.exitOnDryWay) {
    add("map.entryExit.misplaced", `entry on edge ${String(a.entryOnEdge)}, on dry ground ${String(a.entryOnDryWay)}; exit on edge ${String(a.exitOnEdge)}, on dry ground ${String(a.exitOnDryWay)}`);
  }
  if (a.entryToExit < 0) add("map.entryExit.notConnected", "no way over dry ground from entry to exit");
  const pockets = a.otherBuildable.filter((size) => size <= rules.pocketSize).length;
  if (pockets > rules.maxPockets) {
    add("map.pockets.tooMany", `${String(pockets)} pockets of at most ${String(rules.pocketSize)} tiles, allowed ${String(rules.maxPockets)}`);
  }
  return { ok: problems.length === 0, problems, analysis: a };
}
