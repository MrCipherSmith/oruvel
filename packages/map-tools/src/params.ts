// Generator parameters and validator rules as data (MAP-M3: "parameters as data"). A mission
// keeps them in one JSON file under `data/missions/`; this file checks such a document and
// turns it into typed values. Lengths are in tiles and heights in steps unless a name says
// otherwise ("Tenths" = tenths of a tile, "Percent", "PerMille").
import { MAP_SIDES, MAX_MAP_SIDE, MIN_MAP_SIDE, TERRAIN_IDS } from "./model";
import type { MapSide, TerrainId } from "./model";

export interface ReliefParams {
  /** Height steps between the lowest and the highest dry ground made by the noise. */
  readonly steps: number;
  /** Extra steps gained from the river side of the map to the far side. */
  readonly tilt: number;
  /** Lattice sizes of the layered noise, largest first. */
  readonly cells: readonly number[];
}

export interface RiverParams {
  /** Map edge the river runs along. */
  readonly side: MapSide;
  /** "one": the far bank is a cliff with dunes behind. "both": a floodplain on each bank. */
  readonly banks: "one" | "both";
  /** Mean distance of the river's centre line from its edge. */
  readonly offset: number;
  readonly width: number;
  /** The width changes along the river by up to this much. */
  readonly widthVariation: number;
  /** Largest swing of the centre line to either side. */
  readonly meander: number;
  /** Distance between control points of the centre line along the river. */
  readonly controlSpacing: number;
  /** One great bend towards the town side, on top of the meander. Absent: none. */
  readonly bend?: RiverBendParams;
}

export interface RiverBendParams {
  /** Where the bend reaches farthest, in percent of the way along the river. */
  readonly atPercent: number;
  /** How far it swings, and how far it stretches to each side of that point. */
  readonly reach: number;
  readonly halfLength: number;
  /** Least width of the plain around the bend's outer bank, in percent of its nominal width: the river cuts into the dry ground there. */
  readonly plainPercent: number;
}

export interface FloodplainParams {
  /** Nominal width from the water's edge to the end of the floodplain. */
  readonly width: number;
  /** The outer edge of the plain wanders by up to this much. */
  readonly widthVariation: number;
  /** Tenths of a tile per height step: 50 means one step every five tiles. */
  readonly slopeTenths: number;
  /** How far, in tenths of a tile, the band edges wobble. */
  readonly wobbleTenths: number;
}

export interface BankParams {
  /** Width of the low bank: dry-looking land that only the strongest flood reaches. */
  readonly lowBankWidth: number;
  /** Tenths of a tile per height step on the rise from the low bank to the dry ground. */
  readonly riseTenths: number;
  /** Level ground behind the low bank before the rise begins. Absent: the rise begins at once. */
  readonly shelfWidth?: number;
}

export interface TerrainParams {
  /** Share of the dry ground, taken from its highest places, that is bare rock. */
  readonly rockPercent: number;
  /** Width of the dune belt along the edge away from the river. */
  readonly duneWidth: number;
  readonly duneWobble: number;
  readonly marshPockets: number;
  readonly marshTiles: readonly [number, number];
  /** Marsh at the outer edge of the plain, where dry ground touches it. Absent: none. */
  readonly backMarsh?: { readonly pockets: number; readonly tiles: readonly [number, number] };
}

export interface FertilityParams {
  /** Starting fertility of each floodplain height band, lowest band first. */
  readonly byBand: readonly number[];
  readonly marsh: number;
  /** Fertility of dry land at the edge of the wet ground; falls to 0 over `landReach` tiles. */
  readonly land: number;
  readonly landReach: number;
  /** Fertility changes smoothly from place to place by up to this much. */
  readonly variation: number;
}

export interface ResourceSpotParams {
  readonly id: string;
  /** Number of separate spots. */
  readonly spots: number;
  /** Tiles per spot, least and most. */
  readonly tiles: readonly [number, number];
  /** Terrain a spot may lie on. */
  readonly terrain: readonly TerrainId[];
  /** Allowed distance to the wet ground (river, floodplain or marsh), least and most. */
  readonly wetDistance: readonly [number, number];
  /** Least distance between the centres of two spots of any kind. */
  readonly spacing: number;
}

