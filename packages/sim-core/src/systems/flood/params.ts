// Flood parameters: the shape the flood system needs from content, and the ONE place
// where it is read from a ContentDb and a MissionDef.
//
// JOIN NOTE (M1-15). The content package's flood table was written while this system was.
// `FloodParams` below is the core's own statement of what it reads; a ContentDb whose
// `flood` field has these fields (others are ignored) is accepted as it is, and
// `floodRulesFor` checks at run time what the rules rely on. A ContentDb without `flood`
// gives a city without a flood: the river stays at low water and fertility never changes.
// Three values are not in the content table yet and are optional here, with the defaults
// named at each field: `lowWaterLevel`, `floodableTerrain`, and a mission's
// `firstFloodStrength`.
import type { ContentDb, MissionDef, TextKey } from "@rc/content";
import { SimLoadError } from "../../kernel/errors";

/** One flood strength. The list in FloodParams is ordered weakest first. */
export interface FloodStrengthDef {
  readonly id: string;
  readonly nameKey: TextKey;
  /** Relative weight of this strength in the yearly draw (a mission may replace the weights). */
  readonly weight: number;
  /** Height steps the peak stands above low water in a year of this strength. */
  readonly peakLevelSteps: number;
}

/** One point of the yearly level curve. */
export interface FloodCurvePoint {
  /** Day of the year, 0 for the first day of the first month. */
  readonly dayOfYear: number;
  /** Level as a share of the year's peak rise, 0 to 100. */
  readonly percentOfPeak: number;
}

/** What the flood system reads from `ContentDb.flood`. All numbers are integers. */
export interface FloodParams {
  /** Strengths, weakest first. Two or more. */
  readonly strengths: readonly FloodStrengthDef[];
  /**
   * The river level over the year as an integer table: points in ascending day order, the
   * level between two points a straight line, and low water (0) before the first point
   * and after the last. At least one point is at 100.
   */
  readonly curve: readonly FloodCurvePoint[];
  /** Month (index into CalendarDef.months) and day of it (0 = first) of the forecast. */
  readonly forecastMonth: number;
  readonly forecastDay: number;
  /** Chance in percent (0..100) that the forecast names the true strength; else it is one step off. */
  readonly forecastAccuracyPercent: number;
  /** Fertility a tile gains for each day that starts with the tile under water. */
  readonly fertilityPerFloodedDay: number;
  /** Upper bound of tile fertility, at most 255. */
  readonly fertilityCap: number;
  /** Percent (0..100) of its fertility a floodable tile keeps when the year turns. */
  readonly fertilityCarryOverPercent: number;
  /** Height step of the water surface at low water. Default 0: the river bed's step. */
  readonly lowWaterLevel?: number;
  /**
   * Terrain indices that go under water when the level reaches their height. Default: the
   * terrain whose id is "floodplain".
   */
  readonly floodableTerrain?: readonly number[];
}

/** What the flood system reads from the mission given to `createSim`. Every field is optional. */
export interface MissionFloodParams {
  /** One weight per strength, weakest first, replacing the weights of the yearly draw. */
  readonly floodWeights?: readonly number[];
  /** Strength index of the first year's flood. Default: drawn by the weights when the city is created. */
  readonly firstFloodStrength?: number;
}

/** FloodParams checked and resolved against one ContentDb. Not state: rebuilt for every Sim. */
export interface FloodRules {
  readonly params: FloodParams;
  readonly strengthCount: number;
  readonly lowWaterLevel: number;
  /** Day of the year (0 = first) of the forecast. */
  readonly forecastDayOfYear: number;
  /** 1 for each terrain index that can go under water. */
  readonly floodable: Uint8Array;
  /** Per building kind and terrain: 1 when the kind's `placeOn` list names the terrain. */
  readonly placeOn: Uint8Array;
  readonly terrainCount: number;
  /** Weights of a new city's yearly draw (the mission's if it gives any), weakest first. */
  readonly startWeights: Int32Array;
  /** Strength index of a new city's first year, or -1: to be drawn. */
  readonly startStrength: number;
}

