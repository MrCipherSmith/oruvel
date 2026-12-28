// What the compiled content says of monument work and of work that follows the water (data/works.json; D_works).

/** The three trades of a work crew, named for what a stage needs (PRD FR-MONU-04). The core stores a trade as its place here PLUS ONE. */
export const TRADES = ["earth", "lift", "finish"] as const;
export type Trade = (typeof TRADES)[number];

export interface WorksDef {
  /** Hands of one crew. */
  readonly crewSize: number;
  /** Extra crews of field hands one lodge leads at the most. */
  readonly seasonalCrews: number;
  /** Days a crew works for one unit of labour, and the days between two shifts. */
  readonly shiftDays: number;
  readonly wayDays: number;
  /** Days a crew needs to learn another trade. */
  readonly retrainDays: number;
  /** Index into `ContentDb.walkers.kinds`. */
  readonly crewWalker: number;
  /** The pace of a crew with a block on its sledge, in percent of a walker's. */
  readonly sledgePercent: number;
  /** How often in a hundred the Reading is right at the most, whatever adds up. */
  readonly readingCap: number;
  /** Idle field hands from which the Herald speaks of them, and the day of the growing season on which it asks after unsown fields. */
  readonly noticeHands: number;
  readonly noticeDay: number;
}

/** One stage of a monument (PRD FR-MONU-02). */
export interface StageDef {
  readonly trade: Trade;
  readonly materials: readonly { /** Index into `ContentDb.goods`. */ readonly good: number; readonly units: number }[];
  /** Units of labour: shifts of a crew. */
  readonly labour: number;
}

export interface MonumentDef {
  readonly stages: readonly StageDef[];
  /** Points in a hundred the finished monument adds to the Reading of the Marker; 0 for none. */
  readonly readingBonus: number;
}

/** What a producer takes from the ground that the flood left behind (PRD FR-FARM-08, FR-FLOD-09). */
export interface GathersDef {
  /** Tiles from the footprint. */
  readonly reach: number;
  /** Indices into `ContentDb.terrain`: ground that has it when this year's flood covered it ... */
  readonly flooded: readonly number[];
  /** ... and ground that has it every year. */
  readonly always: readonly number[];
  /** Units a hundred free tiles give in a year. */
  readonly unitsPerHundredTiles: number;
}

/** The one flood of a mission that is not left to chance (PRD 8.7). All strengths are indices into `FloodDef.strengths`. */
export interface LowYearDef {
  readonly strength: number;
  /** The Reading of this year (from 1) announces it at the latest; earlier the first Reading after the first stage of a monument. */
  readonly latestYear: number;
  /** While it is still to come, no Reading of so many years before `latestYear` announces a flood that weak by chance. */
  readonly calmYears: number;
  /** The flood after it is at least this one. */
  readonly afterAtLeast: number;
  /** It was met when no month ended with more homes without food than this, in percent, until the end of `untilMonth`. */
  readonly hungryPercent: number;
  readonly untilMonth: number;
}

/** Two thin years on end that a mission brings by itself, the second told a season before (D_thin_pair). All strengths are indices into `FloodDef.strengths`. */
export interface ThinPairDef {
  /** What counts as thin: this flood and every weaker one. */
  readonly strength: number;
  /** The first flood of the pair is the first thin one in or after this year (from 1) that finds so many residents ... */
  readonly notBeforeYear: number;
  readonly residentsAtLeast: number;
  /** ... and the flood of this year at the latest, however many live there. */
  readonly latestYear: number;
  /** The flood after the pair is at least this one. */
  readonly afterAtLeast: number;
  /** The first day of this month shows how far the water came. */
  readonly seenInMonth: number;
  /** The pair was met when in its second year no month ended with more homes without food than this, in percent, until the end of `untilMonth`. */
  readonly hungryPercent: number;
  readonly untilMonth: number;
  /** Days from the Reading that tells of the second flood to the Council's letter. */
  readonly councilAfterDays: number;
  /** A partner who sells only this share of every quota in the second year; null when nobody does. */
  readonly partner: { readonly id: string; readonly quotaPercent: number } | null;
}
