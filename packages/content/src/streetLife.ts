// The tunables of street life (data/street-life.json): how large people are drawn and what
// the townspeople do. They are for the picture only, so they are kept apart from ContentDb:
// `dataVersion`, which saves and replays record, does not depend on them.

import raw from "../data/street-life.json";
import { asArray, asInt, asObject, ContentError, rejectUnknownKeys, requireNote } from "./schema/validate";

/** What an adult can go out for. The order is the order of the weights. */
export const STREET_ERRANDS = ["well", "stall", "visit", "talk", "field"] as const;
export type StreetErrand = (typeof STREET_ERRANDS)[number];
export type StreetWeights = Readonly<Record<StreetErrand, number>>;

export interface StreetLifeDef {
  /** Rising by `pixelsPerTile`; `hundredths` of a tile is an adult's height at that scale. */
  readonly figureHeights: readonly { readonly pixelsPerTile: number; readonly hundredths: number }[];
  /** All figures drawn at once, the walkers of the rules first. */
  readonly figuresMax: number;
  readonly townspeopleMax: number;
  /** No townsperson is added once so many people are drawn: the rest up to `figuresMax` is for the walkers of the rules. */
  readonly townspeopleUntil: number;
  readonly sharePercent: number;
  readonly childPercent: number;
  readonly atHomePercent: number;
  readonly headclothPercent: number;
  readonly outingTicks: number;
  readonly childOutingTicks: number;
  readonly homeTicks: number;
  readonly ticksPerTile: number;
  readonly childTicksPerTile: number;
  readonly reachTiles: number;
  readonly fireDistance: number;
  readonly waitTicks: { readonly well: number; readonly stall: number };
  /** Places to meet for a talk that a house's people choose from, and how much of the streets is such a place. */
  readonly talkPlaces: number;
  readonly talkTilePercent: number;
  /**
   * The crews of the harvest. A reaper stands this far before the standing grain, in tiles. A crew comes from
   * houses at most `reachTiles` away; all crews together are at most `peopleMax` people; and at most
   * `giveWayPercent` of those who would be in the streets are thought to be with them.
   */
  readonly reaping: { readonly standBefore: number; readonly reachTiles: number; readonly peopleMax: number; readonly giveWayPercent: number };
  /** How many townspeople may stand on one tile, and how many of those in a talk. */
  readonly standersPerTile: number;
  readonly talkersPerTile: number;
  /** The least distance of two who stand, in hundredths of a tile. */
  readonly standApart: number;
  /** How far to the right of the middle of the street people walk, tiles. */
  readonly laneFrom: number;
  readonly laneTo: number;
  readonly weights: { readonly usual: StreetWeights; readonly field: StreetWeights };
  /** The old, in a town that counts ages: their pace, and what they go out for. */
  readonly old: { readonly ticksPerTile: number; readonly weights: { readonly garden: number; readonly visit: number; readonly talk: number } };
}

function weightsOf(value: unknown, path: string): StreetWeights {
  const doc = asObject(value, path);
  rejectUnknownKeys(doc, path, STREET_ERRANDS);
  const weight = (errand: StreetErrand): number => asInt(doc[errand], `${path}.${errand}`, 0, 1000);
  return { well: weight("well"), stall: weight("stall"), visit: weight("visit"), talk: weight("talk"), field: weight("field") };
}