const DEFAULT_FLOODABLE_TERRAIN = "floodplain";
const MAX_CURVE_POINTS = 4096;
/** Longest year, in ticks, for which the level arithmetic stays inside 32 bits (100 x the year). */
const MAX_TICKS_PER_YEAR = 20000000;
const MAX_WEIGHT = 1000000;

function bad(detail: string): never {
  throw new SimLoadError("load.badShape", `flood data: ${detail}`);
}

function isInt(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && (value | 0) === value && value >= min && value <= max;
}

function checkParams(raw: unknown, daysPerYear: number, months: number, daysPerMonth: number, terrainCount: number): FloodParams {
  if (typeof raw !== "object" || raw === null) bad("not an object");
  const p = raw as Partial<FloodParams>;
  const strengths = p.strengths;
  if (!Array.isArray(strengths) || strengths.length < 2 || strengths.length > 255) bad("strengths");
  const low = p.lowWaterLevel ?? 0;
  if (!isInt(low, 0, 255)) bad("lowWaterLevel");
  let total = 0;
  for (let i = 0; i < strengths.length; i++) {
    const s = strengths[i] as Partial<FloodStrengthDef> | null | undefined;
    if (typeof s !== "object" || s === null || typeof s.id !== "string" || typeof s.nameKey !== "string") bad(`strengths[${String(i)}]`);
    if (!isInt(s.peakLevelSteps, 0, 255) || low + s.peakLevelSteps > 255) bad(`strengths[${String(i)}].peakLevelSteps`);
    if (!isInt(s.weight, 0, MAX_WEIGHT)) bad(`strengths[${String(i)}].weight`);
    if (i > 0 && s.peakLevelSteps < ((strengths[i - 1] as FloodStrengthDef).peakLevelSteps)) bad("strengths are not ordered weakest first");
    for (let j = 0; j < i; j++) if ((strengths[j] as FloodStrengthDef).id === s.id) bad(`strength id "${s.id}" twice`);
    total += s.weight;
  }
  if (total < 1) bad("all strength weights are zero");
  const curve = p.curve;
  if (!Array.isArray(curve) || curve.length < 2 || curve.length > MAX_CURVE_POINTS) bad("curve");
  let top = 0;
  for (let i = 0; i < curve.length; i++) {
    const point = curve[i] as Partial<FloodCurvePoint> | null | undefined;
    if (typeof point !== "object" || point === null) bad(`curve[${String(i)}]`);
    if (!isInt(point.dayOfYear, 0, daysPerYear - 1)) bad(`curve[${String(i)}].dayOfYear`);
    if (!isInt(point.percentOfPeak, 0, 100)) bad(`curve[${String(i)}].percentOfPeak`);
    if (i > 0 && point.dayOfYear <= ((curve[i - 1] as FloodCurvePoint).dayOfYear)) bad("curve days are not ascending");
    if (point.percentOfPeak > top) top = point.percentOfPeak;
  }
  if (top !== 100) bad("the curve never reaches 100");
  if (!isInt(p.forecastMonth, 0, months - 1)) bad("forecastMonth");
  if (!isInt(p.forecastDay, 0, daysPerMonth - 1)) bad("forecastDay");
  if (!isInt(p.forecastAccuracyPercent, 0, 100)) bad("forecastAccuracyPercent");
  if (!isInt(p.fertilityCap, 0, 255)) bad("fertilityCap");
  if (!isInt(p.fertilityPerFloodedDay, 0, 255)) bad("fertilityPerFloodedDay");
  if (!isInt(p.fertilityCarryOverPercent, 0, 100)) bad("fertilityCarryOverPercent");
  const floodable = p.floodableTerrain;
  if (floodable !== undefined) {
    if (!Array.isArray(floodable)) bad("floodableTerrain");
    for (let i = 0; i < floodable.length; i++) if (!isInt(floodable[i], 0, terrainCount - 1)) bad(`floodableTerrain[${String(i)}]`);
  }
  return p as FloodParams;
}