export interface EdgePointParams {
  readonly edge: MapSide;
  /** Allowed stretch of that edge, in percent of its length from the top or left end. */
  readonly fromPercent: number;
  readonly toPercent: number;
}

export interface MonumentParams {
  readonly w: number;
  readonly h: number;
  /** Allowed distance of the rectangle from the wet ground, least and most. */
  readonly wetDistance: readonly [number, number];
}

export interface DecorParams {
  /** Chances per thousand tiles of the ground each kind grows on. */
  readonly palmPerMille: number;
  readonly shrubPerMille: number;
  readonly reedClumpPerMille: number;
  readonly boulderPerMille: number;
}

export interface GeneratorParams {
  readonly size: { readonly width: number; readonly height: number };
  readonly lowWaterLevel: number;
  /** Peak flood levels in steps above low water, weakest first (PRD `flood.peakLevelSteps`). */
  readonly floodSteps: readonly number[];
  readonly relief: ReliefParams;
  readonly river: RiverParams;
  readonly floodplain: FloodplainParams;
  readonly bank: BankParams;
  readonly terrain: TerrainParams;
  readonly fertility: FertilityParams;
  readonly resources: readonly ResourceSpotParams[];
  readonly entry: EdgePointParams;
  readonly exit: EdgePointParams;
  readonly monument: MonumentParams | null;
  readonly decor: DecorParams | null;
}

export interface ValidationRules {
  /** Allowed map side, least and most (MAP-S1). */
  readonly size: readonly [number, number];
  /** Least size of the largest connected region of buildable dry land. */
  readonly minBuildableRegion: number;
  /** Allowed number of floodplain tiles, least and most. */
  readonly floodplainTiles: readonly [number, number];
  /** Least number of tiles in each floodplain height band. */
  readonly minBandTiles: number;
  /** Resources that must be reachable from the entry point, with a least tile count. */
  readonly requiredResources: readonly { readonly id: string; readonly minTiles: number }[];
  /** Footprint that must fit on flat, dry, buildable land, or null. */
  readonly monument: { readonly w: number; readonly h: number } | null;
  /** Buildable pockets of at most `pocketSize` tiles that a map may have. */
  readonly pocketSize: number;
  readonly maxPockets: number;
}

export interface ScoreWeights {
  /** Floodplain size the mission wants; the score falls off on both sides. */
  readonly floodplainTarget: number;
  readonly plain: number;
  readonly gentle: number;
  readonly open: number;
  readonly meander: number;
  readonly start: number;
  /** Centre-line swing, in tiles, that reads as a natural river: least and most. */
  readonly meanderRange: readonly [number, number];
  /** Walking distance from the entry point to the fields that still counts as close. */
  readonly startDistance: number;
}

export interface MissionMapSpec {
  readonly id: string;
  readonly mapId: string;
  readonly nameKey: string;
  readonly generator: GeneratorParams;
  readonly rules: ValidationRules;
  readonly score: ScoreWeights;
}

/** A parameter document that does not hold what it must. `path` names the field. */
export class MapParamError extends Error {
  readonly path: string;
  constructor(path: string, message: string) {
    super(`${path}: ${message}`);
    this.name = "MapParamError";
    this.path = path;
  }
}

type Raw = Record<string, unknown>;

function obj(value: unknown, path: string): Raw {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new MapParamError(path, "must be an object");
  return value as Raw;
}

function int(value: unknown, path: string, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < min || value > max) {
    throw new MapParamError(path, `must be a whole number from ${String(min)} to ${String(max)}`);
  }
  return value;
}

function text(value: unknown, path: string): string {
  if (typeof value !== "string" || !/^[a-z][a-z0-9_.-]{0,63}$/.test(value)) throw new MapParamError(path, "must be a short lower-case id");
  return value;
}

function list(value: unknown, path: string, min: number, max: number): unknown[] {
  if (!Array.isArray(value) || value.length < min || value.length > max) {
    throw new MapParamError(path, `must be a list of ${String(min)} to ${String(max)} entries`);
  }
  return value as unknown[];
}