export function compileStreetLife(value: unknown): StreetLifeDef {
  const path = "street-life";
  const doc = asObject(value, path);
  requireNote(doc, path);
  rejectUnknownKeys(doc, path, [
    "_note", "figureHeights", "figuresMax", "townspeopleMax", "townspeopleUntil", "sharePercent", "childPercent", "atHomePercent", "headclothPercent", "outingTicks",
    "childOutingTicks", "homeTicks", "ticksPerTile", "childTicksPerTile", "reachTiles", "fireDistance", "waitTicks",
    "talkPlaces", "talkTilePercent", "reaping", "standersPerTile", "talkersPerTile", "standApart", "laneFrom", "laneTo", "weights", "old",
  ]);
  const int = (key: string, min: number, max: number): number => asInt(doc[key], `${path}.${key}`, min, max);
  const figureHeights = asArray(doc["figureHeights"], `${path}.figureHeights`, 1).map((entry, i) => {
    const at = `${path}.figureHeights[${String(i)}]`;
    const row = asObject(entry, at);
    rejectUnknownKeys(row, at, ["pixelsPerTile", "hundredths"]);
    return { pixelsPerTile: asInt(row["pixelsPerTile"], `${at}.pixelsPerTile`, 1, 1000), hundredths: asInt(row["hundredths"], `${at}.hundredths`, 10, 200) };
  });
  figureHeights.forEach((row, i) => {
    if (i > 0 && row.pixelsPerTile <= (figureHeights[i - 1]?.pixelsPerTile ?? 0)) throw new ContentError(`${path}.figureHeights[${String(i)}]`, "scales must rise");
  });
  const laneFrom = int("laneFrom", 0, 45);
  const wait = asObject(doc["waitTicks"], `${path}.waitTicks`);
  rejectUnknownKeys(wait, `${path}.waitTicks`, ["well", "stall"]);
  const reaping = asObject(doc["reaping"], `${path}.reaping`);
  rejectUnknownKeys(reaping, `${path}.reaping`, ["standBefore", "reachTiles", "peopleMax", "giveWayPercent"]);
  const weights = asObject(doc["weights"], `${path}.weights`);
  rejectUnknownKeys(weights, `${path}.weights`, ["usual", "field"]);
  const old = asObject(doc["old"], `${path}.old`);
  rejectUnknownKeys(old, `${path}.old`, ["ticksPerTile", "weights"]);
  const oldWeights = asObject(old["weights"], `${path}.old.weights`);
  rejectUnknownKeys(oldWeights, `${path}.old.weights`, ["garden", "visit", "talk"]);
  const oldWeight = (key: "garden" | "visit" | "talk"): number => asInt(oldWeights[key], `${path}.old.weights.${key}`, 0, 1000);
  return {
    figureHeights,
    figuresMax: int("figuresMax", 0, 1000),
    townspeopleMax: int("townspeopleMax", 0, 1000),
    townspeopleUntil: int("townspeopleUntil", 0, 1000),
    sharePercent: int("sharePercent", 0, 100),
    childPercent: int("childPercent", 0, 100),
    atHomePercent: int("atHomePercent", 0, 100),
    headclothPercent: int("headclothPercent", 0, 100),
    outingTicks: int("outingTicks", 60, 10_000),
    childOutingTicks: int("childOutingTicks", 60, 10_000),
    homeTicks: int("homeTicks", 0, 1000),
    ticksPerTile: int("ticksPerTile", 1, 100),
    childTicksPerTile: int("childTicksPerTile", 1, 100),
    reachTiles: int("reachTiles", 1, 60),
    fireDistance: int("fireDistance", 0, 10),
    waitTicks: { well: asInt(wait["well"], `${path}.waitTicks.well`, 1, 1000), stall: asInt(wait["stall"], `${path}.waitTicks.stall`, 1, 1000) },
    talkPlaces: int("talkPlaces", 1, 20),
    talkTilePercent: int("talkTilePercent", 0, 100),
    reaping: {
      standBefore: asInt(reaping["standBefore"], `${path}.reaping.standBefore`, 5, 40) / 100, reachTiles: asInt(reaping["reachTiles"], `${path}.reaping.reachTiles`, 1, 250),
      peopleMax: asInt(reaping["peopleMax"], `${path}.reaping.peopleMax`, 0, 300), giveWayPercent: asInt(reaping["giveWayPercent"], `${path}.reaping.giveWayPercent`, 0, 100),
    },
    standersPerTile: int("standersPerTile", 1, 9),
    talkersPerTile: int("talkersPerTile", 2, 9),
    standApart: int("standApart", 0, 100),
    laneFrom: laneFrom / 100,
    laneTo: int("laneTo", laneFrom, 45) / 100,
    weights: { usual: weightsOf(weights["usual"], `${path}.weights.usual`), field: weightsOf(weights["field"], `${path}.weights.field`) },
    old: { ticksPerTile: asInt(old["ticksPerTile"], `${path}.old.ticksPerTile`, 1, 100), weights: { garden: oldWeight("garden"), visit: oldWeight("visit"), talk: oldWeight("talk") } },
  };
}

/** Raw document of the shipped data; tests copy and alter it. */
export const rawStreetLife: unknown = raw;

export function loadStreetLife(): StreetLifeDef {
  return compileStreetLife(raw);
}
