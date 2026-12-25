// The tunables of the overview of the valley and of the map's layers (data/overview.json). For
// the picture only, so they are kept apart from ContentDb, like the view's signs.

import raw from "../data/overview.json";
import { asArray, asInt, asObject, ContentError, rejectUnknownKeys, requireNote } from "./schema/validate";

export interface OverviewDef {
  /** Least time between two drawings of the overview, in milliseconds. */
  readonly redrawMs: number;
  /** Free share of the canvas on each side of the valley. */
  readonly marginHundredths: number;
  /** How far the overview's ground fades while a layer is shown. */
  readonly greyPercent: number;
  /** Silt from which the three steps of the silt layer start. Rising. */
  readonly siltSteps: readonly number[];
  /** Desirability of the ground: bad at the first or less, good from the second, fine from the third. Rising, below 0 and above it. */
  readonly desirabilitySteps: readonly number[];
  /** A service visit is running low when less than this share of its days is left. */
  readonly serviceLowPercent: number;
  /** Fire risk from which a building counts as at growing risk. */
  readonly riskRising: number;
  /** Tenths of a month of food under which a larder is short. */
  readonly foodMonthsTenths: number;
  /** Size of the plate over a building, in percent of its footprint. */
  readonly plateLow: number;
  readonly plateMid: number;
  readonly plateHigh: number;
  readonly washPercent: number;
  readonly sheetLift: number;
  readonly plateLift: number;
  /** The drawn walks of a service building, in hundredths of a tile: widths from the newest to the oldest, the gap between them, the height over the road. */
  readonly traceWidths: readonly number[];
  readonly traceApart: number;
  readonly traceLift: number;
}

const KEYS = [
  "redrawMs", "marginHundredths", "greyPercent", "riskRising", "foodMonthsTenths", "plateLow", "plateMid", "plateHigh", "washPercent", "sheetLift", "plateLift",
  "serviceLowPercent", "traceApart", "traceLift",
] as const;

const LIMITS: Readonly<Record<(typeof KEYS)[number], readonly [number, number]>> = {
  redrawMs: [0, 5000], marginHundredths: [0, 25], greyPercent: [0, 100], riskRising: [1, 100], foodMonthsTenths: [1, 120],
  plateLow: [10, 100], plateMid: [10, 100], plateHigh: [10, 100], washPercent: [10, 100], sheetLift: [1, 50], plateLift: [0, 300],
  serviceLowPercent: [1, 99], traceApart: [0, 30], traceLift: [1, 50],
};

export function compileOverview(value: unknown): OverviewDef {
  const path = "overview";
  const doc = asObject(value, path);
  requireNote(doc, path);
  rejectUnknownKeys(doc, path, ["_note", "siltSteps", "desirabilitySteps", "traceWidths", ...KEYS]);
  const siltSteps = asArray(doc["siltSteps"], `${path}.siltSteps`, 3).map((step, i) => asInt(step, `${path}.siltSteps[${String(i)}]`, 1, 255));
  if (siltSteps.length !== 3) throw new ContentError(`${path}.siltSteps`, "three steps, one for each word of the legend");
  siltSteps.forEach((step, i) => {
    if (i > 0 && step <= (siltSteps[i - 1] ?? 0)) throw new ContentError(`${path}.siltSteps[${String(i)}]`, "steps must rise");
  });
  const wanted = asArray(doc["desirabilitySteps"], `${path}.desirabilitySteps`, 3).map((step, i) => asInt(step, `${path}.desirabilitySteps[${String(i)}]`, -100, 100));
  const [low = 0, mid = 0, high = 0] = wanted;
  if (wanted.length !== 3 || !(low < 0 && mid > 0 && high > mid)) throw new ContentError(`${path}.desirabilitySteps`, "one below 0 and two that rise above it");
  const traceWidths = asArray(doc["traceWidths"], `${path}.traceWidths`, 1).map((width, i) => asInt(width, `${path}.traceWidths[${String(i)}]`, 1, 40));
  // Older walks are told from the newest by their width as well as by their colour.
  if (traceWidths.some((width, i) => i > 0 && width >= (traceWidths[i - 1] ?? 0))) throw new ContentError(`${path}.traceWidths`, "the newest walk is the broadest");
  const numbers = Object.fromEntries(KEYS.map((key) => [key, asInt(doc[key], `${path}.${key}`, LIMITS[key][0], LIMITS[key][1])])) as Record<(typeof KEYS)[number], number>;
  // The size of a plate is the sign that does not need its colour.
  if (!(numbers.plateLow < numbers.plateMid && numbers.plateMid < numbers.plateHigh)) throw new ContentError(`${path}.plateMid`, "plates must grow with the trouble");
  return { ...numbers, siltSteps, desirabilitySteps: wanted, traceWidths };
}

/** Raw document of the shipped data; tests copy and alter it. */
export const rawOverview: unknown = raw;

export function loadOverview(): OverviewDef {
  return compileOverview(raw);
}