/**
 * The flood rules of a ContentDb, or null when it carries no flood data. `mission` is
 * given when a city is created; a loaded city takes its weights from the save instead.
 */
export function floodRulesFor(content: ContentDb, mission: MissionDef | null, lowWaterLevel: number | null = null): FloodRules | null {
  const raw = (content as { readonly flood?: FloodParams | null }).flood;
  if (raw === undefined || raw === null) return null;
  const calendar = content.calendar;
  if (calendar.ticksPerDay * calendar.daysPerMonth * calendar.months.length > MAX_TICKS_PER_YEAR) bad("the year is too long for the level curve");
  const terrainCount = content.terrain.length;
  const params = checkParams(raw, calendar.daysPerMonth * calendar.months.length, calendar.months.length, calendar.daysPerMonth, terrainCount);
  const strengthCount = params.strengths.length;

  const floodable = new Uint8Array(terrainCount);
  if (params.floodableTerrain !== undefined) {
    for (let i = 0; i < params.floodableTerrain.length; i++) floodable[params.floodableTerrain[i] as number] = 1;
  } else {
    for (let t = 0; t < terrainCount; t++) if (content.terrain[t]?.id === DEFAULT_FLOODABLE_TERRAIN) floodable[t] = 1;
  }

  // A building kind bears the flood on a terrain when its own `placeOn` list names that
  // terrain (FR-FLOD-06). Kinds without a list stand on dry ground only.
  const placeOn = new Uint8Array(content.buildings.length * terrainCount);
  for (let b = 0; b < content.buildings.length; b++) {
    const list = (content.buildings[b] as { readonly placeOn?: readonly number[] | null } | undefined)?.placeOn;
    if (list === undefined || list === null) continue;
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      if (isInt(t, 0, terrainCount - 1)) placeOn[b * terrainCount + t] = 1;
    }
  }

  const startWeights = new Int32Array(strengthCount);
  for (let i = 0; i < strengthCount; i++) startWeights[i] = (params.strengths[i] as FloodStrengthDef).weight;
  let startStrength = -1;
  if (mission !== null) {
    const ofMission = mission as MissionDef & MissionFloodParams;
    const weights = ofMission.floodWeights;
    if (weights !== undefined) {
      if (!Array.isArray(weights) || weights.length !== strengthCount) bad("mission floodWeights length");
      let total = 0;
      for (let i = 0; i < strengthCount; i++) {
        const weight: unknown = weights[i];
        if (!isInt(weight, 0, MAX_WEIGHT)) bad(`mission floodWeights[${String(i)}]`);
        startWeights[i] = weight;
        total += weight;
      }
      if (total < 1) bad("all mission flood weights are zero");
    }
    if (ofMission.firstFloodStrength !== undefined) {
      if (!isInt(ofMission.firstFloodStrength, 0, strengthCount - 1)) bad("mission firstFloodStrength");
      startStrength = ofMission.firstFloodStrength;
    }
  }
  return {
    params,
    strengthCount,
    // A city keeps its map's low water in its state; the table's value is for maps that name none.
    lowWaterLevel: lowWaterLevel ?? params.lowWaterLevel ?? 0,
    forecastDayOfYear: params.forecastMonth * calendar.daysPerMonth + params.forecastDay,
    floodable,
    placeOn,
    terrainCount,
    startWeights,
    startStrength,
  };
}

/** Strength ids of a content's flood data, weakest first; empty when it has none. */
export function floodStrengthIds(content: ContentDb): string[] {
  const raw = (content as { readonly flood?: FloodParams | null }).flood;
  const ids: string[] = [];
  if (raw !== undefined && raw !== null) for (let i = 0; i < raw.strengths.length; i++) ids.push((raw.strengths[i] as FloodStrengthDef).id);
  return ids;
}