function pair(value: unknown, path: string, min: number, max: number): readonly [number, number] {
  const items = list(value, path, 2, 2);
  const lo = int(items[0], `${path}[0]`, min, max);
  const hi = int(items[1], `${path}[1]`, lo, max);
  return [lo, hi];
}

function side(value: unknown, path: string): MapSide {
  if (typeof value !== "string" || !(MAP_SIDES as readonly string[]).includes(value)) throw new MapParamError(path, "must be west, east, north or south");
  return value as MapSide;
}

function terrainId(value: unknown, path: string): TerrainId {
  if (typeof value !== "string" || !(TERRAIN_IDS as readonly string[]).includes(value)) throw new MapParamError(path, "unknown terrain id");
  return value as TerrainId;
}

function edgePoint(value: unknown, path: string): EdgePointParams {
  const raw = obj(value, path);
  const fromPercent = int(raw["fromPercent"], `${path}.fromPercent`, 0, 100);
  return { edge: side(raw["edge"], `${path}.edge`), fromPercent, toPercent: int(raw["toPercent"], `${path}.toPercent`, fromPercent, 100) };
}

export function parseGeneratorParams(value: unknown, path = "generator"): GeneratorParams {
  const raw = obj(value, path);
  const size = obj(raw["size"], `${path}.size`);
  const width = int(size["width"], `${path}.size.width`, MIN_MAP_SIDE, MAX_MAP_SIDE);
  const height = int(size["height"], `${path}.size.height`, MIN_MAP_SIDE, MAX_MAP_SIDE);
  const lowWaterLevel = int(raw["lowWaterLevel"], `${path}.lowWaterLevel`, 1, 16);
  const floodSteps = list(raw["floodSteps"], `${path}.floodSteps`, 2, 8).map((step, i, all) =>
    int(step, `${path}.floodSteps[${String(i)}]`, i === 0 ? 1 : (all[i - 1] as number) + 1, 32));

  const reliefRaw = obj(raw["relief"], `${path}.relief`);
  const relief: ReliefParams = {
    steps: int(reliefRaw["steps"], `${path}.relief.steps`, 0, 64),
    tilt: int(reliefRaw["tilt"], `${path}.relief.tilt`, 0, 64),
    cells: list(reliefRaw["cells"], `${path}.relief.cells`, 1, 6).map((cell, i) => int(cell, `${path}.relief.cells[${String(i)}]`, 2, 128)),
  };

  const riverRaw = obj(raw["river"], `${path}.river`);
  const riverSide = side(riverRaw["side"], `${path}.river.side`);
  const across = riverSide === "west" || riverSide === "east" ? width : height;
  const banks = riverRaw["banks"];
  if (banks !== "one" && banks !== "both") throw new MapParamError(`${path}.river.banks`, 'must be "one" or "both"');
  // Optional parts are left out of the result when the document does not have them, so a
  // frozen map's recorded parameters read back as they were written.
  let bend: RiverBendParams | null = null;
  if (riverRaw["bend"] !== undefined) {
    const b = obj(riverRaw["bend"], `${path}.river.bend`);
    bend = {
      atPercent: int(b["atPercent"], `${path}.river.bend.atPercent`, 0, 100),
      reach: int(b["reach"], `${path}.river.bend.reach`, 1, 64),
      halfLength: int(b["halfLength"], `${path}.river.bend.halfLength`, 8, MAX_MAP_SIDE),
      plainPercent: int(b["plainPercent"], `${path}.river.bend.plainPercent`, 1, 100),
    };
  }
  const river: RiverParams = {
    side: riverSide,
    banks,
    offset: int(riverRaw["offset"], `${path}.river.offset`, 0, across - 1),
    width: int(riverRaw["width"], `${path}.river.width`, 3, 40),
    widthVariation: int(riverRaw["widthVariation"], `${path}.river.widthVariation`, 0, 8),
    meander: int(riverRaw["meander"], `${path}.river.meander`, 0, 64),
    controlSpacing: int(riverRaw["controlSpacing"], `${path}.river.controlSpacing`, 6, 128),
    ...(bend === null ? {} : { bend }),
  };

  const plainRaw = obj(raw["floodplain"], `${path}.floodplain`);
  const floodplain: FloodplainParams = {
    width: int(plainRaw["width"], `${path}.floodplain.width`, 1, across),
    widthVariation: int(plainRaw["widthVariation"], `${path}.floodplain.widthVariation`, 0, 64),
    slopeTenths: int(plainRaw["slopeTenths"], `${path}.floodplain.slopeTenths`, 5, 400),
    wobbleTenths: int(plainRaw["wobbleTenths"], `${path}.floodplain.wobbleTenths`, 0, 100),
  };

  const bankRaw = obj(raw["bank"], `${path}.bank`);
  const bank: BankParams = {
    lowBankWidth: int(bankRaw["lowBankWidth"], `${path}.bank.lowBankWidth`, 0, 64),
    riseTenths: int(bankRaw["riseTenths"], `${path}.bank.riseTenths`, 2, 200),
    ...(bankRaw["shelfWidth"] === undefined ? {} : { shelfWidth: int(bankRaw["shelfWidth"], `${path}.bank.shelfWidth`, 0, 64) }),
  };

  const terrainRaw = obj(raw["terrain"], `${path}.terrain`);
  let backMarsh: TerrainParams["backMarsh"];
  if (terrainRaw["backMarsh"] !== undefined) {
    const b = obj(terrainRaw["backMarsh"], `${path}.terrain.backMarsh`);
    backMarsh = { pockets: int(b["pockets"], `${path}.terrain.backMarsh.pockets`, 1, 32), tiles: pair(b["tiles"], `${path}.terrain.backMarsh.tiles`, 1, 400) };
  }
  const terrain: TerrainParams = {
    rockPercent: int(terrainRaw["rockPercent"], `${path}.terrain.rockPercent`, 0, 80),
    duneWidth: int(terrainRaw["duneWidth"], `${path}.terrain.duneWidth`, 0, across),
    duneWobble: int(terrainRaw["duneWobble"], `${path}.terrain.duneWobble`, 0, 32),
    marshPockets: int(terrainRaw["marshPockets"], `${path}.terrain.marshPockets`, 0, 32),
    marshTiles: pair(terrainRaw["marshTiles"], `${path}.terrain.marshTiles`, 1, 400),
    ...(backMarsh === undefined ? {} : { backMarsh }),
  };

  const fertilityRaw = obj(raw["fertility"], `${path}.fertility`);
  const bands = floodSteps[floodSteps.length - 2] as number;
  const fertility: FertilityParams = {
    byBand: list(fertilityRaw["byBand"], `${path}.fertility.byBand`, bands, bands).map((v, i) => int(v, `${path}.fertility.byBand[${String(i)}]`, 0, 255)),
    marsh: int(fertilityRaw["marsh"], `${path}.fertility.marsh`, 0, 255),
    land: int(fertilityRaw["land"], `${path}.fertility.land`, 0, 255),
    landReach: int(fertilityRaw["landReach"], `${path}.fertility.landReach`, 1, 64),
    variation: int(fertilityRaw["variation"], `${path}.fertility.variation`, 0, 100),
  };

  const resources = list(raw["resources"], `${path}.resources`, 0, 32).map((entry, i): ResourceSpotParams => {
    const p = `${path}.resources[${String(i)}]`;
    const r = obj(entry, p);
    return {
      id: text(r["id"], `${p}.id`),
      spots: int(r["spots"], `${p}.spots`, 1, 32),
      tiles: pair(r["tiles"], `${p}.tiles`, 1, 400),
      terrain: list(r["terrain"], `${p}.terrain`, 1, TERRAIN_IDS.length).map((t, j) => terrainId(t, `${p}.terrain[${String(j)}]`)),
      wetDistance: pair(r["wetDistance"], `${p}.wetDistance`, 0, MAX_MAP_SIDE),
      spacing: int(r["spacing"], `${p}.spacing`, 0, MAX_MAP_SIDE),
    };
  });

  let monument: MonumentParams | null = null;
  if (raw["monument"] !== null && raw["monument"] !== undefined) {
    const m = obj(raw["monument"], `${path}.monument`);
    monument = {
      w: int(m["w"], `${path}.monument.w`, 1, width),
      h: int(m["h"], `${path}.monument.h`, 1, height),
      wetDistance: pair(m["wetDistance"], `${path}.monument.wetDistance`, 0, MAX_MAP_SIDE),
    };
  }
  let decor: DecorParams | null = null;
  if (raw["decor"] !== null && raw["decor"] !== undefined) {
    const d = obj(raw["decor"], `${path}.decor`);
    decor = {
      palmPerMille: int(d["palmPerMille"], `${path}.decor.palmPerMille`, 0, 1000),
      shrubPerMille: int(d["shrubPerMille"], `${path}.decor.shrubPerMille`, 0, 1000),
      reedClumpPerMille: int(d["reedClumpPerMille"], `${path}.decor.reedClumpPerMille`, 0, 1000),
      boulderPerMille: int(d["boulderPerMille"], `${path}.decor.boulderPerMille`, 0, 1000),
    };
  }
  return {
    size: { width, height }, lowWaterLevel, floodSteps, relief, river, floodplain, bank, terrain, fertility, resources,
    entry: edgePoint(raw["entry"], `${path}.entry`), exit: edgePoint(raw["exit"], `${path}.exit`), monument, decor,
  };
}

