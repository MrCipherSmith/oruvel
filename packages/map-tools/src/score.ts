// The score sheet of a map candidate (MAP-S2): the validator's verdict, the measurements,
// and five simple part scores from 0 to 100 with a weighted total. The scores only order
// candidates for the person who curates them; they decide nothing in the game.
import type { MapAnalysis } from "./analysis";
import type { MapData } from "./model";
import type { ScoreWeights, ValidationRules } from "./params";
import { validateMap } from "./validator";
import type { ValidationProblem } from "./validator";

export interface PartScores {
  /** How close the floodplain is to the size the mission wants. */
  readonly plain: number;
  /** How evenly the floodplain is spread over its height bands (a gentle slope). */
  readonly gentle: number;
  /** Share of the main building land with open ground all around (room for town blocks). */
  readonly open: number;
  /** Whether the river swings enough to read as a river, and not so much that it eats the bank. */
  readonly meander: number;
  /** How close the entry point is to the fields. */
  readonly start: number;
}

export interface ScoreSheet {
  readonly mapId: string;
  readonly seed: number;
  readonly hash: string;
  readonly valid: boolean;
  readonly problems: readonly ValidationProblem[];
  readonly total: number;
  readonly parts: PartScores;
  readonly measures: {
    readonly size: string;
    readonly terrain: readonly { readonly id: string; readonly tiles: number }[];
    readonly largestBuildable: number;
    readonly openTiles: number;
    readonly lowBankTiles: number;
    readonly floodplainTiles: number;
    readonly bandTiles: readonly number[];
    readonly floodReach: readonly number[];
    readonly riverSwing: number;
    readonly resources: readonly { readonly id: string; readonly tiles: number; readonly reachable: number }[];
    readonly entryToExit: number;
    readonly entryToFields: number;
  };
}

function cap(value: number): number {
  return value < 0 ? 0 : value > 100 ? 100 : value;
}

export function partScores(a: MapAnalysis, weights: ScoreWeights): PartScores {
  const plain = cap(100 - Math.floor((Math.abs(a.floodplainTiles - weights.floodplainTarget) * 200) / weights.floodplainTarget));
  let thinnest = a.bandTiles.length === 0 ? 0 : (a.bandTiles[0] as number);
  for (const count of a.bandTiles) if (count < thinnest) thinnest = count;
  const gentle = a.floodplainTiles === 0 ? 0 : cap(Math.floor((thinnest * a.bandTiles.length * 100) / a.floodplainTiles));
  const open = a.largestBuildable === 0 ? 0 : cap(Math.floor((a.openTiles * 100) / a.largestBuildable));
  const [swingMin, swingMax] = weights.meanderRange;
  let meander = 100;
  if (a.riverSwing < swingMin) meander = cap(Math.floor((a.riverSwing * 100) / Math.max(1, swingMin)));
  else if (a.riverSwing > swingMax) meander = cap(100 - Math.floor(((a.riverSwing - swingMax) * 100) / Math.max(1, swingMax)));
  let start = 0;
  if (a.entryToFields >= 0) {
    start = a.entryToFields <= weights.startDistance ? 100 : cap(100 - Math.floor(((a.entryToFields - weights.startDistance) * 100) / weights.startDistance));
  }
  return { plain, gentle, open, meander, start };
}

export function totalScore(parts: PartScores, weights: ScoreWeights): number {
  const sum = weights.plain + weights.gentle + weights.open + weights.meander + weights.start;
  if (sum === 0) return 0;
  const weighted = parts.plain * weights.plain + parts.gentle * weights.gentle + parts.open * weights.open
    + parts.meander * weights.meander + parts.start * weights.start;
  return Math.floor(weighted / sum);
}

export function scoreMap(map: MapData, hash: string, rules: ValidationRules, weights: ScoreWeights): ScoreSheet {
  const report = validateMap(map, rules);
  const a = report.analysis;
  const parts: PartScores = a === null ? { plain: 0, gentle: 0, open: 0, meander: 0, start: 0 } : partScores(a, weights);
  return {
    mapId: map.id,
    seed: map.seed,
    hash,
    valid: report.ok,
    problems: report.problems,
    total: totalScore(parts, weights),
    parts,
    measures: {
      size: `${String(map.width)}x${String(map.height)}`,
      terrain: a === null ? [] : a.terrainCounts,
      largestBuildable: a === null ? 0 : a.largestBuildable,
      openTiles: a === null ? 0 : a.openTiles,
      lowBankTiles: a === null ? 0 : a.lowBankTiles,
      floodplainTiles: a === null ? 0 : a.floodplainTiles,
      bandTiles: a === null ? [] : a.bandTiles,
      floodReach: a === null ? [] : a.floodReach,
      riverSwing: a === null ? 0 : a.riverSwing,
      resources: a === null ? [] : a.resources,
      entryToExit: a === null ? -1 : a.entryToExit,
      entryToFields: a === null ? -1 : a.entryToFields,
    },
  };
}

/** Best first: valid maps before failed ones, then by total score, then by seed. */
export function rankSheets(sheets: readonly ScoreSheet[]): ScoreSheet[] {
  return [...sheets].sort((a, b) => {
    if (a.valid !== b.valid) return a.valid ? -1 : 1;
    if (a.total !== b.total) return b.total - a.total;
    return a.seed - b.seed;
  });
}
