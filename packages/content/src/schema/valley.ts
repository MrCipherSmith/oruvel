// What a town gives to the rest of the valley (PRD FR-ECON-08, FR-MISS-07, FR-MISS-08): the requests the Council
// passes on from a neighbour. The core: systems/mission/requests.ts.

/** One request the Council may pass on. */
export interface RequestDef {
  /** Who asks: the plain id of a town or partner. It names the words, never a rule. */
  readonly from: string;
  /** Index into `ContentDb.goods`. */
  readonly good: number;
  readonly units: number;
  /** Whole months from the day it is put until it must be met. */
  readonly months: number;
  /** Rings for a request that is met. */
  readonly rings: number;
  /** Fewest residents a town must have to be asked. */
  readonly residents: number;
  /**
   * The turn of the mission: the first year (from 1) in which this one is put, once, ahead of every
   * other and never without the notice a season before. 0 for a request like any other.
   */
  readonly turnYear: number;
  /**
   * For the turn alone: it comes before `turnYear` once some trade route has been open for this many days when the year begins, so that
   * whoever trades early is asked early and whoever never trades is asked in `turnYear`. 0: `turnYear` alone counts.
   */
  readonly turnRouteDays: number;
}

export interface RequestsDef {
  /** The first year with a request, counted from 1. */
  readonly fromYear: number;
  /** Days from the first of a year in which one may be put, and days the steward has to answer. */
  readonly askDays: number;
  readonly answerDays: number;
  /** Index of the month on whose first day the turn of the next year is foretold. */
  readonly noticeMonth: number;
  readonly rows: readonly RequestDef[];
}