export function parseValidationRules(value: unknown, path = "rules"): ValidationRules {
  const raw = obj(value, path);
  const tilesMax = MAX_MAP_SIDE * MAX_MAP_SIDE;
  let monument: ValidationRules["monument"] = null;
  if (raw["monument"] !== null && raw["monument"] !== undefined) {
    const m = obj(raw["monument"], `${path}.monument`);
    monument = { w: int(m["w"], `${path}.monument.w`, 1, MAX_MAP_SIDE), h: int(m["h"], `${path}.monument.h`, 1, MAX_MAP_SIDE) };
  }
  return {
    size: pair(raw["size"], `${path}.size`, MIN_MAP_SIDE, MAX_MAP_SIDE),
    minBuildableRegion: int(raw["minBuildableRegion"], `${path}.minBuildableRegion`, 0, tilesMax),
    floodplainTiles: pair(raw["floodplainTiles"], `${path}.floodplainTiles`, 0, tilesMax),
    minBandTiles: int(raw["minBandTiles"], `${path}.minBandTiles`, 0, tilesMax),
    requiredResources: list(raw["requiredResources"], `${path}.requiredResources`, 0, 32).map((entry, i) => {
      const p = `${path}.requiredResources[${String(i)}]`;
      const r = obj(entry, p);
      return { id: text(r["id"], `${p}.id`), minTiles: int(r["minTiles"], `${p}.minTiles`, 1, tilesMax) };
    }),
    monument,
    pocketSize: int(raw["pocketSize"], `${path}.pocketSize`, 0, 64),
    maxPockets: int(raw["maxPockets"], `${path}.maxPockets`, 0, tilesMax),
  };
}

export function parseScoreWeights(value: unknown, path = "score"): ScoreWeights {
  const raw = obj(value, path);
  const weight = (key: string): number => int(raw[key], `${path}.${key}`, 0, 100);
  return {
    floodplainTarget: int(raw["floodplainTarget"], `${path}.floodplainTarget`, 1, MAX_MAP_SIDE * MAX_MAP_SIDE),
    plain: weight("plain"), gentle: weight("gentle"), open: weight("open"), meander: weight("meander"), start: weight("start"),
    meanderRange: pair(raw["meanderRange"], `${path}.meanderRange`, 0, MAX_MAP_SIDE),
    startDistance: int(raw["startDistance"], `${path}.startDistance`, 1, MAX_MAP_SIDE * 4),
  };
}

/** Reads a mission's map document (`data/missions/*.json`). Throws MapParamError. */
export function parseMissionMapSpec(value: unknown): MissionMapSpec {
  const raw = obj(value, "mission");
  if (typeof raw["_note"] !== "string" || raw["_note"].length < 20) {
    throw new MapParamError("mission._note", "a note on how the starting values were chosen is required");
  }
  return {
    id: text(raw["id"], "mission.id"),
    mapId: text(raw["mapId"], "mission.mapId"),
    nameKey: text(raw["nameKey"], "mission.nameKey"),
    generator: parseGeneratorParams(raw["generator"]),
    rules: parseValidationRules(raw["rules"]),
    score: parseScoreWeights(raw["score"]),
  };
}
